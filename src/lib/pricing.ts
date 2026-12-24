import type {
  ActiveMembershipTier,
  CustomerPricingOverride,
  ExposedMemberPriceType,
  MemberPricingType,
  MembershipStatus,
  MemberTier,
  PricingDisplaySettings,
  ProductTierPriceRule,
  ProductTierPricingMap,
  TierPricingRule,
  TierRuleMode,
  TierRulesMap,
} from '../types';

export const MEMBER_TIERS: MemberTier[] = ['basic', 'welcome', 'premium', 'vip'];

export const ALL_MEMBERSHIP_STAGES: ActiveMembershipTier[] = [
  'guest',
  'basic',
  'welcome',
  'premium',
  'vip',
];

export const MEMBERSHIP_STAGE_LABEL: Record<ActiveMembershipTier, string> = {
  guest: '비회원',
  basic: '회원(베이직)',
  welcome: '회원(웰컴)',
  premium: '회원(프리미엄)',
  vip: '회원(VIP)',
};

export const MEMBERSHIP_STAGE_SHORT_LABEL: Record<ActiveMembershipTier, string> = {
  guest: '비회원',
  basic: '베이직',
  welcome: '웰컴',
  premium: '프리미엄',
  vip: 'VIP',
};

export const DEFAULT_TIER_DISCOUNT_RATES: Record<MemberTier, number> = {
  basic: 5,
  welcome: 10,
  premium: 20,
  vip: 30,
};

export const DEFAULT_TIER_RULES: TierRulesMap = {
  basic: { mode: 'rate', discountRate: 5, discountAmount: 0 },
  welcome: { mode: 'rate', discountRate: 10, discountAmount: 0 },
  premium: { mode: 'rate', discountRate: 20, discountAmount: 0 },
  vip: { mode: 'rate', discountRate: 30, discountAmount: 0 },
};

export const DEFAULT_PRICING_DISPLAY: PricingDisplaySettings = {
  guestView: 'retail_only',
  memberView: 'both',
  tierRules: DEFAULT_TIER_RULES,
  memberPricingType: 'discount_rate',
  memberDiscountRate: 5,
};

export const DEFAULT_CUSTOMER_PRICING_OVERRIDE: CustomerPricingOverride = {
  mode: 'common',
  type: 'discount_rate',
  discountRate: 5,
};

export interface ProductPricingInput {
  price: number;
  memberPrice?: number;
  exposedMemberPriceType?: ExposedMemberPriceType;
  exposedMemberPrice?: number;
  exposedMemberDiscountRate?: number;
  tierPricing?: ProductTierPricingMap;
}

export function normalizeMembershipTier(
  raw?: MembershipStatus | string | boolean | null,
): ActiveMembershipTier {
  if (typeof raw === 'boolean') {
    return raw ? 'basic' : 'guest';
  }
  if (raw === 'basic' || raw === 'welcome' || raw === 'premium' || raw === 'vip') {
    return raw;
  }
  // Legacy 'member' records seamlessly normalize to 'basic'
  if (raw === 'member') {
    return 'basic';
  }
  return 'guest';
}

export function isActiveMemberTier(
  tierOrStatus?: MembershipStatus | string | boolean | null,
): tierOrStatus is MemberTier {
  return normalizeMembershipTier(tierOrStatus) !== 'guest';
}

export function clampDiscountRate(rate: number | undefined | null): number {
  const n = Math.round(Number(rate ?? 0));
  if (!Number.isFinite(n) || n < 0) return 0;
  if (n > 99) return 99;
  return n;
}

export function clampDiscountAmount(amount: number | undefined | null): number {
  const n = Math.round(Number(amount ?? 0));
  if (!Number.isFinite(n) || n < 0) return 0;
  if (n > 100_000_000) return 100_000_000;
  return n;
}

export function sanitizeTierRule(
  raw: Partial<TierPricingRule> | undefined | null,
  fallbackTier: MemberTier,
): TierPricingRule {
  const def = DEFAULT_TIER_RULES[fallbackTier];
  const mode: TierRuleMode =
    raw?.mode === 'price' || raw?.mode === 'eagles' || raw?.mode === 'rate'
      ? raw.mode
      : def.mode;
  const discountRate =
    raw?.discountRate !== undefined && raw?.discountRate !== null
      ? clampDiscountRate(raw.discountRate)
      : def.discountRate;
  const discountAmount = clampDiscountAmount(raw?.discountAmount ?? def.discountAmount);
  return { mode, discountRate, discountAmount };
}

