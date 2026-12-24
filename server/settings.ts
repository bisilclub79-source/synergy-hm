import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { Courier, ShopConfig, StoreFaq } from '../src/types';

/**
 * 관리자 설정 저장소 (data/settings.json — 항상 로컬 보관)
 * Firebase 자격증명 등 부트스트랩 정보가 포함되므로 Firestore가 아닌 로컬 파일에 둡니다.
 */

export interface Settings {
  shop: ShopConfig['shop'];
  shipping: ShopConfig['shipping'] & {
    defaultCourier: string;
    couriers: Courier[];
    exchangeInfo: string;
    sweetTrackerApiKey?: string;
  };
  assistant: ShopConfig['assistant'];
  portone: {
    storeId: string;
    channelKey: string;
    tossChannelKey: string;
    paycoChannelKey: string;
    identityChannelKey: string;
    apiSecret: string;
    webhookSecret: string;
  };
  socialAuth: {
    kakaoClientId: string;
    kakaoClientSecret: string;
    naverClientId: string;
    naverClientSecret: string;
    authHmacSecret: string;
  };
  firebase: {
    storage: 'local' | 'firestore';
    authMode: 'serviceAccount' | 'webSdk';
    projectId: string;
    apiKey: string;
    appId: string;
    authDomain: string;
    storageBucket: string;
    clientEmail: string;
    privateKey: string;
    databaseId: string;
  };
  ai: { geminiApiKey: string };
  admin: { passwordHash: string; salt: string };
}

const DATA_DIR = path.join(process.cwd(), 'data');
const FILE = path.join(DATA_DIR, 'settings.json');

function readFirebaseAppletConfig() {
  try {
    return JSON.parse(fs.readFileSync(path.join(process.cwd(), 'firebase-applet-config.json'), 'utf8'));
  } catch {
    return {};
  }
}
const APPLET = readFirebaseAppletConfig();

export const DEFAULT_COURIERS: Courier[] = [
  { code: 'cj', name: 'CJ대한통운', trackingUrl: 'https://trace.cjlogistics.com/next/tracking.html?wblNo={no}', enabled: true },
  { code: 'lotte', name: '롯데택배', trackingUrl: 'https://www.lotteglogis.com/home/reservation/tracking/linkView?InvNo={no}', enabled: true },
  { code: 'hanjin', name: '한진택배', trackingUrl: 'https://www.hanjin.com/kor/CMS/DeliveryMgr/WaybillResult.do?mCode=MN038&schLang=KR&wblnumText2={no}', enabled: true },
  { code: 'epost', name: '우체국택배', trackingUrl: 'https://service.epost.go.kr/trace.RetrieveDomRigiTraceList.comm?sid1={no}', enabled: true },
  { code: 'logen', name: '로젠택배', trackingUrl: 'https://www.ilogen.com/web/personal/trace/{no}', enabled: true },
  { code: 'kdexp', name: '경동택배', trackingUrl: 'https://kdexp.com/service/delivery/etc/delivery.do?barcode={no}', enabled: false },
];

