import type {
  CustomerPricingOverride,
  ExposedMemberPriceType,
  MemberPricingType,
  PricingDisplaySettings,
} from '../types';

export const DEFAULT_PRICING_DISPLAY: PricingDisplaySettings = {
  guestView: 'both',
  memberView: 'both',
  memberPricingType: 'eagles',
  memberDiscountRate: 10,
};

export const DEFAULT_CUSTOMER_PRICING_OVERRIDE: CustomerPricingOverride = {
  mode: 'common',
  type: 'discount_rate',
  discountRate: 10,
};

export interface ProductPricingInput {
  price: number;
  memberPrice?: number;
  exposedMemberPriceType?: ExposedMemberPriceType;
  exposedMemberPrice?: number;
  exposedMemberDiscountRate?: number;
}

export function clampDiscountRate(rate: number | undefined | null): number {
  const n = Math.round(Number(rate ?? 0));
  if (!Number.isFinite(n) || n < 0) return 0;
  if (n > 99) return 99;
  return n;
}

export function sanitizePricingOverride(
  raw?: Partial<CustomerPricingOverride> | null,
): CustomerPricingOverride {
  const mode = raw?.mode === 'special' ? 'special' : 'common';
  const type: MemberPricingType = raw?.type === 'eagles' ? 'eagles' : 'discount_rate';
  const discountRate = clampDiscountRate(raw?.discountRate ?? 10);
  return { mode, type, discountRate };
}

export function calculateDiscountedPrice(retailPrice: number, discountRate: number): number {
  const retail = Math.max(0, Number(retailPrice || 0));
  if (retail <= 0) return 0;
  const rate = clampDiscountRate(discountRate);
  if (rate <= 0) return retail;
  return Math.max(0, Math.round((retail * (100 - rate)) / 100));
}

export interface EffectiveMemberPricingRule {
  /** 'guest': 비회원(일반가), 'common': 회원(공통/제품 노출회원가) */
  source: 'guest' | 'common';
  /** 실제 가격 산정 방식 */
  type: 'retail' | 'discount_rate' | 'eagles';
  /** 할인율 % (discount_rate일 때만 유효) */
  discountRate: number;
  /** 외부 쇼핑몰 가격 옆 명칭 */
  priceLabel: string;
  /** 관리자 내부 요약 문구 */
  summaryLabel: string;
  /** 외부 쇼핑몰 마이페이지·장바구니·결제 자격 문구 */
  appliedLabel: string;
}

export function getCommonMemberPolicy(pricingDisplay?: PricingDisplaySettings): {
  type: MemberPricingType;
  discountRate: number;
  summaryLabel: string;
} {
  const policy = pricingDisplay ?? DEFAULT_PRICING_DISPLAY;
  const type: MemberPricingType = policy.memberPricingType === 'discount_rate' ? 'discount_rate' : 'eagles';
  const discountRate = clampDiscountRate(policy.memberDiscountRate ?? 10);
  const summaryLabel =
    type === 'eagles'
      ? '이글스 가격'
      : discountRate > 0
        ? `일반가 ${discountRate}% 할인`
        : '할인 없음 (일반가)';
  return { type, discountRate, summaryLabel };
}

export interface ResolvedExposedMemberPrice {
  /** 최종 노출회원가 (원) — 0이면 미설정 */
  price: number;
  /** 산정 출처 */
  source: 'product_price' | 'product_rate' | 'common_eagles' | 'common_rate';
  /** 일반가 대비 할인율 (%) */
  discountRate: number;
  /** 관리자 표기용 짧은 설명 */
  adminSourceLabel: string;
}

/**
 * 제품별 노출회원가를 산출합니다.
 * 우선순위:
 * 1) 제품별 직접 할인가격 (exposedMemberPriceType === 'price' && exposedMemberPrice > 0)
 * 2) 제품별 % 할인율 (exposedMemberPriceType === 'rate')
 * 3) 공통회원가 기본 정책 (이글스 가격 또는 공통 할인율 %)
 */
export function resolveExposedMemberPrice(
  product: ProductPricingInput,
  pricingDisplay?: PricingDisplaySettings,
): ResolvedExposedMemberPrice {
  const retail = Math.max(0, Number(product.price || 0));
  const eagles = Math.max(0, Number(product.memberPrice || 0));
  const mode: ExposedMemberPriceType =
    product.exposedMemberPriceType === 'price' || product.exposedMemberPriceType === 'rate'
      ? product.exposedMemberPriceType
      : 'common';

  if (mode === 'price') {
    const direct = Math.max(0, Math.round(Number(product.exposedMemberPrice || 0)));
    if (direct > 0) {
      const pct = retail > 0 && direct < retail ? Math.round(((retail - direct) / retail) * 100) : 0;
      return {
        price: direct,
        source: 'product_price',
        discountRate: pct,
        adminSourceLabel: pct > 0 ? `직접입력 (${pct}%↓)` : '직접입력',
      };
    }
  }

  if (mode === 'rate') {
    const rate = clampDiscountRate(product.exposedMemberDiscountRate ?? 0);
    const computed = retail > 0 ? calculateDiscountedPrice(retail, rate) : 0;
    return {
      price: computed,
      source: 'product_rate',
      discountRate: rate,
      adminSourceLabel: rate > 0 ? `개별 ${rate}%↓` : '개별 0%',
    };
  }

  const common = getCommonMemberPolicy(pricingDisplay);
  if (common.type === 'eagles') {
    const pct = retail > 0 && eagles > 0 && eagles < retail
      ? Math.round(((retail - eagles) / retail) * 100)
      : 0;
    return {
      price: eagles,
      source: 'common_eagles',
      discountRate: pct,
      adminSourceLabel: eagles > 0 ? (pct > 0 ? `이글스 (${pct}%↓)` : '이글스') : '미설정',
    };
  }

  const computed = retail > 0 ? calculateDiscountedPrice(retail, common.discountRate) : 0;
  return {
    price: computed,
    source: 'common_rate',
    discountRate: common.discountRate,
    adminSourceLabel: common.discountRate > 0 ? `공통 ${common.discountRate}%↓` : '공통 0%',
  };
}

