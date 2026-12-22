import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage } from './firebase';

const ALLOWED_TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

const MAX_BYTES = 5 * 1024 * 1024;

export const STORAGE_RULES_SNIPPET = `rules_version = '2';

service firebase.storage {
  match /b/{bucket}/o {
    function isAdmin() {
      return request.auth != null
        && request.auth.token.email_verified == true
        && request.auth.token.email == 'bisilclub79@gmail.com';
    }

    match /products/{productId}/{fileName} {
      allow read: if true;
      allow write: if isAdmin()
        && request.resource != null
        && request.resource.size <= 5 * 1024 * 1024
        && request.resource.contentType.matches('image/.*');
      allow delete: if isAdmin();
    }

    match /{allPaths=**} {
      allow read, write: if false;
    }
  }
}`;

export function isFirebaseStorageUrl(url?: string): boolean {
  if (!url) return false;
  return (
    url.includes('firebasestorage.googleapis.com') ||
    url.includes('.firebasestorage.app')
  );
}

export function isOptimizedStorageImageUrl(url?: string): boolean {
  if (!url || !isFirebaseStorageUrl(url)) return false;
  const path = extractStoragePathFromUrl(url).toLowerCase();
  return path.includes('-opt-') && path.endsWith('.webp');
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function sanitizeSegment(v: string, fallback: string): string {
  const clean = v.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  return clean || fallback;
}

function formatStorageError(err: unknown): Error {
  const code = (err as { code?: string })?.code || '';
  const msg = err instanceof Error ? err.message : String(err);
  if (code === 'storage/unauthorized' || msg.includes('storage/unauthorized')) {
    return new Error(
      'Firebase Storage 업로드 권한이 거부되었습니다. Firebase 콘솔 > Storage > Rules에 storage.rules를 게시했는지 확인해 주세요.',
    );
  }
  if (code === 'storage/bucket-not-found' || code === 'storage/unknown') {
    return new Error(
      'Firebase Storage가 아직 활성화되지 않았거나 버킷에 연결할 수 없습니다. Firebase 콘솔 > Storage에서 시작하기를 완료해 주세요.',
    );
  }
  return new Error(msg);
}

export interface CompressImageOptions {
  maxDimension?: number;
  quality?: number;
}

export interface CompressedImageResult {
  blob: Blob;
  originalBytes: number;
  compressedBytes: number;
  width: number;
  height: number;
  isWebp: boolean;
}

/**
 * Resizes and compresses a product photo to lightweight WebP on an offscreen canvas
 * while preserving alpha transparency (PNG/WebP cutouts).
 */
export async function compressImageToWebp(
  file: File | Blob,
  options: CompressImageOptions = {},
): Promise<CompressedImageResult> {
  const maxDimension = options.maxDimension ?? 600;
  const quality = options.quality ?? 0.82;
  const originalBytes = file.size;

  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    return {
      blob: file,
      originalBytes,
      compressedBytes: originalBytes,
      width: 0,
      height: 0,
      isWebp: (file.type || '').toLowerCase() === 'image/webp',
    };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('이미지 디코딩에 실패했습니다.'));
      el.src = objectUrl;
    });

    const natW = img.naturalWidth || 1;
    const natH = img.naturalHeight || 1;
    const maxSide = Math.max(natW, natH);
    const scale = maxSide > maxDimension ? maxDimension / maxSide : 1;
    const targetW = Math.max(1, Math.round(natW * scale));
    const targetH = Math.max(1, Math.round(natH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        blob: file,
        originalBytes,
        compressedBytes: originalBytes,
        width: natW,
        height: natH,
        isWebp: (file.type || '').toLowerCase() === 'image/webp',
      };
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.clearRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const webpBlob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((b) => resolve(b), 'image/webp', quality);
    });

    if (!webpBlob || webpBlob.type !== 'image/webp') {
      return {
        blob: file,
        originalBytes,
        compressedBytes: originalBytes,
        width: natW,
        height: natH,
        isWebp: (file.type || '').toLowerCase() === 'image/webp',
      };
    }

    // Keep original if it was already an optimal WebP within target dimensions and smaller
    if ((file.type || '').toLowerCase() === 'image/webp' && scale === 1 && webpBlob.size >= originalBytes) {
      return {
        blob: file,
        originalBytes,
        compressedBytes: originalBytes,
        width: natW,
        height: natH,
        isWebp: true,
      };
    }

    return {
      blob: webpBlob,
      originalBytes,
      compressedBytes: webpBlob.size,
      width: targetW,
      height: targetH,
      isWebp: true,
    };
  } catch {
    return {
      blob: file,
      originalBytes,
      compressedBytes: originalBytes,
      width: 0,
      height: 0,
      isWebp: (file.type || '').toLowerCase() === 'image/webp',
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export interface UploadProductImageOptions {
  skipCompress?: boolean;
  maxDimension?: number;
  quality?: number;
}

export async function uploadProductImage(
  productId: string,
  file: File | Blob,
  filename?: string,
  options?: UploadProductImageOptions,
): Promise<{ url: string; path: string; originalBytes: number; compressedBytes: number }> {
  const mime = (file.type || '').toLowerCase();
  const extFromMime = ALLOWED_TYPES[mime];
  const extFromName = filename?.split('.').pop()?.toLowerCase();
  let ext =
    extFromMime ||
    (extFromName && ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(extFromName)
      ? extFromName === 'jpeg'
        ? 'jpg'
        : extFromName
      : '');

  if (!ext) {
    throw new Error('PNG, JPG, WEBP, GIF 형식의 이미지만 업로드할 수 있습니다.');
  }
  if (file.size > 25 * 1024 * 1024) {
    throw new Error('25MB 이하의 이미지 파일만 처리할 수 있습니다.');
  }

  const isDetailPoster = Boolean(
    filename &&
      (filename.includes('detail-v8-') ||
        filename.includes('detail-v7-') ||
        filename.includes('detail-0')),
  );
  const shouldCompress = !options?.skipCompress && !isDetailPoster && ext !== 'gif';

  let uploadBlob: File | Blob = file;
  let originalBytes = file.size;
  let compressedBytes = file.size;
  let optimizedTag = false;

  if (shouldCompress) {
    const compressed = await compressImageToWebp(file, {
      maxDimension: options?.maxDimension ?? 600,
      quality: options?.quality ?? 0.82,
    });
    uploadBlob = compressed.blob;
    originalBytes = compressed.originalBytes;
    compressedBytes = compressed.compressedBytes;
    if (compressed.isWebp) {
      ext = 'webp';
      optimizedTag = true;
    }
  }

  if (uploadBlob.size > MAX_BYTES) {
    throw new Error('5MB 이하의 이미지만 Firebase Storage에 업로드할 수 있습니다.');
  }

  const safeProductId = sanitizeSegment(productId || 'general', 'general');
  const rawBase = (filename || 'image').replace(/\.[^.]+$/, '').replace(/-opt$/i, '');
  const safeBase = sanitizeSegment(rawBase, 'img').slice(0, 24);
  const baseWithTag = optimizedTag ? `${safeBase}-opt` : safeBase;
  const unique = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const path = `products/${safeProductId}/${baseWithTag}-${unique}.${ext}`;
  const contentType =
    (uploadBlob.type || '').toLowerCase() || `image/${ext === 'jpg' ? 'jpeg' : ext}`;

  try {
    const storageRef = ref(storage, path);
    await uploadBytes(storageRef, uploadBlob, {
      contentType,
      cacheControl: 'public, max-age=31536000',
    });
    const url = await getDownloadURL(storageRef);
    return { url, path, originalBytes, compressedBytes };
  } catch (err) {
    throw formatStorageError(err);
  }
}

export function extractStoragePathFromUrl(url?: string): string {
  if (!url || !isFirebaseStorageUrl(url)) return '';
  try {
    const parsed = new URL(url);
    const match = parsed.pathname.match(/\/o\/(.+)$/);
    if (match?.[1]) {
      return decodeURIComponent(match[1]);
    }
  } catch {
    // Ignore malformed URLs
  }
  return '';
}

export async function deleteStorageImage(pathOrUrl?: string): Promise<void> {
  if (!pathOrUrl) return;
  const storagePath = pathOrUrl.startsWith('http')
    ? extractStoragePathFromUrl(pathOrUrl)
    : pathOrUrl;
  if (!storagePath) return;
  try {
    await deleteObject(ref(storage, storagePath));
  } catch {
    // Ignore missing object errors
  }
}

export async function migrateImageUrlToStorage(
  productId: string,
  sourceUrl: string,
  options?: { forceRecompress?: boolean; maxDimension?: number; quality?: number },
): Promise<{ url: string; path: string; originalBytes: number; compressedBytes: number }> {
  if (!sourceUrl) {
    throw new Error('원본 이미지 URL이 없습니다.');
  }
  if (!options?.forceRecompress && isFirebaseStorageUrl(sourceUrl)) {
    return { url: sourceUrl, path: '', originalBytes: 0, compressedBytes: 0 };
  }

  const fetchUrl = sourceUrl.startsWith('/')
    ? sourceUrl
    : `/api/image-proxy?url=${encodeURIComponent(sourceUrl)}`;

  const res = await fetch(fetchUrl);
  if (!res.ok) {
    throw new Error(`이미지 다운로드 실패 (HTTP ${res.status})`);
  }
  const blob = await res.blob();
  const contentType = res.headers.get('content-type') || blob.type || 'image/png';
  const ext = ALLOWED_TYPES[contentType.split(';')[0].trim().toLowerCase()] || 'png';
  const typedBlob = blob.type ? blob : new Blob([blob], { type: contentType });
  return uploadProductImage(productId, typedBlob, `main.${ext}`, {
    maxDimension: options?.maxDimension ?? 600,
    quality: options?.quality ?? 0.82,
  });
}