const DEFAULT_FAQS: StoreFaq[] = [
  { id: 'faq-ship-fee', q: '배송비는 얼마인가요?', a: '기본 배송비는 {fee}이며, {threshold} 이상 구매 시 무료배송입니다. 제주 지역은 {jeju}이 추가됩니다.', keywords: ['배송비', '택배비', '무료배송', 'shipping', '운임'] },
  { id: 'faq-ship-time', q: '배송은 얼마나 걸리나요?', a: '결제 완료 후 영업일 기준 1~3일 이내 출고되며, 출고 후 보통 1~2일 내 받아보실 수 있습니다. (도서산간 지역은 추가 소요)', keywords: ['배송기간', '언제', '도착', '며칠', '출고', '배송'] },
  { id: 'faq-tracking', q: '주문/배송 조회는 어떻게 하나요?', a: '화면 상단의 "주문조회" 버튼에서 주문번호와 휴대폰 번호를 입력하면 주문 상태와 송장번호를 확인하실 수 있습니다.', keywords: ['주문조회', '배송조회', '송장', '운송장', '조회', 'tracking'] },
  { id: 'faq-return', q: '교환·반품은 어떻게 하나요?', a: '상품 수령 후 7일 이내 고객센터로 접수해 주세요. 단순 변심의 경우 왕복 배송비 {returnFee}이 부과되며, 개봉·섭취한 식품은 교환·반품이 제한될 수 있습니다.', keywords: ['교환', '반품', '환불', '취소', '청약철회'] },
  { id: 'faq-payment', q: '어떤 결제수단을 쓸 수 있나요?', a: '신용·체크카드, 간편결제, 실시간 계좌이체, 가상계좌를 이용하실 수 있습니다.', keywords: ['결제', '카드', '계좌이체', '무통장', '가상계좌', '간편결제'] },
  { id: 'faq-cs', q: '고객센터 연락처가 궁금해요', a: '고객센터 {csPhone} ({csHours}) / 이메일 {csEmail} 로 문의해 주세요.', keywords: ['고객센터', '전화', '연락처', '문의', '상담원'] },
];

export const DEFAULT_SETTINGS: Settings = {
  shop: {
    name: 'Synergy WorldWide 공식 제품몰',
    companyName: '하라생활건강',
    ceo: '이건엽',
    businessNo: '359-79-00460',
    mailOrderNo: '',
    healthFoodNo: '',
    address: '(08242) 서울 구로구 고척로33길 116, 102호',
    csPhone: '0507-1364-8960',
    csEmail: 'cellclinic1@naver.com',
    csHours: '평일 10:00~17:00 (점심 12:00~13:00)',
    privacyOfficer: '이건엽',
  },
  shipping: {
    fee: 3000,
    freeThreshold: 50000,
    jejuExtraFee: 3000,
    returnFee: 6000,
    defaultCourier: 'cj',
    couriers: DEFAULT_COURIERS,
    exchangeInfo: '상품 수령 후 7일 이내 교환·반품 접수 가능',
    sweetTrackerApiKey: '',
  },
  assistant: {
    greeting: '안녕하세요! 궁금한 제품이나 고민을 입력해 보세요. 예) "피곤할 때 좋은 제품", "프로알지 먹는 방법", "배송비 얼마예요?"',
    suggestions: ['피곤할 때 좋은 제품', '프로알지 먹는 방법', '눈 건강 제품 추천', '장 건강에 좋은 제품', '배송비는 얼마인가요?'],
    faqs: DEFAULT_FAQS,
  },
  portone: {
    storeId: '',
    channelKey: '',
    tossChannelKey: '',
    paycoChannelKey: '',
    identityChannelKey: '',
    apiSecret: '',
    webhookSecret: '',
  },
  socialAuth: {
    kakaoClientId: '',
    kakaoClientSecret: '',
    naverClientId: '',
    naverClientSecret: '',
    authHmacSecret: '',
  },
  firebase: {
    storage: 'local',
    authMode: 'serviceAccount',
    projectId: APPLET.projectId || '',
    apiKey: APPLET.apiKey || '',
    appId: APPLET.appId || '',
    authDomain: APPLET.authDomain || '',
    storageBucket: APPLET.storageBucket || '',
    clientEmail: '',
    privateKey: '',
    databaseId: APPLET.firestoreDatabaseId || '(default)',
  },
  ai: { geminiApiKey: '' },
  admin: { passwordHash: '', salt: '' },
};

let cache: Settings | null = null;

const deepMerge = <T>(base: T, over: any): T => {
  if (Array.isArray(base) || typeof base !== 'object' || base === null) return (over ?? base) as T;
  const out: any = { ...base };
  for (const k of Object.keys(over ?? {})) {
    out[k] = k in (base as any) ? deepMerge((base as any)[k], over[k]) : over[k];
  }
  return out;
};

