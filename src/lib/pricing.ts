import type { PricingDisplaySettings } from '../types';

export const DEFAULT_PRICING_DISPLAY: PricingDisplaySettings = {
  guestView: 'retail_only',
  memberView: 'both',
};

export interface VisiblePriceInfo {
  retailPrice: number;
  memberPrice: number;
  hasMemberPrice: boolean;
  activePrice: number;
  showRetail: boolean;
  showMember: boolean;
  discountRate: number;
  isMember: boolean;
}

export function resolveUnitPrice(
  product: { price: number; memberPrice?: number },
  isMember: boolean,
): number {
  const retail = Number(product.price || 0);
  const member = Number(product.memberPrice || 0);
  if (isMember && member > 0) return member;
  return retail;
}

export function getVisiblePrices(
  product: { price: number; memberPrice?: number },
  isMember: boolean,
  pricingDisplay?: PricingDisplaySettings,
): VisiblePriceInfo {
  const retailPrice = Number(product.price || 0);
  const memberPrice = Number(product.memberPrice || 0) > 0 ? Number(product.memberPrice || 0) : 0;
  const hasMemberPrice = memberPrice > 0;
  const activePrice = isMember && hasMemberPrice ? memberPrice : retailPrice;
  const policy = pricingDisplay ?? DEFAULT_PRICING_DISPLAY;

  let showRetail = true;
  let showMember = false;

  if (isMember) {
    if (policy.memberView === 'member_only') {
      if (hasMemberPrice) {
        showRetail = false;
        showMember = true;
      } else {
        showRetail = true;
        showMember = false;
      }
    } else {
      showRetail = retailPrice > 0;
      showMember = hasMemberPrice;
    }
  } else {
    showRetail = true;
    showMember = policy.guestView === 'both' && hasMemberPrice;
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
    isMember,
  };
}