/**
 * 회원 / 비회원 자격에 따른 가격 규칙을 반환합니다. (사람별 개별 % 조정 없음)
 */
export function resolveEffectiveMemberRule(
  isMember: boolean,
  pricingDisplay?: PricingDisplaySettings,
): EffectiveMemberPricingRule {
  if (!isMember) {
    return {
      source: 'guest',
      type: 'retail',
      discountRate: 0,
      priceLabel: '',
      summaryLabel: '일반가 (0%)',
      appliedLabel: '비회원',
    };
  }

  const common = getCommonMemberPolicy(pricingDisplay);
  if (common.type === 'eagles') {
    return {
      source: 'common',
      type: 'eagles',
      discountRate: 0,
      priceLabel: '회원가',
      summaryLabel: '회원 · 이글스/노출회원가',
      appliedLabel: '회원 (회원가 적용)',
    };
  }
  return {
    source: 'common',
    type: 'discount_rate',
    discountRate: common.discountRate,
    priceLabel: '회원가',
    summaryLabel: `회원 · ${common.discountRate}% 할인`,
    appliedLabel: '회원 (회원가 적용)',
  };
}

export interface VisiblePriceInfo {
  retailPrice: number;
  memberPrice: number;
  hasMemberPrice: boolean;
  activePrice: number;
  showRetail: boolean;
  showMember: boolean;
  discountRate: number;
  isMember: boolean;
  isLoggedIn: boolean;
  priceLabel: string;
  rule: EffectiveMemberPricingRule;
}

export function resolveUnitPrice(
  product: ProductPricingInput,
  isMember: boolean,
  pricingDisplay?: PricingDisplaySettings,
): number {
  const retail = Math.max(0, Number(product.price || 0));
  if (!isMember) return retail;
  const exposed = resolveExposedMemberPrice(product, pricingDisplay);
  return exposed.price > 0 ? exposed.price : retail;
}

/**
 * 화면 가격 노출 규칙:
 * - 미로그인(!isLoggedIn): 비회원가(일반가)만 표시
 * - 로그인한 비회원(isLoggedIn && !isMember): 비회원가와 노출회원가(회원가) 모두 표시 (결제 시 일반가 적용)
 * - 로그인한 회원(isLoggedIn && isMember): 정해진 노출회원가(회원가) 적용 및 표시
 */
export function getVisiblePrices(
  product: ProductPricingInput,
  isMember: boolean,
  pricingDisplay?: PricingDisplaySettings,
  isLoggedIn?: boolean,
): VisiblePriceInfo {
  const loggedIn = isLoggedIn ?? isMember;
  const retailPrice = Math.max(0, Number(product.price || 0));
  const policy = pricingDisplay ?? DEFAULT_PRICING_DISPLAY;
  const effectiveIsMember = loggedIn && isMember;
  const rule = resolveEffectiveMemberRule(effectiveIsMember, policy);

  const exposed = resolveExposedMemberPrice(product, policy);
  const memberPrice = exposed.price;
  const hasMemberPrice = memberPrice > 0 && (retailPrice <= 0 || memberPrice !== retailPrice);
  const activePrice = effectiveIsMember && memberPrice > 0 ? memberPrice : retailPrice;

  let showRetail = true;
  let showMember = false;

  if (!loggedIn) {
    // 로그인 전: 무조건 비회원가만 표시
    showRetail = true;
    showMember = false;
  } else if (effectiveIsMember) {
    // 로그인 + 회원: 정해진 회원가 적용
    if (policy.memberView === 'member_only' && hasMemberPrice) {
      showRetail = false;
      showMember = true;
    } else {
      showRetail = retailPrice > 0;
      showMember = hasMemberPrice;
    }
  } else {
    // 로그인 + 비회원: 비회원가 + 회원가 모두 표시
    showRetail = true;
    showMember = hasMemberPrice;
  }

  const discountRate =
    retailPrice > 0 && memberPrice > 0 && memberPrice < retailPrice
      ? Math.round(((retailPrice - memberPrice) / retailPrice) * 100)
      : 0;

  return {
    retailPrice,
    memberPrice,
    hasMemberPrice,
    activePrice,
    showRetail,
    showMember,
    discountRate,
    isMember: effectiveIsMember,
    isLoggedIn: loggedIn,
    priceLabel: '회원가',
    rule,
  };
}
