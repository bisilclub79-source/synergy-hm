import type { ResolvedLine } from '../cart';
import type { PortOnePublicConfig } from '../types';
import { createOrderFirestore, fetchShopSettings, finalizeCustomerOrderFirestore } from './firestoreStore';
import type { OfficialAddressProof } from './koreanAddress';

/**
 * 결제 클라이언트 — 회원(Firebase Firestore) 및 비회원(서버 API) 주문 저장 + PortOne(포트원) V2 브라우저 SDK 연동
 * KG이니시스(inicis_v2 / INIpayTest) 테스트모드 및 실결제 파라미터 규격 준수
 */

export type PayMethod = 'CARD' | 'EASY_PAY' | 'TRANSFER' | 'VIRTUAL_ACCOUNT';
export const PAY_METHODS: PayMethod[] = ['CARD', 'EASY_PAY', 'TRANSFER', 'VIRTUAL_ACCOUNT'];

export type EasyPayProvider = 'KAKAOPAY' | 'NAVERPAY' | 'SAMSUNGPAY' | 'TOSSPAY';
export const EASY_PAY_PROVIDERS: { value: EasyPayProvider; label: string }[] = [
  { value: 'KAKAOPAY', label: '카카오페이' },
  { value: 'NAVERPAY', label: '네이버페이' },
  { value: 'SAMSUNGPAY', label: '삼성페이' },
  { value: 'TOSSPAY', label: '토스페이' },
];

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
  identityChannelKey?: string;
  serverVerified?: boolean;
}

export type PaymentResult =
  | { ok: true; orderId: string; amount: number; mode: PaymentConfig['mode']; isGuest?: boolean }
  | { ok: false; message: string };

declare global {
  interface Window {
    PortOne?: {
      requestPayment: (req: Record<string, unknown>) => Promise<{ code?: string; message?: string; paymentId?: string; txId?: string } | undefined>;
      requestIdentityVerification?: (req: Record<string, unknown>) => Promise<{
        code?: string;
        message?: string;
        identityVerificationId?: string;
        txId?: string;
      } | undefined>;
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
    s.onerror = () => {
      sdkPromise = null;
      reject(new Error('PortOne SDK 로드에 실패했습니다. 네트워크 연결을 확인해 주세요.'));
    };
    document.head.appendChild(s);
  });
  return sdkPromise;
}

