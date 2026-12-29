import crypto from 'crypto';
import type { Express, Request, Response } from 'express';
import {
  validateKoreanAddressStructure,
  type OfficialAddressProof,
} from '../src/lib/koreanAddress';

const RUNTIME_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

function getAddressSecret(): string {
  return (
    process.env.ADDRESS_VERIFY_SECRET ||
    process.env.PORTONE_API_SECRET ||
    process.env.ADMIN_PASSWORD ||
    RUNTIME_FALLBACK_SECRET
  );
}

function normalizeForCompare(text: string): string {
  return String(text || '')
    .replace(/\([^)]*\)/g, '') // 괄호 부가정보(동/건물명) 제거
    .replace(/\s+/g, ' ')
    .trim();
}

export function signAddressToken(zip: string, address1: string): string {
  const payload = `${zip.trim()}|${normalizeForCompare(address1)}`;
  return crypto
    .createHmac('sha256', getAddressSecret())
    .update(payload)
    .digest('hex');
}

export function verifyAddressToken(
  zip: string,
  address1: string,
  token: string | undefined,
): boolean {
  if (!token || typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) {
    return false;
  }
  const expected = signAddressToken(zip, address1);
  try {
    return crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(token, 'hex'));
  } catch {
    return false;
  }
}

function isValidDaumProof(
  zip: string,
  address1: string,
  proof: OfficialAddressProof | null | undefined,
): boolean {
  if (!proof || proof.source !== 'daum_postcode') return false;
  if (String(proof.zonecode || '').replace(/\D/g, '') !== zip) return false;
  const bcode = String(proof.bcode || '').trim();
  const buildingCode = String(proof.buildingCode || '').trim();
  if (!/^\d{10}$/.test(bcode)) return false;
  if (buildingCode && !/^\d{20,25}$/.test(buildingCode)) return false;

  const target = normalizeForCompare(address1);
  const road = normalizeForCompare(proof.roadAddress || '');
  const jibun = normalizeForCompare(proof.jibunAddress || '');
  return (
    (road.length > 0 && (target === road || target.startsWith(road))) ||
    (jibun.length > 0 && (target === jibun || target.startsWith(jibun)))
  );
}

const nominatimCache = new Map<string, { ok: boolean; expiresAt: number }>();

/**
 * 저장된 기존 주소 등 Daum Postcode 메타데이터가 없는 주소에 대해
 * OpenStreetMap Nominatim(한국)으로 실제 도로/행정구역 존재 여부를 확인합니다.
 */
