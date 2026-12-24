import { useEffect, useState } from 'react';
import {
  Award,
  ChevronRight,
  ExternalLink,
  LogIn,
  LogOut,
  Package,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  User,
  X,
} from 'lucide-react';
import { useI18n, formatKRW } from '../i18n';
import { useCart } from '../cart';
import { useCatalog } from '../store/catalog';
import { getPublicMemberEmail, useAuth } from '../lib/auth';
import { fetchMyOrdersFirestore } from '../lib/firestoreStore';
import { navigateApp } from '../lib/navigation';
import { displayName } from '../productNames';
import { getCommonMemberPolicy, resolveEffectiveMemberRule } from '../lib/pricing';
import type { OrderRecord, OrderStatus } from '../types';
import { ProductVisual } from './ProductVisual';
import { TierBenefitsGuide } from './TierBenefitsGuide';

interface CartDrawerProps {
  onOpenProfile: () => void;
}

export function CartDrawer({ onOpenProfile }: CartDrawerProps) {
  const { t, lang } = useI18n();
  const cart = useCart();
  const { products, config, fullSettings } = useCatalog();
  const {
    user,
    profile,
    isAdmin,
    isMember,
    memberTier,
    openAuthModal,
    signOut,
    busy: authBusy,
  } = useAuth();
  const pricingRule = resolveEffectiveMemberRule(user ? memberTier : 'guest', config.pricingDisplay);
  const tierSummary = getCommonMemberPolicy(config.pricingDisplay).allTiersSummaryLabel;

  const [tab, setTab] = useState<'cart' | 'orders' | 'tiers'>('cart');
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [ordersErr, setOrdersErr] = useState('');

  const uid = user?.uid ?? null;
  const isKo = lang === 'ko';
  const publicEmail = getPublicMemberEmail(user, profile);
  const memberName =
    profile?.displayName || user?.displayName || (publicEmail ? publicEmail.split('@')[0] : '') || '회원';

  useEffect(() => {
    if (!cart.isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && cart.close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cart.isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadOrders = async (targetUid: string) => {
    setLoadingOrders(true);
    setOrdersErr('');
    try {
      const list = await fetchMyOrdersFirestore(targetUid, fullSettings.shipping.couriers);
      setOrders(list);
    } catch (e: any) {
      setOrdersErr(e?.message || '주문 내역을 불러오지 못했습니다.');
    } finally {
      setLoadingOrders(false);
    }
  };

  useEffect(() => {
    if (!cart.isOpen || !uid) return;
    loadOrders(uid);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart.isOpen, uid]);

  if (!cart.isOpen) return null;

  const remaining = config.shipping.freeThreshold - cart.subtotal;

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/30" onClick={cart.close} />
      <aside className="absolute right-0 top-0 h-full w-full max-w-md bg-white shadow-2xl flex flex-col animate-in slide-in-from-right duration-300">
        {/* Header */}
        <div className="flex items-center justify-between px-6 h-16 border-b border-gray-200 shrink-0">
          <h2 className="text-base font-bold text-gray-900">
            {user
              ? `${t.header.cart} · ${t.header.orderLookup}`
              : `${isKo ? '로그인' : 'Sign in'} · ${t.header.cart}`}
          </h2>
          <button
            type="button"
            onClick={cart.close}
            className="w-9 h-9 rounded-full hover:bg-gray-100 flex items-center justify-center text-gray-500"
            aria-label="close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Integrated Account / Login Strip */}
        <div className="px-6 py-3.5 border-b border-gray-200 bg-gray-50/80 shrink-0">
          {!user ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-8 h-8 rounded-full bg-white border border-gray-200 flex items-center justify-center text-gray-500 shrink-0">
                    <User className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-gray-900 truncate">
                      {isKo ? '회원 로그인 · 간편가입' : 'Sign In / Sign Up'}
                    </div>
                    <div className="text-[11px] text-gray-500 truncate">
                      {isKo ? '패스 · 카톡 · 네이버 · 토스 간편인증 지원' : 'Korean app quick verification'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openAuthModal('login')}
                    disabled={authBusy}
                    className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-gray-900 text-white text-xs font-bold hover:bg-black disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>{isKo ? '로그인' : 'Sign in'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openAuthModal('signup')}
                    disabled={authBusy}
                    className="inline-flex items-center h-8 px-2.5 rounded-lg border border-brand/40 bg-white text-brand-dark text-xs font-bold hover:bg-brand-soft whitespace-nowrap cursor-pointer"
                  >
                    <span>{isKo ? '회원가입' : 'Join'}</span>
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 text-[11px] text-gray-500">
                <button
                  type="button"
                  onClick={() => openAuthModal('findId')}
                  className="hover:text-gray-900 hover:underline cursor-pointer"
                >
                  아이디 찾기
                </button>
                <span className="text-gray-300">·</span>
                <button
                  type="button"
                  onClick={() => openAuthModal('resetPw')}
                  className="hover:text-gray-900 hover:underline cursor-pointer"
                >
                  비밀번호 찾기
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  cart.close();
                  onOpenProfile();
                }}
                className="flex items-center gap-2.5 min-w-0 text-left group cursor-pointer"
              >
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={memberName}
                    className="w-9 h-9 rounded-full object-cover border border-gray-200 shrink-0"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span className="w-9 h-9 rounded-full bg-brand-soft text-brand-dark font-bold text-sm flex items-center justify-center shrink-0">
                    {memberName.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-sm font-bold text-gray-900 group-hover:text-brand-dark transition-colors">
                    <span className="truncate">{memberName}</span>
                    {profile?.memberId && (
                      <span className="text-[11px] font-mono font-normal text-gray-400 shrink-0">
                        (@{profile.memberId})
                      </span>
                    )}
                    <ChevronRight className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                  </div>
                  <div className="text-[11px] text-gray-500 truncate">
                    <span className={isMember ? 'font-bold text-brand-dark' : 'font-medium text-gray-600'}>
                      {pricingRule.appliedLabel}
                    </span>
                    <span className="mx-1 text-gray-300">·</span>
                    <span>{isKo ? '내 정보 · 주소 관리' : 'Profile & address'}</span>
                  </div>
                </div>
              </button>

              <div className="flex items-center gap-1.5 shrink-0">
                {isAdmin && (
                  <a
                    href="/admin"
                    onClick={(e) => {
                      e.preventDefault();
                      cart.close();
                      navigateApp('/admin');
                    }}
                    className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-brand-soft text-brand-dark text-[11px] font-bold hover:bg-brand/15 whitespace-nowrap"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>관리자</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => signOut()}
                  title={isKo ? '로그아웃' : 'Sign out'}
                  className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-gray-200 bg-white text-[11px] font-semibold text-gray-600 hover:text-red-600 hover:border-red-200 hover:bg-red-50/50 whitespace-nowrap cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{isKo ? '로그아웃' : 'Out'}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Unified Tabs: 장바구니 | 주문조회 | 등급별 할인 */}
        <div className="px-6 pt-2 pb-0 border-b border-gray-200 flex items-center justify-between gap-2 shrink-0 bg-white">
          <div className="flex gap-1 overflow-x-auto scrollbar-hide">
            <button
              type="button"
              onClick={() => setTab('cart')}
              className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-sm font-bold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'cart'
                  ? 'border-gray-900 text-gray-900'
                  : 'border-transparent text-gray-400 hover:text-gray-700'
              }`}
            >
              <ShoppingBag className="w-4 h-4" />
              <span>{t.cart.title}</span>
              <span className="text-xs text-brand tabular-nums">{cart.count}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('orders')}
              className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-sm font-bold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'orders'
                  ? 'border-gray-900 text-gray-900'
                  : 'border-transparent text-gray-400 hover:text-gray-700'
              }`}
            >
              <Package className="w-4 h-4" />
              <span>{t.header.orderLookup}</span>
              {user && orders.length > 0 && (
                <span className="text-xs text-brand tabular-nums">{orders.length}</span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setTab('tiers')}
              className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-sm font-bold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'tiers'
                  ? 'border-gray-900 text-gray-900'
                  : 'border-transparent text-gray-400 hover:text-gray-700'
              }`}
            >
              <Award className="w-4 h-4" />
              <span>등급별 할인</span>
            </button>
          </div>

          {tab === 'orders' && uid && (
            <button
              type="button"
              onClick={() => loadOrders(uid)}
              disabled={loadingOrders}
              className="inline-flex items-center gap-1 text-xs font-semibold text-gray-500 hover:text-gray-900 pb-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingOrders ? 'animate-spin' : ''}`} />
              새로고침
            </button>
          )}
        </div>

        {/* Compact Tier Discount Summary Strip inside Cart & Order Lookup tabs */}
        {(tab === 'cart' || tab === 'orders') && (
          <div className="px-6 py-2.5 border-b border-gray-100 bg-gray-50/70 flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0 text-[11px] text-gray-600 truncate">
              <span className="font-bold text-gray-800 mr-1.5">등급혜택</span>
              <span>{tierSummary}</span>
            </div>
            <button
              type="button"
              onClick={() => setTab('tiers')}
              className="text-[11px] font-bold text-brand-dark hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              할인율 안내 →
            </button>
          </div>
        )}

        {/* Tab 1: Shopping Cart */}
        {tab === 'cart' && (
          <>
            {cart.resolved.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-4 text-gray-400 px-6">
                <ShoppingBag className="w-12 h-12 stroke-[1.4]" />
                <p className="text-sm">{t.cart.empty}</p>
                <button
                  type="button"
                  onClick={cart.close}
                  className="px-5 h-10 rounded-full border border-gray-300 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                >
                  {t.cart.continue}
                </button>
              </div>
            ) : (
              <>
                <ul className="flex-1 overflow-y-auto divide-y divide-gray-100 px-6">
                  {cart.resolved.map(l => (
                    <li key={l.id} className="py-5 flex gap-4">
                      <div className="w-20 h-20 shrink-0 rounded-xl bg-gray-50 flex items-center justify-center overflow-hidden">
                        <ProductVisual product={l.product} products={products} size="thumb" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between gap-2">
                          <p className="text-sm font-semibold text-gray-900 leading-snug line-clamp-2">
                            {displayName(l.product, lang)}
                          </p>
                          <button
                            type="button"
                            onClick={() => cart.remove(l.id)}
                            className="text-xs text-gray-400 hover:text-red-500 shrink-0"
                          >
                            {t.cart.remove}
                          </button>
                        </div>
                        <div className="text-xs mt-1 tabular-nums flex items-center gap-1.5 flex-wrap">
                          {isMember && l.unitPrice < l.product.price ? (
                            <>
                              <span className="text-gray-400 line-through">
                                {formatKRW(l.product.price)}
                              </span>
                              <span className="font-bold text-brand-dark">
                                {pricingRule.priceLabel || '회원가'} {formatKRW(l.unitPrice)}
                              </span>
                            </>
                          ) : (
                            <span className="text-gray-500">
                              {isMember
                                ? `${pricingRule.priceLabel || '회원가'} ${formatKRW(l.unitPrice)}`
                                : formatKRW(l.unitPrice)}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between mt-3">
                          <div className="inline-flex items-center border border-gray-200 rounded-lg">
                            <button
                              type="button"
                              onClick={() => cart.setQty(l.id, l.qty - 1)}
                              className="w-8 h-8 text-gray-600 hover:bg-gray-50"
                            >
                              −
                            </button>
                            <span className="w-8 text-center text-sm font-semibold tabular-nums">
                              {l.qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => cart.setQty(l.id, l.qty + 1)}
                              className="w-8 h-8 text-gray-600 hover:bg-gray-50"
                            >
                              +
                            </button>
                          </div>
                          <span className="text-sm font-bold text-gray-900 tabular-nums">
                            {formatKRW(l.lineTotal)}
                          </span>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>

                <div className="border-t border-gray-200 px-6 py-5 space-y-2 shrink-0 bg-gray-50">
                  {remaining > 0 && (
                    <p className="text-xs text-brand-dark bg-brand-soft rounded-lg px-3 py-2 mb-2">
                      {t.cart.freeShippingNote(formatKRW(config.shipping.freeThreshold))}
                    </p>
                  )}
                  <div className="flex justify-between text-xs text-gray-500 pb-1">
                    <span>적용 가격 자격</span>
                    <span className={isMember ? 'font-bold text-brand-dark' : 'font-medium text-gray-700'}>
                      {pricingRule.appliedLabel}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm text-gray-600 tabular-nums">
                    <span>{t.cart.subtotal}</span>
                    <span>{formatKRW(cart.subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-sm text-gray-600 tabular-nums">
                    <span>{t.cart.shipping}</span>
                    <span>{cart.shipping === 0 ? t.cart.free : formatKRW(cart.shipping)}</span>
                  </div>
                  <div className="flex justify-between text-base font-bold text-gray-900 pt-2 border-t border-gray-200 tabular-nums">
                    <span>{t.cart.total}</span>
                    <span className="text-brand-dark text-xl">{formatKRW(cart.total)}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => cart.startCheckout(cart.lines, 'cart')}
                    className="w-full h-14 mt-3 rounded-xl bg-brand text-white font-bold hover:bg-brand-dark transition-colors"
                  >
                    {t.cart.checkout}
                  </button>
                </div>
              </>
            )}
          </>
        )}

        {/* Tab 2: Order Lookup */}
        {tab === 'orders' && (
          <div className="flex-1 overflow-y-auto p-6">
            {!user ? (
              <div className="h-full flex flex-col items-center justify-center text-center space-y-4 py-10">
                <div className="w-14 h-14 rounded-full bg-brand-soft text-brand flex items-center justify-center">
                  <Package className="w-7 h-7" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-base font-bold text-gray-900">
                    로그인하고 주문 내역을 조회하세요
                  </h3>
                  <p className="text-xs text-gray-500 leading-relaxed max-w-xs">
                    아이디 로그인 또는 패스 · 카카오톡 · 네이버 · 토스 간편인증으로 주문 내역과 실시간 송장·배송 상태를 확인할 수 있습니다.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openAuthModal('login')}
                    disabled={authBusy}
                    className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-gray-900 text-white text-sm font-bold hover:bg-black disabled:opacity-50 cursor-pointer"
                  >
                    <LogIn className="w-4 h-4" />
                    로그인
                  </button>
                  <button
                    type="button"
                    onClick={() => openAuthModal('signup')}
                    disabled={authBusy}
                    className="inline-flex items-center justify-center h-11 px-5 rounded-xl border border-gray-300 bg-white text-gray-800 text-sm font-bold hover:bg-gray-50 disabled:opacity-50 cursor-pointer"
                  >
                    회원가입
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {ordersErr && (
                  <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-xl p-3">
                    {ordersErr}
                  </div>
                )}
                {loadingOrders ? (
                  <div className="py-16 text-center text-sm text-gray-400">
                    주문 내역을 불러오는 중…
                  </div>
                ) : orders.length === 0 ? (
                  <div className="py-16 text-center text-sm text-gray-400">
                    아직 접수된 주문 내역이 없습니다.
                  </div>
                ) : (
                  orders.map(o => {
                    const courier = fullSettings.shipping.couriers.find(
                      c => c.code === o.shipment?.courier,
                    );
                    return (
                      <div
                        key={o.orderId}
                        className="border border-gray-200 rounded-2xl p-4 space-y-3 bg-white"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="text-xs font-mono text-gray-400">{o.orderId}</div>
                            <div className="text-xs text-gray-500 mt-0.5 tabular-nums">
                              {new Date(o.createdAt).toLocaleString('ko-KR')}
                            </div>
                          </div>
                          <span className="text-xs font-bold text-brand-dark">
                            {t.orderStatus[o.status as OrderStatus] || o.status}
                          </span>
                        </div>

                        <div className="bg-gray-50 rounded-xl p-3.5 space-y-1.5 text-xs">
                          {o.items.map((it, idx) => (
                            <div key={idx} className="flex justify-between text-gray-700">
                              <span className="truncate pr-2">{it.name}</span>
                              <span className="shrink-0 font-medium tabular-nums">
                                {formatKRW(it.unitPrice)} × {it.qty}
                              </span>
                            </div>
                          ))}
                          <div className="pt-2 border-t border-gray-200 flex justify-between font-bold text-gray-900 text-sm tabular-nums">
                            <span>{t.lookup.amount}</span>
                            <span>{formatKRW(o.totalAmount)}</span>
                          </div>
                        </div>

                        {o.shipment?.trackingNo ? (
                          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 flex items-center justify-between gap-3 text-xs">
                            <div>
                              <div className="font-semibold text-emerald-900">
                                {courier?.name || o.shipment.courier}
                              </div>
                              <div className="font-mono text-emerald-800 mt-0.5">
                                {o.shipment.trackingNo}
                              </div>
                            </div>
                            {o.trackingUrl && (
                              <a
                                href={o.trackingUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700 whitespace-nowrap"
                              >
                                {t.lookup.track}
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </div>
                        ) : (
                          <p className="text-xs text-gray-400">{t.lookup.notShipped}</p>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Tier Discount Rates Page */}
        {tab === 'tiers' && (
          <div className="flex-1 overflow-y-auto p-6">
            <div className="mb-4">
              <h3 className="text-base font-extrabold text-gray-900">멤버십 등급별 할인율 안내</h3>
              <p className="text-xs text-gray-500 mt-0.5">
                회원가입 시 회원(베이직)이 즉시 부여되며, 등급 단계에 따라 할인가가 자동 반영됩니다.
              </p>
            </div>
            <TierBenefitsGuide
              pricingDisplay={config.pricingDisplay}
              currentTier={memberTier}
              isLoggedIn={Boolean(user)}
              onRequestSignup={() => openAuthModal('signup')}
            />
          </div>
        )}
      </aside>
    </div>
  );
}
