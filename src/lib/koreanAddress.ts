/**
 * 대한민국 정식 주소(우편번호·도로명/지번) 및 주문자 필수정보 검증 유틸리티.
 * 클라이언트(결제창·배송지 변경)와 서버(/api/address/verify, /api/orders/prepare)에서 공용으로 사용합니다.
 */

export interface OfficialAddressProof {
  source: 'daum_postcode' | 'verified_saved';
  zonecode: string;
  roadAddress: string;
  jibunAddress?: string;
  bcode?: string; // 10자리 법정동코드
  buildingCode?: string; // 25자리 건물관리번호
  buildingName?: string;
}

export interface AddressStructureCheck {
  ok: boolean;
  reason?: string;
  normalizedZip: string;
  normalizedAddress1: string;
  regionName?: string;
}

export interface AddressVerifyResponse {
  ok: boolean;
  verified: boolean;
  normalizedZip: string;
  normalizedAddress1: string;
  regionName?: string;
  verifiedToken?: string;
  reason?: string;
}

/** 우정사업본부 5자리 새우편번호 앞 2자리 ↔ 17개 시/도 매핑 */
const ZIP_PREFIX_TO_REGION: Record<string, { label: string; aliases: string[] }> = {
  '01': { label: '서울특별시', aliases: ['서울특별시', '서울시', '서울'] },
  '02': { label: '서울특별시', aliases: ['서울특별시', '서울시', '서울'] },
  '03': { label: '서울특별시', aliases: ['서울특별시', '서울시', '서울'] },
  '04': { label: '서울특별시', aliases: ['서울특별시', '서울시', '서울'] },
  '05': { label: '서울특별시', aliases: ['서울특별시', '서울시', '서울'] },
  '06': { label: '서울특별시', aliases: ['서울특별시', '서울시', '서울'] },
  '07': { label: '서울특별시', aliases: ['서울특별시', '서울시', '서울'] },
  '08': { label: '서울특별시', aliases: ['서울특별시', '서울시', '서울'] },
  '10': { label: '경기도', aliases: ['경기도', '경기'] },
  '11': { label: '경기도', aliases: ['경기도', '경기'] },
  '12': { label: '경기도', aliases: ['경기도', '경기'] },
  '13': { label: '경기도', aliases: ['경기도', '경기'] },
  '14': { label: '경기도', aliases: ['경기도', '경기'] },
  '15': { label: '경기도', aliases: ['경기도', '경기'] },
  '16': { label: '경기도', aliases: ['경기도', '경기'] },
  '17': { label: '경기도', aliases: ['경기도', '경기'] },
  '18': { label: '경기도', aliases: ['경기도', '경기'] },
  '21': { label: '인천광역시', aliases: ['인천광역시', '인천시', '인천'] },
  '22': { label: '인천광역시', aliases: ['인천광역시', '인천시', '인천'] },
  '23': { label: '인천광역시', aliases: ['인천광역시', '인천시', '인천'] },
  '24': { label: '강원특별자치도', aliases: ['강원특별자치도', '강원도', '강원'] },
  '25': { label: '강원특별자치도', aliases: ['강원특별자치도', '강원도', '강원'] },
  '26': { label: '강원특별자치도', aliases: ['강원특별자치도', '강원도', '강원'] },
  '27': { label: '충청북도', aliases: ['충청북도', '충북'] },
  '28': { label: '충청북도', aliases: ['충청북도', '충북'] },
  '29': { label: '충청북도', aliases: ['충청북도', '충북'] },
  '30': { label: '세종특별자치시', aliases: ['세종특별자치시', '세종시', '세종'] },
  '31': { label: '충청남도', aliases: ['충청남도', '충남'] },
  '32': { label: '충청남도', aliases: ['충청남도', '충남'] },
  '33': { label: '충청남도', aliases: ['충청남도', '충남'] },
  '34': { label: '대전광역시', aliases: ['대전광역시', '대전시', '대전'] },
  '35': { label: '대전광역시', aliases: ['대전광역시', '대전시', '대전'] },
  '36': { label: '경상북도', aliases: ['경상북도', '경북'] },
  '37': { label: '경상북도', aliases: ['경상북도', '경북'] },
  '38': { label: '경상북도', aliases: ['경상북도', '경북'] },
  '39': { label: '경상북도', aliases: ['경상북도', '경북'] },
  '40': { label: '경상북도', aliases: ['경상북도', '경북'] },
  '41': { label: '대구광역시', aliases: ['대구광역시', '대구시', '대구'] },
  '42': { label: '대구광역시', aliases: ['대구광역시', '대구시', '대구'] },
  '43': { label: '대구광역시', aliases: ['대구광역시', '대구시', '대구'] },
  '44': { label: '울산광역시', aliases: ['울산광역시', '울산시', '울산'] },
  '45': { label: '울산광역시', aliases: ['울산광역시', '울산시', '울산'] },
  '46': { label: '부산광역시', aliases: ['부산광역시', '부산시', '부산'] },
  '47': { label: '부산광역시', aliases: ['부산광역시', '부산시', '부산'] },
  '48': { label: '부산광역시', aliases: ['부산광역시', '부산시', '부산'] },
  '49': { label: '부산광역시', aliases: ['부산광역시', '부산시', '부산'] },
  '50': { label: '경상남도', aliases: ['경상남도', '경남'] },
  '51': { label: '경상남도', aliases: ['경상남도', '경남'] },
  '52': { label: '경상남도', aliases: ['경상남도', '경남'] },
  '53': { label: '경상남도', aliases: ['경상남도', '경남'] },
  '54': { label: '전북특별자치도', aliases: ['전북특별자치도', '전라북도', '전북'] },
  '55': { label: '전북특별자치도', aliases: ['전북특별자치도', '전라북도', '전북'] },
  '56': { label: '전북특별자치도', aliases: ['전북특별자치도', '전라북도', '전북'] },
  '57': { label: '전라남도', aliases: ['전라남도', '전남'] },
  '58': { label: '전라남도', aliases: ['전라남도', '전남'] },
  '59': { label: '전라남도', aliases: ['전라남도', '전남'] },
  '60': { label: '전라남도', aliases: ['전라남도', '전남'] },
  '61': { label: '광주광역시', aliases: ['광주광역시', '광주시', '광주'] },
  '62': { label: '광주광역시', aliases: ['광주광역시', '광주시', '광주'] },
  '63': { label: '제주특별자치도', aliases: ['제주특별자치도', '제주도', '제주'] },
};

