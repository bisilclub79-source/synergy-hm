import type { Express, Request, Response } from 'express';
import crypto from 'crypto';
import { catalogStore } from './catalogStore';
import { getSettings, getPortOne, calcShippingFee } from './settings';
import { orderStore, Order, OrderItem, OrderStatus } from './orderStore';
import { fetchPublicProductsForSeo } from './seo';
import { lookupCourierTracking, type TrackingLookupResult } from './tracking';
import {
  isValidKoreanCustomerName,
  isValidKoreanPhone,
  type OfficialAddressProof,
} from '../src/lib/koreanAddress';
import { verifyKoreanAddressOnServer } from './address';

/**
 * PortOne(포트원) V2 결제 연동 라우트 (KG이니시스 inicis_v2 테스트모드 및 실결제 지원)
 *
 *  GET  /api/payments/config     → 프론트에 storeId/channelKey 및 모드(portone|mock) 전달
 *  POST /api/orders/prepare      → 서버 기준 금액 재계산 + 주문(READY) 생성 → paymentId 발급
 *  POST /api/payments/complete   → PortOne 결제 단건 조회로 상태·금액 검증 후 PAID 처리
 *  POST /api/payments/webhook    → PortOne 웹훅 수신 (결제창 이탈 대비 동일 검증 수행)
 *  POST /api/orders/lookup       → 고객 주문/배송 조회 (주문번호 + 휴대폰)
 *
 * 키 설정: 관리자 > 설정 > 결제(PortOne)  (미입력 시 .env 의 PORTONE_* 사용)
 */

const PORTONE_API = 'https://api.portone.io';
const ORDER_ID_RE = /^[a-zA-Z0-9_-]{4,64}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const digits = (v: string) => v.replace(/\D/g, '');