export function getSettings(): Settings {
  if (cache) return cache;
  let saved: any = {};
  try { saved = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { /* first run */ }
  cache = deepMerge(DEFAULT_SETTINGS, saved);
  return cache!;
}

export function saveSettings(next: Settings) {
  cache = next;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(next, null, 2), 'utf8');
}

/** 결제·본인인증 키: Secrets/환경변수 우선, 없으면 관리자 로컬 설정 */
export function getPortOne() {
  const p = getSettings().portone;
  const storeId = (process.env['PORTONE_STORE_ID'] || p.storeId || '').trim();
  const channelKey = (process.env['PORTONE_CHANNEL_KEY'] || p.channelKey || '').trim();
  const tossChannelKey = (process.env['PORTONE_TOSS_CHANNEL_KEY'] || p.tossChannelKey || '').trim();
  const paycoChannelKey = (process.env['PORTONE_PAYCO_CHANNEL_KEY'] || p.paycoChannelKey || '').trim();
  const identityChannelKey = (process.env['PORTONE_IDENTITY_CHANNEL_KEY'] || p.identityChannelKey || '').trim();
  const apiSecret = (process.env['PORTONE_API_SECRET'] || p.apiSecret || '').trim();
  const webhookSecret = (process.env['PORTONE_WEBHOOK_SECRET'] || p.webhookSecret || '').trim();
  const clientLive = !!(storeId && channelKey);
  const identityLive = !!(storeId && identityChannelKey && apiSecret);
  return {
    storeId,
    channelKey,
    tossChannelKey,
    paycoChannelKey,
    identityChannelKey,
    apiSecret,
    webhookSecret,
    clientLive,
    identityLive,
    live: !!(storeId && channelKey && apiSecret),
  };
}

/** 카카오·네이버 직접 OAuth 설정 (Secrets 우선, 없으면 관리자 설정) */
export function getSocialAuth() {
  const sa = getSettings().socialAuth;
  const kakaoClientId = (process.env['KAKAO_CLIENT_ID'] || sa.kakaoClientId || '').trim();
  const kakaoClientSecret = (process.env['KAKAO_CLIENT_SECRET'] || sa.kakaoClientSecret || '').trim();
  const naverClientId = (process.env['NAVER_CLIENT_ID'] || sa.naverClientId || '').trim();
  const naverClientSecret = (process.env['NAVER_CLIENT_SECRET'] || sa.naverClientSecret || '').trim();
  return {
    kakaoClientId,
    kakaoClientSecret,
    naverClientId,
    naverClientSecret,
    kakaoEnabled: !!kakaoClientId,
    naverEnabled: !!(naverClientId && naverClientSecret),
  };
}

/** 간편인증 서버 전용 서명 키 (외부 노출 금지) */
let volatileHmacFallback: string | null = null;
export function getAuthHmacKey(): string {
  const envKey = (process.env['PORTONE_API_SECRET'] || '').trim();
  if (envKey) return envKey;
  const s = getSettings();
  if (s.portone.apiSecret) return s.portone.apiSecret;
  if (s.socialAuth.authHmacSecret) return s.socialAuth.authHmacSecret;
  const generated = crypto.randomBytes(32).toString('hex');
  try {
    saveSettings({
      ...s,
      socialAuth: { ...s.socialAuth, authHmacSecret: generated },
    });
    return generated;
  } catch {
    if (!volatileHmacFallback) volatileHmacFallback = generated;
    return volatileHmacFallback;
  }
}

export const getGeminiKey = () => getSettings().ai.geminiApiKey || process.env.GEMINI_API_KEY || '';

export function getSweetTrackerKey(): { apiKey: string; fromEnv: boolean } {
  const envKey = (process.env['SWEETTRACKER_API_KEY'] || '').trim();
  if (envKey) return { apiKey: envKey, fromEnv: true };
  const savedKey = (getSettings().shipping.sweetTrackerApiKey || '').trim();
  return { apiKey: savedKey, fromEnv: false };
}

