import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { getProducts, OFFICIAL_MEMBER_PRICES } from '../data';
import { getProductInfo, mergeWithMasterInfo } from '../catalog';
import { EN_NAMES } from '../productNames';
import {
  CATEGORIES,
  LEGAL_TYPES,
  type CatalogItem,
  type ConcernTag,
  type Courier,
  type CustomerPricingOverride,
  type ExposedMemberPriceType,
  type FullShopSettings,
  type MembershipStatus,
  type OrderRecord,
  type OrderStatus,
  type PortOnePublicConfig,
  type PricingDisplaySettings,
  type SeoSettings,
  type ShippingAddress,
  type StoreFaq,
  type UserProfile,
} from '../types';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  trackBatchShipments,
  trackSingleShipment,
  type TrackingLookupResult,
} from './trackingClient';
import {
  deleteStorageImage,
  isFirebaseStorageUrl,
  isOptimizedStorageImageUrl,
  migrateImageUrlToStorage,
} from './firebaseStorage';
import {
  clampDiscountRate,
  DEFAULT_PRICING_DISPLAY,
  normalizeMembershipTier,
  sanitizePricingOverride,
  sanitizeProductTierPricing,
  sanitizeTierRulesMap,
} from './pricing';
import { DEFAULT_SEO_SETTINGS, sanitizeSeoSettings } from './seo';

export const DEFAULT_COURIERS: Courier[] = [
  { code: 'cj', name: 'CJ대한통운', trackingUrl: 'https://trace.cjlogistics.com/next/tracking.html?wblNo={no}', enabled: true },
  { code: 'lotte', name: '롯데택배', trackingUrl: 'https://www.lotteglogis.com/home/reservation/tracking/linkView?InvNo={no}', enabled: true },
  { code: 'hanjin', name: '한진택배', trackingUrl: 'https://www.hanjin.com/kor/CMS/DeliveryMgr/WaybillResult.do?mCode=MN038&schLang=KR&wblnumText2={no}', enabled: true },
  { code: 'epost', name: '우체국택배', trackingUrl: 'https://service.epost.go.kr/trace.RetrieveDomRigiTraceList.comm?sid1={no}', enabled: true },
  { code: 'logen', name: '로젠택배', trackingUrl: 'https://www.ilogen.com/web/personal/trace/{no}', enabled: true },
  { code: 'kdexp', name: '경동택배', trackingUrl: 'https://kdexp.com/service/delivery/etc/delivery.do?barcode={no}', enabled: false },
];

export const DEFAULT_FAQS: StoreFaq[] = [
  { id: 'faq-ship-fee', q: '배송비는 얼마인가요?', a: '기본 배송비는 {fee}이며, {threshold} 이상 구매 시 무료배송입니다. 제주 지역은 {jeju}이 추가됩니다.', keywords: ['배송비', '택배비', '무료배송', 'shipping', '운임'] },
  { id: 'faq-ship-time', q: '배송은 얼마나 걸리나요?', a: '결제 완료 후 영업일 기준 1~3일 이내 출고되며, 출고 후 보통 1~2일 내 받아보실 수 있습니다. (도서산간 지역은 추가 소요)', keywords: ['배송기간', '언제', '도착', '며칠', '출고', '배송'] },
  { id: 'faq-tracking', q: '주문/배송 조회는 어떻게 하나요?', a: '로그인 후 상단의 "내 주문 / 주문조회"에서 주문 상태와 송장번호를 바로 확인하실 수 있습니다.', keywords: ['주문조회', '배송조회', '송장', '운송장', '조회', 'tracking'] },
  { id: 'faq-return', q: '교환·반품은 어떻게 하나요?', a: '상품 수령 후 7일 이내 고객센터로 접수해 주세요. 단순 변심의 경우 왕복 배송비 {returnFee}이 부과되며, 개봉·섭취한 식품은 교환·반품이 제한될 수 있습니다.', keywords: ['교환', '반품', '환불', '취소', '청약철회'] },
  { id: 'faq-payment', q: '어떤 결제수단을 쓸 수 있나요?', a: '신용·체크카드, 간편결제, 실시간 계좌이체, 가상계좌를 이용하실 수 있습니다.', keywords: ['결제', '카드', '계좌이체', '무통장', '가상계좌', '간편결제'] },
  { id: 'faq-cs', q: '고객센터 연락처가 궁금해요', a: '고객센터 {csPhone} ({csHours}) / 이메일 {csEmail} 로 문의해 주세요.', keywords: ['고객센터', '전화', '연락처', '문의', '상담원'] },
];

export const DEFAULT_FULL_SETTINGS: FullShopSettings = {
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
  },
  assistant: {
    greeting: '안녕하세요! 궁금한 제품이나 고민을 입력해 보세요. 예) "피곤할 때 좋은 제품", "프로알지 먹는 방법", "배송비 얼마예요?"',
    suggestions: ['피곤할 때 좋은 제품', '프로알지 먹는 방법', '눈 건강 제품 추천', '장 건강에 좋은 제품', '배송비는 얼마인가요?'],
    faqs: DEFAULT_FAQS,
  },
  pricingDisplay: DEFAULT_PRICING_DISPLAY,
  seo: DEFAULT_SEO_SETTINGS,
  paymentMode: 'mock',
};

const SEED_KEYWORDS: Record<string, string[]> = {
  '2': ['프로알지', '아르지닌', 'proargi', '비타민c', '엽산', '원팩', '베스트'],
  '12': ['프로가드', '시너뮤', '아연', '면역', '원팩'],
  '94': ['루네아', '홍경천', '여성', '워킹맘', '피로', '스트레스', '야근'],
  '11': ['트루글로', '루테인', '눈', '활력'],
  '8': ['엠픽', '전립선', '남성', '참당귀', '황기'],
  '9': ['파워메토', '쏘팔메토', '전립선', '남성', '잔뇨감', '지구력', '옥타코사놀'],
  '29': ['유산균', '프로바이오틱스', '배변', '변비', '장'],
  '10': ['프락토올리고당', 'fos', '프리바이오틱스', '장', '배변'],
  '18': ['더블번', '가르시니아', '체지방', '다이어트', '탄수화물'],
  '26': ['오메가3', '오메가', 'epa', 'dha', '혈행', '중성지질'],
  '28': ['아이플러스', '루테인', '눈', '황반'],
  '46': ['칼슘', '비타민d', '뼈', '골다공증'],
  '51': ['비타민d', '햇빛', '뼈'],
  '13': ['쉐이크', '단백질', '식사대용', '다이어트'],
  '14': ['쉐이크', '단백질', '식사대용', '초코'],
  '15': ['쉐이크', '단백질', '식사대용'],
  '7': ['pdrn', '앰플', '피부결', '스피큘'],
  '20': ['크림', '보습', '미백', '주름'],
  'pk1': ['원팩', 'one-pack', '입문', '세트'],
};

const ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;

