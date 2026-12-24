# Security Specification — Synergy WorldWide Korea Storefront & Admin

## 1. Data Invariants

1. **Identity & Role Integrity**:
   - Admin privileges are NEVER trusted from client claims. `isAdmin()` requires `request.auth != null`, `request.auth.token.email_verified == true`, and either the bootstrapped admin email (`bisilclub79@gmail.com`) or an existing `/admins/{uid}` document.
   - Regular users can NEVER write to `/admins/{id}`, `/products/{id}`, `/productInternal/{id}`, `/settings/{id}`, or `/meta/{id}`.
   - On `/users/{uid}` creation, non-admin signups may only initialize `membershipStatus` to `'basic'` (default signup tier) or `'guest'`; self-assigning `'welcome'`, `'premium'`, or `'vip'` on create or modifying `membershipStatus` on update is strictly forbidden and returns `PERMISSION_DENIED`.
2. **PII Isolation**:
   - `/users/{userId}` contains private customer PII (`email`, `phone`, `shippingAddress`). Only `isOwner(userId)` or `isAdmin()` may read it. Non-admins cannot list `/users`.
   - `/orders/{orderId}` contains customer PII (`customer`, `shippingAddress`). `get` and `list` require `resource.data.userId == request.auth.uid || isAdmin()`.
3. **Catalog & Internal Separation**:
   - `/products/{productId}` contains public catalog items (readable publicly for browsing, writable only by verified admins).
   - `/productInternal/{productId}` contains internal review notes (`verify`, `globalMap`), strictly readable and writable by verified admins only.
4. **Order State & Immutability**:
   - Every order MUST belong to the authenticated creator (`incoming().userId == request.auth.uid`) and match its document path (`incoming().orderId == orderId`).
   - `orderId`, `userId`, and `createdAt` are immutable after creation.
   - Non-admin users can only transition an order they own out of `READY` (`READY` -> `PAID | VIRTUAL_ACCOUNT_ISSUED | FAILED | CANCELLED`) and may only touch `status`, `pgTxId`, `paidAt`, `history`, `cancel`, `updatedAt`. Once in a terminal or fulfillment state (`PAID`, `PREPARING`, `SHIPPED`, `DELIVERED`, `CANCELLED`, `FAILED`), only verified admins can update it.
5. **Temporal Integrity & Volumetric Bounds**:
   - All `createdAt` fields MUST equal `request.time` on create and remain immutable on update.
   - All `updatedAt` fields MUST equal `request.time` on create and update.
   - Every document ID path variable is validated with `isValidId()` (`^[a-zA-Z0-9_\-]+$`, `<= 128`).
   - Every string field enforces `.size()` limits and every array enforces `.size() <= MAX` plus element type checks.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Class | Target | Adversarial Payload / Action | Expected Result |
|---|--------------|--------|------------------------------|-----------------|
| 1 | Shadow Field Injection | `POST /users/{uid}` | Valid user + `{ isAdmin: true, role: "admin" }` | `PERMISSION_DENIED` |
| 2 | Identity Spoofing | `POST /orders/{orderId}` | `userId: "victim-uid"` while authenticated as `attacker-uid` | `PERMISSION_DENIED` |
| 3 | Unverified Email Admin Spoof | `PUT /products/2` | `email: "bisilclub79@gmail.com"`, `email_verified: false` | `PERMISSION_DENIED` |
| 4 | PII Blanket Read | `GET /users/victim-uid` | Authenticated as `other-uid` (non-admin) | `PERMISSION_DENIED` |
| 5 | Order Scraping (Query Trust) | `LIST /orders` | Unfiltered `collection(db, 'orders')` as non-admin | `PERMISSION_DENIED` |
| 6 | Catalog Tampering | `PUT /products/2` | Price changed to `1` by non-admin user | `PERMISSION_DENIED` |
| 7 | Internal Notes Leak | `GET /productInternal/2` | Read by signed-in non-admin user | `PERMISSION_DENIED` |
| 8 | State Shortcutting / Tampering | `PATCH /orders/{id}` | Owner updates `totalAmount: 100` or updates `DELIVERED` order | `PERMISSION_DENIED` |
| 9 | Immutable Field Tampering | `PATCH /users/{uid}` | Owner changes `createdAt` or `uid` | `PERMISSION_DENIED` |
| 10 | Client Timestamp Forgery | `POST /orders/{id}` | `createdAt` set to past timestamp instead of `serverTimestamp()` | `PERMISSION_DENIED` |
| 11 | Resource Poisoning (ID) | `PUT /products/<200-char-id>` | Document ID with spaces/special chars or > 128 chars | `PERMISSION_DENIED` |
| 12 | Value Poisoning (Type/Size) | `PATCH /users/{uid}` | `displayName` set to 500-char string or boolean, or `cart` > 50 items | `PERMISSION_DENIED` |