/** 배송비 계산 (서버 기준) — 제주(우편번호 63000~63644) 추가 배송비 */
export function calcShippingFee(subtotal: number, zip?: string) {
  const s = getSettings().shipping;
  if (subtotal <= 0) return 0;
  let fee = subtotal >= s.freeThreshold ? 0 : s.fee;
  const z = Number((zip || '').replace(/\D/g, ''));
  if (z >= 63000 && z <= 63644) fee += s.jejuExtraFee;
  return fee;
}

export function publicShopConfig(): ShopConfig {
  const s = getSettings();
  return {
    shop: s.shop,
    shipping: { fee: s.shipping.fee, freeThreshold: s.shipping.freeThreshold, jejuExtraFee: s.shipping.jejuExtraFee, returnFee: s.shipping.returnFee },
    assistant: s.assistant,
    paymentMode: getPortOne().live ? 'portone' : 'mock',
  };
}

// ── 관리자 인증 ──
const hashPw = (pw: string, salt: string) => crypto.scryptSync(pw, salt, 64).toString('hex');

export function hasAdminPassword() {
  return !!getSettings().admin.passwordHash || !!process.env.ADMIN_PASSWORD;
}

export function setAdminPassword(pw: string) {
  const s = getSettings();
  const salt = crypto.randomBytes(16).toString('hex');
  saveSettings({ ...s, admin: { salt, passwordHash: hashPw(pw, salt) } });
}