const FAKE_ADDRESS_RE =
  /(테스트|아무곳|아무로|가짜|임시주소|모름|없음|ㅁㄴㅇ|asdf|qwer|test|fake|12345|00000)/i;

// 도로명주소 패턴: 예) 테헤란로 152, 강남대로 396, 논현로85길 12, 세종대로 209, 중앙로 12-3
const ROAD_ADDRESS_RE =
  /[가-힣0-9]+(대로|로|길)\s*(지하\s*)?[0-9]{1,5}(-[0-9]{1,4})?(\s|$|,|\()/;

// 지번주소 패턴: 예) 역삼동 737, 서초동 1318-2, 화도읍 마석우리 123-4, 충무로1가 24-1
const JIBUN_ADDRESS_RE =
  /[가-힣0-9]+(동|읍|면|리|가)\s+(산\s*)?[0-9]{1,5}(-[0-9]{1,4})?(\s|$|,|\()/;

export function normalizePhoneDigits(phone: string): string {
  return String(phone || '').replace(/\D/g, '');
}

export function formatKoreanPhone(raw: string): string {
  const digits = normalizePhoneDigits(raw).slice(0, 12);
  if (!digits) return '';
  if (digits.startsWith('02')) {
    if (digits.length <= 2) return digits;
    if (digits.length <= 5) return `${digits.slice(0, 2)}-${digits.slice(2)}`;
    if (digits.length <= 9) return `${digits.slice(0, 2)}-${digits.slice(2, 5)}-${digits.slice(5)}`;
    return `${digits.slice(0, 2)}-${digits.slice(2, 6)}-${digits.slice(6, 10)}`;
  }
  if (digits.startsWith('050') && digits.length === 12) {
    return `${digits.slice(0, 4)}-${digits.slice(4, 8)}-${digits.slice(8, 12)}`;
  }
  if (digits.length <= 3) return digits;
  if (digits.length <= 7) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  if (digits.length === 10) return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7, 11)}`;
}

export function isValidKoreanPhone(raw: string): boolean {
  const d = normalizePhoneDigits(raw);
  if (/^010\d{8}$/.test(d)) return true;
  if (/^01[16789]\d{7,8}$/.test(d)) return true;
  if (/^02\d{7,8}$/.test(d)) return true;
  if (/^0(3[1-3]|4[1-4]|5[1-5]|6[1-4])\d{7,8}$/.test(d)) return true;
  if (/^070\d{8}$/.test(d)) return true;
  if (/^050\d{8,9}$/.test(d)) return true;
  return false;
}

export function isValidKoreanCustomerName(raw: string): boolean {
  const trimmed = String(raw || '').trim();
  if (trimmed.length < 2 || trimmed.length > 40) return false;
  if (!/^[가-힣a-zA-Z\s·.\-]+$/.test(trimmed)) return false;
  const letterCount = (trimmed.match(/[가-힣a-zA-Z]/g) || []).length;
  return letterCount >= 2;
}

export function validateKoreanAddressStructure(
  zipRaw: string,
  address1Raw: string,
): AddressStructureCheck {
  const normalizedZip = String(zipRaw || '').replace(/\D/g, '').trim();
  const normalizedAddress1 = String(address1Raw || '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!/^\d{5}$/.test(normalizedZip)) {
    return {
      ok: false,
      reason: '정식 5자리 우편번호가 필요합니다. "정식 주소 검색"으로 주소를 선택해 주세요.',
      normalizedZip,
      normalizedAddress1,
    };
  }

  const zipNum = Number(normalizedZip);
  const prefix = normalizedZip.slice(0, 2);
  const region = ZIP_PREFIX_TO_REGION[prefix];
  if (!region || zipNum < 1000 || zipNum > 63644) {
    return {
      ok: false,
      reason: '존재하지 않는 대한민국 우편번호입니다. 정식 주소 검색을 이용해 주세요.',
      normalizedZip,
      normalizedAddress1,
    };
  }

  if (normalizedAddress1.length < 8) {
    return {
      ok: false,
      reason: '기본 주소가 너무 짧습니다. 정식 도로명 또는 지번 주소를 선택해 주세요.',
      normalizedZip,
      normalizedAddress1,
    };
  }

  if (FAKE_ADDRESS_RE.test(normalizedAddress1)) {
    return {
      ok: false,
      reason: '임시·테스트 문구가 포함된 주소는 사용할 수 없습니다. 실제 정식 주소를 선택해 주세요.',
      normalizedZip,
      normalizedAddress1,
    };
  }

  const startsWithRegion = region.aliases.some(
    (alias) =>
      normalizedAddress1 === alias ||
      normalizedAddress1.startsWith(`${alias} `),
  );
  if (!startsWithRegion) {
    return {
      ok: false,
      reason: `우편번호(${normalizedZip}, ${region.label})와 기본 주소의 시/도가 일치하지 않습니다.`,
      normalizedZip,
      normalizedAddress1,
      regionName: region.label,
    };
  }

  const tokens = normalizedAddress1.split(' ').filter(Boolean);
  if (tokens.length < 3) {
    return {
      ok: false,
      reason: '시/도, 시/군/구 및 도로명(또는 동/읍/면)과 번지가 모두 포함된 정식 주소가 필요합니다.',
      normalizedZip,
      normalizedAddress1,
      regionName: region.label,
    };
  }

  const hasOfficialRoadOrJibun =
    ROAD_ADDRESS_RE.test(normalizedAddress1) || JIBUN_ADDRESS_RE.test(normalizedAddress1);
  if (!hasOfficialRoadOrJibun) {
    return {
      ok: false,
      reason: '정식 도로명주소(예: 테헤란로 152) 또는 지번주소 형식이 아닙니다. 정식 주소 검색을 이용해 주세요.',
      normalizedZip,
      normalizedAddress1,
      regionName: region.label,
    };
  }

  return {
    ok: true,
    normalizedZip,
    normalizedAddress1,
    regionName: region.label,
  };
}

/** 서버(/api/address/verify)에 대한민국 정식 주소 실존 검증을 요청합니다. */
export async function verifyOfficialKoreanAddress(params: {
  zip: string;
  address1: string;
  proof?: OfficialAddressProof | null;
}): Promise<AddressVerifyResponse> {
  const localCheck = validateKoreanAddressStructure(params.zip, params.address1);
  if (!localCheck.ok) {
    return {
      ok: false,
      verified: false,
      normalizedZip: localCheck.normalizedZip,
      normalizedAddress1: localCheck.normalizedAddress1,
      reason: localCheck.reason,
    };
  }

  try {
    const res = await fetch('/api/address/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        zip: localCheck.normalizedZip,
        address1: localCheck.normalizedAddress1,
        proof: params.proof ?? undefined,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as Partial<AddressVerifyResponse> & {
      error?: string;
    };
    if (!res.ok || !data.verified) {
      return {
        ok: false,
        verified: false,
        normalizedZip: localCheck.normalizedZip,
        normalizedAddress1: localCheck.normalizedAddress1,
        reason:
          data.reason ||
          data.error ||
          '정식 주소 확인에 실패했습니다. "정식 주소 검색"으로 다시 선택해 주세요.',
      };
    }
    return {
      ok: true,
      verified: true,
      normalizedZip: data.normalizedZip || localCheck.normalizedZip,
      normalizedAddress1: data.normalizedAddress1 || localCheck.normalizedAddress1,
      regionName: data.regionName || localCheck.regionName,
      verifiedToken: data.verifiedToken,
    };
  } catch {
    return {
      ok: false,
      verified: false,
      normalizedZip: localCheck.normalizedZip,
      normalizedAddress1: localCheck.normalizedAddress1,
      reason: '주소 검증 서버와 통신하지 못했습니다. 잠시 후 다시 시도해 주세요.',
    };
  }
}

export interface RecentGuestOrderRef {
  orderId: string;
  name: string;
  phone: string;
  orderName: string;
  createdAt: string;
}

const RECENT_GUEST_ORDERS_KEY = 'synergy.guest.orders.v1';

export function saveRecentGuestOrder(entry: RecentGuestOrderRef): void {
  if (typeof window === 'undefined') return;
  try {
    const prev = loadRecentGuestOrders().filter((item) => item.orderId !== entry.orderId);
    const next = [entry, ...prev].slice(0, 6);
    window.localStorage.setItem(RECENT_GUEST_ORDERS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}

export function loadRecentGuestOrders(): RecentGuestOrderRef[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_GUEST_ORDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (x) =>
          x &&
          typeof x.orderId === 'string' &&
          typeof x.phone === 'string' &&
          typeof x.name === 'string',
      )
      .slice(0, 6);
  } catch {
    return [];
  }
}