export function sanitizeTierRulesMap(
  raw?: Partial<Record<MemberTier, Partial<TierPricingRule>>> | null,
): TierRulesMap {
  return {
    basic: sanitizeTierRule(raw?.basic, 'basic'),
    welcome: sanitizeTierRule(raw?.welcome, 'welcome'),
    premium: sanitizeTierRule(raw?.premium, 'premium'),
    vip: sanitizeTierRule(raw?.vip, 'vip'),
  };
}

export function sanitizeProductTierPricing(
  raw?: Partial<Record<MemberTier, Partial<ProductTierPriceRule>>> | null,
): ProductTierPricingMap | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: ProductTierPricingMap = {};
  let hasCustom = false;
  for (const tier of MEMBER_TIERS) {
    const entry = raw[tier];
    if (!entry || typeof entry !== 'object') continue;
    const mode: ExposedMemberPriceType =
      entry.mode === 'rate' || entry.mode === 'price' ? entry.mode : 'common';
    const discountRate = clampDiscountRate(entry.discountRate ?? DEFAULT_TIER_DISCOUNT_RATES[tier]);
    const price = clampDiscountAmount(entry.price ?? 0);
    if (mode !== 'common' || price > 0) {
      hasCustom = true;
    }
    out[tier] = { mode, discountRate, price };
  }
  return hasCustom ? out : undefined;
}

export function sanitizePricingOverride(
  raw?: Partial<CustomerPricingOverride> | null,
): CustomerPricingOverride {
  const mode = raw?.mode === 'special' ? 'special' : 'common';
  const type: MemberPricingType = raw?.type === 'eagles' ? 'eagles' : 'discount_rate';
  const discountRate = clampDiscountRate(raw?.discountRate ?? 5);
  return { mode, type, discountRate };
}

export function calculateDiscountedPrice(retailPrice: number, discountRate: number): number {
  const retail = Math.max(0, Number(retailPrice || 0));
  if (retail <= 0) return 0;
  const rate = clampDiscountRate(discountRate);
  if (rate <= 0) return retail;
  return Math.max(0, Math.round((retail * (100 - rate)) / 100));
}

export function calculatePriceWithAmountOff(retailPrice: number, discountAmount: number): number {
  const retail = Math.max(0, Math.round(Number(retailPrice || 0)));
  if (retail <= 0) return 0;
  const amt = clampDiscountAmount(discountAmount);
  if (amt <= 0) return retail;
  const minFloor = retail >= 100 ? 100 : 1;
  return Math.min(retail, Math.max(minFloor, retail - amt));
}

export function getTierRules(pricingDisplay?: PricingDisplaySettings): TierRulesMap {
  return sanitizeTierRulesMap(pricingDisplay?.tierRules);
}

export function formatTierRuleBenefit(rule: TierPricingRule): string {
  if (rule.mode === 'eagles') {
    return '이글스 가격';
  }
  if (rule.mode === 'price') {
    return rule.discountAmount > 0
      ? `${rule.discountAmount.toLocaleString('ko-KR')}원 할인`
      : '할인 없음';
  }
  return rule.discountRate > 0 ? `${rule.discountRate}% 할인` : '할인 없음 (0%)';
}

export function previewTierSamplePrice(sampleRetail: number, rule: TierPricingRule, sampleEagles = 70000): number {
  if (rule.mode === 'eagles') return sampleEagles;
  if (rule.mode === 'price') return calculatePriceWithAmountOff(sampleRetail, rule.discountAmount);
  return calculateDiscountedPrice(sampleRetail, rule.discountRate);
}

export interface EffectiveMemberPricingRule {
  /** 현재 고객의 정규화된 5단계 등급 */
  tier: ActiveMembershipTier;
  /** 'guest': 비회원(일반가), 'common': 회원(단계별/제품별 회원가) */
  source: 'guest' | 'common';
  /** 실제 가격 산정 방식 */
  type: 'retail' | 'discount_rate' | 'discount_price' | 'eagles';
  /** 할인율 % (discount_rate일 때 유효) */
  discountRate: number;
  /** 정액 할인 금액 원 (discount_price일 때 유효) */
  discountAmount: number;
  /** 외부 쇼핑몰 가격 옆 명칭 */
  priceLabel: string;
  /** 관리자 내부 요약 문구 */
  summaryLabel: string;
  /** 외부 쇼핑몰 마이페이지·장바구니·결제 자격 문구 */
  appliedLabel: string;
}

