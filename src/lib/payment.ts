import type { ResolvedLine } from '../cart';
import { createOrderFirestore, finalizeCustomerOrderFirestore } from './firestoreStore';

/**
 * 결제 클라이언트 — Firebase Firestore 주문 저장 + PortOne(포트원) V2 브라우저 SDK 연동
 */

export type PayMethod = 'CARD' | 'EASY_PAY' | 'TRANSFER' | 'VIRTUAL_ACCOUNT';
export const PAY_METHODS: PayMethod[] = ['CARD', 'EASY_PAY', 'TRANSFER', 'VIRTUAL_ACCOUNT'];

export interface CustomerInfo {
  name: string;
  phone: string;
  email: string;
}

export interface ShippingInfo {
  zip: string;
  address1: string;
  address2: string;
  memo: string;
}

export interface PaymentConfig {
  mode: 'portone' | 'mock';
  storeId?: string;
  channelKey?: string;
  tossChannelKey?: string;
  paycoChannelKey?: string;
}

export type PaymentResult =
  | { ok: true; orderId: string; amount: number; mode: PaymentConfig['mode'] }
  | { ok: false; message: string };

declare global {
  interface Window {
    PortOne?: {
      requestPayment: (req: Record<string, unknown>) => Promise<{ code?: string; message?: string; paymentId?: string; txId?: string } | undefined>;
    };
  }
}

const SDK_URL = 'https://cdn.portone.io/v2/browser-sdk.js';
let sdkPromise: Promise<void> | null = null;

export function loadPortOneSdk(): Promise<void> {
  if (window.PortOne) return Promise.resolve();
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SDK_URL;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { sdkPromise = null; reject(new Error('PortOne SDK load failed')); };
    document.head.appendChild(s);
  });
  return sdkPromise;
}

export async function getPaymentConfig(): Promise<PaymentConfig> {
  try {
    const res = await fetch('/api/payments/config');
    if (!res.ok) return { mode: 'mock' };
    return await res.json();
  } catch {
    return { mode: 'mock' };
  }
}

function generateOrderId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `ord-${Date.now()}-${rand}`;
}

/** 주문 Firestore 저장 → (PortOne 결제창 | 테스트 모드) → Firestore 상태 반영 */
export async function processPayment(params: {
  userId: string;
  resolved: ResolvedLine[];
  subtotal: number;
  shippingFee: number;
  totalAmount: number;
  customer: CustomerInfo;
  shipping: ShippingInfo;
  payMethod: PayMethod;
  channelKeyOverride?: string;
  lang: string;
}): Promise<PaymentResult> {
  if (!params.userId) {
    return { ok: false, message: '주문을 진행하려면 먼저 로그인해 주세요.' };
  }
  if (params.resolved.length === 0) {
    return { ok: false, message: '주문할 상품이 없습니다.' };
  }

  const config = await getPaymentConfig();
  const orderId = generateOrderId();
  const first = params.resolved[0].product.name;
  const orderName = params.resolved.length > 1 ? `${first} 외 ${params.resolved.length - 1}건` : first;
  const orderItems = params.resolved.map((l) => ({
    id: l.product.id,
    name: l.product.name,
    unitPrice: l.product.price,
    qty: l.qty,
  }));

  try {
    await createOrderFirestore({
      orderId,
      userId: params.userId,
      orderName,
      items: orderItems,
      subtotal: params.subtotal,
      shipping: params.shippingFee,
      totalAmount: params.totalAmount,
      payMethod: params.payMethod,
      customer: params.customer,
      shippingAddress: params.shipping,
      status: 'READY',
      mode: config.mode,
    });
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : '주문 저장에 실패했습니다.' };
  }

  const selectedChannelKey = params.channelKeyOverride || config.channelKey;
  if (config.mode === 'portone' && config.storeId && selectedChannelKey) {
    try {
      await loadPortOneSdk();
      const response = await window.PortOne!.requestPayment({
        storeId: config.storeId,
        channelKey: selectedChannelKey,
        paymentId: orderId,
        orderName,
        totalAmount: params.totalAmount,
        currency: 'CURRENCY_KRW',
        payMethod: params.payMethod,
        locale: params.lang === 'ko' ? 'KO_KR' : 'EN_US',
        customer: {
          fullName: params.customer.name,
          phoneNumber: params.customer.phone,
          email: params.customer.email,
          address: {
            country: 'COUNTRY_KR',
            addressLine1: params.shipping.address1,
            addressLine2: params.shipping.address2,
          },
          zipcode: params.shipping.zip,
        },
        ...(params.payMethod === 'VIRTUAL_ACCOUNT' ? { virtualAccount: { accountExpiry: { validHours: 24 } } } : {}),
        redirectUrl: `${window.location.origin}/?payment_redirect=1`,
      });
      if (!response || response.code != null) {
        await finalizeCustomerOrderFirestore(orderId, 'CANCELLED', response?.message || '결제 취소');
        return { ok: false, message: response?.message || '결제가 취소되었습니다.' };
      }
      const nextStatus = params.payMethod === 'VIRTUAL_ACCOUNT' ? 'VIRTUAL_ACCOUNT_ISSUED' : 'PAID';
      await finalizeCustomerOrderFirestore(orderId, nextStatus, 'PortOne 결제 완료', response.txId);
      return { ok: true, orderId, amount: params.totalAmount, mode: 'portone' };
    } catch (e) {
      await finalizeCustomerOrderFirestore(orderId, 'FAILED', (e as Error).message).catch(() => undefined);
      return { ok: false, message: (e as Error).message };
    }
  }

  // Mock / test mode: finalize directly in Firestore
  try {
    await finalizeCustomerOrderFirestore(orderId, 'PAID', '테스트 모드 결제 완료');
    return { ok: true, orderId, amount: params.totalAmount, mode: 'mock' };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

/** 모바일 리다이렉트 복귀 처리 */
export async function handlePaymentRedirect(): Promise<PaymentResult | null> {
  const params = new URLSearchParams(window.location.search);
  if (!params.has('payment_redirect')) return null;
  const paymentId = params.get('paymentId');
  const code = params.get('code');
  const message = params.get('message');
  window.history.replaceState(null, '', window.location.pathname);
  if (code) {
    if (paymentId) {
      await finalizeCustomerOrderFirestore(paymentId, 'FAILED', message || code).catch(() => undefined);
    }
    return { ok: false, message: message || code };
  }
  if (!paymentId) return { ok: false, message: 'paymentId missing' };
  try {
    await finalizeCustomerOrderFirestore(paymentId, 'PAID', '모바일 리다이렉트 결제 완료');
    return { ok: true, orderId: paymentId, amount: 0, mode: 'portone' };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}