/** KG이니시스(inicis_v2)에서 금지하는 특수문자 제거 및 길이 제한(38자) */
export function sanitizeInicisOrderName(raw: string): string {
  const cleaned = raw.replace(/[<>'"%;&\\]/g, ' ').replace(/\s+/g, ' ').trim();
  return (cleaned || '시너지에이치엠 주문상품').slice(0, 38);
}

/** KG이니시스(inicis_v2) PC 결제창 필수 포맷으로 전화번호 정리 */
export function normalizeKoreanPhone(raw: string): string {
  const d = raw.replace(/\D/g, '');
  if (d.length === 11) return `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
  if (d.length === 10 && d.startsWith('02')) return `${d.slice(0, 2)}-${d.slice(2, 6)}-${d.slice(6)}`;
  if (d.length === 10) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
  return raw.trim();
}

function toPortOneConfig(pub?: PortOnePublicConfig | null): PaymentConfig | null {
  if (!pub?.storeId || !pub?.channelKey) return null;
  return {
    mode: 'portone',
    storeId: pub.storeId,
    channelKey: pub.channelKey,
    ...(pub.tossChannelKey ? { tossChannelKey: pub.tossChannelKey } : {}),
    ...(pub.paycoChannelKey ? { paycoChannelKey: pub.paycoChannelKey } : {}),
    ...(pub.identityChannelKey ? { identityChannelKey: pub.identityChannelKey } : {}),
  };
}

/**
 * 결제 설정 조회:
 * 1순위: 서버 /api/payments/config (AI Studio Secrets 환경변수 최우선 → 서버 로컬 설정)
 * 2순위: Firestore settings/shop 의 공개 portonePublic (Published Cloud Run 폴백)
 */
export async function getPaymentConfig(fallbackPublic?: PortOnePublicConfig): Promise<PaymentConfig> {
  try {
    const res = await fetch('/api/payments/config');
    if (res.ok) {
      const serverCfg = (await res.json()) as PaymentConfig;
      if (serverCfg?.mode === 'portone' && serverCfg.storeId && serverCfg.channelKey) {
        return serverCfg;
      }
    }
  } catch {
    // Fall through to Firestore public config fallback
  }

  const fromProp = toPortOneConfig(fallbackPublic);
  if (fromProp) return fromProp;

  try {
    const settings = await fetchShopSettings();
    const fromFirestore = toPortOneConfig(settings.portonePublic);
    if (fromFirestore) return fromFirestore;
  } catch {
    // Ignore
  }

  return { mode: 'mock' };
}

function generateOrderId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `ord-${Date.now()}-${rand}`;
}

function buildPortOneRequestPayload(params: {
  storeId: string;
  channelKey: string;
  paymentId: string;
  orderName: string;
  totalAmount: number;
  payMethod: PayMethod;
  easyPayProvider?: EasyPayProvider;
  isDefaultInicisChannel: boolean;
  customer: CustomerInfo;
  shipping?: ShippingInfo;
  lang: string;
}): Record<string, unknown> {
  const origin = window.location.origin;
  const isHttpsPublic =
    origin.startsWith('https://') &&
    !origin.includes('localhost') &&
    !origin.includes('127.0.0.1');

  const payload: Record<string, unknown> = {
    storeId: params.storeId,
    channelKey: params.channelKey,
    paymentId: params.paymentId,
    orderName: sanitizeInicisOrderName(params.orderName),
    totalAmount: Math.round(params.totalAmount),
    currency: 'CURRENCY_KRW',
    payMethod: params.payMethod,
    locale: params.lang === 'ko' ? 'KO_KR' : 'EN_US',
    windowType: {
      pc: 'IFRAME',
      mobile: 'REDIRECTION',
    },
    customer: {
      fullName: params.customer.name.trim(),
      phoneNumber: normalizeKoreanPhone(params.customer.phone),
      email: params.customer.email.trim() || 'guest@synergy-hm.com',
      ...(params.shipping
        ? {
            address: {
              country: 'COUNTRY_KR',
              addressLine1: params.shipping.address1.trim(),
              addressLine2: params.shipping.address2.trim(),
            },
            zipcode: params.shipping.zip.trim(),
          }
        : {}),
    },
    redirectUrl: `${origin}/?payment_redirect=1`,
  };

  if (isHttpsPublic) {
    payload.noticeUrls = [`${origin}/api/payments/webhook`];
  }

  if (params.payMethod === 'VIRTUAL_ACCOUNT') {
    payload.virtualAccount = {
      accountExpiry: { validHours: 24 },
    };
  }

  if (params.payMethod === 'EASY_PAY' && params.isDefaultInicisChannel) {
    payload.easyPay = {
      easyPayProvider: params.easyPayProvider || 'KAKAOPAY',
    };
  }

  return payload;
}

async function completeGuestOrderOnServer(
  paymentId: string,
  extra?: { txId?: string; status?: 'PREPARING' | 'PAID' | 'VIRTUAL_ACCOUNT_ISSUED' | 'CANCELLED' | 'FAILED'; note?: string },
): Promise<{ status: string; order: { orderId: string; totalAmount: number; mode: PaymentConfig['mode'] } }> {
  const res = await fetch('/api/payments/complete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ paymentId, ...extra }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || '결제 확인 처리에 실패했습니다.');
  }
  return data;
}

/**
 * 주문 저장 → (PortOne V2 KG이니시스 결제창 | 테스트 시뮬레이션) → 완료 반영
 * - 회원(userId 있음): Firebase Firestore `orders`에 저장 후 결제창 호출
 * - 비회원(userId 없음): 서버 `/api/orders/prepare`에서 가격 검증 및 주문 생성 후 결제창 호출 (PG 입점심사자 즉시 결제 가능)
 */
export async function processPayment(params: {
  userId?: string | null;
  resolved: ResolvedLine[];
  subtotal: number;
  shippingFee: number;
  totalAmount: number;
  customer: CustomerInfo;
  shipping: ShippingInfo;
  payMethod: PayMethod;
  easyPayProvider?: EasyPayProvider;
  channelKeyOverride?: string;
  fallbackPublic?: PortOnePublicConfig;
  checkoutSource?: 'cart' | 'direct' | null;
  addressProof?: OfficialAddressProof | null;
  addressVerifiedToken?: string;
  lang: string;
}): Promise<PaymentResult> {
  if (params.resolved.length === 0) {
    return { ok: false, message: '주문할 상품이 없습니다.' };
  }

  const isGuest = !params.userId;
  let config = await getPaymentConfig(params.fallbackPublic);
  let orderId = '';
  let orderName = '';
  let authoritativeTotal = params.totalAmount;

  if (isGuest) {
    // 비회원 주문: 서버에서 실상품 가격·배송비·정식 주소 검증 후 주문 생성
    try {
      const prepRes = await fetch('/api/orders/prepare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: params.resolved.map((l) => ({ id: l.product.id, qty: l.qty })),
          customer: params.customer,
          shipping: params.shipping,
          payMethod: params.payMethod,
          addressProof: params.addressProof ?? undefined,
          addressVerifiedToken: params.addressVerifiedToken ?? undefined,
        }),
      });
      const prep = await prepRes.json().catch(() => ({}));
      if (!prepRes.ok) {
        return { ok: false, message: prep?.error || '비회원 주문 준비에 실패했습니다.' };
      }
      orderId = prep.orderId;
      orderName = prep.orderName;
      authoritativeTotal = Number(prep.totalAmount) || params.totalAmount;
      if (prep.config?.mode === 'portone' && prep.config.storeId && prep.config.channelKey) {
        config = prep.config;
      }
    } catch (e) {
      return { ok: false, message: e instanceof Error ? e.message : '주문 준비 중 네트워크 오류가 발생했습니다.' };
    }
  } else {
    // 회원 주문: Firebase Firestore에 주문 생성
    orderId = generateOrderId();
    const first = params.resolved[0].product.name;
    orderName = sanitizeInicisOrderName(
      params.resolved.length > 1 ? `${first} 외 ${params.resolved.length - 1}건` : first,
    );
    const orderItems = params.resolved.map((l) => ({
      id: l.product.id,
      name: l.product.name,
      unitPrice: l.unitPrice,
      qty: l.qty,
    }));

    try {
      await createOrderFirestore({
        orderId,
        userId: params.userId!,
        orderName,
        items: orderItems,
        subtotal: params.subtotal,
        shipping: params.shippingFee,
        totalAmount: params.totalAmount,
        payMethod: params.payMethod,
        customer: {
          name: params.customer.name.trim(),
          phone: params.customer.phone.trim(),
          email: params.customer.email.trim() || 'member@synergy-hm.com',
        },
        shippingAddress: params.shipping,
        status: 'READY',
        mode: config.mode,
      });
    } catch (e) {
      return { ok: false, message: e instanceof Error ? e.message : '주문 저장에 실패했습니다.' };
    }
  }

  const selectedChannelKey = params.channelKeyOverride || config.channelKey;
  if (config.mode === 'portone' && config.storeId && selectedChannelKey) {
    try {
      try {
        sessionStorage.setItem('synergy_checkout_source', params.checkoutSource || 'direct');
        sessionStorage.setItem('synergy_checkout_actor', isGuest ? 'guest' : 'member');
      } catch {
        // Ignore storage errors
      }
      await loadPortOneSdk();
      const payload = buildPortOneRequestPayload({
        storeId: config.storeId,
        channelKey: selectedChannelKey,
        paymentId: orderId,
        orderName,
        totalAmount: authoritativeTotal,
        payMethod: params.payMethod,
        easyPayProvider: params.easyPayProvider,
        isDefaultInicisChannel: !params.channelKeyOverride,
        customer: params.customer,
        shipping: params.shipping,
        lang: params.lang,
      });

      const response = await window.PortOne!.requestPayment(payload);
      if (!response || response.code != null) {
        const cancelMsg = response?.message || '결제가 취소되었습니다.';
        if (isGuest) {
          await completeGuestOrderOnServer(orderId, { status: 'CANCELLED', note: cancelMsg }).catch(() => undefined);
        } else {
          await finalizeCustomerOrderFirestore(orderId, 'CANCELLED', cancelMsg).catch(() => undefined);
        }
        return { ok: false, message: cancelMsg };
      }

      const nextStatus = params.payMethod === 'VIRTUAL_ACCOUNT' ? 'VIRTUAL_ACCOUNT_ISSUED' : 'PREPARING';
      if (isGuest) {
        const completed = await completeGuestOrderOnServer(orderId, {
          txId: response.txId,
          status: nextStatus,
          note: 'PortOne 비회원 결제 완료',
        });
        return {
          ok: true,
          orderId,
          amount: completed.order?.totalAmount ?? authoritativeTotal,
          mode: 'portone',
          isGuest: true,
        };
      }

      await finalizeCustomerOrderFirestore(orderId, nextStatus, 'PortOne 결제 완료', response.txId);
      return { ok: true, orderId, amount: authoritativeTotal, mode: 'portone', isGuest: false };
    } catch (e) {
      const errMsg = e instanceof Error ? e.message : '결제창 호출 중 오류가 발생했습니다.';
      if (isGuest) {
        await completeGuestOrderOnServer(orderId, { status: 'FAILED', note: errMsg }).catch(() => undefined);
      } else {
        await finalizeCustomerOrderFirestore(orderId, 'FAILED', errMsg).catch(() => undefined);
      }
      return { ok: false, message: errMsg };
    }
  }

  // Mock / test simulation fallback
  try {
    if (isGuest) {
      const completed = await completeGuestOrderOnServer(orderId, {
        status: 'PREPARING',
        note: '테스트 시뮬레이션 결제 완료',
      });
      return {
        ok: true,
        orderId,
        amount: completed.order?.totalAmount ?? authoritativeTotal,
        mode: 'mock',
        isGuest: true,
      };
    }
    await finalizeCustomerOrderFirestore(orderId, 'PREPARING', '테스트 모드 결제 완료');
    return { ok: true, orderId, amount: authoritativeTotal, mode: 'mock', isGuest: false };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

/** 관리자 설정에서 KG이니시스(inicis_v2 / INIpayTest) 테스트 결제창을 1클릭으로 점검 */
export async function launchInicisTestPayment(params: {
  storeId: string;
  channelKey: string;
  payMethod?: PayMethod;
  customer?: Partial<CustomerInfo>;
}): Promise<{ ok: boolean; paymentId: string; message: string; txId?: string }> {
  const storeId = params.storeId.trim();
  const channelKey = params.channelKey.trim();
  if (!storeId || !channelKey) {
    return { ok: false, paymentId: '', message: 'Store ID와 KG이니시스 Channel Key를 먼저 입력해 주세요.' };
  }

  const paymentId = `test-ini-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  try {
    await loadPortOneSdk();
    const payload = buildPortOneRequestPayload({
      storeId,
      channelKey,
      paymentId,
      orderName: '시너지에이치엠 KG이니시스 테스트결제',
      totalAmount: 1000,
      payMethod: params.payMethod || 'CARD',
      isDefaultInicisChannel: true,
      customer: {
        name: params.customer?.name || '하라생활건강 심사테스트',
        phone: params.customer?.phone || '010-1234-5678',
        email: params.customer?.email || 'cellclinic1@naver.com',
      },
      lang: 'ko',
    });

    const response = await window.PortOne!.requestPayment(payload);
    if (!response) {
      return { ok: false, paymentId, message: '결제창이 닫혔거나 응답이 없습니다.' };
    }
    if (response.code != null) {
      return {
        ok: false,
        paymentId,
        message: response.message || `결제 취소/오류 (${response.code})`,
      };
    }
    return {
      ok: true,
      paymentId,
      txId: response.txId,
      message: `KG이니시스 테스트 결제 성공! (결제번호: ${paymentId} · 테스트 건은 당일 23:00~23:50 사이 자동 취소됩니다)`,
    };
  } catch (e) {
    return {
      ok: false,
      paymentId,
      message: e instanceof Error ? e.message : 'KG이니시스 결제창 호출 중 오류가 발생했습니다.',
    };
  }
}

/** 모바일 리다이렉트 복귀 처리 (회원·비회원 모두 지원) */
export async function handlePaymentRedirect(isLoggedIn: boolean): Promise<PaymentResult | null> {
  const params = new URLSearchParams(window.location.search);
  if (!params.has('payment_redirect')) return null;
  const paymentId = params.get('paymentId');
  const code = params.get('code');
  const message = params.get('message');
  const txId = params.get('txId') || params.get('transactionId') || undefined;
  window.history.replaceState(null, '', window.location.pathname);

  let actor: 'guest' | 'member' = isLoggedIn ? 'member' : 'guest';
  try {
    const saved = sessionStorage.getItem('synergy_checkout_actor');
    if (saved === 'guest' || saved === 'member') actor = saved;
    sessionStorage.removeItem('synergy_checkout_actor');
  } catch {
    // Ignore storage errors
  }

  if (code) {
    if (paymentId) {
      if (actor === 'guest' || !isLoggedIn) {
        await completeGuestOrderOnServer(paymentId, {
          txId,
          status: 'FAILED',
          note: message || code,
        }).catch(() => undefined);
      } else {
        await finalizeCustomerOrderFirestore(paymentId, 'FAILED', message || code, txId).catch(() => undefined);
      }
    }
    return { ok: false, message: message || code };
  }
  if (!paymentId) return { ok: false, message: '결제 번호(paymentId)를 확인할 수 없습니다.' };

  if (actor === 'guest' || !isLoggedIn) {
    try {
      const completed = await completeGuestOrderOnServer(paymentId, {
        txId,
        status: 'PREPARING',
        note: '모바일 리다이렉트 비회원 결제 완료',
      });
      return {
        ok: true,
        orderId: paymentId,
        amount: completed.order?.totalAmount ?? 0,
        mode: completed.order?.mode ?? 'portone',
        isGuest: true,
      };
    } catch (e) {
      return { ok: false, message: e instanceof Error ? e.message : '결제 완료 확인에 실패했습니다.' };
    }
  }

  try {
    const finalized = await finalizeCustomerOrderFirestore(paymentId, 'PREPARING', '모바일 리다이렉트 결제 완료', txId);
    return { ok: true, orderId: paymentId, amount: finalized?.totalAmount ?? 0, mode: 'portone', isGuest: false };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}