export function getCommonMemberPolicy(
  pricingDisplay?: PricingDisplaySettings,
  tier: MemberTier = 'basic',
): {
  type: MemberPricingType;
  mode: TierRuleMode;
  discountRate: number;
  discountAmount: number;
  tierRules: TierRulesMap;
  summaryLabel: string;
  allTiersSummaryLabel: string;
} {
  const tierRules = getTierRules(pricingDisplay);
  const rule = tierRules[tier];
  const type: MemberPricingType = rule.mode === 'eagles' ? 'eagles' : 'discount_rate';
  const summaryLabel = `${MEMBERSHIP_STAGE_SHORT_LABEL[tier]} ${formatTierRuleBenefit(rule)}`;
  const allTiersSummaryLabel = MEMBER_TIERS.map(
    (t) => `${MEMBERSHIP_STAGE_SHORT_LABEL[t]} ${formatTierRuleBenefit(tierRules[t])}`,
  ).join(' · ');

  return {
    type,
    mode: rule.mode,
    discountRate: rule.discountRate,
    discountAmount: rule.discountAmount,
    tierRules,
    summaryLabel,
    allTiersSummaryLabel,
  };
}

export interface ResolvedExposedMemberPrice {
  /** 대상 회원 등급 */
  tier: MemberTier;
  /** 최종 노출회원가 (원) — 0이면 미설정 */
  price: number;
  /** 산정 출처 */
  source:
    | 'tier_product_price'
    | 'tier_product_rate'
    | 'product_price'
    | 'product_rate'
    | 'common_eagles'
    | 'common_price'
    | 'common_rate';
  /** 일반가 대비 할인율 (%) */
  discountRate: number;
  /** 관리자 표기용 짧은 설명 */
  adminSourceLabel: string;
}

/**
 * 제품별 + 회원 등급별 노출회원가를 산출합니다.
 * 우선순위:
 * 1) 제품별 단계별(tierPricing[tier]) 개별 할인가격('price') 또는 개별 할인율('rate')
 * 2) 제품별 단일 노출회원가 오버라이드(exposedMemberPriceType === 'price' | 'rate')
 * 3) 전체 등급별 기본 할인 정책(tierRules[tier]: 베이직 5% / 웰컴 10% / 프리미엄 20% / VIP 30% 등)
 */
