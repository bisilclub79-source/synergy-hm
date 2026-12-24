export type Category =
  | 'Core Nutrition'
  | 'Fitness'
  | 'Skincare & Beauty'
  | 'Weight Management'
  | 'Microbiome'
  | 'L\'amara'
  | 'Package'
  | 'Accessories';

export const CATEGORIES: Category[] = [
  'Core Nutrition', 'Fitness', 'Skincare & Beauty', 'Weight Management', 'Microbiome', 'L\'amara', 'Package', 'Accessories',
];

export type ProductStatus = 'active' | 'soldout' | 'hidden';
export type ExposedMemberPriceType = 'common' | 'rate' | 'price';

/** 회원 4단계 등급 (비회원 제외) */
export type MemberTier = 'basic' | 'welcome' | 'premium' | 'vip';

/** 전체 5단계 고객 등급: 비회원 -> 회원(베이직) -> 회원(웰컴) -> 회원(프리미엄) -> 회원(VIP) */
export type ActiveMembershipTier = 'guest' | MemberTier;

/** Firestore 호환 등급 타입 ('member' 레거시 값은 'basic'으로 자동 매핑) */
export type MembershipStatus = ActiveMembershipTier | 'member';

/** 제품별 개별 단계 가격 오버라이드 */
export interface ProductTierPriceRule {
  mode: ExposedMemberPriceType; // 'common' = 공통 단계 할인 적용, 'rate' = 개별 % 할인율, 'price' = 개별 할인가격(원)
  discountRate?: number;
  price?: number;
}

export type ProductTierPricingMap = Partial<Record<MemberTier, ProductTierPriceRule>>;

/** 쇼핑몰 화면용 제품 요약 */
export interface Product {
  id: string;
  name: string;
  price: number;
  memberPrice?: number;
  exposedMemberPriceType?: ExposedMemberPriceType;
  exposedMemberPrice?: number;
  exposedMemberDiscountRate?: number;
  tierPricing?: ProductTierPricingMap;
  category: Category;
  retailPrice?: number;
  imageUrl?: string;
  status?: ProductStatus;
  englishName?: string;
  marketResearch?: {
    targetAudience: string;
    marketTrends: string;
    competitiveAdvantage: string;
  };
  details?: {
    shortDescription: string;
    keyBenefits: string[];
    ingredients: string;
    usage: string;
  };
}

/** 법적 분류 (상품 DB 필수 태깅) */
export type LegalType =
  | 'health'              // 건강기능식품
  | 'food'                // 일반식품
  | 'functionalCosmetic'  // 기능성화장품
  | 'cosmetic'            // 일반화장품
  | 'package'             // 혼합 패키지
  | 'accessory'           // 판매보조용품
  | 'unverified';         // 가이드 미수록 (라벨 확인 필요)

export const LEGAL_TYPES: LegalType[] = ['health', 'food', 'functionalCosmetic', 'cosmetic', 'package', 'accessory', 'unverified'];

export type ConcernTag =
  | 'fatigue'
  | 'men'
  | 'eye'
  | 'diet'
  | 'skin'
  | 'gut'
  | 'bone'
  | 'antioxidant'
  | 'energy'
  | 'body';

export interface IngredientItem {
  name: string;
  amount?: string;
  note?: string;
}

export interface NutritionItem {
  name: string;
  amount: string;
  pct?: number;
}

export interface PackageComponent {
  id?: string;
  name: string;
  qty: number;
}

export interface ProductInfo {
  legalType: LegalType;
  englishName?: string;
  badge?: string;
  spec?: string;
  headline: string;
  targets: string[];
  ingredients: IngredientItem[];
  /** 건강기능식품: 식약처 인정 기능성 문구 / 그 외: 허용 소구점 */
  claims: string[];
  features?: string[];
  usage?: string;
  nutrition?: NutritionItem[];
  faq?: { q: string; a: string }[];
  cautions?: string[];
  /** 오픈 전 실물 라벨·본사 가이드북 대조 필요 항목 (내부용) */
  verify?: string[];
  globalMap?: { name: string; note: string };
  components?: PackageComponent[];
  crossSell?: string[];
  concerns?: ConcernTag[];
  /** 제품 검색(상담) 매칭용 키워드·동의어 */
  keywords?: string[];
}

/** 관리자에서 편집하는 제품 마스터 레코드 (Firestore 저장 단위) */
export interface CatalogItem extends ProductInfo {
  id: string;
  name: string;
  price: number;
  memberPrice?: number;
  exposedMemberPriceType?: ExposedMemberPriceType;
  exposedMemberPrice?: number;
  exposedMemberDiscountRate?: number;
  tierPricing?: ProductTierPricingMap;
  category: Category;
  imageUrl?: string;
  imageStoragePath?: string;
  gallery?: string[];
  status: ProductStatus;
  sortOrder: number;
  createdAt?: string;
  updatedAt?: string;
}

export type GuestPriceVisibility = 'retail_only' | 'both';
export type MemberPriceVisibility = 'member_only' | 'both';
export type MemberPricingType = 'discount_rate' | 'eagles';
export type CustomerPricingMode = 'common' | 'special';

/** 단계별 공통 할인 적용 방식: 'rate'(% 할인율), 'price'(할인가격 원 차감), 'eagles'(이글스 가격) */
export type TierRuleMode = 'rate' | 'price' | 'eagles';

export interface TierPricingRule {
  mode: TierRuleMode;
  /** 일반가 대비 할인율 (0~99 정수 %) */
  discountRate: number;
  /** 일반가에서 차감할 할인 가격 (0~100,000,000 원) */
  discountAmount: number;
}

export type TierRulesMap = Record<MemberTier, TierPricingRule>;