async function verifyViaNominatim(
  zip: string,
  address1: string,
  regionLabel: string,
): Promise<{ ok: boolean; uncertain?: boolean }> {
  const cleanAddr = normalizeForCompare(address1);
  const cacheKey = `${zip}|${cleanAddr}`;
  const cached = nominatimCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { ok: cached.ok };
  }

  const tokens = cleanAddr.split(' ').filter(Boolean);
  const roadOrDongToken =
    tokens.find((t) => /[가-힣0-9]+(대로|로|길)$/.test(t)) ||
    tokens.find((t) => /[가-힣0-9]+(동|읍|면|리|가)$/.test(t)) ||
    '';

  const queries = [
    cleanAddr,
    // 건물번호 제외 도로명+시/구 검색 (신축 건물 대비)
    tokens.slice(0, Math.min(tokens.length, 3)).join(' '),
  ].filter((q, idx, arr) => q.length >= 6 && arr.indexOf(q) === idx);

  let networkFailed = false;
  const regionShort = regionLabel.replace(/(특별시|광역시|특별자치시|특별자치도|도)$/g, '');

  for (const q of queries) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4500);
      const url = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=kr&addressdetails=1&limit=3&q=${encodeURIComponent(q)}`;
      const res = await fetch(url, {
        headers: {
          'User-Agent': 'SynergyWorldWideKoreaStore/1.0 (address-verification)',
          'Accept-Language': 'ko-KR,ko;q=0.9',
        },
        signal: controller.signal,
      }).finally(() => clearTimeout(timeout));

      if (!res.ok) {
        networkFailed = true;
        continue;
      }
      const list = (await res.json()) as Array<{
        display_name?: string;
        address?: Record<string, string>;
      }>;
      if (!Array.isArray(list) || list.length === 0) continue;

      const matched = list.some((item) => {
        const hay = `${item.display_name || ''} ${Object.values(item.address || {}).join(' ')}`;
        const regionMatch = hay.includes(regionShort);
        const roadMatch = !roadOrDongToken || hay.includes(roadOrDongToken.replace(/\d+길$/, ''));
        return regionMatch && roadMatch;
      });
      if (matched) {
        nominatimCache.set(cacheKey, { ok: true, expiresAt: Date.now() + 1000 * 60 * 60 * 6 });
        return { ok: true };
      }
    } catch {
      networkFailed = true;
    }
  }

  if (networkFailed) {
    return { ok: false, uncertain: true };
  }

  nominatimCache.set(cacheKey, { ok: false, expiresAt: Date.now() + 1000 * 60 * 10 });
  return { ok: false };
}

export async function verifyKoreanAddressOnServer(params: {
  zip: string;
  address1: string;
  proof?: OfficialAddressProof | null;
  verifiedToken?: string;
}): Promise<{
  ok: boolean;
  verified: boolean;
  normalizedZip: string;
  normalizedAddress1: string;
  regionName?: string;
  verifiedToken?: string;
  reason?: string;
}> {
  const structure = validateKoreanAddressStructure(params.zip, params.address1);
  if (!structure.ok) {
    return {
      ok: false,
      verified: false,
      normalizedZip: structure.normalizedZip,
      normalizedAddress1: structure.normalizedAddress1,
      regionName: structure.regionName,
      reason: structure.reason,
    };
  }

  // 1) 이미 서버가 서명 발급한 검증 토큰이 유효한 경우 즉시 통과
  if (verifyAddressToken(structure.normalizedZip, structure.normalizedAddress1, params.verifiedToken)) {
    return {
      ok: true,
      verified: true,
      normalizedZip: structure.normalizedZip,
      normalizedAddress1: structure.normalizedAddress1,
      regionName: structure.regionName,
      verifiedToken: params.verifiedToken,
    };
  }

  // 2) 다음/카카오 우편번호 공식 검색 결과(법정동코드/건물관리번호 포함)인 경우 통과
  if (isValidDaumProof(structure.normalizedZip, structure.normalizedAddress1, params.proof)) {
    return {
      ok: true,
      verified: true,
      normalizedZip: structure.normalizedZip,
      normalizedAddress1: structure.normalizedAddress1,
      regionName: structure.regionName,
      verifiedToken: signAddressToken(structure.normalizedZip, structure.normalizedAddress1),
    };
  }

  // 3) 기존 저장 주소 등: 실제 한국 도로/행정구역 존재 여부 조회
  const live = await verifyViaNominatim(
    structure.normalizedZip,
    structure.normalizedAddress1,
    structure.regionName || '',
  );
  if (live.ok) {
    return {
      ok: true,
      verified: true,
      normalizedZip: structure.normalizedZip,
      normalizedAddress1: structure.normalizedAddress1,
      regionName: structure.regionName,
      verifiedToken: signAddressToken(structure.normalizedZip, structure.normalizedAddress1),
    };
  }

  return {
    ok: false,
    verified: false,
    normalizedZip: structure.normalizedZip,
    normalizedAddress1: structure.normalizedAddress1,
    regionName: structure.regionName,
    reason: live.uncertain
      ? '외부 주소 검증 서버 응답이 지연되고 있습니다. "정식 주소 검색" 버튼을 눌러 공식 주소를 선택해 주세요.'
      : '실제 대한민국 정식 주소로 확인되지 않습니다. "정식 주소 검색" 버튼으로 정확한 주소를 선택해 주세요.',
  };
}

export function registerAddressRoutes(app: Express) {
  app.post('/api/address/verify', async (req: Request, res: Response) => {
    try {
      const { zip, address1, proof, verifiedToken } = req.body ?? {};
      const result = await verifyKoreanAddressOnServer({
        zip: String(zip || ''),
        address1: String(address1 || ''),
        proof: proof ?? null,
        verifiedToken: typeof verifiedToken === 'string' ? verifiedToken : undefined,
      });
      if (!result.verified) {
        return res.status(400).json(result);
      }
      return res.json(result);
    } catch (e: any) {
      console.error('[address/verify]', e);
      return res.status(500).json({
        ok: false,
        verified: false,
        reason: e?.message || '주소 검증 중 오류가 발생했습니다.',
      });
    }
  });
}
