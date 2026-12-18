import type { Express, Request, Response, NextFunction } from 'express';
import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { CATEGORIES, LEGAL_TYPES, type CatalogItem, type OrderStatus } from '../src/types';
import {
  getSettings, hasAdminPassword, setAdminPassword, verifyAdminPassword,
  adminSettingsView, applyAdminSettings, getPortOne,
} from './settings';
import { catalogStore } from './catalogStore';
import { orderStore } from './orderStore';
import { cancelPortOnePayment, testPortOneSecret, trackingUrl } from './payments';
import { testFirestore, migrateLocalToFirestore, storageMode } from './storage';

/** 관리자 API — 개발 기간에는 로그인 없이 바로 접근 가능 (운영 시 .env에 ADMIN_AUTH_REQUIRED=true 설정) */

const DEV_OPEN_ADMIN = process.env.ADMIN_AUTH_REQUIRED !== 'true';
const sessions = new Map<string, number>();
const SESSION_MS = 12 * 60 * 60 * 1000;
const failures = new Map<string, { count: number; until: number }>();
const UPLOAD_DIR = path.join(process.cwd(), 'data', 'uploads');

const newToken = () => {
  const t = crypto.randomBytes(32).toString('hex');
  sessions.set(t, Date.now() + SESSION_MS);
  return t;
};

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (DEV_OPEN_ADMIN) return next();
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const exp = sessions.get(token);
  if (!exp || exp < Date.now()) {
    sessions.delete(token);
    return res.status(401).json({ error: '로그인이 필요합니다.' });
  }
  sessions.set(token, Date.now() + SESSION_MS);
  next();
}

const s = (v: unknown, max = 2000) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const sArr = (v: unknown, max = 1000) => (Array.isArray(v) ? v.map(x => s(x, max)).filter(Boolean) : []);
const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

function sanitizeProduct(input: any, id: string): CatalogItem {
  const category = CATEGORIES.includes(input.category) ? input.category : 'Core Nutrition';
  const legalType = LEGAL_TYPES.includes(input.legalType) ? input.legalType : 'unverified';
  const status = ['active', 'soldout', 'hidden'].includes(input.status) ? input.status : 'active';
  const rows = <T>(v: unknown, map: (r: any) => T | null): T[] => (Array.isArray(v) ? v.map(map).filter((x): x is T => !!x) : []);
  return {
    id,
    name: s(input.name, 200),
    englishName: s(input.englishName, 200) || undefined,
    price: Math.max(0, Math.round(num(input.price))),
    category,
    legalType,
    status,
    sortOrder: num(input.sortOrder),
    imageUrl: s(input.imageUrl, 1000),
    gallery: sArr(input.gallery, 1000),
    badge: s(input.badge, 60) || undefined,
    spec: s(input.spec, 300) || undefined,
    headline: s(input.headline, 1000),
    targets: sArr(input.targets),
    ingredients: rows(input.ingredients, r => (s(r?.name) ? { name: s(r.name, 200), amount: s(r.amount, 100) || undefined, note: s(r.note, 300) || undefined } : null)),
    claims: sArr(input.claims),
    features: sArr(input.features),
    usage: s(input.usage) || undefined,
    nutrition: rows(input.nutrition, r => (s(r?.name) ? { name: s(r.name, 100), amount: s(r.amount, 100), pct: r.pct === '' || r.pct == null ? undefined : num(r.pct) } : null)),
    faq: rows(input.faq, r => (s(r?.q) && s(r?.a) ? { q: s(r.q, 300), a: s(r.a, 2000) } : null)),
    cautions: sArr(input.cautions),
    verify: sArr(input.verify),
    globalMap: s(input.globalMap?.name) ? { name: s(input.globalMap.name, 100), note: s(input.globalMap.note, 1000) } : undefined,
    components: rows(input.components, r => (s(r?.name) ? { id: s(r.id, 50) || undefined, name: s(r.name, 200), qty: Math.max(1, Math.round(num(r.qty)) || 1) } : null)),
    crossSell: sArr(input.crossSell, 50),
    concerns: sArr(input.concerns, 30) as CatalogItem['concerns'],
    keywords: sArr(input.keywords, 50),
  };
}

