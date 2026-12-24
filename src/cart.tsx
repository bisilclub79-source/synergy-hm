import { createContext, useContext, useEffect, useMemo, useRef, useState, ReactNode } from 'react';
import type { PricingDisplaySettings, Product, ShopConfig } from './types';
import { calcShipping, MAX_QTY_PER_ITEM } from './config/shop';
import { useCatalog } from './store/catalog';
import { useAuth } from './lib/auth';
import { resolveUnitPrice } from './lib/pricing';

export interface CartLine { id: string; qty: number }
export interface ResolvedLine extends CartLine { product: Product; unitPrice: number; lineTotal: number }

interface CartContextType {
  lines: CartLine[];
  resolved: ResolvedLine[];
  count: number;
  subtotal: number;
  shipping: number;
  total: number;
  add: (id: string, qty?: number) => void;
  setQty: (id: string, qty: number) => void;
  remove: (id: string) => void;
  clear: () => void;
  isOpen: boolean;
  open: () => void;
  close: () => void;
  /** 결제 대상 (장바구니 전체 또는 바로구매 단건) */
  checkoutLines: CartLine[] | null;
  checkoutSource: 'cart' | 'direct' | null;
  startCheckout: (lines: CartLine[], source: 'cart' | 'direct') => void;
  endCheckout: () => void;
}

const CartContext = createContext<CartContextType | null>(null);
const STORAGE_KEY = 'synergy.cart.v1';

export const isPurchasable = (p?: Product) => !!p && p.price > 0 && (p.status ?? 'active') === 'active';

export const resolveLines = (
  lines: CartLine[],
  products: Product[],
  tierOrIsMember: import('./types').MembershipStatus | boolean = 'guest',
  pricingDisplay?: PricingDisplaySettings,
): ResolvedLine[] =>
  lines
    .map(l => {
      const product = products.find(p => p.id === l.id);
      if (!product || !isPurchasable(product)) return null;
      const unitPrice = resolveUnitPrice(product, tierOrIsMember, pricingDisplay);
      return { ...l, product, unitPrice, lineTotal: unitPrice * l.qty };
    })
    .filter((l): l is ResolvedLine => !!l);

export const summarize = (resolved: ResolvedLine[], cfg: ShopConfig['shipping'], zip?: string) => {
  const subtotal = resolved.reduce((a, l) => a + l.lineTotal, 0);
  const shipping = calcShipping(subtotal, cfg, zip);
  return { subtotal, shipping, total: subtotal + shipping };
};

const clampQty = (q: number) => Math.max(1, Math.min(MAX_QTY_PER_ITEM, Math.floor(q) || 1));

export function CartProvider({ children }: { children: ReactNode }) {
  const { products, config } = useCatalog();
  const { user, profile, memberTier, syncCart } = useAuth();
  const [lines, setLines] = useState<CartLine[]>(() => {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); } catch { return []; }
  });
  const [isOpen, setIsOpen] = useState(false);
  const [checkoutLines, setCheckoutLines] = useState<CartLine[] | null>(null);
  const [checkoutSource, setCheckoutSource] = useState<'cart' | 'direct' | null>(null);

  const hydratedUidRef = useRef<string | null>(null);
  const lastSyncedJsonRef = useRef<string>('');

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
  }, [lines]);

  // Hydrate & merge cart from Firestore once when user signs in
  const uid = user?.uid ?? null;
  useEffect(() => {
    if (!uid) {
      hydratedUidRef.current = null;
      return;
    }
    if (!profile || profile.uid !== uid || hydratedUidRef.current === uid) return;
    hydratedUidRef.current = uid;
    const remote = Array.isArray(profile.cart) ? profile.cart : [];
    if (remote.length > 0) {
      setLines((prev) => {
        const merged = new Map<string, number>();
        remote.forEach((l) => merged.set(l.id, clampQty(l.qty)));
        prev.forEach((l) => merged.set(l.id, clampQty((merged.get(l.id) ?? 0) + l.qty)));
        const next = Array.from(merged.entries()).map(([id, qty]) => ({ id, qty }));
        lastSyncedJsonRef.current = JSON.stringify(remote);
        return next;
      });
    } else {
      lastSyncedJsonRef.current = JSON.stringify([]);
    }
  }, [uid, profile]);

  // Debounced sync of cart changes to Firestore (>= 1.2s, skip no-ops)
  useEffect(() => {
    if (!uid || hydratedUidRef.current !== uid) return;
    const serialized = JSON.stringify(lines);
    if (serialized === lastSyncedJsonRef.current) return;
    const timer = setTimeout(() => {
      lastSyncedJsonRef.current = serialized;
      syncCart(lines);
    }, 1200);
    return () => clearTimeout(timer);
  }, [uid, lines, syncCart]);

  const resolved = useMemo(
    () => resolveLines(lines, products, user ? memberTier : 'guest', config.pricingDisplay),
    [lines, products, user, memberTier, config.pricingDisplay],
  );
  const { subtotal, shipping, total } = summarize(resolved, config.shipping);

  const value: CartContextType = {
    lines,
    resolved,
    count: resolved.reduce((a, l) => a + l.qty, 0),
    subtotal,
    shipping,
    total,
    add: (id, qty = 1) => setLines(prev => {
      const found = prev.find(l => l.id === id);
      return found
        ? prev.map(l => (l.id === id ? { ...l, qty: clampQty(l.qty + qty) } : l))
        : [...prev, { id, qty: clampQty(qty) }];
    }),
    setQty: (id, qty) => setLines(prev => prev.map(l => (l.id === id ? { ...l, qty: clampQty(qty) } : l))),
    remove: id => setLines(prev => prev.filter(l => l.id !== id)),
    clear: () => setLines([]),
    isOpen,
    open: () => setIsOpen(true),
    close: () => setIsOpen(false),
    checkoutLines,
    checkoutSource,
    startCheckout: (l, source) => { setCheckoutLines(l); setCheckoutSource(source); setIsOpen(false); },
    endCheckout: () => { setCheckoutLines(null); setCheckoutSource(null); },
  };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