export function resolveExposedMemberPrice(
  product: ProductPricingInput,
  pricingDisplay?: PricingDisplaySettings,
  tier: MemberTier = 'basic',
): ResolvedExposedMemberPrice {
  const retail = Math.max(0, Number(product.price || 0));
  const eagles = Math.max(0, Number(product.memberPrice || 0));

  // 1) 제품별 단계별 개별 설정 확인
  const tierOverride = product.tierPricing?.[tier];
  if (tierOverride?.mode === 'price') {
    const direct = Math.max(0, Math.round(Number(tierOverride.price || 0)));
    if (direct > 0) {
      const pct = retail > 0 && direct < retail ? Math.round(((retail - direct) / retail) * 100) : 0;
      return {
        tier,
        price: direct,
        source: 'tier_product_price',
        discountRate: pct,
        adminSourceLabel: pct > 0 ? `단계 직접가 (${pct}%↓)` : '단계 직접가',
      };
    }
  }
  if (tierOverride?.mode === 'rate') {
    const rate = clampDiscountRate(tierOverride.discountRate ?? 0);
    const computed = retail > 0 ? calculateDiscountedPrice(retail, rate) : 0;
    return {
      tier,
      price: computed,
      source: 'tier_product_rate',
      discountRate: rate,
      adminSourceLabel: `단계 개별 ${rate}%↓`,
    };
  }

  // 2) 레거시/공통 단일 제품 오버라이드 확인
  const mode: ExposedMemberPriceType =
    product.exposedMemberPriceType === 'price' || product.exposedMemberPriceType === 'rate'
      ? product.exposedMemberPriceType
      : 'common';

  if (mode === 'price') {
    const direct = Math.max(0, Math.round(Number(product.exposedMemberPrice || 0)));
    if (direct > 0) {
      const pct = retail > 0 && direct < retail ? Math.round(((retail - direct) / retail) * 100) : 0;
      return {
        tier,
        price: direct,
        source: 'product_price',
        discountRate: pct,
        adminSourceLabel: pct > 0 ? `제품 고정가 (${pct}%↓)` : '제품 고정가',
      };
    }
  }

  if (mode === 'rate') {
    const rate = clampDiscountRate(product.exposedMemberDiscountRate ?? 0);
    const computed = retail > 0 ? calculateDiscountedPrice(retail, rate) : 0;
    return {
      tier,
      price: computed,
      source: 'product_rate',
      discountRate: rate,
      adminSourceLabel: rate > 0 ? `제품 고정 ${rate}%↓` : '제품 고정 0%',
    };
  }

  // 3) 글로벌 단계별 정책 적용
  const tierRules = getTierRules(pricingDisplay);
  const rule = tierRules[tier];

  if (rule.mode === 'eagles') {
    const pct =
      retail > 0 && eagles > 0 && eagles < retail
        ? Math.round(((retail - eagles) / retail) * 100)
        : 0;
    return {
      tier,
      price: eagles,
      source: 'common_eagles',
      discountRate: pct,
      adminSourceLabel: eagles > 0 ? (pct > 0 ? `이글스 (${pct}%↓)` : '이글스') : '미설정',
    };
  }

  if (rule.mode === 'price') {
    const computed = retail > 0 ? calculatePriceWithAmountOff(retail, rule.discountAmount) : 0;
    const pct =
      retail > 0 && computed > 0 && computed < retail
        ? Math.round(((retail - computed) / retail) * 100)
        : 0;
    return {
      tier,
      price: computed,
      source: 'common_price',
      discountRate: pct,
      adminSourceLabel:
        rule.discountAmount > 0
          ? `${MEMBERSHIP_STAGE_SHORT_LABEL[tier]} -${rule.discountAmount.toLocaleString('ko-KR')}원`
          : `${MEMBERSHIP_STAGE_SHORT_LABEL[tier]} 0원 할인`,
    };
  }

  const computed = retail > 0 ? calculateDiscountedPrice(retail, rule.discountRate) : 0;
  return {
    tier,
    price: computed,
    source: 'common_rate',
    discountRate: rule.discountRate,
    adminSourceLabel: `${MEMBERSHIP_STAGE_SHORT_LABEL[tier]} ${rule.discountRate}%↓`,
  };
}

export function resolveAllTierPrices(
  product: ProductPricingInput,
  pricingDisplay?: PricingDisplaySettings,
): Record<MemberTier, ResolvedExposedMemberPrice> {
  return {
    basic: resolveExposedMemberPrice(product, pricingDisplay, 'basic'),
    welcome: resolveExposedMemberPrice(product, pricingDisplay, 'welcome'),
    premium: resolveExposedMemberPrice(product, pricingDisplay, 'premium'),
    vip: resolveExposedMemberPrice(product, pricingDisplay, 'vip'),
  };
}

/**
 * 5단계 등급(비회원 / 베이직 / 웰컴 / 프리미엄 / VIP)에 따른 가격 규칙을 반환합니다.
 */