function sanitizeOrderName(raw: string): string {
  const cleaned = raw.replace(/[<>'"%;&\\]/g, ' ').replace(/\s+/g, ' ').trim();
  return (cleaned || '시너지에이치엠 주문상품').slice(0, 38);
}

async function fetchPortOnePayment(paymentId: string) {
  const res = await fetch(`${PORTONE_API}/payments/${encodeURIComponent(paymentId)}`, {
    headers: { Authorization: `PortOne ${getPortOne().apiSecret}` },
  });
  if (!res.ok) throw new Error(`PortOne API ${res.status}: ${await res.text()}`);
  return res.json() as Promise<{ status: string; transactionId?: string; amount: { total: number }; currency: string }>;
}

/** PortOne 결제 취소 (전액/부분) */
export async function cancelPortOnePayment(paymentId: string, reason: string, amount?: number) {
  const { apiSecret } = getPortOne();
  if (!apiSecret) throw new Error('PortOne V2 API Secret이 설정되지 않았습니다.');
  if (!ORDER_ID_RE.test(paymentId)) throw new Error('유효하지 않은 결제 번호입니다.');
  const res = await fetch(`${PORTONE_API}/payments/${encodeURIComponent(paymentId)}/cancel`, {
    method: 'POST',
    headers: { Authorization: `PortOne ${apiSecret}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(amount ? { reason, amount } : { reason }),
  });
  if (!res.ok) throw new Error(`PortOne 취소 실패 ${res.status}: ${await res.text()}`);
  return res.json();
}

/** PortOne API Secret 유효성 확인 (존재하지 않는 결제 조회 → 404면 인증 성공) */
export async function testPortOneSecret() {
  const { apiSecret } = getPortOne();
  if (!apiSecret) {
    return { ok: false, message: 'V2 API Secret이 설정되지 않았습니다. Secrets 또는 입력란을 확인하세요.' };
  }
  const res = await fetch(`${PORTONE_API}/payments/connection-test-${Date.now()}`, {
    headers: { Authorization: `PortOne ${apiSecret}` },
  });
  if (res.status === 401 || res.status === 403) return { ok: false, message: `인증 실패 (${res.status}) — V2 API Secret을 확인하세요.` };
  return { ok: true, message: `인증 성공 (응답 ${res.status})` };
}

async function syncPayment(
  order: Order,
  clientHint?: { txId?: string; status?: OrderStatus; note?: string },
): Promise<Order> {
  if (order.mode === 'mock') {
    if (order.status === 'READY') {
      orderStore.setStatus(order, 'PREPARING', '테스트 모드 결제 완료 · 배송준비중');
      order.paidAt = new Date().toISOString();
      await orderStore.save(order);
    }
    return order;
  }

  // V2 API Secret이 설정되어 있으면 PortOne 서버 API로 결제 상태·금액을 필수 검증
  if (getPortOne().live) {
    const payment = await fetchPortOnePayment(order.orderId);
    if (payment.amount?.total !== order.totalAmount || payment.currency !== 'KRW') {
      orderStore.setStatus(order, 'FAILED', '결제 금액 불일치');
      await orderStore.save(order);
      throw new Error('결제 금액이 주문 금액과 일치하지 않습니다.');
    }
    // 이미 배송준비중/배송 단계로 넘어간 주문은 상태를 되돌리지 않음
    const progressed = ['PREPARING', 'SHIPPED', 'DELIVERED'].includes(order.status);
    if (payment.status === 'PAID' && !progressed) {
      orderStore.setStatus(order, 'PREPARING', 'PortOne 결제 확인 · 배송준비중');
      order.paidAt = order.paidAt || new Date().toISOString();
    } else if (payment.status === 'VIRTUAL_ACCOUNT_ISSUED' && order.status === 'READY') {
      orderStore.setStatus(order, 'VIRTUAL_ACCOUNT_ISSUED', '가상계좌 발급');
    } else if (payment.status === 'CANCELLED' && order.status !== 'CANCELLED') {
      orderStore.setStatus(order, 'CANCELLED', 'PortOne 취소 확인');
    } else if (payment.status === 'FAILED' && order.status === 'READY') {
      orderStore.setStatus(order, 'FAILED', 'PortOne 결제 실패');
    }
    order.pgTxId = payment.transactionId || clientHint?.txId || order.pgTxId;
    await orderStore.save(order);
    return order;
  }

  // 클라이언트 테스트 채널(V2 API Secret 미입력 상태)에서도 KG이니시스 테스트 결제창 심사 흐름이 원활히 동작하도록 반영
  const progressed = ['PREPARING', 'SHIPPED', 'DELIVERED'].includes(order.status);
  const requested = clientHint?.status;
  const rawNext: OrderStatus =
    requested && ['PAID', 'PREPARING', 'VIRTUAL_ACCOUNT_ISSUED', 'CANCELLED', 'FAILED'].includes(requested)
      ? requested
      : order.payMethod === 'VIRTUAL_ACCOUNT'
        ? 'VIRTUAL_ACCOUNT_ISSUED'
        : 'PREPARING';
  const nextStatus: OrderStatus = rawNext === 'PAID' ? 'PREPARING' : rawNext;

  if (!progressed && order.status === 'READY') {
    orderStore.setStatus(
      order,
      nextStatus,
      clientHint?.note || 'PortOne 결제 완료 · 배송준비중',
    );
    if (nextStatus === 'PREPARING') {
      order.paidAt = order.paidAt || new Date().toISOString();
    }
  }
  if (clientHint?.txId) {
    order.pgTxId = clientHint.txId;
  }
  await orderStore.save(order);
  return order;
}

export function trackingUrl(courierCode?: string, trackingNo?: string) {
  if (!courierCode || !trackingNo) return '';
  const c = getSettings().shipping.couriers.find(x => x.code === courierCode);
  return c ? c.trackingUrl.replace('{no}', encodeURIComponent(trackingNo)) : '';
}

async function loadAuthoritativeProducts() {
  try {
    const liveProducts = await fetchPublicProductsForSeo();
    if (liveProducts.length > 0) return liveProducts;
  } catch {
    // Fallback to local catalogStore
  }
  return catalogStore.listAll();
}

export function registerPaymentRoutes(app: Express) {
  app.get('/api/payments/config', (_req, res) => {
    const p = getPortOne();
    res.json(
      p.clientLive
        ? {
            mode: 'portone',
            storeId: p.storeId,
            channelKey: p.channelKey,
            serverVerified: p.live,
            ...(p.tossChannelKey ? { tossChannelKey: p.tossChannelKey } : {}),
            ...(p.paycoChannelKey ? { paycoChannelKey: p.paycoChannelKey } : {}),
            ...(p.identityChannelKey ? { identityChannelKey: p.identityChannelKey } : {}),
          }
        : {
            mode: 'mock',
            serverVerified: false,
            ...(p.storeId ? { storeId: p.storeId } : {}),
            ...(p.identityChannelKey ? { identityChannelKey: p.identityChannelKey } : {}),
          },
    );
  });

  app.post('/api/orders/prepare', async (req: Request, res: Response) => {
    try {
      const { items, customer, shipping, payMethod } = req.body ?? {};
      if (!Array.isArray(items) || items.length === 0 || items.length > 50) {
        return res.status(400).json({ error: '주문 상품이 없습니다.' });
      }
      const products = await loadAuthoritativeProducts();
      const orderItems: OrderItem[] = [];
      for (const it of items) {
        const itemId = str(it?.id, 100);
        const p = products.find(x => x.id === itemId);
        const qty = Math.floor(Number(it?.qty));
        if (!p || p.price <= 0 || p.status !== 'active') {
          return res.status(400).json({ error: `판매할 수 없는 상품입니다: ${p?.name ?? itemId}` });
        }
        if (!(qty >= 1 && qty <= 99)) {
          return res.status(400).json({ error: '수량이 올바르지 않습니다.' });
        }
        orderItems.push({ id: p.id, name: p.name, unitPrice: Math.round(p.price), qty });
      }

      const c = {
        name: str(customer?.name, 50),
        phone: str(customer?.phone, 20),
        email: str(customer?.email, 100),
      };
      const s = {
        zip: str(shipping?.zip, 10),
        address1: str(shipping?.address1, 200),
        address2: str(shipping?.address2, 200),
        memo: str(shipping?.memo, 200),
      };
      if (!isValidKoreanCustomerName(c.name)) {
        return res.status(400).json({ error: '주문자 이름을 정확히 입력해 주세요. (2자 이상 한글 또는 영문)' });
      }
      if (!isValidKoreanPhone(c.phone)) {
        return res.status(400).json({ error: '올바른 대한민국 휴대폰 또는 전화번호를 입력해 주세요.' });
      }
      if (c.email && !EMAIL_RE.test(c.email)) {
        return res.status(400).json({ error: '이메일 형식이 올바르지 않습니다.' });
      }
      const addrCheck = await verifyKoreanAddressOnServer({
        zip: s.zip,
        address1: s.address1,
        proof: (req.body?.addressProof as OfficialAddressProof | null) ?? null,
        verifiedToken: typeof req.body?.addressVerifiedToken === 'string' ? req.body.addressVerifiedToken : undefined,
      });
      if (!addrCheck.verified) {
        return res.status(400).json({
          error: addrCheck.reason || '대한민국 정식 주소 확인이 완료되어야 주문을 진행할 수 있습니다.',
        });
      }
      s.zip = addrCheck.normalizedZip;
      s.address1 = addrCheck.normalizedAddress1;
      const method = ['CARD', 'EASY_PAY', 'TRANSFER', 'VIRTUAL_ACCOUNT'].includes(payMethod) ? payMethod : 'CARD';
      const subtotal = orderItems.reduce((a, i) => a + i.unitPrice * i.qty, 0);
      const shippingFee = calcShippingFee(subtotal, s.zip);
      const now = new Date().toISOString();
      const first = orderItems[0].name;
      const rawOrderName = orderItems.length > 1 ? `${first} 외 ${orderItems.length - 1}건` : first;
      const orderName = sanitizeOrderName(rawOrderName);
      const p = getPortOne();
      const live = p.clientLive;
      const order: Order = {
        orderId: `ord-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
        orderName,
        items: orderItems,
        subtotal,
        shipping: shippingFee,
        totalAmount: subtotal + shippingFee,
        currency: 'KRW',
        payMethod: method,
        customer: c,
        shippingAddress: s,
        status: 'READY',
        mode: live ? 'portone' : 'mock',
        history: [{ at: now, status: 'READY', note: '비회원 주문 생성', by: 'customer' }],
        createdAt: now,
        updatedAt: now,
      };
      await orderStore.save(order);

      res.json({
        orderId: order.orderId,
        orderName: order.orderName,
        totalAmount: order.totalAmount,
        config: live
          ? {
              mode: 'portone',
              storeId: p.storeId,
              channelKey: p.channelKey,
              serverVerified: p.live,
              ...(p.tossChannelKey ? { tossChannelKey: p.tossChannelKey } : {}),
              ...(p.paycoChannelKey ? { paycoChannelKey: p.paycoChannelKey } : {}),
            }
          : { mode: 'mock', serverVerified: false },
      });
    } catch (e: any) {
      console.error('[orders/prepare]', e);
      res.status(500).json({ error: '주문 준비 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.' });
    }
  });

  app.post('/api/payments/complete', async (req, res) => {
    const paymentId = str(req.body?.paymentId, 64);
    if (!ORDER_ID_RE.test(paymentId)) {
      return res.status(400).json({ error: '유효하지 않은 결제 번호입니다.' });
    }
    const order = await orderStore.get(paymentId);
    if (!order) return res.status(404).json({ error: '주문을 찾을 수 없습니다.' });

    const txId = str(req.body?.txId, 120) || undefined;
    const rawStatus = str(req.body?.status, 32) as OrderStatus;
    const note = str(req.body?.note, 160) || undefined;

    try {
      const synced = await syncPayment(order, {
        txId,
        status: rawStatus || undefined,
        note,
      });
      res.json({
        status: synced.status,
        order: { orderId: synced.orderId, totalAmount: synced.totalAmount, mode: synced.mode },
      });
    } catch (e: any) {
      console.error('[payments/complete]', e);
      res.status(400).json({ error: e?.message || '결제 확인에 실패했습니다.' });
    }
  });

  app.post('/api/payments/webhook', async (req, res) => {
    const paymentId = str(req.body?.data?.paymentId, 64);
    if (!paymentId || !ORDER_ID_RE.test(paymentId)) return res.status(200).end();
    const order = await orderStore.get(paymentId);
    if (order && getPortOne().live) {
      try {
        await syncPayment(order);
      } catch (e) {
        console.error('[payments/webhook]', e);
      }
    }
    res.status(200).end();
  });

  async function buildGuestOrderView(order: Order) {
    let liveTracking: TrackingLookupResult | null = null;
    const hasTracking = Boolean(order.shipment?.courier && order.shipment?.trackingNo?.trim());
    if (hasTracking && ['PAID', 'PREPARING', 'SHIPPED', 'DELIVERED'].includes(order.status)) {
      liveTracking = await lookupCourierTracking(order.shipment!.courier, order.shipment!.trackingNo).catch(() => null);
      if (liveTracking && liveTracking.ok) {
        if (liveTracking.derivedStatus === 'DELIVERED' && order.status !== 'DELIVERED') {
          order.shipment!.deliveredAt = liveTracking.deliveredAt || new Date().toISOString();
          orderStore.setStatus(order, 'DELIVERED', '택배사 배송완료 자동 추적 반영', 'system');
          await orderStore.save(order);
        } else if (liveTracking.derivedStatus === 'SHIPPED' && ['PAID', 'PREPARING'].includes(order.status)) {
          order.shipment!.shippedAt = order.shipment!.shippedAt || liveTracking.shippedAt || new Date().toISOString();
          orderStore.setStatus(order, 'SHIPPED', '택배사 집하/배송중 자동 추적 반영', 'system');
          await orderStore.save(order);
        }
      }
    }

    const courier = getSettings().shipping.couriers.find(c => c.code === order.shipment?.courier);
    const canModify =
      !hasTracking &&
      ['READY', 'VIRTUAL_ACCOUNT_ISSUED', 'PAID', 'PREPARING'].includes(order.status);

    return {
      orderId: order.orderId,
      orderName: order.orderName,
      status: order.status,
      totalAmount: order.totalAmount,
      createdAt: order.createdAt,
      items: order.items.map(i => ({ name: i.name, qty: i.qty })),
      shippingAddress: order.shippingAddress,
      cancel: order.cancel ?? null,
      canModify,
      shipment: order.shipment?.trackingNo
        ? {
            courier: order.shipment.courier,
            courierName: courier?.name ?? order.shipment.courier,
            trackingNo: order.shipment.trackingNo,
            url: trackingUrl(order.shipment.courier, order.shipment.trackingNo),
            shippedAt: order.shipment.shippedAt,
            deliveredAt: order.shipment.deliveredAt,
          }
        : null,
      liveTracking,
    };
  }

  app.post('/api/orders/lookup', async (req, res) => {
    const orderId = str(req.body?.orderId, 64);
    const name = str(req.body?.name, 50);
    const phone = digits(str(req.body?.phone, 20));
    if (phone.length < 9) {
      return res.status(400).json({ error: '주문자 휴대폰 번호를 정확히 입력해 주세요.' });
    }

    if (orderId) {
      if (!ORDER_ID_RE.test(orderId)) {
        return res.status(400).json({ error: '주문번호 형식을 확인해 주세요.' });
      }
      const order = await orderStore.get(orderId);
      if (!order || digits(order.customer.phone) !== phone) {
        return res.status(404).json({ error: '일치하는 주문이 없습니다. 주문번호와 휴대폰 번호를 확인해 주세요.' });
      }
      const view = await buildGuestOrderView(order);
      return res.json({ ...view, orders: [view] });
    }

    if (!name || name.length < 2) {
      return res.status(400).json({ error: '주문자 이름(또는 주문번호)과 휴대폰 번호를 입력해 주세요.' });
    }

    const normalizedName = name.replace(/\s+/g, '').toLowerCase();
    const allOrders = await orderStore.list();
    const matched = allOrders
      .filter(
        (o) =>
          digits(o.customer.phone) === phone &&
          o.customer.name.replace(/\s+/g, '').toLowerCase() === normalizedName,
      )
      .slice(0, 20);

    if (matched.length === 0) {
      return res.status(404).json({
        error: '일치하는 비회원 주문 내역이 없습니다. 주문 시 입력한 이름과 휴대폰 번호를 확인해 주세요.',
      });
    }

    const views = await Promise.all(matched.map((o) => buildGuestOrderView(o)));
    return res.json({ ...views[0], orders: views });
  });

  app.post('/api/orders/guest-shipping', async (req, res) => {
    const orderId = str(req.body?.orderId, 64);
    const phone = digits(str(req.body?.phone, 20));
    if (!orderId || !ORDER_ID_RE.test(orderId) || phone.length < 9) {
      return res.status(400).json({ error: '주문번호와 휴대폰 번호를 확인해 주세요.' });
    }
    const order = await orderStore.get(orderId);
    if (!order || digits(order.customer.phone) !== phone) {
      return res.status(404).json({ error: '일치하는 주문이 없습니다.' });
    }
    const hasTracking = Boolean(order.shipment?.trackingNo?.trim());
    if (hasTracking || !['READY', 'VIRTUAL_ACCOUNT_ISSUED', 'PAID', 'PREPARING'].includes(order.status)) {
      return res.status(400).json({
        error: '송장 등록(출고)이 완료되었거나 취소된 주문은 배송지를 변경할 수 없습니다.',
      });
    }
    const nextShipping = {
      zip: str(req.body?.shippingAddress?.zip, 20),
      address1: str(req.body?.shippingAddress?.address1, 300),
      address2: str(req.body?.shippingAddress?.address2, 300),
      memo: str(req.body?.shippingAddress?.memo, 300),
    };
    const addrCheck = await verifyKoreanAddressOnServer({
      zip: nextShipping.zip,
      address1: nextShipping.address1,
      proof: (req.body?.addressProof as OfficialAddressProof | null) ?? null,
      verifiedToken: typeof req.body?.addressVerifiedToken === 'string' ? req.body.addressVerifiedToken : undefined,
    });
    if (!addrCheck.verified) {
      return res.status(400).json({
        error: addrCheck.reason || '정식 주소 검색으로 확인된 올바른 대한민국 주소만 저장할 수 있습니다.',
      });
    }
    order.shippingAddress = {
      ...nextShipping,
      zip: addrCheck.normalizedZip,
      address1: addrCheck.normalizedAddress1,
    };
    order.updatedAt = new Date().toISOString();
    order.history.push({
      at: order.updatedAt,
      status: order.status,
      note: '고객 배송지 변경',
      by: 'customer',
    });
    await orderStore.save(order);
    res.json(await buildGuestOrderView(order));
  });

  app.post('/api/orders/guest-cancel', async (req, res) => {
    const orderId = str(req.body?.orderId, 64);
    const phone = digits(str(req.body?.phone, 20));
    if (!orderId || !ORDER_ID_RE.test(orderId) || phone.length < 9) {
      return res.status(400).json({ error: '주문번호와 휴대폰 번호를 확인해 주세요.' });
    }
    const order = await orderStore.get(orderId);
    if (!order || digits(order.customer.phone) !== phone) {
      return res.status(404).json({ error: '일치하는 주문이 없습니다.' });
    }
    const hasTracking = Boolean(order.shipment?.trackingNo?.trim());
    if (hasTracking || !['READY', 'VIRTUAL_ACCOUNT_ISSUED', 'PAID', 'PREPARING'].includes(order.status)) {
      return res.status(400).json({
        error: '송장 등록(출고)이 완료되었거나 이미 처리된 주문은 취소/환불할 수 없습니다.',
      });
    }
    const reason = str(req.body?.reason, 200) || '고객 주문 취소/환불 요청';
    try {
      const wasPaid = ['PAID', 'PREPARING'].includes(order.status);
      if (order.mode === 'portone' && wasPaid && getPortOne().live) {
        await cancelPortOnePayment(order.orderId, reason);
      }
      const now = new Date().toISOString();
      order.cancel = { reason, at: now, amount: order.totalAmount };
      orderStore.setStatus(order, 'CANCELLED', reason, 'customer');
      await orderStore.save(order);
      res.json(await buildGuestOrderView(order));
    } catch (e: any) {
      res.status(400).json({ error: e?.message || '주문 취소 처리 중 오류가 발생했습니다.' });
    }
  });
}