export function sanitizeDocId(raw: string, prefix = 'p'): string {
  const clean = String(raw || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  if (clean && ID_PATTERN.test(clean)) return clean;
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

const s = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const sArr = (v: unknown, maxItems: number, maxLen = 500) =>
  Array.isArray(v) ? v.map((x) => s(x, maxLen)).filter(Boolean).slice(0, maxItems) : [];
const num = (v: unknown, min = 0, max = 100000000) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
};

export function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export function buildDefaultCatalog(): CatalogItem[] {
  return getProducts('ko').map((p, i) => {
    const info = getProductInfo(p.id, p.name, p.category);
    return {
      ...info,
      englishName: info.englishName || EN_NAMES[p.id] || '',
      id: sanitizeDocId(p.id),
      name: p.name,
      price: p.price,
      memberPrice: p.memberPrice ?? OFFICIAL_MEMBER_PRICES[p.id] ?? 0,
      category: p.category,
      imageUrl: p.imageUrl || '',
      imageStoragePath: '',
      gallery: [],
      status: 'active',
      sortOrder: i + 1,
      keywords: info.keywords ?? SEED_KEYWORDS[p.id] ?? [],
    } as CatalogItem;
  });
}

/** Build a blueprint-compliant Firestore product document payload (without createdAt/updatedAt). */
function buildProductFields(input: Partial<CatalogItem>, id: string) {
  const category = CATEGORIES.includes(input.category as any) ? input.category! : 'Core Nutrition';
  const legalType = LEGAL_TYPES.includes(input.legalType as any) ? input.legalType! : 'unverified';
  const status = (['active', 'soldout', 'hidden'] as const).includes(input.status as any)
    ? input.status!
    : 'active';

  const ingredients = Array.isArray(input.ingredients)
    ? input.ingredients
        .filter((r) => r && s(r.name, 200))
        .slice(0, 50)
        .map((r) => ({
          name: s(r.name, 200),
          ...(s(r.amount, 100) ? { amount: s(r.amount, 100) } : {}),
          ...(s(r.note, 300) ? { note: s(r.note, 300) } : {}),
        }))
    : [];

  const nutrition = Array.isArray(input.nutrition)
    ? input.nutrition
        .filter((r) => r && s(r.name, 100))
        .slice(0, 50)
        .map((r) => ({
          name: s(r.name, 100),
          amount: s(r.amount, 100),
          ...(r.pct !== undefined && r.pct !== null && Number.isFinite(Number(r.pct))
            ? { pct: Number(r.pct) }
            : {}),
        }))
    : [];

  const faq = Array.isArray(input.faq)
    ? input.faq
        .filter((r) => r && s(r.q, 300) && s(r.a, 2000))
        .slice(0, 30)
        .map((r) => ({ q: s(r.q, 300), a: s(r.a, 2000) }))
    : [];

  const components = Array.isArray(input.components)
    ? input.components
        .filter((r) => r && s(r.name, 200))
        .slice(0, 30)
        .map((r) => ({
          ...(s(r.id, 60) ? { id: s(r.id, 60) } : {}),
          name: s(r.name, 200),
          qty: Math.max(1, Math.round(num(r.qty, 1, 999))),
        }))
    : [];

  const exposedMemberPriceType: ExposedMemberPriceType =
    input.exposedMemberPriceType === 'rate' || input.exposedMemberPriceType === 'price'
      ? input.exposedMemberPriceType
      : 'common';
  const tierPricing = sanitizeProductTierPricing(input.tierPricing);

  return {
    id,
    name: s(input.name, 200) || 'Unnamed Product',
    englishName: s(input.englishName, 200),
    price: Math.round(num(input.price, 0, 100000000)),
    memberPrice: Math.round(num(input.memberPrice, 0, 100000000)),
    exposedMemberPriceType,
    exposedMemberPrice: Math.round(num(input.exposedMemberPrice, 0, 100000000)),
    exposedMemberDiscountRate: clampDiscountRate(input.exposedMemberDiscountRate ?? 0),
    ...(tierPricing ? { tierPricing } : {}),
    category,
    legalType,
    status,
    sortOrder: Math.round(num(input.sortOrder, 0, 100000)),
    imageUrl: s(input.imageUrl, 2000),
    imageStoragePath: s(input.imageStoragePath, 500),
    gallery: sArr(input.gallery, 20, 2000),
    badge: s(input.badge, 80),
    spec: s(input.spec, 300),
    headline: s(input.headline, 1000),
    targets: sArr(input.targets, 30, 500),
    ingredients,
    claims: sArr(input.claims, 30, 500),
    features: sArr(input.features, 30, 500),
    usage: s(input.usage, 2000),
    nutrition,
    faq,
    cautions: sArr(input.cautions, 30, 500),
    components,
    crossSell: sArr(input.crossSell, 20, 60),
    concerns: sArr(input.concerns, 20, 40) as ConcernTag[],
    keywords: sArr(input.keywords, 50, 80),
  };
}

/**
 * Extracts only the Firestore-rules-whitelisted product content/metadata fields (excluding price, status, sortOrder, images, gallery)
 * so batch detail poster generation can safely persist web-researched details alongside the 7 gallery URLs.
 */
export function buildEnrichedMetadataPatch(input: CatalogItem) {
  const f = buildProductFields(input, input.id);
  return {
    englishName: f.englishName,
    legalType: f.legalType,
    badge: f.badge,
    spec: f.spec,
    headline: f.headline,
    targets: f.targets,
    ingredients: f.ingredients,
    claims: f.claims,
    features: f.features,
    usage: f.usage,
    nutrition: f.nutrition,
    faq: f.faq,
    cautions: f.cautions,
    components: f.components,
    crossSell: f.crossSell,
    concerns: f.concerns,
    keywords: f.keywords,
  };
}

function docToCatalogItem(raw: Record<string, any>): CatalogItem {
  const id = String(raw.id || '');
  const resolvedMemberPrice =
    raw.memberPrice !== undefined && raw.memberPrice !== null
      ? Number(raw.memberPrice || 0)
      : (OFFICIAL_MEMBER_PRICES[id] ?? 0);
  const parsed: CatalogItem = {
    id,
    name: String(raw.name || ''),
    englishName: raw.englishName || undefined,
    price: Number(raw.price || 0),
    memberPrice: resolvedMemberPrice,
    exposedMemberPriceType:
      raw.exposedMemberPriceType === 'rate' || raw.exposedMemberPriceType === 'price'
        ? raw.exposedMemberPriceType
        : 'common',
    exposedMemberPrice: Number(raw.exposedMemberPrice || 0),
    exposedMemberDiscountRate: clampDiscountRate(raw.exposedMemberDiscountRate ?? 0),
    tierPricing: sanitizeProductTierPricing(raw.tierPricing),
    category: raw.category || 'Core Nutrition',
    legalType: raw.legalType || 'unverified',
    status: raw.status || 'active',
    sortOrder: Number(raw.sortOrder || 0),
    imageUrl: raw.imageUrl || '',
    imageStoragePath: raw.imageStoragePath || undefined,
    gallery: Array.isArray(raw.gallery) ? raw.gallery : [],
    badge: raw.badge || undefined,
    spec: raw.spec || undefined,
    headline: raw.headline || '',
    targets: Array.isArray(raw.targets) ? raw.targets : [],
    ingredients: Array.isArray(raw.ingredients) ? raw.ingredients : [],
    claims: Array.isArray(raw.claims) ? raw.claims : [],
    features: Array.isArray(raw.features) ? raw.features : [],
    usage: raw.usage || undefined,
    nutrition: Array.isArray(raw.nutrition) ? raw.nutrition : [],
    faq: Array.isArray(raw.faq) ? raw.faq : [],
    cautions: Array.isArray(raw.cautions) ? raw.cautions : [],
    components: Array.isArray(raw.components) ? raw.components : [],
    crossSell: Array.isArray(raw.crossSell) ? raw.crossSell : [],
    concerns: Array.isArray(raw.concerns) ? raw.concerns : [],
    keywords: Array.isArray(raw.keywords) ? raw.keywords : [],
    createdAt: raw.createdAt ? tsToIso(raw.createdAt) : undefined,
    updatedAt: raw.updatedAt ? tsToIso(raw.updatedAt) : undefined,
  };
  return mergeWithMasterInfo(parsed);
}

// ── Public Storefront Reads ──

export async function fetchPublicProducts(): Promise<CatalogItem[]> {
  const path = 'products';
  try {
    const q = query(
      collection(db, path),
      where('status', 'in', ['active', 'soldout']),
      limit(250),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => docToCatalogItem({ id: d.id, ...d.data() }))
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

function pickStr(v: unknown, fallback: string): string {
  return typeof v === 'string' && v.trim() ? v.trim() : fallback;
}

function sanitizePortOnePublic(raw?: Partial<PortOnePublicConfig> | null): PortOnePublicConfig | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const storeId = s(raw.storeId, 120);
  const channelKey = s(raw.channelKey, 120);
  const tossChannelKey = s(raw.tossChannelKey, 120);
  const paycoChannelKey = s(raw.paycoChannelKey, 120);
  const identityChannelKey = s(raw.identityChannelKey, 120);
  if (!storeId && !channelKey && !tossChannelKey && !paycoChannelKey && !identityChannelKey) return undefined;
  return {
    storeId,
    channelKey,
    ...(tossChannelKey ? { tossChannelKey } : {}),
    ...(paycoChannelKey ? { paycoChannelKey } : {}),
    ...(identityChannelKey ? { identityChannelKey } : {}),
  };
}

function sanitizePricingDisplay(raw?: Partial<PricingDisplaySettings> | null): PricingDisplaySettings {
  const guestView = raw?.guestView === 'both' ? 'both' : 'retail_only';
  const memberView = raw?.memberView === 'member_only' ? 'member_only' : 'both';
  const tierRules = sanitizeTierRulesMap(raw?.tierRules);
  const memberPricingType = raw?.memberPricingType === 'eagles' ? 'eagles' : 'discount_rate';
  const memberDiscountRate = clampDiscountRate(raw?.memberDiscountRate ?? tierRules.basic.discountRate);
  return { guestView, memberView, tierRules, memberPricingType, memberDiscountRate };
}

function normalizeShopSettings(data?: Partial<FullShopSettings>): FullShopSettings {
  if (!data) return DEFAULT_FULL_SETTINGS;
  const def = DEFAULT_FULL_SETTINGS.shop;
  const incoming = data.shop ?? ({} as Partial<FullShopSettings['shop']>);
  const portonePublic = sanitizePortOnePublic(data.portonePublic);
  const hasPortOnePublic = Boolean(portonePublic?.storeId && portonePublic?.channelKey);
  return {
    shop: {
      name: pickStr(incoming.name, def.name),
      companyName: pickStr(incoming.companyName, def.companyName),
      ceo: pickStr(incoming.ceo, def.ceo),
      businessNo: pickStr(incoming.businessNo, def.businessNo),
      mailOrderNo: pickStr(incoming.mailOrderNo, def.mailOrderNo),
      healthFoodNo: pickStr(incoming.healthFoodNo, def.healthFoodNo),
      address: pickStr(incoming.address, def.address),
      csPhone: pickStr(incoming.csPhone, def.csPhone),
      csEmail: pickStr(incoming.csEmail, def.csEmail),
      csHours: pickStr(incoming.csHours, def.csHours),
      privacyOfficer: pickStr(incoming.privacyOfficer, def.privacyOfficer),
    },
    shipping: {
      ...DEFAULT_FULL_SETTINGS.shipping,
      ...(data.shipping ?? {}),
      couriers:
        Array.isArray(data.shipping?.couriers) && data.shipping.couriers.length > 0
          ? data.shipping.couriers
          : DEFAULT_COURIERS,
    },
    assistant: {
      ...DEFAULT_FULL_SETTINGS.assistant,
      ...(data.assistant ?? {}),
      faqs: Array.isArray(data.assistant?.faqs) ? data.assistant.faqs : DEFAULT_FAQS,
      suggestions: Array.isArray(data.assistant?.suggestions)
        ? data.assistant.suggestions
        : DEFAULT_FULL_SETTINGS.assistant.suggestions,
    },
    pricingDisplay: sanitizePricingDisplay(data.pricingDisplay),
    seo: sanitizeSeoSettings(data.seo as Partial<SeoSettings> | undefined),
    paymentMode: data.paymentMode === 'portone' || hasPortOnePublic ? 'portone' : 'mock',
    ...(portonePublic ? { portonePublic } : {}),
  };
}

export async function fetchShopSettings(): Promise<FullShopSettings> {
  const path = 'settings/shop';
  try {
    const snap = await getDoc(doc(db, 'settings', 'shop'));
    if (!snap.exists()) return DEFAULT_FULL_SETTINGS;
    return normalizeShopSettings(snap.data() as Partial<FullShopSettings>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribePublicProducts(
  onData: (items: CatalogItem[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const path = 'products';
  const q = query(
    collection(db, path),
    where('status', 'in', ['active', 'soldout']),
    limit(250),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => docToCatalogItem({ id: d.id, ...d.data() }))
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export function subscribeShopSettings(
  onData: (settings: FullShopSettings) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const path = 'settings/shop';
  return onSnapshot(
    doc(db, 'settings', 'shop'),
    (snap) => {
      onData(snap.exists() ? normalizeShopSettings(snap.data() as Partial<FullShopSettings>) : DEFAULT_FULL_SETTINGS);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

// ── Admin Product Operations ──

export async function fetchAllProductsAdmin(): Promise<CatalogItem[]> {
  try {
    const [prodSnap, internalSnap] = await Promise.all([
      getDocs(query(collection(db, 'products'), limit(250))),
      getDocs(query(collection(db, 'productInternal'), limit(250))),
    ]);
    const internalMap: Record<string, { verify?: string[]; globalMap?: { name: string; note: string } }> = {};
    internalSnap.docs.forEach((d) => {
      const data = d.data();
      internalMap[d.id] = {
        verify: Array.isArray(data.verify) ? data.verify : [],
        globalMap: data.globalMap,
      };
    });
    return prodSnap.docs
      .map((d) => {
        const base = docToCatalogItem({ id: d.id, ...d.data() });
        const internal = internalMap[d.id];
        if (internal) {
          base.verify = internal.verify;
          base.globalMap = internal.globalMap;
        }
        return base;
      })
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'products');
  }
}

export async function saveProductFirestore(
  input: Partial<CatalogItem>,
  isNew: boolean,
  previous?: { imageUrl?: string; imageStoragePath?: string; gallery?: string[] },
): Promise<CatalogItem> {
  const id = sanitizeDocId(input.id || '', 'p');
  const fields = buildProductFields(input, id);
  const prodRef = doc(db, 'products', id);

  try {
    if (isNew) {
      const existing = await getDoc(prodRef);
      if (existing.exists()) {
        throw new Error('이미 존재하는 제품 ID입니다.');
      }
      await setDoc(prodRef, {
        ...fields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const { id: _ignore, ...updateFields } = fields;
      await updateDoc(prodRef, {
        ...updateFields,
        tierPricing: fields.tierPricing ?? deleteField(),
        updatedAt: serverTimestamp(),
      });
    }

    // Store internal admin review notes separately for PII/internal isolation
    const verify = sArr(input.verify, 30, 500);
    const hasGlobal = Boolean(s(input.globalMap?.name, 200));
    const internalPayload: Record<string, unknown> = {
      productId: id,
      verify,
      updatedAt: serverTimestamp(),
    };
    if (hasGlobal) {
      internalPayload.globalMap = {
        name: s(input.globalMap?.name, 200),
        note: s(input.globalMap?.note, 1000),
      };
    }
    await setDoc(doc(db, 'productInternal', id), internalPayload);

    // Clean up orphaned Firebase Storage images if replaced or removed during edit
    if (!isNew && previous) {
      const cleanup: Promise<void>[] = [];
      const prevMainTarget = previous.imageStoragePath || previous.imageUrl;
      if (prevMainTarget && previous.imageUrl !== fields.imageUrl && previous.imageStoragePath !== fields.imageStoragePath) {
        cleanup.push(deleteStorageImage(prevMainTarget));
      }
      const nextGallery = new Set(fields.gallery);
      (previous.gallery ?? []).forEach((url) => {
        if (!nextGallery.has(url) && isFirebaseStorageUrl(url)) {
          cleanup.push(deleteStorageImage(url));
        }
      });
      if (cleanup.length > 0) {
        await Promise.all(cleanup);
      }
    }

    return { ...fields, verify, globalMap: hasGlobal ? (internalPayload.globalMap as { name: string; note: string }) : undefined };
  } catch (error) {
    if (error instanceof Error && error.message === '이미 존재하는 제품 ID입니다.') {
      throw error;
    }
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `products/${id}`);
  }
}

export async function deleteProductFirestore(
  id: string,
  imageStoragePath?: string,
  extraImageUrls?: string[],
): Promise<void> {
  try {
    const storageTargets = new Set<string>();
    if (imageStoragePath) storageTargets.add(imageStoragePath);
    (extraImageUrls ?? []).forEach((url) => {
      if (isFirebaseStorageUrl(url)) storageTargets.add(url);
    });

    await Promise.all([
      deleteDoc(doc(db, 'products', id)),
      deleteDoc(doc(db, 'productInternal', id)).catch(() => undefined),
      ...Array.from(storageTargets).map((target) => deleteStorageImage(target)),
    ]);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `products/${id}`);
  }
}

export async function updateProductPricesBatchAdmin(
  updates: {
    id: string;
    price: number;
    memberPrice: number;
    exposedMemberPriceType?: 'common' | 'rate' | 'price';
    exposedMemberPrice?: number;
    exposedMemberDiscountRate?: number;
    tierPricing?: CatalogItem['tierPricing'];
  }[],
): Promise<number> {
  if (updates.length === 0) return 0;
  try {
    const CHUNK = 200;
    for (let i = 0; i < updates.length; i += CHUNK) {
      const batch = writeBatch(db);
      for (const u of updates.slice(i, i + CHUNK)) {
        const expType =
          u.exposedMemberPriceType === 'rate' || u.exposedMemberPriceType === 'price'
            ? u.exposedMemberPriceType
            : 'common';
        const tierPricing = sanitizeProductTierPricing(u.tierPricing);
        batch.update(doc(db, 'products', u.id), {
          price: Math.round(num(u.price, 0, 100000000)),
          memberPrice: Math.round(num(u.memberPrice, 0, 100000000)),
          exposedMemberPriceType: expType,
          exposedMemberPrice: Math.round(num(u.exposedMemberPrice, 0, 100000000)),
          exposedMemberDiscountRate: clampDiscountRate(u.exposedMemberDiscountRate ?? 0),
          tierPricing: tierPricing ?? deleteField(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
    return updates.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'products');
  }
}

export async function applyOfficialMemberPricesAdmin(): Promise<{ updated: number; totalMatched: number }> {
  try {
    const snap = await getDocs(query(collection(db, 'products'), limit(250)));
    const targets: { id: string; memberPrice: number }[] = [];
    let totalMatched = 0;

    snap.docs.forEach((d) => {
      const official = OFFICIAL_MEMBER_PRICES[d.id];
      if (!official || official <= 0) return;
      totalMatched++;
      const data = d.data();
      if (data.memberPrice !== official) {
        targets.push({ id: d.id, memberPrice: official });
      }
    });

    if (targets.length > 0) {
      const CHUNK = 200;
      for (let i = 0; i < targets.length; i += CHUNK) {
        const batch = writeBatch(db);
        for (const t of targets.slice(i, i + CHUNK)) {
          batch.update(doc(db, 'products', t.id), {
            memberPrice: Math.round(num(t.memberPrice, 0, 100000000)),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
    }

    return { updated: targets.length, totalMatched };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'products');
  }
}

// ── Admin Settings & Meta ──

export async function saveShopSettingsFirestore(next: FullShopSettings): Promise<FullShopSettings> {
  const path = 'settings/shop';
  try {
    const portonePublic = sanitizePortOnePublic(next.portonePublic);
    const hasPortOnePublic = Boolean(portonePublic?.storeId && portonePublic?.channelKey);
    const paymentMode: 'portone' | 'mock' =
      next.paymentMode === 'portone' || hasPortOnePublic ? 'portone' : 'mock';
    const pricingDisplay = sanitizePricingDisplay(next.pricingDisplay);
    const seo = sanitizeSeoSettings(next.seo);
    const payload: Record<string, unknown> = {
      shop: next.shop,
      shipping: next.shipping,
      assistant: next.assistant,
      pricingDisplay,
      seo,
      paymentMode,
      ...(portonePublic ? { portonePublic } : {}),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'settings', 'shop'), payload);
    return {
      ...next,
      pricingDisplay,
      seo,
      paymentMode,
      ...(portonePublic ? { portonePublic } : { portonePublic: undefined }),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * 서버 Secrets(/api/payments/config)에 등록된 공개 PortOne Store ID / Channel Key를
 * 관리자 로그인 시 Firestore settings/shop 에 1회 동기화합니다 (API/Webhook Secret 제외).
 */
export async function syncServerPortOnePublicToFirestore(): Promise<void> {
  try {
    const res = await fetch('/api/payments/config');
    if (!res.ok) return;
    const cfg = await res.json();
    if (!cfg?.storeId || (!cfg.channelKey && !cfg.identityChannelKey)) return;

    const incoming = sanitizePortOnePublic({
      storeId: cfg.storeId,
      channelKey: cfg.channelKey || '',
      tossChannelKey: cfg.tossChannelKey,
      paycoChannelKey: cfg.paycoChannelKey,
      identityChannelKey: cfg.identityChannelKey,
    });
    if (!incoming) return;

    const cur = await fetchShopSettings();
    const prev = cur.portonePublic;
    const nextPaymentMode: 'portone' | 'mock' =
      incoming.storeId && incoming.channelKey ? 'portone' : cur.paymentMode;
    const alreadySynced =
      cur.paymentMode === nextPaymentMode &&
      prev?.storeId === incoming.storeId &&
      prev?.channelKey === incoming.channelKey &&
      (prev?.tossChannelKey || '') === (incoming.tossChannelKey || '') &&
      (prev?.paycoChannelKey || '') === (incoming.paycoChannelKey || '') &&
      (prev?.identityChannelKey || '') === (incoming.identityChannelKey || '');

    if (alreadySynced) return;
    await saveShopSettingsFirestore({
      ...cur,
      paymentMode: nextPaymentMode,
      portonePublic: incoming,
    });
  } catch {
    // Non-fatal background sync
  }
}

export interface CatalogMeta {
  seeded: boolean;
  productCount: number;
  storageMigratedCount: number;
  updatedAt?: string;
}

export async function fetchCatalogMeta(): Promise<CatalogMeta | null> {
  try {
    const snap = await getDoc(doc(db, 'meta', 'catalog'));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      seeded: Boolean(d.seeded),
      productCount: Number(d.productCount || 0),
      storageMigratedCount: Number(d.storageMigratedCount || 0),
      updatedAt: d.updatedAt ? tsToIso(d.updatedAt) : undefined,
    };
  } catch {
    return null;
  }
}

export async function updateCatalogMeta(productCount: number, storageMigratedCount: number): Promise<void> {
  try {
    await setDoc(doc(db, 'meta', 'catalog'), {
      seeded: true,
      productCount,
      storageMigratedCount,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'meta/catalog');
  }
}

// ── Seed Catalog to Firestore & Migrate Images to Firebase Storage ──

export async function seedCatalogToFirestore(
  onProgress?: (done: number, total: number) => void,
): Promise<{ count: number; created: number; updated: number }> {
  const defaults = buildDefaultCatalog();
  try {
    const existingSnap = await getDocs(query(collection(db, 'products'), limit(250)));
    const existingMap = new Map<string, Record<string, any>>();
    existingSnap.docs.forEach((d) => existingMap.set(d.id, d.data()));

    let created = 0;
    let updated = 0;
    const CHUNK = 100;

    for (let i = 0; i < defaults.length; i += CHUNK) {
      const slice = defaults.slice(i, i + CHUNK);
      const batch = writeBatch(db);

      for (const item of slice) {
        const existing = existingMap.get(item.id);
        // Preserve already-migrated Firebase Storage URL, gallery, status, sortOrder, and all admin-configured prices
        const keepStorageUrl = existing?.imageUrl && isFirebaseStorageUrl(existing.imageUrl);
        const existingPrice = Number(existing?.price || 0);
        const preservedPrice = existingPrice > 0 ? existingPrice : Number(item.price || 0);
        const existingMemberPrice = Number(existing?.memberPrice || 0);
        const preservedMemberPrice =
          existingMemberPrice > 0 ? existingMemberPrice : Number(item.memberPrice || 0);
        const fields = buildProductFields(
          {
            ...item,
            price: preservedPrice,
            memberPrice: preservedMemberPrice,
            exposedMemberPriceType: existing?.exposedMemberPriceType ?? item.exposedMemberPriceType,
            exposedMemberPrice: existing?.exposedMemberPrice ?? item.exposedMemberPrice,
            exposedMemberDiscountRate: existing?.exposedMemberDiscountRate ?? item.exposedMemberDiscountRate,
            tierPricing: existing?.tierPricing ?? item.tierPricing,
            status: existing?.status ?? item.status,
            sortOrder: existing?.sortOrder !== undefined ? Number(existing.sortOrder) : item.sortOrder,
            imageUrl: keepStorageUrl ? existing.imageUrl : item.imageUrl,
            imageStoragePath: keepStorageUrl ? (existing.imageStoragePath || '') : '',
            gallery: Array.isArray(existing?.gallery) ? existing.gallery : item.gallery,
          },
          item.id,
        );
        const prodRef = doc(db, 'products', item.id);

        if (existing) {
          const { id: _id, ...updateFields } = fields;
          batch.update(prodRef, {
            ...updateFields,
            updatedAt: serverTimestamp(),
          });
          updated++;
        } else {
          batch.set(prodRef, {
            ...fields,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          created++;
        }

        const verify = sArr(item.verify, 30, 500);
        const internalDoc: Record<string, unknown> = {
          productId: item.id,
          verify,
          updatedAt: serverTimestamp(),
        };
        if (item.globalMap?.name) {
          internalDoc.globalMap = {
            name: s(item.globalMap.name, 200),
            note: s(item.globalMap.note, 1000),
          };
        }
        batch.set(doc(db, 'productInternal', item.id), internalDoc);
      }

      await batch.commit();
      onProgress?.(Math.min(i + slice.length, defaults.length), defaults.length);
    }

    // Ensure settings/shop exists
    const settingsSnap = await getDoc(doc(db, 'settings', 'shop'));
    if (!settingsSnap.exists()) {
      await saveShopSettingsFirestore(DEFAULT_FULL_SETTINGS);
    }

    const storageCount = Array.from(existingMap.values()).filter((d) => isFirebaseStorageUrl(d.imageUrl)).length;
    await updateCatalogMeta(defaults.length, storageCount);

    return { count: defaults.length, created, updated };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'products');
  }
}

export interface StorageMigrationProgress {
  phase?: 'firestore' | 'storage' | 'done';
  done: number;
  total: number;
  migrated: number;
  skipped: number;
  failed: number;
  currentName: string;
  lastError?: string;
  totalOriginalBytes?: number;
  totalCompressedBytes?: number;
}

export async function migrateProductImagesToStorage(
  items: CatalogItem[],
  onProgress: (p: StorageMigrationProgress) => void,
): Promise<StorageMigrationProgress> {
  const targets = items.filter((it) => Boolean(it.imageUrl));
  let done = 0;
  let migrated = 0;
  let skipped = 0;
  let failed = 0;
  let lastError: string | undefined;
  let fatalError: Error | null = null;
  let cursor = 0;

  const emit = (currentName: string, phase: 'storage' | 'done' = 'storage') => {
    onProgress({ phase, done, total: targets.length, migrated, skipped, failed, currentName, lastError });
  };

  emit(targets[0]?.name || '준비 중…');

  const CONCURRENCY = 4;
  const worker = async () => {
    while (!fatalError) {
      const idx = cursor++;
      if (idx >= targets.length) break;
      const item = targets[idx];
      emit(item.name);

      if (isFirebaseStorageUrl(item.imageUrl)) {
        skipped++;
        done++;
        emit(item.name);
        continue;
      }

      try {
        const uploaded = await migrateImageUrlToStorage(item.id, item.imageUrl!);
        await updateDoc(doc(db, 'products', item.id), {
          imageUrl: uploaded.url,
          imageStoragePath: uploaded.path,
          updatedAt: serverTimestamp(),
        });
        migrated++;
      } catch (err) {
        failed++;
        lastError = err instanceof Error ? err.message : String(err);
        if (lastError.includes('Storage') || lastError.includes('권한') || lastError.includes('버킷')) {
          fatalError = new Error(lastError);
          done++;
          emit(item.name);
          break;
        }
      }
      done++;
      emit(item.name);
    }
  };

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, Math.max(1, targets.length)) }, () => worker()));

  if (fatalError) {
    throw fatalError;
  }

  const finalState: StorageMigrationProgress = {
    phase: 'done',
    done: targets.length,
    total: targets.length,
    migrated,
    skipped,
    failed,
    currentName: '완료',
    lastError,
  };
  await updateCatalogMeta(items.length, migrated + skipped);
  onProgress(finalState);
  return finalState;
}

/** 1-Click All-in-One: Save all product metadata + settings to Firestore AND upload actual image files to Firebase Storage. */
export async function syncAllCatalogAndImagesToFirebase(
  onProgress: (p: StorageMigrationProgress) => void,
): Promise<{
  seed: { count: number; created: number; updated: number };
  storage: StorageMigrationProgress;
}> {
  const defaults = buildDefaultCatalog();
  onProgress({
    phase: 'firestore',
    done: 0,
    total: defaults.length,
    migrated: 0,
    skipped: 0,
    failed: 0,
    currentName: '제품 정보 및 설정 Firestore 저장 중…',
  });

  const seed = await seedCatalogToFirestore((done, total) => {
    onProgress({
      phase: 'firestore',
      done,
      total,
      migrated: 0,
      skipped: 0,
      failed: 0,
      currentName: `Firestore 문서 저장 (${done}/${total})`,
    });
  });

  const allProducts = await fetchAllProductsAdmin();
  const storage = await migrateProductImagesToStorage(allProducts, (p) => {
    onProgress({ ...p, phase: p.phase ?? 'storage' });
  });

  return { seed, storage };
}

/**
 * Batch re-compresses existing product main images (including already-uploaded Firebase Storage PNG/JPGs)
 * to lightweight <=600px WebP files, updates Firestore URLs, and cleans up replaced Storage objects.
 */
export async function optimizeExistingProductImages(
  items: CatalogItem[],
  onProgress: (p: StorageMigrationProgress) => void,
  options?: { force?: boolean; maxDimension?: number; quality?: number },
): Promise<StorageMigrationProgress> {
  const targets = items.filter((it) => Boolean(it.imageUrl));
  let done = 0;
  let migrated = 0;
  let skipped = 0;
  let failed = 0;
  let totalOriginalBytes = 0;
  let totalCompressedBytes = 0;
  let lastError: string | undefined;
  let fatalError: Error | null = null;
  let cursor = 0;

  const emit = (currentName: string, phase: 'storage' | 'done' = 'storage') => {
    onProgress({
      phase,
      done,
      total: targets.length,
      migrated,
      skipped,
      failed,
      currentName,
      lastError,
      totalOriginalBytes,
      totalCompressedBytes,
    });
  };

  emit(targets[0]?.name || '준비 중…');

  const CONCURRENCY = 4;
  const worker = async () => {
    while (!fatalError) {
      const idx = cursor++;
      if (idx >= targets.length) break;
      const item = targets[idx];
      emit(item.name);

      if (!options?.force && isOptimizedStorageImageUrl(item.imageUrl)) {
        skipped++;
        done++;
        emit(item.name);
        continue;
      }

      const oldUrl = item.imageUrl || '';
      const oldPath = item.imageStoragePath || '';

      try {
        const uploaded = await migrateImageUrlToStorage(item.id, oldUrl, {
          forceRecompress: true,
          maxDimension: options?.maxDimension ?? 600,
          quality: options?.quality ?? 0.82,
        });
        await updateDoc(doc(db, 'products', item.id), {
          imageUrl: uploaded.url,
          imageStoragePath: uploaded.path,
          updatedAt: serverTimestamp(),
        });
        totalOriginalBytes += uploaded.originalBytes;
        totalCompressedBytes += uploaded.compressedBytes;

        // Clean up previous bloated Storage file if path changed
        if (oldPath && oldPath !== uploaded.path) {
          await deleteStorageImage(oldPath);
        } else if (isFirebaseStorageUrl(oldUrl) && oldUrl !== uploaded.url) {
          await deleteStorageImage(oldUrl);
        }

        migrated++;
      } catch (err) {
        failed++;
        lastError = err instanceof Error ? err.message : String(err);
        if (lastError.includes('Storage') || lastError.includes('권한') || lastError.includes('버킷')) {
          fatalError = new Error(lastError);
          done++;
          emit(item.name);
          break;
        }
      }
      done++;
      emit(item.name);
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, Math.max(1, targets.length)) }, () => worker()),
  );

  if (fatalError) {
    throw fatalError;
  }

  const finalState: StorageMigrationProgress = {
    phase: 'done',
    done: targets.length,
    total: targets.length,
    migrated,
    skipped,
    failed,
    currentName: '완료',
    lastError,
    totalOriginalBytes,
    totalCompressedBytes,
  };
  await updateCatalogMeta(items.length, migrated + skipped);
  onProgress(finalState);
  return finalState;
}

// ── Orders (Customer & Admin) ──

function docToOrder(raw: Record<string, any>, couriers: Courier[] = DEFAULT_COURIERS): OrderRecord {
  const shipment = raw.shipment;
  let trackingUrl = '';
  if (shipment?.courier && shipment?.trackingNo) {
    const found = couriers.find((c) => c.code === shipment.courier);
    if (found) trackingUrl = found.trackingUrl.replace('{no}', encodeURIComponent(shipment.trackingNo));
  }
  return {
    orderId: String(raw.orderId || ''),
    userId: String(raw.userId || ''),
    orderName: String(raw.orderName || ''),
    items: Array.isArray(raw.items) ? raw.items : [],
    subtotal: Number(raw.subtotal || 0),
    shipping: Number(raw.shipping || 0),
    totalAmount: Number(raw.totalAmount || 0),
    currency: 'KRW',
    payMethod: raw.payMethod || 'CARD',
    customer: raw.customer || { name: '', phone: '', email: '' },
    shippingAddress: raw.shippingAddress || { zip: '', address1: '', address2: '', memo: '' },
    status: raw.status || 'READY',
    mode: raw.mode === 'portone' ? 'portone' : 'mock',
    pgTxId: raw.pgTxId || undefined,
    shipment: shipment || undefined,
    trackingUrl,
    history: Array.isArray(raw.history) ? raw.history : [],
    adminMemo: raw.adminMemo || undefined,
    cancel: raw.cancel || undefined,
    paidAt: raw.paidAt || undefined,
    createdAt: tsToIso(raw.createdAt),
    updatedAt: tsToIso(raw.updatedAt),
  };
}

export async function createOrderFirestore(params: {
  orderId: string;
  userId: string;
  orderName: string;
  items: { id: string; name: string; unitPrice: number; qty: number }[];
  subtotal: number;
  shipping: number;
  totalAmount: number;
  payMethod: OrderRecord['payMethod'];
  customer: { name: string; phone: string; email: string };
  shippingAddress: { zip: string; address1: string; address2: string; memo: string };
  status: 'READY' | 'PREPARING' | 'PAID' | 'VIRTUAL_ACCOUNT_ISSUED';
  mode: 'portone' | 'mock';
  pgTxId?: string;
  paidAt?: string;
}): Promise<OrderRecord> {
  const id = sanitizeDocId(params.orderId, 'ord');
  const nowIso = new Date().toISOString();
  const history = [
    {
      at: nowIso,
      status: params.status,
      note:
        params.status === 'PREPARING' || params.status === 'PAID'
          ? '결제 완료 · 배송준비중'
          : '주문 생성',
      by: 'customer' as const,
    },
  ];

  const payload: Record<string, unknown> = {
    orderId: id,
    userId: params.userId,
    orderName: s(params.orderName, 300),
    items: params.items.slice(0, 50),
    subtotal: Math.round(num(params.subtotal, 0, 1000000000)),
    shipping: Math.round(num(params.shipping, 0, 10000000)),
    totalAmount: Math.round(num(params.totalAmount, 0, 1000000000)),
    currency: 'KRW',
    payMethod: params.payMethod,
    customer: {
      name: s(params.customer.name, 100),
      phone: s(params.customer.phone, 30),
      email: s(params.customer.email, 200),
    },
    shippingAddress: {
      zip: s(params.shippingAddress.zip, 20),
      address1: s(params.shippingAddress.address1, 300),
      address2: s(params.shippingAddress.address2, 300),
      memo: s(params.shippingAddress.memo, 300),
    },
    status: params.status,
    mode: params.mode,
    history,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (params.pgTxId) payload.pgTxId = s(params.pgTxId, 200);
  if (params.paidAt) payload.paidAt = s(params.paidAt, 60);

  try {
    await setDoc(doc(db, 'orders', id), payload);
    return docToOrder({ ...payload, createdAt: nowIso, updatedAt: nowIso });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `orders/${id}`);
  }
}

export async function finalizeCustomerOrderFirestore(
  orderId: string,
  status: 'PREPARING' | 'PAID' | 'VIRTUAL_ACCOUNT_ISSUED' | 'FAILED' | 'CANCELLED',
  note: string,
  pgTxId?: string,
): Promise<{ totalAmount: number; status: OrderStatus } | null> {
  const path = `orders/${orderId}`;
  try {
    const snap = await getDoc(doc(db, 'orders', orderId));
    if (!snap.exists()) return null;
    const prev = snap.data();
    const totalAmount = Number(prev.totalAmount || 0);
    if (prev.status !== 'READY') {
      return { totalAmount, status: (prev.status as OrderStatus) || status };
    }
    let resolvedStatus: 'PREPARING' | 'VIRTUAL_ACCOUNT_ISSUED' | 'FAILED' | 'CANCELLED';
    if (status === 'PAID' || status === 'PREPARING') {
      resolvedStatus = prev.payMethod === 'VIRTUAL_ACCOUNT' ? 'VIRTUAL_ACCOUNT_ISSUED' : 'PREPARING';
    } else {
      resolvedStatus = status;
    }
    const nowIso = new Date().toISOString();
    const resolvedNote =
      resolvedStatus === 'PREPARING' ? `${note} · 배송준비중 자동 전환` : note;
    const history = [
      ...(Array.isArray(prev.history) ? prev.history : []),
      { at: nowIso, status: resolvedStatus, note: resolvedNote, by: 'system' },
    ].slice(-50);
    const patch: Record<string, unknown> = {
      status: resolvedStatus,
      history,
      updatedAt: serverTimestamp(),
    };
    if (pgTxId) patch.pgTxId = s(pgTxId, 200);
    if (resolvedStatus === 'PREPARING') patch.paidAt = nowIso;
    await updateDoc(doc(db, 'orders', orderId), patch);
    return { totalAmount, status: resolvedStatus };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchMyOrdersFirestore(uid: string, couriers?: Courier[]): Promise<OrderRecord[]> {
  const path = 'orders';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => docToOrder(d.data(), couriers))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllOrdersAdmin(couriers?: Courier[]): Promise<OrderRecord[]> {
  const path = 'orders';
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    return snap.docs
      .map((d) => docToOrder(d.data(), couriers))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateOrderAdminFirestore(
  orderId: string,
  patch: {
    status?: OrderStatus;
    adminMemo?: string;
    note?: string;
    historyItemNotes?: Record<number, string>;
    newHistoryNote?: string;
    shipment?: { courier: string; trackingNo: string };
    cancel?: { reason: string };
  },
): Promise<OrderRecord> {
  const path = `orders/${orderId}`;
  try {
    const refDoc = doc(db, 'orders', orderId);
    const snap = await getDoc(refDoc);
    if (!snap.exists()) throw new Error('주문을 찾을 수 없습니다.');
    const cur = docToOrder(snap.data());
    const nowIso = new Date().toISOString();

    const nextHistory = cur.history.map((item, idx) => {
      if (patch.historyItemNotes && idx in patch.historyItemNotes) {
        const edited = s(patch.historyItemNotes[idx], 200);
        return { ...item, ...(edited ? { note: edited } : { note: '' }) };
      }
      return item;
    });
    let nextStatus: OrderStatus = cur.status;
    let nextShipment = cur.shipment ? { ...cur.shipment } : undefined;
    let nextCancel = cur.cancel;

    if (patch.shipment) {
      const courier = s(patch.shipment.courier, 50);
      const trackingNo = s(patch.shipment.trackingNo, 60).replace(/[\s-]/g, '');
      nextShipment = {
        ...(nextShipment ?? { courier: '', trackingNo: '' }),
        courier,
        trackingNo,
      };
      if (courier && trackingNo && !patch.status && !patch.cancel) {
        // 송장 입력 시 즉시 택배사 API를 조회하여 배송중 / 배송완료 상태를 자동 반영
        const live = await trackSingleShipment(courier, trackingNo, true).catch(() => null);
        if (live?.ok && live.derivedStatus === 'DELIVERED') {
          nextShipment.shippedAt = nextShipment.shippedAt || live.shippedAt || nowIso;
          nextShipment.deliveredAt = live.deliveredAt || nowIso;
          if (cur.status !== 'DELIVERED') {
            nextStatus = 'DELIVERED';
            nextHistory.push({
              at: nowIso,
              status: 'DELIVERED',
              note: `송장 등록(${trackingNo}) · 택배사 배달완료 자동 확인`,
              by: 'admin',
            });
          }
        } else if (['READY', 'VIRTUAL_ACCOUNT_ISSUED', 'PAID', 'PREPARING'].includes(cur.status)) {
          nextShipment.shippedAt = nextShipment.shippedAt || live?.shippedAt || nowIso;
          nextStatus = 'SHIPPED';
          nextHistory.push({
            at: nowIso,
            status: 'SHIPPED',
            note: `송장 등록 및 발송처리 (${trackingNo})`,
            by: 'admin',
          });
        } else if (cur.status === 'SHIPPED' && cur.shipment?.trackingNo !== trackingNo) {
          nextHistory.push({
            at: nowIso,
            status: 'SHIPPED',
            note: `송장번호 수정 (${trackingNo})`,
            by: 'admin',
          });
        }
      }
    }

    if (patch.cancel) {
      const reason = s(patch.cancel.reason, 300) || '관리자 취소/환불';
      nextCancel = { reason, at: nowIso, amount: cur.totalAmount };
      nextStatus = 'CANCELLED';
      nextHistory.push({ at: nowIso, status: 'CANCELLED', note: reason, by: 'admin' });
    } else if (patch.status && patch.status !== nextStatus) {
      nextStatus = patch.status;
      if (nextStatus === 'SHIPPED' && nextShipment && !nextShipment.shippedAt) nextShipment.shippedAt = nowIso;
      if (nextStatus === 'DELIVERED' && nextShipment) nextShipment.deliveredAt = nowIso;
      nextHistory.push({ at: nowIso, status: nextStatus, note: s(patch.note, 200) || undefined, by: 'admin' });
    }

    const extraHistoryNote = s(patch.newHistoryNote, 200);
    if (extraHistoryNote && !patch.cancel) {
      nextHistory.push({
        at: nowIso,
        status: nextStatus,
        note: extraHistoryNote,
        by: 'admin',
      });
    }

    const updateBody: Record<string, unknown> = {
      status: nextStatus,
      history: nextHistory.slice(-50),
      updatedAt: serverTimestamp(),
    };
    if (typeof patch.adminMemo === 'string') updateBody.adminMemo = s(patch.adminMemo, 2000);
    if (nextShipment) updateBody.shipment = nextShipment;
    if (nextCancel) updateBody.cancel = nextCancel;

    await updateDoc(refDoc, updateBody);
    return {
      ...cur,
      status: nextStatus,
      history: nextHistory,
      adminMemo: typeof patch.adminMemo === 'string' ? s(patch.adminMemo, 2000) : cur.adminMemo,
      shipment: nextShipment,
      cancel: nextCancel,
      updatedAt: nowIso,
    };
  } catch (error) {
    if (error instanceof Error && error.message === '주문을 찾을 수 없습니다.') throw error;
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function bulkShipOrdersAdminFirestore(
  items: { orderId: string; courier: string; trackingNo: string }[],
): Promise<{ updated: number; orderIds: string[] }> {
  const done: string[] = [];
  for (const it of items) {
    const trackingNo = it.trackingNo.replace(/[\s-]/g, '');
    if (!it.orderId || !it.courier || !trackingNo) continue;
    await updateOrderAdminFirestore(it.orderId, {
      shipment: { courier: it.courier, trackingNo },
    });
    done.push(it.orderId);
  }
  return { updated: done.length, orderIds: done };
}

/**
 * 고객 주문 셀프서비스 — 관리자가 송장번호를 등록하기 전까지만 배송지 변경 가능
 */
export async function updateCustomerOrderShippingFirestore(
  orderId: string,
  shippingAddress: ShippingAddress,
  couriers?: Courier[],
): Promise<OrderRecord> {
  const path = `orders/${orderId}`;
  const cleanAddr: ShippingAddress = {
    zip: s(shippingAddress.zip, 20),
    address1: s(shippingAddress.address1, 300),
    address2: s(shippingAddress.address2, 300),
    memo: s(shippingAddress.memo, 300),
  };
  if (!cleanAddr.zip || !cleanAddr.address1) {
    throw new Error('우편번호와 기본 주소를 입력해 주세요.');
  }

  try {
    const refDoc = doc(db, 'orders', orderId);
    const snap = await getDoc(refDoc);
    if (!snap.exists()) throw new Error('주문을 찾을 수 없습니다.');
    const cur = docToOrder(snap.data(), couriers);
    const hasTracking = Boolean(cur.shipment?.trackingNo?.trim());
    if (hasTracking || !['READY', 'VIRTUAL_ACCOUNT_ISSUED', 'PAID', 'PREPARING'].includes(cur.status)) {
      throw new Error('송장 등록(출고)이 완료되었거나 취소된 주문은 배송지를 변경할 수 없습니다.');
    }
    const nowIso = new Date().toISOString();
    const nextHistory = [
      ...cur.history,
      { at: nowIso, status: cur.status, note: '고객 배송지 변경', by: 'customer' as const },
    ].slice(-50);

    await updateDoc(refDoc, {
      shippingAddress: cleanAddr,
      history: nextHistory,
      updatedAt: serverTimestamp(),
    });
    return {
      ...cur,
      shippingAddress: cleanAddr,
      history: nextHistory,
      updatedAt: nowIso,
    };
  } catch (error) {
    if (error instanceof Error && (error.message.includes('송장') || error.message.includes('주소') || error.message.includes('주문을'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * 고객 주문 셀프서비스 — 관리자가 송장번호를 등록하기 전까지만 취소/환불 가능
 */
export async function cancelCustomerOrderFirestore(
  orderId: string,
  reason?: string,
  couriers?: Courier[],
): Promise<OrderRecord> {
  const path = `orders/${orderId}`;
  const cleanReason = s(reason, 300) || '고객 주문 취소/환불 요청';
  try {
    const refDoc = doc(db, 'orders', orderId);
    const snap = await getDoc(refDoc);
    if (!snap.exists()) throw new Error('주문을 찾을 수 없습니다.');
    const cur = docToOrder(snap.data(), couriers);
    const hasTracking = Boolean(cur.shipment?.trackingNo?.trim());
    if (hasTracking || !['READY', 'VIRTUAL_ACCOUNT_ISSUED', 'PAID', 'PREPARING'].includes(cur.status)) {
      throw new Error('송장 등록(출고)이 완료되었거나 이미 처리된 주문은 취소/환불할 수 없습니다.');
    }
    const nowIso = new Date().toISOString();
    const nextCancel = { reason: cleanReason, at: nowIso, amount: cur.totalAmount };
    const nextHistory = [
      ...cur.history,
      { at: nowIso, status: 'CANCELLED' as const, note: cleanReason, by: 'customer' as const },
    ].slice(-50);

    await updateDoc(refDoc, {
      status: 'CANCELLED',
      cancel: nextCancel,
      history: nextHistory,
      updatedAt: serverTimestamp(),
    });
    return {
      ...cur,
      status: 'CANCELLED',
      cancel: nextCancel,
      history: nextHistory,
      updatedAt: nowIso,
    };
  } catch (error) {
    if (error instanceof Error && (error.message.includes('송장') || error.message.includes('주문을'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * 송장이 등록된 주문들을 택배사 API로 일괄 조회하여 배송중(SHIPPED) / 배송완료(DELIVERED) 상태를 Firestore에 자동 동기화
 */
export async function syncOrdersTrackingStatusFirestore(
  orders: OrderRecord[],
  actor: 'admin' | 'customer',
  force = false,
): Promise<{
  orders: OrderRecord[];
  trackingMap: Record<string, TrackingLookupResult>;
  updatedCount: number;
}> {
  const candidates = orders.filter(
    (o) =>
      Boolean(o.shipment?.courier && o.shipment?.trackingNo?.trim()) &&
      ['PAID', 'PREPARING', 'SHIPPED', 'DELIVERED'].includes(o.status),
  );
  if (candidates.length === 0) {
    return { orders, trackingMap: {}, updatedCount: 0 };
  }

  const trackingMap = await trackBatchShipments(
    candidates.map((o) => ({
      orderId: o.orderId,
      courier: o.shipment!.courier,
      trackingNo: o.shipment!.trackingNo,
    })),
    force,
  );

  let updatedCount = 0;
  const nextOrders = [...orders];

  for (let idx = 0; idx < nextOrders.length; idx++) {
    const o = nextOrders[idx];
    const t = trackingMap[o.orderId];
    if (!t || !t.ok || !o.shipment?.trackingNo) continue;

    const nowIso = new Date().toISOString();
    if (t.derivedStatus === 'DELIVERED' && o.status !== 'DELIVERED') {
      // Customer rule permits SHIPPED -> DELIVERED; Admin rule permits PAID/PREPARING/SHIPPED -> DELIVERED
      if (actor === 'customer' && o.status !== 'SHIPPED') continue;
      const nextShipment = {
        ...o.shipment,
        shippedAt: o.shipment.shippedAt || t.shippedAt || nowIso,
        deliveredAt: t.deliveredAt || nowIso,
      };
      const nextHistory = [
        ...o.history,
        {
          at: nowIso,
          status: 'DELIVERED' as const,
          note: '택배사 배달완료 자동 추적 반영',
          by: 'system' as const,
        },
      ].slice(-50);
      try {
        await updateDoc(doc(db, 'orders', o.orderId), {
          status: 'DELIVERED',
          shipment: nextShipment,
          history: nextHistory,
          updatedAt: serverTimestamp(),
        });
        nextOrders[idx] = {
          ...o,
          status: 'DELIVERED',
          shipment: nextShipment,
          history: nextHistory,
          updatedAt: nowIso,
        };
        updatedCount++;
      } catch {
        // Ignore transient write conflict
      }
    } else if (
      actor === 'admin' &&
      t.derivedStatus === 'SHIPPED' &&
      ['PAID', 'PREPARING'].includes(o.status)
    ) {
      const nextShipment = {
        ...o.shipment,
        shippedAt: o.shipment.shippedAt || t.shippedAt || nowIso,
      };
      const nextHistory = [
        ...o.history,
        {
          at: nowIso,
          status: 'SHIPPED' as const,
          note: '택배사 집하/배송중 자동 추적 반영',
          by: 'system' as const,
        },
      ].slice(-50);
      try {
        await updateDoc(doc(db, 'orders', o.orderId), {
          status: 'SHIPPED',
          shipment: nextShipment,
          history: nextHistory,
          updatedAt: serverTimestamp(),
        });
        nextOrders[idx] = {
          ...o,
          status: 'SHIPPED',
          shipment: nextShipment,
          history: nextHistory,
          updatedAt: nowIso,
        };
        updatedCount++;
      } catch {
        // Ignore transient write conflict
      }
    }
  }

  return { orders: nextOrders, trackingMap, updatedCount };
}

// ── Admin Users / Customers Management (Admin-Only) ──

function docToUserProfile(id: string, d: Record<string, any>): UserProfile {
  return {
    uid: String(d.uid || id),
    memberId: typeof d.memberId === 'string' && d.memberId ? d.memberId : undefined,
    authProvider: d.authProvider || undefined,
    email: String(d.email || ''),
    displayName: String(d.displayName || d.memberId || '고객'),
    photoURL: d.photoURL || undefined,
    phone: String(d.phone || ''),
    membershipStatus: normalizeMembershipTier(d.membershipStatus),
    membershipNote: typeof d.membershipNote === 'string' ? d.membershipNote : undefined,
    membershipUpdatedAt: typeof d.membershipUpdatedAt === 'string' ? d.membershipUpdatedAt : undefined,
    pricingOverride: d.pricingOverride ? sanitizePricingOverride(d.pricingOverride) : undefined,
    tierPopupSeen: Boolean(d.tierPopupSeen),
    shippingAddress: d.shippingAddress || undefined,
    cart: Array.isArray(d.cart) ? d.cart : [],
    createdAt: d.createdAt ? tsToIso(d.createdAt) : undefined,
    updatedAt: d.updatedAt ? tsToIso(d.updatedAt) : undefined,
  };
}

export async function fetchUsersCountAdmin(): Promise<number> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(500)));
    return snap.size;
  } catch {
    return 0;
  }
}

export async function fetchAllUsersAdmin(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const snap = await getDocs(query(collection(db, path), limit(500)));
    return snap.docs
      .map((d) => docToUserProfile(d.id, d.data()))
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateUserMembershipAdmin(
  uid: string,
  params: {
    membershipStatus: MembershipStatus;
    membershipNote?: string;
    pricingOverride?: CustomerPricingOverride;
  },
): Promise<{
  membershipStatus: MembershipStatus;
  membershipNote: string;
  membershipUpdatedAt: string;
  pricingOverride?: CustomerPricingOverride;
}> {
  const path = `users/${uid}`;
  const membershipStatus: MembershipStatus = normalizeMembershipTier(params.membershipStatus);
  const membershipNote = s(params.membershipNote, 500);
  const membershipUpdatedAt = new Date().toISOString();
  const pricingOverride = params.pricingOverride
    ? sanitizePricingOverride(params.pricingOverride)
    : undefined;
  try {
    await updateDoc(doc(db, 'users', uid), {
      membershipStatus,
      membershipNote,
      membershipUpdatedAt,
      ...(pricingOverride ? { pricingOverride } : {}),
      updatedAt: serverTimestamp(),
    });
    return { membershipStatus, membershipNote, membershipUpdatedAt, pricingOverride };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function bulkUpdateUsersMembershipAdmin(
  uids: string[],
  params: {
    membershipStatus?: MembershipStatus;
    pricingOverride?: CustomerPricingOverride;
  },
): Promise<number> {
  const uniqueUids = Array.from(new Set(uids.filter(Boolean)));
  if (uniqueUids.length === 0) return 0;
  const membershipUpdatedAt = new Date().toISOString();
  const pricingOverride = params.pricingOverride
    ? sanitizePricingOverride(params.pricingOverride)
    : undefined;
  try {
    const CHUNK = 400;
    for (let i = 0; i < uniqueUids.length; i += CHUNK) {
      const batch = writeBatch(db);
      for (const uid of uniqueUids.slice(i, i + CHUNK)) {
        const patch: Record<string, any> = {
          membershipUpdatedAt,
          updatedAt: serverTimestamp(),
        };
        if (params.membershipStatus) {
          patch.membershipStatus = normalizeMembershipTier(params.membershipStatus);
        }
        if (pricingOverride) {
          patch.pricingOverride = pricingOverride;
        }
        batch.update(doc(db, 'users', uid), patch);
      }
      await batch.commit();
    }
    return uniqueUids.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'users');
  }
}

export async function updatePricingDisplayAdmin(
  next: Partial<PricingDisplaySettings>,
): Promise<PricingDisplaySettings> {
  const path = 'settings/shop';
  try {
    const current = await fetchShopSettings();
    const merged = sanitizePricingDisplay({
      ...(current.pricingDisplay ?? DEFAULT_PRICING_DISPLAY),
      ...next,
    });
    const saved = await saveShopSettingsFirestore({
      ...current,
      pricingDisplay: merged,
    });
    return saved.pricingDisplay ?? merged;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