export interface CustomerPricingOverride {
  /** 'common' = 공통회원가 적용(특별 적용 비활성), 'special' = 개인 특별 적용 활성(공통회원가 비활성) */
  mode: CustomerPricingMode;
  /** 특별 적용 시 가격 방식: 'discount_rate'(일반가 대비 할인율 %) 또는 'eagles'(이글스 가격) */
  type: MemberPricingType;
  /** 특별 적용 할인율 (0~99 정수 %) */
  discountRate: number;
}

export interface PricingDisplaySettings {
  guestView: GuestPriceVisibility;
  memberView: MemberPriceVisibility;
  /** 단계별(베이직·웰컴·프리미엄·VIP) 기본 할인율(%) 또는 할인가격(원) 설정 */
  tierRules?: TierRulesMap;
  /** 레거시 호환: 공통회원가 적용 방식 */
  memberPricingType?: MemberPricingType;
  /** 레거시 호환: 공통회원가 할인율 */
  memberDiscountRate?: number;
}

/** PortOne V2 브라우저 SDK 공개 식별자 (API/Webhook Secret 제외) */
export interface PortOnePublicConfig {
  storeId: string;
  channelKey: string;
  tossChannelKey?: string;
  paycoChannelKey?: string;
  identityChannelKey?: string;
}

/** 검색엔진 최적화(SEO) 및 구글·네이버 소유확인 설정 */
export interface SeoSettings {
  /** 대표 도메인 (예: https://synergyhm.co.kr) — 미입력 시 접속 주소 자동 사용 */
  siteUrl: string;
  /** 검색 결과 제목 (<title>, og:title) */
  title: string;
  /** 검색 결과 요약 설명 (<meta name="description">, og:description) */
  description: string;
  /** 대표 검색 키워드 (쉼표 구분) */
  keywords: string;
  /** SNS · 검색 공유 대표 이미지 URL (og:image) */
  ogImage: string;
  /** 구글 서치콘솔 소유확인 메타태그 content 값 */
  googleVerification: string;
  /** 네이버 서치어드바이저 소유확인 메타태그 content 값 */
  naverVerification: string;
  /** 선택: 구글 HTML 소유확인 파일명 (예: google1234abcd.html) */
  googleHtmlFile: string;
  /** 선택: 네이버 HTML 소유확인 파일명 (예: naver1234abcd.html) */
  naverHtmlFile: string;
}

/** 쇼핑몰 공개 설정 */
export interface ShopConfig {
  shop: {
    name: string;
    companyName: string;
    ceo: string;
    businessNo: string;
    mailOrderNo: string;
    healthFoodNo: string;
    address: string;
    csPhone: string;
    csEmail: string;
    csHours: string;
    privacyOfficer: string;
  };
  shipping: {
    fee: number;
    freeThreshold: number;
    jejuExtraFee: number;
    returnFee: number;
  };
  assistant: {
    greeting: string;
    suggestions: string[];
    faqs: StoreFaq[];
  };
  pricingDisplay?: PricingDisplaySettings;
  seo?: SeoSettings;
  paymentMode: 'portone' | 'mock';
  portonePublic?: PortOnePublicConfig;
}

export interface FullShopSettings extends ShopConfig {
  shipping: ShopConfig['shipping'] & {
    defaultCourier: string;
    couriers: Courier[];
    exchangeInfo: string;
  };
}

export interface StoreFaq {
  id: string;
  q: string;
  a: string;
  keywords: string[];
}

export interface ShippingAddress {
  zip: string;
  address1: string;
  address2: string;
  memo: string;
}

export type KoreanAppProvider = 'kakao' | 'naver' | 'toss' | 'pass';

export type AuthProviderType =
  | 'password'
  | 'google'
  | 'apple'
  | 'emailLink'
  | KoreanAppProvider;

export interface UserProfile {
  uid: string;
  memberId?: string;
  authProvider?: AuthProviderType;
  email: string;
  displayName: string;
  photoURL?: string;
  phone?: string;
  membershipStatus?: MembershipStatus;
  membershipNote?: string;
  membershipUpdatedAt?: string;
  pricingOverride?: CustomerPricingOverride;
  tierPopupSeen?: boolean;
  shippingAddress?: ShippingAddress;
  cart?: { id: string; qty: number }[];
  createdAt?: string;
  updatedAt?: string;
}

export type OrderStatus =
  | 'READY'
  | 'VIRTUAL_ACCOUNT_ISSUED'
  | 'PAID'
  | 'PREPARING'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'FAILED';

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  READY: '결제대기',
  VIRTUAL_ACCOUNT_ISSUED: '입금대기',
  PAID: '결제완료',
  PREPARING: '배송준비중',
  SHIPPED: '배송중',
  DELIVERED: '배송완료',
  CANCELLED: '취소/환불',
  FAILED: '결제실패',
};

export interface OrderRecord {
  orderId: string;
  userId: string;
  orderName: string;
  items: { id: string; name: string; unitPrice: number; qty: number }[];
  subtotal: number;
  shipping: number;
  totalAmount: number;
  currency: 'KRW';
  payMethod: 'CARD' | 'EASY_PAY' | 'TRANSFER' | 'VIRTUAL_ACCOUNT';
  customer: { name: string; phone: string; email: string };
  shippingAddress: ShippingAddress;
  status: OrderStatus;
  mode: 'portone' | 'mock';
  pgTxId?: string;
  shipment?: { courier: string; trackingNo: string; shippedAt?: string; deliveredAt?: string };
  trackingUrl?: string;
  history: { at: string; status: OrderStatus; note?: string; by?: 'system' | 'admin' | 'customer' }[];
  adminMemo?: string;
  cancel?: { reason: string; at: string; amount: number };
  paidAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Courier {
  code: string;
  name: string;
  trackingUrl: string;
  enabled: boolean;
}
