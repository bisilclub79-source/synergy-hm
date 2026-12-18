import type { OrderStatus } from '../src/types';
import { getRepo } from './storage';

/** 주문 저장소 — 저장소 모드(local/firestore)는 설정에서 선택 */

export type { OrderStatus };

export interface OrderItem {
  id: string;
  name: string;
  unitPrice: number;
  qty: number;
}

export interface OrderHistory {
  at: string;
  status: OrderStatus;
  note?: string;
  by?: 'system' | 'admin' | 'customer';
}

export interface Order {
  orderId: string;
  orderName: string;
  items: OrderItem[];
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
  history?: OrderHistory[];
  adminMemo?: string;
  cancel?: { reason: string; at: string; amount: number };
  createdAt: string;
  updatedAt: string;
  paidAt?: string;
}

const COLLECTION = 'orders';

export const orderStore = {
  async get(orderId: string): Promise<Order | undefined> {
    return getRepo<Order>(COLLECTION).get(orderId);
  },
  async save(order: Order) {
    await getRepo<Order>(COLLECTION).put(order.orderId, { ...order, updatedAt: new Date().toISOString() });
  },
  async list(): Promise<Order[]> {
    return (await getRepo<Order>(COLLECTION).list()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
  /** 상태 변경 + 이력 기록 */
  setStatus(order: Order, status: OrderStatus, note?: string, by: OrderHistory['by'] = 'system') {
    if (order.status !== status || note) {
      order.history = [...(order.history ?? []), { at: new Date().toISOString(), status, note, by }];
    }
    order.status = status;
  },
};
