import type { ShopConfig } from '../types';

/**
 * 배송비 계산 (화면 표시용). 정책 값은 관리자 > 택배관리 > 배송비 정책에서 수정합니다.
 * ※ 실제 결제 금액은 서버(server/settings.ts calcShippingFee)가 동일 규칙으로 재계산합니다.
 */
export const MAX_QTY_PER_ITEM = 99;

export const calcShipping = (subtotal: number, cfg: ShopConfig['shipping'], zip?: string) => {
  if (subtotal <= 0) return 0;
  let fee = subtotal >= cfg.freeThreshold ? 0 : cfg.fee;
  const z = Number((zip || '').replace(/\D/g, ''));
  if (z >= 63000 && z <= 63644) fee += cfg.jejuExtraFee;
  return fee;
};