export function resolveEffectiveMemberRule(
  tierOrIsMember: MembershipStatus | boolean | null | undefined,
  pricingDisplay?: PricingDisplaySettings,
): EffectiveMemberPricingRule {
  const tier = normalizeMembershipTier(tierOrIsMember);
  if (tier === 'guest') {
    return {
      tier: 'guest',
      source: 'guest',
      type: 'retail',
      discountRate: 0,
      discountAmount: 0,
      priceLabel: '',
      summaryLabel: '비회원 · 일반가 (0%)',
      appliedLabel: '비회원 (일반가 적용)',
    };
  }

  const tierRules = getTierRules(pricingDisplay);
  const rule = tierRules[tier];
  const fullLabel = MEMBERSHIP_STAGE_LABEL[tier];
  const shortLabel = MEMBERSHIP_STAGE_SHORT_LABEL[tier];
  const benefit = formatTierRuleBenefit(rule);

  if (rule.mode === 'eagles') {
    return {
      tier,
      source: 'common',
      type: 'eagles',
      discountRate: 0,
      discountAmount: 0,
      priceLabel: `${shortLabel} 회원가`,
      summaryLabel: `${fullLabel} · 이글스 가격`,
      appliedLabel: `${fullLabel} · 회원가 적용`,
    };
  }

  if (rule.mode === 'price') {
    return {
      tier,
      source: 'common',
      type: 'discount_price',
      discountRate: 0,
      discountAmount: rule.discountAmount,
      priceLabel: `${shortLabel} 회원가`,
      summaryLabel: `${fullLabel} · ${benefit}`,
      appliedLabel: `${fullLabel} · ${benefit} 적용`,
    };
  }

  return {
    tier,
    source: 'common',
    type: 'discount_rate',
    discountRate: rule.discountRate,
    discountAmount: 0,
    priceLabel: `${shortLabel} 회원가`,
    summaryLabel: `${fullLabel} · ${benefit}`,
    appliedLabel: `${fullLabel} · ${benefit} 적용`,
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
  memberTier: ActiveMembershipTier;
  isLoggedIn: boolean;
  priceLabel: string;
  rule: EffectiveMemberPricingRule;
}

export function resolveUnitPrice(
  product: ProductPricingInput,
  tierOrIsMember: MembershipStatus | boolean | null | undefined,
  pricingDisplay?: PricingDisplaySettings,
): number {
  const retail = Math.max(0, Number(product.price || 0));
  const tier = normalizeMembershipTier(tierOrIsMember);
  if (tier === 'guest') return retail;
  const exposed = resolveExposedMemberPrice(product, pricingDisplay, tier);
  return exposed.price > 0 ? exposed.price : retail;
}

/**
 * 화면 가격 노출 규칙:
 * - 미로그인(!isLoggedIn): 비회원가(일반가)만 표시
 * - 로그인한 비회원 등급(isLoggedIn && tier === 'guest'): 비회원가와 베이직 회원가 혜택을 함께 표시 (결제 시 일반가 적용)
 * - 로그인한 회원(베이직 / 웰컴 / 프리미엄 / VIP): 해당 등급의 회원가 적용 및 표시
 */
export function getVisiblePrices(
  product: ProductPricingInput,
  tierOrIsMember: MembershipStatus | boolean | null | undefined,
  pricingDisplay?: PricingDisplaySettings,
  isLoggedIn?: boolean,
): VisiblePriceInfo {
  const normalizedTier = normalizeMembershipTier(tierOrIsMember);
  const loggedIn = isLoggedIn ?? normalizedTier !== 'guest';
  const effectiveTier: ActiveMembershipTier = loggedIn ? normalizedTier : 'guest';
  const effectiveIsMember = effectiveTier !== 'guest';

  const retailPrice = Math.max(0, Number(product.price || 0));
  const policy = pricingDisplay ?? DEFAULT_PRICING_DISPLAY;
  const rule = resolveEffectiveMemberRule(effectiveTier, policy);

  // 로그인한 회원은 본인 등급 가격을, 로그인한 비회원('guest' 등급)은 기본 'basic' 등급 회원가를 미리보기로 표시
  const targetPreviewTier: MemberTier = effectiveIsMember ? (effectiveTier as MemberTier) : 'basic';
  const exposed = resolveExposedMemberPrice(product, policy, targetPreviewTier);
  const memberPrice = exposed.price;
  const hasMemberPrice = memberPrice > 0 && (retailPrice <= 0 || memberPrice !== retailPrice);
  const activePrice = effectiveIsMember && memberPrice > 0 ? memberPrice : retailPrice;

  let showRetail = true;
  let showMember = false;

  if (!loggedIn) {
    showRetail = true;
    showMember = false;
  } else if (effectiveIsMember) {
    if (policy.memberView === 'member_only' && hasMemberPrice) {
      showRetail = false;
      showMember = true;
    } else {
      showRetail = retailPrice > 0;
      showMember = hasMemberPrice;
    }
  } else {
    showRetail = true;
    showMember = hasMemberPrice;
  }

  const discountRate =
    retailPrice > 0 && memberPrice > 0 && memberPrice < retailPrice
      ? Math.round(((retailPrice - memberPrice) / retailPrice) * 100)
      : 0;

  const priceLabel = effectiveIsMember
    ? rule.priceLabel
    : `${MEMBERSHIP_STAGE_SHORT_LABEL.basic} 회원가`;

  return {
    retailPrice,
    memberPrice,
    hasMemberPrice,
    activePrice,
    showRetail,
    showMember,
    discountRate,
    isMember: effectiveIsMember,
    memberTier: effectiveTier,
    isLoggedIn: loggedIn,
    priceLabel,
    rule,
  };
}
