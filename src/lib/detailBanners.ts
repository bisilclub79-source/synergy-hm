import heroNutritionImg from '../assets/images/detail_hero_nutrition_1797494405732.jpg';
import heroLamaraImg from '../assets/images/detail_hero_lamara_1797494405844.jpg';
import heroFitnessImg from '../assets/images/detail_hero_fitness_1797494407008.jpg';
import heroMicrobiomeImg from '../assets/images/detail_hero_microbiome_1797494405175.jpg';
import trustQualityImg from '../assets/images/detail_trust_quality_1797494408895.jpg';
import lifestyleRoutineImg from '../assets/images/detail_lifestyle_routine_1797495796718.jpg';
import botanicalScienceImg from '../assets/images/detail_botanical_science_1797495796459.jpg';
import type { Category } from '../types';

export interface DetailVisualTheme {
  heroBackdrop: string;
  lifestyleBackdrop: string;
  scienceBackdrop: string;
  trustBackdrop: string;
  seriesLabel: string;
  subCopy: string;
  darkHeroBackdrop: boolean;
  accentHex: string;
  accentSoftHex: string;
  darkSurfaceHex: string;
  podiumYRatio: number; // Vertical position where product base rests on the studio podium (0..1)
}

export const TRUST_LAB_BACKDROP = trustQualityImg;
export const LIFESTYLE_ROUTINE_BACKDROP = lifestyleRoutineImg;
export const BOTANICAL_SCIENCE_BACKDROP = botanicalScienceImg;

export const DETAIL_POSTER_SLICE_COUNT = 7;
export const DETAIL_POSTER_V7_PREFIX = 'detail-v7-';
export const DETAIL_POSTER_V8_PREFIX = 'detail-v8-';

/**
 * Matches any auto-generated detail poster URL (legacy 4-slice `detail-0*`, `detail-v7-*`, or current enriched `detail-v8-*`).
 */
export function isAutoDetailPosterUrl(url?: string): boolean {
  if (!url) return false;
  return (
    url.includes(DETAIL_POSTER_V8_PREFIX) ||
    url.includes(DETAIL_POSTER_V7_PREFIX) ||
    url.includes('detail-0')
  );
}

/**
 * Counts how many valid detail images are stored for a product.
 * When `requiresV8` is true (product received web-researched enrichment), older pre-enrichment
 * `detail-v7-` posters are treated as stale so the product is queued for a fresh 7-image build.
 */
export function getDetailPosterCount(gallery?: string[], requiresV8 = false): number {
  if (!Array.isArray(gallery) || gallery.length === 0) return 0;
  const v8Count = gallery.filter((u) => u.includes(DETAIL_POSTER_V8_PREFIX)).length;
  const v7Count = gallery.filter((u) => u.includes(DETAIL_POSTER_V7_PREFIX)).length;
  const customCount = gallery.filter((u) => Boolean(u) && !isAutoDetailPosterUrl(u)).length;
  const validAutoCount = requiresV8 ? v8Count : Math.max(v8Count, v7Count);
  return validAutoCount + customCount;
}

/**
 * Checks whether a product gallery already contains at least 7 fresh detail images in Firebase Storage.
 */
export function hasSevenDetailPosters(gallery?: string[], requiresV8 = false): boolean {
  return getDetailPosterCount(gallery, requiresV8) >= DETAIL_POSTER_SLICE_COUNT;
}

