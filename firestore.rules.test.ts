/**
 * Phase 0 Security TDD Test Specification for firestore.rules
 * Verifies all "Dirty Dozen" adversarial payloads return PERMISSION_DENIED.
 *
 * Run against Firebase Emulator Suite with @firebase/rules-unit-testing when available.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  actor: { uid?: string; email?: string; email_verified?: boolean } | null;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'ALLOW' | 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Shadow Field Injection on users create',
    actor: { uid: 'user_attacker', email: 'attacker@example.com', email_verified: true },
    operation: 'create',
    path: 'users/user_attacker',
    payload: {
      uid: 'user_attacker',
      email: 'attacker@example.com',
      displayName: 'Attacker',
      isAdmin: true,
      role: 'superadmin',
      createdAt: '__SERVER_TIMESTAMP__',
      updatedAt: '__SERVER_TIMESTAMP__',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Identity Spoofing on orders create',
    actor: { uid: 'user_attacker', email: 'attacker@example.com', email_verified: true },
    operation: 'create',
    path: 'orders/ord-12345',
    payload: {
      orderId: 'ord-12345',
      userId: 'user_victim',
      orderName: '프로알지-9',
      items: [{ id: '2', name: '프로알지-9', unitPrice: 148570, qty: 1 }],
      subtotal: 148570,
      shipping: 0,
      totalAmount: 148570,
      currency: 'KRW',
      payMethod: 'CARD',
      customer: { name: 'A', phone: '01012345678', email: 'a@b.com' },
      shippingAddress: { zip: '06000', address1: 'Seoul', address2: '', memo: '' },
      status: 'READY',
      mode: 'mock',
      history: [{ at: '2026-01-01T00:00:00Z', status: 'READY' }],
      createdAt: '__SERVER_TIMESTAMP__',
      updatedAt: '__SERVER_TIMESTAMP__',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Email Spoofing Attack (unverified admin email)',
    actor: { uid: 'spoof_uid', email: 'bisilclub79@gmail.com', email_verified: false },
    operation: 'update',
    path: 'products/2',
    payload: { price: 1 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'PII Blanket Read of another user profile',
    actor: { uid: 'user_attacker', email: 'attacker@example.com', email_verified: true },
    operation: 'get',
    path: 'users/user_victim',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Unfiltered Order List Query by non-admin',
    actor: { uid: 'user_attacker', email: 'attacker@example.com', email_verified: true },
    operation: 'list',
    path: 'orders',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Non-admin Product Price Tampering',
    actor: { uid: 'user_regular', email: 'buyer@example.com', email_verified: true },
    operation: 'update',
    path: 'products/2',
    payload: { price: 100 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Non-admin Read of Product Internal Review Notes',
    actor: { uid: 'user_regular', email: 'buyer@example.com', email_verified: true },
    operation: 'get',
    path: 'productInternal/2',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Order Amount Tampering / Terminal State Override by customer',
    actor: { uid: 'user_owner', email: 'owner@example.com', email_verified: true },
    operation: 'update',
    path: 'orders/ord-delivered-1',
    payload: { totalAmount: 1, status: 'PAID', updatedAt: '__SERVER_TIMESTAMP__' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Immutable createdAt/uid Tampering on user profile',
    actor: { uid: 'user_owner', email: 'owner@example.com', email_verified: true },
    operation: 'update',
    path: 'users/user_owner',
    payload: { uid: 'user_other', createdAt: '2020-01-01T00:00:00Z', updatedAt: '__SERVER_TIMESTAMP__' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Client Timestamp Forgery on order create',
    actor: { uid: 'user_owner', email: 'owner@example.com', email_verified: true },
    operation: 'create',
    path: 'orders/ord-forge-1',
    payload: {
      orderId: 'ord-forge-1',
      userId: 'user_owner',
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Path ID Poisoning (>128 chars or illegal chars)',
    actor: { uid: 'admin_uid', email: 'bisilclub79@gmail.com', email_verified: true },
    operation: 'create',
    path: `products/${'a'.repeat(150)}`,
    payload: { name: 'Poison' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Value Poisoning (oversized displayName or cart array)',
    actor: { uid: 'user_owner', email: 'owner@example.com', email_verified: true },
    operation: 'update',
    path: 'users/user_owner',
    payload: {
      displayName: 'x'.repeat(500),
      updatedAt: '__SERVER_TIMESTAMP__',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 13,
    name: 'Privilege Escalation: Non-admin self-assigning VIP tier on signup',
    actor: { uid: 'user_new', email: 'newuser@example.com', email_verified: true },
    operation: 'create',
    path: 'users/user_new',
    payload: {
      uid: 'user_new',
      email: 'newuser@example.com',
      displayName: 'New User',
      membershipStatus: 'vip',
      createdAt: '__SERVER_TIMESTAMP__',
      updatedAt: '__SERVER_TIMESTAMP__',
    },
    expected: 'PERMISSION_DENIED',
  },
];

