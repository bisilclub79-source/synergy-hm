import type { CatalogItem, Courier, OrderStatus, ShopConfig } from '../types';

const TOKEN_KEY = 'synergy.admin.token';

export const getToken = () => sessionStorage.getItem(TOKEN_KEY) || '';
export const setToken = (t: string) => (t ? sessionStorage.setItem(TOKEN_KEY, t) : sessionStorage.removeItem(TOKEN_KEY));

export interface AdminOrder {
  orderId: string;
  orderName: string;
  items: { id: string; name: string; unitPrice: number; qty: number }[];
  subtotal: number;
  shipping: number;
  totalAmount: number;
  currency: 'KRW';
  payMethod: string;
  customer: { name: string; phone: string; email: string };
  shippingAddress: { zip: string; address1: string; address2: string; memo: string };
  status: OrderStatus;
  mode: 'portone' | 'mock';
  pgTxId?: string;
  shipment?: { courier: string; trackingNo: string; shippedAt?: string; deliveredAt?: string };
  trackingUrl?: string;
  history?: { at: string; status: OrderStatus; note?: string; by?: string }[];
  adminMemo?: string;
  cancel?: { reason: string; at: string; amount: number };
  createdAt: string;
  updatedAt: string;
  paidAt?: string;
}

export interface DashboardData {
  ordersToday: number;
  revenueToday: number;
  revenueTotal: number;
  toShip: number;
  shipping: number;
  products: number;
  productsActive: number;
  productsNoPrice: number;
  productsUnverified: number;
  recentOrders: { orderId: string; orderName: string; customer: string; totalAmount: number; status: OrderStatus; createdAt: string }[];
  storage: 'local' | 'firestore';
  paymentLive: boolean;
}

export interface AdminSettings {
  shop: ShopConfig['shop'];
  shipping: ShopConfig['shipping'] & {
    defaultCourier: string;
    couriers: Courier[];
    exchangeInfo: string;
    sweetTrackerApiKey?: string;
  };
  assistant: ShopConfig['assistant'];
  portone: {
    storeId: string;
    channelKey: string;
    tossChannelKey?: string;
    paycoChannelKey?: string;
    identityChannelKey?: string;
    apiSecret: string;
    webhookSecret: string;
  };
  socialAuth?: {
    kakaoClientId: string;
    kakaoClientSecret: string;
    naverClientId: string;
    naverClientSecret: string;
  };
  firebase: {
    storage: 'local' | 'firestore';
    authMode: 'serviceAccount' | 'webSdk';
    projectId: string;
    apiKey: string;
    appId: string;
    authDomain: string;
    storageBucket: string;
    clientEmail: string;
    privateKey: string;
    databaseId: string;
  };
  ai: { geminiApiKey: string };
  env: {
    portoneFromEnv: boolean;
    portoneKeys?: {
      storeId: boolean;
      channelKey: boolean;
      tossChannelKey: boolean;
      paycoChannelKey: boolean;
      identityChannelKey?: boolean;
      apiSecret: boolean;
      webhookSecret: boolean;
    };
    geminiFromEnv: boolean;
  };
  portoneLive: boolean;
}

let onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (fn: () => void) => { onUnauthorized = fn; };

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const token = getToken();
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
  });
  if (res.status === 401 && url !== '/api/admin/login' && url !== '/api/admin/status') {
    setToken('');
    onUnauthorized?.();
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data as T;
}

export const adminApi = {
  status: () => req<{ needsSetup: boolean; authed: boolean; devOpen?: boolean }>('/api/admin/status'),
  setup: (password: string) => req<{ token: string }>('/api/admin/setup', { method: 'POST', body: JSON.stringify({ password }) }),
  login: (password: string) => req<{ token: string }>('/api/admin/login', { method: 'POST', body: JSON.stringify({ password }) }),
  logout: () => req<{ ok: boolean }>('/api/admin/logout', { method: 'POST' }),
  dashboard: () => req<DashboardData>('/api/admin/dashboard'),
  listProducts: () => req<CatalogItem[]>('/api/admin/products'),
  createProduct: (item: Partial<CatalogItem>) => req<CatalogItem>('/api/admin/products', { method: 'POST', body: JSON.stringify(item) }),
  updateProduct: (id: string, item: Partial<CatalogItem>) => req<CatalogItem>(`/api/admin/products/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(item) }),
  deleteProduct: (id: string) => req<{ ok: boolean }>(`/api/admin/products/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  uploadImage: (filename: string, data: string) => req<{ url: string }>('/api/admin/upload', { method: 'POST', body: JSON.stringify({ filename, data }) }),
  listOrders: () => req<AdminOrder[]>('/api/admin/orders'),
  updateOrder: (id: string, body: { status?: OrderStatus; adminMemo?: string; note?: string; shipment?: { courier: string; trackingNo: string } }) =>
    req<AdminOrder>(`/api/admin/orders/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(body) }),
  cancelOrder: (id: string, reason: string) =>
    req<AdminOrder>(`/api/admin/orders/${encodeURIComponent(id)}/cancel`, { method: 'POST', body: JSON.stringify({ reason }) }),
  bulkShipments: (items: { orderId: string; courier: string; trackingNo: string }[]) =>
    req<{ updated: number; orderIds: string[] }>('/api/admin/shipments/bulk', { method: 'POST', body: JSON.stringify({ items }) }),
  getSettings: () => req<AdminSettings>('/api/admin/settings'),
  saveSettings: (body: Partial<AdminSettings>) => req<AdminSettings>('/api/admin/settings', { method: 'PUT', body: JSON.stringify(body) }),
  changePassword: (current: string, next: string) => req<{ ok: boolean }>('/api/admin/settings/password', { method: 'POST', body: JSON.stringify({ current, next }) }),
  testPortOne: () => req<{ ok: boolean; message: string }>('/api/admin/test/portone', { method: 'POST' }),
  testFirebase: () => req<{ ok: boolean; message: string }>('/api/admin/test/firebase', { method: 'POST' }),
  migrateFirebase: (switchToFirestore = false) =>
    req<{ ok: boolean; message: string }>('/api/admin/firebase/migrate', { method: 'POST', body: JSON.stringify({ switchToFirestore }) }),
};

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('파일을 읽지 못했습니다.'));
    reader.readAsDataURL(file);
  });
}

export const won = (n: number) => `₩${(n || 0).toLocaleString('ko-KR')}`;