const THEMES: Record<Category, DetailVisualTheme> = {
  'Core Nutrition': {
    heroBackdrop: heroNutritionImg,
    lifestyleBackdrop: lifestyleRoutineImg,
    scienceBackdrop: botanicalScienceImg,
    trustBackdrop: trustQualityImg,
    seriesLabel: 'SYNERGY CORE NUTRITION',
    subCopy: '균형 잡힌 기초 영양 설계로 채우는 매일의 활력 루틴',
    darkHeroBackdrop: false,
    accentHex: '#0091D5',
    accentSoftHex: '#EFF8FC',
    darkSurfaceHex: '#0F172A',
    podiumYRatio: 0.61,
  },
  "L'amara": {
    heroBackdrop: heroLamaraImg,
    lifestyleBackdrop: lifestyleRoutineImg,
    scienceBackdrop: botanicalScienceImg,
    trustBackdrop: trustQualityImg,
    seriesLabel: "L'AMARA BOTANICAL SKINCARE",
    subCopy: '발효 보태니컬과 해양 에너지가 완성하는 프리미엄 스킨케어',
    darkHeroBackdrop: false,
    accentHex: '#0E7490',
    accentSoftHex: '#F0F9FF',
    darkSurfaceHex: '#111827',
    podiumYRatio: 0.64,
  },
  'Skincare & Beauty': {
    heroBackdrop: heroLamaraImg,
    lifestyleBackdrop: lifestyleRoutineImg,
    scienceBackdrop: botanicalScienceImg,
    trustBackdrop: trustQualityImg,
    seriesLabel: 'SYNERGY SKINCARE & BEAUTY',
    subCopy: '식물 유래 에센셜 포뮬러로 케어하는 건강한 피부 밸런스',
    darkHeroBackdrop: false,
    accentHex: '#0E7490',
    accentSoftHex: '#F0F9FF',
    darkSurfaceHex: '#111827',
    podiumYRatio: 0.64,
  },
  Fitness: {
    heroBackdrop: heroFitnessImg,
    lifestyleBackdrop: lifestyleRoutineImg,
    scienceBackdrop: botanicalScienceImg,
    trustBackdrop: trustQualityImg,
    seriesLabel: 'SYNERGY PERFORMANCE & FITNESS',
    subCopy: '운동 전·후 퍼포먼스와 흔들림 없는 에너지를 위한 클린 뉴트리션',
    darkHeroBackdrop: true,
    accentHex: '#0284C7',
    accentSoftHex: '#F0F9FF',
    darkSurfaceHex: '#090D16',
    podiumYRatio: 0.74,
  },
  'Weight Management': {
    heroBackdrop: heroFitnessImg,
    lifestyleBackdrop: lifestyleRoutineImg,
    scienceBackdrop: botanicalScienceImg,
    trustBackdrop: trustQualityImg,
    seriesLabel: 'SYNERGY METABOLIC & BALANCE',
    subCopy: '건강한 대사 밸런스와 가벼운 일상을 설계하는 스마트 바디 루틴',
    darkHeroBackdrop: true,
    accentHex: '#0284C7',
    accentSoftHex: '#F0F9FF',
    darkSurfaceHex: '#090D16',
    podiumYRatio: 0.74,
  },
  Microbiome: {
    heroBackdrop: heroMicrobiomeImg,
    lifestyleBackdrop: lifestyleRoutineImg,
    scienceBackdrop: botanicalScienceImg,
    trustBackdrop: trustQualityImg,
    seriesLabel: 'SYNERGY MICROBIOME SCIENCE',
    subCopy: '장내 환경의 기초부터 정교하게 설계한 마이크로바이옴 솔루션',
    darkHeroBackdrop: false,
    accentHex: '#059669',
    accentSoftHex: '#ECFDF5',
    darkSurfaceHex: '#062C21',
    podiumYRatio: 0.56,
  },
  Package: {
    heroBackdrop: heroNutritionImg,
    lifestyleBackdrop: lifestyleRoutineImg,
    scienceBackdrop: botanicalScienceImg,
    trustBackdrop: trustQualityImg,
    seriesLabel: 'SYNERGY SYNERGISTIC PROGRAM',
    subCopy: '핵심 제품의 시너지를 한 번에 경험하는 공식 큐레이션 프로그램',
    darkHeroBackdrop: false,
    accentHex: '#0091D5',
    accentSoftHex: '#EFF8FC',
    darkSurfaceHex: '#0F172A',
    podiumYRatio: 0.61,
  },
  Accessories: {
    heroBackdrop: heroNutritionImg,
    lifestyleBackdrop: lifestyleRoutineImg,
    scienceBackdrop: botanicalScienceImg,
    trustBackdrop: trustQualityImg,
    seriesLabel: 'SYNERGY DAILY ESSENTIALS',
    subCopy: '언제 어디서나 간편한 섭취와 보관을 돕는 시너지 공식 라이프 기어',
    darkHeroBackdrop: false,
    accentHex: '#334155',
    accentSoftHex: '#F1F5F9',
    darkSurfaceHex: '#0F172A',
    podiumYRatio: 0.61,
  },
};

export function getDetailTheme(category: Category): DetailVisualTheme {
  return THEMES[category] ?? THEMES['Core Nutrition'];
}

export function toCorsSafeImageUrl(url: string): string {
  if (!url) return '';
  if (url.startsWith('/') || url.startsWith('data:') || url.startsWith('blob:')) {
    return url;
  }
  return `/api/image-proxy?url=${encodeURIComponent(url)}`;
}

const cutoutCache = new Map<string, string>();

/**
 * Removes solid white studio backgrounds connected to the outer corners of a product image
 * using edge-seeded flood fill, preserving all white text/labels inside the product silhouette.
 */