export function registerAdminRoutes(app: Express) {
  app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d' }));

  // ── 인증 ──
  app.get('/api/admin/status', (req, res) => {
    if (DEV_OPEN_ADMIN) return res.json({ needsSetup: false, authed: true, devOpen: true });
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    const exp = sessions.get(token);
    res.json({ needsSetup: !hasAdminPassword(), authed: !!exp && exp > Date.now(), devOpen: false });
  });

  app.post('/api/admin/setup', (req, res) => {
    if (hasAdminPassword()) return res.status(400).json({ error: '이미 관리자 비밀번호가 설정되어 있습니다.' });
    const pw = s(req.body?.password, 200);
    if (pw.length < 8) return res.status(400).json({ error: '비밀번호는 8자 이상이어야 합니다.' });
    setAdminPassword(pw);
    res.json({ token: newToken() });
  });

  app.post('/api/admin/login', (req, res) => {
    const ip = req.ip || 'unknown';
    const f = failures.get(ip);
    if (f && f.until > Date.now()) return res.status(429).json({ error: '로그인 시도가 너무 많습니다. 잠시 후 다시 시도하세요.' });
    if (!verifyAdminPassword(s(req.body?.password, 200))) {
      const count = (f?.count ?? 0) + 1;
      failures.set(ip, { count, until: count >= 5 ? Date.now() + 5 * 60 * 1000 : 0 });
      return res.status(401).json({ error: '비밀번호가 올바르지 않습니다.' });
    }
    failures.delete(ip);
    res.json({ token: newToken() });
  });

  app.post('/api/admin/logout', (req, res) => {
    sessions.delete((req.headers.authorization || '').replace(/^Bearer\s+/i, ''));
    res.json({ ok: true });
  });

  app.use('/api/admin', requireAdmin);

  // ── 대시보드 ──
  app.get('/api/admin/dashboard', async (_req, res) => {
    const [orders, products] = await Promise.all([orderStore.list(), catalogStore.listAll()]);
    const today = new Date().toISOString().slice(0, 10);
    const paidStatuses: OrderStatus[] = ['PAID', 'PREPARING', 'SHIPPED', 'DELIVERED'];
    const paid = orders.filter(o => paidStatuses.includes(o.status));
    res.json({
      ordersToday: orders.filter(o => o.createdAt.startsWith(today)).length,
      revenueToday: paid.filter(o => (o.paidAt ?? o.createdAt).startsWith(today)).reduce((a, o) => a + o.totalAmount, 0),
      revenueTotal: paid.reduce((a, o) => a + o.totalAmount, 0),
      toShip: orders.filter(o => o.status === 'PAID' || o.status === 'PREPARING').length,
      shipping: orders.filter(o => o.status === 'SHIPPED').length,
      products: products.length,
      productsActive: products.filter(p => p.status === 'active').length,
      productsNoPrice: products.filter(p => p.price <= 0 && p.status !== 'hidden').length,
      productsUnverified: products.filter(p => p.legalType === 'unverified').length,
      recentOrders: orders.slice(0, 8).map(o => ({ orderId: o.orderId, orderName: o.orderName, customer: o.customer.name, totalAmount: o.totalAmount, status: o.status, createdAt: o.createdAt })),
      storage: storageMode(),
      paymentLive: getPortOne().live,
    });
  });

  // ── 제품 ──
  app.get('/api/admin/products', async (_req, res) => res.json(await catalogStore.listAll()));

  app.get('/api/admin/products/:id', async (req, res) => {
    const p = await catalogStore.get(req.params.id);
    return p ? res.json(p) : res.status(404).json({ error: 'not found' });
  });

  app.post('/api/admin/products', async (req, res) => {
    const id = s(req.body?.id, 40).replace(/[^\w-]/g, '') || `p${Date.now().toString(36)}`;
    if (await catalogStore.get(id)) return res.status(400).json({ error: '이미 존재하는 제품 ID입니다.' });
    const item = sanitizeProduct(req.body ?? {}, id);
    if (!item.name) return res.status(400).json({ error: '제품명을 입력하세요.' });
    if (!item.sortOrder) item.sortOrder = (await catalogStore.listAll()).length + 1;
    res.json(await catalogStore.save(item));
  });

  app.put('/api/admin/products/:id', async (req, res) => {
    if (!(await catalogStore.get(req.params.id))) return res.status(404).json({ error: 'not found' });
    const item = sanitizeProduct(req.body ?? {}, req.params.id);
    if (!item.name) return res.status(400).json({ error: '제품명을 입력하세요.' });
    res.json(await catalogStore.save(item));
  });

  app.delete('/api/admin/products/:id', async (req, res) => {
    await catalogStore.remove(req.params.id);
    res.json({ ok: true });
  });

  app.post('/api/admin/upload', (req, res) => {
    const { filename, data } = req.body ?? {};
    const m = /^data:(image\/(png|jpeg|webp|gif));base64,(.+)$/.exec(String(data || ''));
    if (!m) return res.status(400).json({ error: 'PNG/JPG/WEBP/GIF 이미지만 업로드할 수 있습니다.' });
    const buf = Buffer.from(m[3], 'base64');
    if (buf.length > 5 * 1024 * 1024) return res.status(413).json({ error: '5MB 이하 이미지만 업로드할 수 있습니다.' });
    const ext = m[2] === 'jpeg' ? 'jpg' : m[2];
    const base = s(filename, 60).replace(/\.[^.]+$/, '').replace(/[^\w-]/g, '').slice(0, 30) || 'img';
    const name = `${base}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    fs.writeFileSync(path.join(UPLOAD_DIR, name), buf);
    res.json({ url: `/uploads/${name}` });
  });

  // ── 주문 ──
  app.get('/api/admin/orders', async (_req, res) => {
    const orders = await orderStore.list();
    res.json(orders.map(o => ({ ...o, trackingUrl: trackingUrl(o.shipment?.courier, o.shipment?.trackingNo) })));
  });

  app.patch('/api/admin/orders/:id', async (req, res) => {
    const order = await orderStore.get(req.params.id);
    if (!order) return res.status(404).json({ error: 'not found' });
    const { status, adminMemo, shipment } = req.body ?? {};
    if (typeof adminMemo === 'string') order.adminMemo = adminMemo.slice(0, 2000);
    if (shipment && typeof shipment === 'object') {
      const courier = s(shipment.courier, 30);
      const trackingNo = s(shipment.trackingNo, 40).replace(/\s/g, '');
      order.shipment = { ...(order.shipment ?? { courier: '', trackingNo: '' }), courier, trackingNo };
      if (courier && trackingNo && ['PAID', 'PREPARING'].includes(order.status) && !status) {
        order.shipment.shippedAt = new Date().toISOString();
        orderStore.setStatus(order, 'SHIPPED', `송장 등록 ${trackingNo}`, 'admin');
      }
    }
    const allowed: OrderStatus[] = ['PAID', 'PREPARING', 'SHIPPED', 'DELIVERED', 'VIRTUAL_ACCOUNT_ISSUED', 'READY', 'FAILED'];
    if (status && allowed.includes(status)) {
      if (status === 'SHIPPED' && order.shipment && !order.shipment.shippedAt) order.shipment.shippedAt = new Date().toISOString();
      if (status === 'DELIVERED' && order.shipment) order.shipment.deliveredAt = new Date().toISOString();
      orderStore.setStatus(order, status, s(req.body?.note, 200) || undefined, 'admin');
    }
    await orderStore.save(order);
    res.json(order);
  });

  app.post('/api/admin/orders/:id/cancel', async (req, res) => {
    const order = await orderStore.get(req.params.id);
    if (!order) return res.status(404).json({ error: 'not found' });
    if (order.status === 'CANCELLED') return res.status(400).json({ error: '이미 취소된 주문입니다.' });
    const reason = s(req.body?.reason, 200) || '관리자 취소';
    try {
      const wasPaid = ['PAID', 'PREPARING', 'SHIPPED', 'DELIVERED', 'VIRTUAL_ACCOUNT_ISSUED'].includes(order.status);
      if (order.mode === 'portone' && wasPaid && getPortOne().live) {
        await cancelPortOnePayment(order.orderId, reason);
      }
      order.cancel = { reason, at: new Date().toISOString(), amount: order.totalAmount };
      orderStore.setStatus(order, 'CANCELLED', reason, 'admin');
      await orderStore.save(order);
      res.json(order);
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  app.post('/api/admin/shipments/bulk', async (req, res) => {
    const items: any[] = Array.isArray(req.body?.items) ? req.body.items : [];
    const done: string[] = [];
    for (const it of items) {
      const order = await orderStore.get(s(it.orderId, 100));
      const courier = s(it.courier, 30);
      const trackingNo = s(it.trackingNo, 40).replace(/\s/g, '');
      if (!order || !courier || !trackingNo) continue;
      order.shipment = { courier, trackingNo, shippedAt: new Date().toISOString() };
      orderStore.setStatus(order, 'SHIPPED', `송장 등록 ${trackingNo}`, 'admin');
      await orderStore.save(order);
      done.push(order.orderId);
    }
    res.json({ updated: done.length, orderIds: done });
  });

  // ── 설정 ──
  app.get('/api/admin/settings', (_req, res) => res.json(adminSettingsView()));

  app.put('/api/admin/settings', (req, res) => {
    applyAdminSettings(req.body ?? {});
    catalogStore.invalidate();
    res.json(adminSettingsView());
  });

  app.post('/api/admin/settings/password', (req, res) => {
    const current = s(req.body?.current, 200);
    const next = s(req.body?.next, 200);
    if (!verifyAdminPassword(current)) return res.status(400).json({ error: '현재 비밀번호가 올바르지 않습니다.' });
    if (next.length < 8) return res.status(400).json({ error: '새 비밀번호는 8자 이상이어야 합니다.' });
    setAdminPassword(next);
    res.json({ ok: true });
  });

  app.post('/api/admin/test/portone', async (_req, res) => {
    if (!getPortOne().apiSecret) return res.json({ ok: false, message: 'API Secret이 입력되지 않았습니다.' });
    try { res.json(await testPortOneSecret()); } catch (e: any) { res.json({ ok: false, message: e.message }); }
  });

  app.post('/api/admin/test/firebase', async (_req, res) => {
    try { await testFirestore(); res.json({ ok: true, message: 'Firestore 읽기/쓰기 성공' }); }
    catch (e: any) { res.json({ ok: false, message: e.message }); }
  });

  app.post('/api/admin/firebase/migrate', async (req, res) => {
    try {
      await catalogStore.ensureLocalSeed();
      const result = await migrateLocalToFirestore(['products', 'orders']);
      if (req.body?.switchToFirestore) {
        applyAdminSettings({ firebase: { storage: 'firestore' } });
      }
      catalogStore.invalidate();
      res.json({
        ok: true,
        message: `Firestore 업로드 완료 — 제품 ${result.products}건, 주문 ${result.orders}건${req.body?.switchToFirestore ? ' (Firestore 모드로 전환됨)' : ''}`,
      });
    } catch (e: any) {
      res.json({ ok: false, message: e.message });
    }
  });

  app.get('/api/admin/couriers', (_req, res) => res.json(getSettings().shipping.couriers));
}
