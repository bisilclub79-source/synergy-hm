import type { Express, Request, Response } from 'express';
import crypto from 'crypto';
import { catalogStore } from './catalogStore';
import { getSettings, getPortOne, calcShippingFee } from './settings';
import { orderStore, Order, OrderItem } from './orderStore';

/**
 * PortOne(포트원) V2 결제 연동 라우트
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
const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const digits = (v: string) => v.replace(/\D/g, '');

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

async function syncPayment(order: Order): Promise<Order> {
  if (order.mode === 'mock') {
    if (order.status === 'READY') {
      orderStore.setStatus(order, 'PAID', '테스트 모드 결제');
      order.paidAt = new Date().toISOString();
      await orderStore.save(order);
    }
    return order;
  }

  const payment = await fetchPortOnePayment(order.orderId);
  if (payment.amount?.total !== order.totalAmount || payment.currency !== 'KRW') {
    orderStore.setStatus(order, 'FAILED', '결제 금액 불일치');
    await orderStore.save(order);
    throw new Error('결제 금액이 주문 금액과 일치하지 않습니다.');
  }
  // 이미 배송 단계로 넘어간 주문은 상태를 되돌리지 않음
  const progressed = ['PREPARING', 'SHIPPED', 'DELIVERED'].includes(order.status);
  if (payment.status === 'PAID' && !progressed && order.status !== 'PAID') {
    orderStore.setStatus(order, 'PAID', 'PortOne 결제 확인');
    order.paidAt = order.paidAt || new Date().toISOString();
  } else if (payment.status === 'VIRTUAL_ACCOUNT_ISSUED' && order.status === 'READY') {
    orderStore.setStatus(order, 'VIRTUAL_ACCOUNT_ISSUED', '가상계좌 발급');
  } else if (payment.status === 'CANCELLED' && order.status !== 'CANCELLED') {
    orderStore.setStatus(order, 'CANCELLED', 'PortOne 취소 확인');
  } else if (payment.status === 'FAILED' && order.status === 'READY') {
    orderStore.setStatus(order, 'FAILED', 'PortOne 결제 실패');
  }
  order.pgTxId = payment.transactionId;
  await orderStore.save(order);
  return order;
}

export function trackingUrl(courierCode?: string, trackingNo?: string) {
  if (!courierCode || !trackingNo) return '';
  const c = getSettings().shipping.couriers.find(x => x.code === courierCode);
  return c ? c.trackingUrl.replace('{no}', encodeURIComponent(trackingNo)) : '';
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
            ...(p.tossChannelKey ? { tossChannelKey: p.tossChannelKey } : {}),
            ...(p.paycoChannelKey ? { paycoChannelKey: p.paycoChannelKey } : {}),
            ...(p.identityChannelKey ? { identityChannelKey: p.identityChannelKey } : {}),
          }
        : {
            mode: 'mock',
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
      const products = await catalogStore.listAll();
      const orderItems: OrderItem[] = [];
      for (const it of items) {
        const p = products.find(x => x.id === String(it?.id));
        const qty = Math.floor(Number(it?.qty));
        if (!p || p.price <= 0 || p.status !== 'active') return res.status(400).json({ error: `판매할 수 없는 상품입니다: ${p?.name ?? it?.id}` });
        if (!(qty >= 1 && qty <= 99)) return res.status(400).json({ error: '수량이 올바르지 않습니다.' });
        orderItems.push({ id: p.id, name: p.name, unitPrice: p.price, qty });
      }

      const c = { name: str(customer?.name, 50), phone: str(customer?.phone, 20), email: str(customer?.email, 100) };
      const s = { zip: str(shipping?.zip, 10), address1: str(shipping?.address1), address2: str(shipping?.address2), memo: str(shipping?.memo) };
      if (!c.name || !c.phone || !c.email || !s.zip || !s.address1) {
        return res.status(400).json({ error: '주문자/배송지 필수 정보가 누락되었습니다.' });
      }
      const method = ['CARD', 'EASY_PAY', 'TRANSFER', 'VIRTUAL_ACCOUNT'].includes(payMethod) ? payMethod : 'CARD';
      const subtotal = orderItems.reduce((a, i) => a + i.unitPrice * i.qty, 0);
      const shippingFee = calcShippingFee(subtotal, s.zip);
      const now = new Date().toISOString();
      const first = orderItems[0].name;
      const p = getPortOne();
      const live = p.clientLive;
      const order: Order = {
        orderId: `ord-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
        orderName: orderItems.length > 1 ? `${first} 외 ${orderItems.length - 1}건` : first,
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
        history: [{ at: now, status: 'READY', note: '주문 생성', by: 'customer' }],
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
              ...(p.tossChannelKey ? { tossChannelKey: p.tossChannelKey } : {}),
              ...(p.paycoChannelKey ? { paycoChannelKey: p.paycoChannelKey } : {}),
            }
          : { mode: 'mock' },
      });
    } catch (e: any) {
      console.error('[orders/prepare]', e);
      res.status(500).json({ error: e.message });
    }
  });

  app.post('/api/payments/complete', async (req, res) => {
    const paymentId = str(req.body?.paymentId, 100);
    const order = await orderStore.get(paymentId);
    if (!order) return res.status(404).json({ error: '주문을 찾을 수 없습니다.' });
    try {
      const synced = await syncPayment(order);
      res.json({ status: synced.status, order: { orderId: synced.orderId, totalAmount: synced.totalAmount, mode: synced.mode } });
    } catch (e: any) {
      console.error('[payments/complete]', e);
      res.status(400).json({ error: e.message });
    }
  });

  app.post('/api/payments/webhook', async (req, res) => {
    // TODO(운영): webhookSecret 설정 시 @portone/server-sdk 의 Webhook.verify()로 서명 검증 후 처리하세요.
    const paymentId: string | undefined = req.body?.data?.paymentId;
    if (!paymentId) return res.status(200).end();
    const order = await orderStore.get(paymentId);
    if (order && getPortOne().live) {
      try { await syncPayment(order); } catch (e) { console.error('[payments/webhook]', e); }
    }
    res.status(200).end();
  });

  app.post('/api/orders/lookup', async (req, res) => {
    const orderId = str(req.body?.orderId, 100);
    const phone = digits(str(req.body?.phone, 20));
    const order = orderId ? await orderStore.get(orderId) : undefined;
    if (!order || !phone || digits(order.customer.phone) !== phone) {
      return res.status(404).json({ error: '일치하는 주문이 없습니다. 주문번호와 휴대폰 번호를 확인해 주세요.' });
    }
    const courier = getSettings().shipping.couriers.find(c => c.code === order.shipment?.courier);
    res.json({
      orderId: order.orderId,
      orderName: order.orderName,
      status: order.status,
      totalAmount: order.totalAmount,
      createdAt: order.createdAt,
      items: order.items.map(i => ({ name: i.name, qty: i.qty })),
      shipment: order.shipment
        ? { courierName: courier?.name ?? order.shipment.courier, trackingNo: order.shipment.trackingNo, url: trackingUrl(order.shipment.courier, order.shipment.trackingNo), shippedAt: order.shipment.shippedAt }
        : null,
    });
  });
}