export function verifyAdminPassword(pw: string) {
  const { passwordHash, salt } = getSettings().admin;
  if (passwordHash) {
    const a = Buffer.from(hashPw(pw, salt), 'hex');
    const b = Buffer.from(passwordHash, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  const envPw = process.env.ADMIN_PASSWORD;
  return !!envPw && pw === envPw;
}

const MASK = '••••••••';
/** 관리자 화면 전달용 — 비밀값 마스킹 */
export function adminSettingsView() {
  const s = getSettings();
  const p = getPortOne();
  const sa = getSocialAuth();
  const mask = (v: string) => (v ? MASK : '');
  const st = getSweetTrackerKey();
  return {
    ...s,
    shipping: {
      ...s.shipping,
      sweetTrackerApiKey: mask(st.apiKey),
    },
    portone: {
      storeId: p.storeId,
      channelKey: p.channelKey,
      tossChannelKey: p.tossChannelKey,
      paycoChannelKey: p.paycoChannelKey,
      identityChannelKey: p.identityChannelKey,
      apiSecret: mask(p.apiSecret),
      webhookSecret: mask(p.webhookSecret),
    },
    socialAuth: {
      kakaoClientId: sa.kakaoClientId,
      kakaoClientSecret: mask(sa.kakaoClientSecret),
      naverClientId: sa.naverClientId,
      naverClientSecret: mask(sa.naverClientSecret),
    },
    firebase: { ...s.firebase, privateKey: mask(s.firebase.privateKey) },
    ai: { geminiApiKey: mask(s.ai.geminiApiKey) },
    admin: undefined,
    env: {
      portoneFromEnv: !!(
        process.env['PORTONE_API_SECRET'] ||
        process.env['PORTONE_STORE_ID'] ||
        process.env['PORTONE_CHANNEL_KEY'] ||
        process.env['PORTONE_IDENTITY_CHANNEL_KEY']
      ),
      portoneKeys: {
        storeId: !!process.env['PORTONE_STORE_ID'],
        channelKey: !!process.env['PORTONE_CHANNEL_KEY'],
        tossChannelKey: !!process.env['PORTONE_TOSS_CHANNEL_KEY'],
        paycoChannelKey: !!process.env['PORTONE_PAYCO_CHANNEL_KEY'],
        identityChannelKey: !!process.env['PORTONE_IDENTITY_CHANNEL_KEY'],
        apiSecret: !!process.env['PORTONE_API_SECRET'],
        webhookSecret: !!process.env['PORTONE_WEBHOOK_SECRET'],
      },
      geminiFromEnv: !s.ai.geminiApiKey && !!process.env['GEMINI_API_KEY'],
      sweetTrackerFromEnv: st.fromEnv,
      sweetTrackerConfigured: !!st.apiKey,
    },
    portoneLive: p.live,
  };
}

/** 관리자 저장 — 마스킹 값은 기존 비밀값 유지 */
export function applyAdminSettings(input: any) {
  const s = getSettings();
  const keep = (v: any, old: string) => (v === MASK || v === undefined ? old : String(v));
  const next: Settings = {
    ...s,
    shop: { ...s.shop, ...(input.shop ?? {}) },
    shipping: {
      ...s.shipping,
      ...(input.shipping ?? {}),
      fee: Number(input.shipping?.fee ?? s.shipping.fee) || 0,
      freeThreshold: Number(input.shipping?.freeThreshold ?? s.shipping.freeThreshold) || 0,
      jejuExtraFee: Number(input.shipping?.jejuExtraFee ?? s.shipping.jejuExtraFee) || 0,
      returnFee: Number(input.shipping?.returnFee ?? s.shipping.returnFee) || 0,
      couriers: Array.isArray(input.shipping?.couriers) ? input.shipping.couriers : s.shipping.couriers,
      sweetTrackerApiKey: keep(input.shipping?.sweetTrackerApiKey, s.shipping.sweetTrackerApiKey || '').trim(),
    },
    assistant: { ...s.assistant, ...(input.assistant ?? {}) },
    portone: {
      storeId: String(input.portone?.storeId ?? s.portone.storeId).trim(),
      channelKey: String(input.portone?.channelKey ?? s.portone.channelKey).trim(),
      tossChannelKey: String(input.portone?.tossChannelKey ?? s.portone.tossChannelKey).trim(),
      paycoChannelKey: String(input.portone?.paycoChannelKey ?? s.portone.paycoChannelKey).trim(),
      identityChannelKey: String(input.portone?.identityChannelKey ?? s.portone.identityChannelKey).trim(),
      apiSecret: keep(input.portone?.apiSecret, s.portone.apiSecret).trim(),
      webhookSecret: keep(input.portone?.webhookSecret, s.portone.webhookSecret).trim(),
    },
    socialAuth: {
      kakaoClientId: String(input.socialAuth?.kakaoClientId ?? s.socialAuth.kakaoClientId).trim(),
      kakaoClientSecret: keep(input.socialAuth?.kakaoClientSecret, s.socialAuth.kakaoClientSecret).trim(),
      naverClientId: String(input.socialAuth?.naverClientId ?? s.socialAuth.naverClientId).trim(),
      naverClientSecret: keep(input.socialAuth?.naverClientSecret, s.socialAuth.naverClientSecret).trim(),
      authHmacSecret: s.socialAuth.authHmacSecret,
    },
    firebase: {
      storage: input.firebase?.storage === 'firestore' ? 'firestore' : (input.firebase?.storage === 'local' ? 'local' : s.firebase.storage),
      authMode: input.firebase?.authMode === 'webSdk' ? 'webSdk' : (input.firebase?.authMode === 'serviceAccount' ? 'serviceAccount' : s.firebase.authMode),
      projectId: String(input.firebase?.projectId ?? s.firebase.projectId).trim(),
      apiKey: String(input.firebase?.apiKey ?? s.firebase.apiKey).trim(),
      appId: String(input.firebase?.appId ?? s.firebase.appId).trim(),
      authDomain: String(input.firebase?.authDomain ?? s.firebase.authDomain).trim(),
      storageBucket: String(input.firebase?.storageBucket ?? s.firebase.storageBucket).trim(),
      clientEmail: String(input.firebase?.clientEmail ?? s.firebase.clientEmail).trim(),
      privateKey: keep(input.firebase?.privateKey, s.firebase.privateKey),
      databaseId: String(input.firebase?.databaseId ?? s.firebase.databaseId).trim() || '(default)',
    },
    ai: { geminiApiKey: keep(input.ai?.geminiApiKey, s.ai.geminiApiKey).trim() },
  };
  saveSettings(next);
  return next;
}