export async function loadCutoutProductCanvas(
  sourceUrl: string,
  maxDim = 900,
): Promise<{ canvas: HTMLCanvasElement; dataUrl: string }> {
  const safeUrl = toCorsSafeImageUrl(sourceUrl);
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('제품 이미지를 불러오지 못했습니다.'));
    el.src = safeUrl;
  });

  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const w = Math.max(1, Math.round((img.naturalWidth || 400) * scale));
  const h = Math.max(1, Math.round((img.naturalHeight || 400) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { canvas, dataUrl: safeUrl };

  ctx.drawImage(img, 0, 0, w, h);

  try {
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;

    const isNearWhite = (idx: number) => {
      const a = d[idx + 3];
      if (a < 16) return true;
      const r = d[idx];
      const g = d[idx + 1];
      const b = d[idx + 2];
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      return r >= 242 && g >= 242 && b >= 242 && max - min <= 14;
    };

    const cornerIndices = [0, (w - 1) * 4, (h - 1) * w * 4, (h * w - 1) * 4];
    const hasOpaqueWhiteCorner = cornerIndices.some((i) => d[i + 3] > 200 && isNearWhite(i));

    if (hasOpaqueWhiteCorner) {
      const visited = new Uint8Array(w * h);
      const queue = new Int32Array(w * h);
      let head = 0;
      let tail = 0;

      const enqueue = (x: number, y: number) => {
        if (x < 0 || x >= w || y < 0 || y >= h) return;
        const p = y * w + x;
        if (visited[p]) return;
        if (!isNearWhite(p * 4)) return;
        visited[p] = 1;
        queue[tail++] = p;
      };

      for (let x = 0; x < w; x++) {
        enqueue(x, 0);
        enqueue(x, h - 1);
      }
      for (let y = 0; y < h; y++) {
        enqueue(0, y);
        enqueue(w - 1, y);
      }

      while (head < tail) {
        const p = queue[head++];
        const x = p % w;
        const y = (p - x) / w;
        d[p * 4 + 3] = 0;
        enqueue(x + 1, y);
        enqueue(x - 1, y);
        enqueue(x, y + 1);
        enqueue(x, y - 1);
      }

      // Soften 1px halo along cutout boundary
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const p = y * w + x;
          if (visited[p]) continue;
          const idx = p * 4;
          if (
            (visited[p - 1] || visited[p + 1] || visited[p - w] || visited[p + w]) &&
            d[idx] >= 232 &&
            d[idx + 1] >= 232 &&
            d[idx + 2] >= 232
          ) {
            d[idx + 3] = Math.round(d[idx + 3] * 0.45);
          }
        }
      }

      ctx.putImageData(imgData, 0, 0);
    }

    const dataUrl = canvas.toDataURL('image/png');
    cutoutCache.set(sourceUrl, dataUrl);
    return { canvas, dataUrl };
  } catch {
    return { canvas, dataUrl: safeUrl };
  }
}

export async function getCutoutDataUrl(sourceUrl: string): Promise<string> {
  if (!sourceUrl) return '';
  const cached = cutoutCache.get(sourceUrl);
  if (cached) return cached;
  const { dataUrl } = await loadCutoutProductCanvas(sourceUrl);
  return dataUrl;
}

export interface TrimmedCutout {
  dataUrl: string;
  width: number;
  height: number;
  aspect: number;
}

const trimmedCutoutCache = new Map<string, TrimmedCutout>();

/**
 * Removes any solid white outer background AND tightly crops all transparent padding
 * around the product silhouette so the bottom row of pixels is the exact physical base of the product.
 */
export async function getTrimmedCutoutProduct(
  sourceUrl: string,
  maxDim = 640,
): Promise<TrimmedCutout> {
  if (!sourceUrl) {
    return { dataUrl: '', width: 1, height: 1, aspect: 1 };
  }
  const cached = trimmedCutoutCache.get(sourceUrl);
  if (cached) return cached;

  const { canvas, dataUrl } = await loadCutoutProductCanvas(sourceUrl, maxDim);
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx || w <= 1 || h <= 1) {
    const fallback = { dataUrl, width: Math.max(1, w), height: Math.max(1, h), aspect: 1 };
    return fallback;
  }

  try {
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;

    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const a = d[idx + 3];
        // Ignore transparent pixels and ultra-faint residual shadow haze
        if (a >= 45) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX < minX || maxY < minY) {
      const fallback = { dataUrl, width: w, height: h, aspect: w / h };
      trimmedCutoutCache.set(sourceUrl, fallback);
      return fallback;
    }

    const cropW = Math.max(1, maxX - minX + 1);
    const cropH = Math.max(1, maxY - minY + 1);
    const trimmedCanvas = document.createElement('canvas');
    trimmedCanvas.width = cropW;
    trimmedCanvas.height = cropH;
    const tCtx = trimmedCanvas.getContext('2d');
    if (!tCtx) {
      const fallback = { dataUrl, width: w, height: h, aspect: w / h };
      trimmedCutoutCache.set(sourceUrl, fallback);
      return fallback;
    }

    tCtx.drawImage(canvas, minX, minY, cropW, cropH, 0, 0, cropW, cropH);
    const webpUrl = trimmedCanvas.toDataURL('image/webp', 0.9);
    const finalDataUrl = webpUrl.startsWith('data:image/webp')
      ? webpUrl
      : trimmedCanvas.toDataURL('image/png');
    const result: TrimmedCutout = {
      dataUrl: finalDataUrl,
      width: cropW,
      height: cropH,
      aspect: cropW / cropH,
    };
    trimmedCutoutCache.set(sourceUrl, result);
    return result;
  } catch {
    return { dataUrl, width: w, height: h, aspect: w / Math.max(1, h) };
  }
}

