import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, ExternalLink, Eye, Lock, RefreshCw, Truck, Users } from 'lucide-react';
import { won } from './api';
import type { AdminTab } from './DashboardPage';
import {
  ORDER_STATUS_LABEL,
  type ActiveMembershipTier,
  type Courier,
  type OrderRecord,
  type OrderStatus,
  type PricingDisplaySettings,
  type UserProfile,
} from '../types';
import {
  fetchAllOrdersAdmin,
  fetchAllUsersAdmin,
  fetchShopSettings,
  syncOrdersTrackingStatusFirestore,
} from '../lib/firestoreStore';
import {
  DEFAULT_PRICING_DISPLAY,
  formatTierRuleBenefit,
  getTierRules,
  MEMBERSHIP_STAGE_LABEL,
  normalizeMembershipTier,
  sanitizePricingOverride,
} from '../lib/pricing';
import type { TrackingLookupResult } from '../lib/trackingClient';
import { StickyScrollTable } from './StickyScrollTable';

const STATUS_BADGE: Record<OrderStatus, string> = {
  READY: 'bg-gray-100 text-gray-600',
  VIRTUAL_ACCOUNT_ISSUED: 'bg-amber-50 text-amber-700',
  PAID: 'bg-indigo-50 text-indigo-700',
  PREPARING: 'bg-indigo-50 text-indigo-700',
  SHIPPED: 'bg-emerald-50 text-emerald-700',
  DELIVERED: 'bg-emerald-100 text-emerald-800',
  CANCELLED: 'bg-red-50 text-red-600',
  FAILED: 'bg-red-50 text-red-600',
};

const TIER_BADGE_STYLE: Record<ActiveMembershipTier, string> = {
  guest: 'bg-gray-100 text-gray-600 border-gray-200',
  basic: 'bg-brand-soft text-brand-dark border-brand/30',
  welcome: 'bg-sky-50 text-sky-700 border-sky-200',
  premium: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  vip: 'bg-amber-50 text-amber-800 border-amber-300',
};

const PAY_METHOD_LABEL: Record<OrderRecord['payMethod'], string> = {
  CARD: '신용·체크카드',
  EASY_PAY: '간편결제',
  TRANSFER: '계좌이체',
  VIRTUAL_ACCOUNT: '가상계좌',
};

type FilterTabId = 'ALL' | 'PREPARING' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED' | 'VIRTUAL_ACCOUNT_ISSUED';

const BASE_TABS: { id: FilterTabId; label: string }[] = [
  { id: 'ALL', label: '전체' },
  { id: 'PREPARING', label: '배송준비중' },
  { id: 'SHIPPED', label: '배송중' },
  { id: 'DELIVERED', label: '배송완료' },
  { id: 'CANCELLED', label: '취소/환불' },
];

function matchesOrderTab(order: OrderRecord, tab: FilterTabId): boolean {
  if (tab === 'ALL') return true;
  if (tab === 'PREPARING') return order.status === 'PREPARING' || order.status === 'PAID';
  return order.status === tab;
}

function displayAutoStatusLabel(status: OrderStatus): string {
  if (status === 'PAID') return '배송준비중';
  return ORDER_STATUS_LABEL[status];
}

export function OrdersPage({ onNav }: { onNav?: (tab: AdminTab) => void }) {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [couriers, setCouriers] = useState<Courier[]>([]);
  const [pricingDisplay, setPricingDisplay] = useState<PricingDisplaySettings>(DEFAULT_PRICING_DISPLAY);
  const [trackingMap, setTrackingMap] = useState<Record<string, TrackingLookupResult>>({});
  const [syncingTracking, setSyncingTracking] = useState(false);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState<FilterTabId>('ALL');
  const [q, setQ] = useState('');

  const runTrackingSync = async (targetOrders: OrderRecord[], force = false) => {
    setSyncingTracking(true);
    try {
      const synced = await syncOrdersTrackingStatusFirestore(targetOrders, 'admin', force);
      setTrackingMap((prev) => ({ ...prev, ...synced.trackingMap }));
      if (synced.updatedCount > 0) {
        setOrders(synced.orders);
        setNotice(`택배사 실시간 조회 결과 ${synced.updatedCount}건의 주문 상태가 자동 갱신되었습니다.`);
      } else if (force) {
        setNotice('택배사 실시간 배송 추적을 최신 상태로 확인했습니다.');
      }
    } catch {
      // Keep existing UI data if external carrier API fails
    } finally {
      setSyncingTracking(false);
    }
  };

  const load = () => {
    setLoading(true);
    fetchShopSettings()
      .then(async (s) => {
        const [orderList, userList] = await Promise.all([
          fetchAllOrdersAdmin(s.shipping.couriers),
          fetchAllUsersAdmin().catch(() => [] as UserProfile[]),
        ]);
        setCouriers(s.shipping.couriers);
        setPricingDisplay(s.pricingDisplay ?? DEFAULT_PRICING_DISPLAY);
        setOrders(orderList);
        setUsers(userList);
        setErr('');
        void runTrackingSync(orderList, false);
      })
      .catch((e) => setErr(e?.message || '주문 내역을 불러오지 못했습니다.'))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const usersById = useMemo(() => {
    const map = new Map<string, UserProfile>();
    users.forEach((u) => {
      if (u.uid) map.set(u.uid, u);
    });
    return map;
  }, [users]);

  const tierRules = useMemo(() => getTierRules(pricingDisplay), [pricingDisplay]);

  const getCustomerBenefitText = (user?: UserProfile): { tier: ActiveMembershipTier; benefit: string } => {
    if (!user) {
      return { tier: 'guest', benefit: '일반가 적용' };
    }
    const tier = normalizeMembershipTier(user.membershipStatus);
    if (tier === 'guest') {
      return { tier: 'guest', benefit: '일반가 적용' };
    }
    const override = sanitizePricingOverride(user.pricingOverride);
    if (override.mode === 'special') {
      return {
        tier,
        benefit:
          override.type === 'eagles'
            ? '개인 특별 · 이글스 가격'
            : `개인 특별 · ${override.discountRate}% 할인`,
      };
    }
    return {
      tier,
      benefit: formatTierRuleBenefit(tierRules[tier]),
    };
  };

  const tabs = useMemo(() => {
    const virtualCount = orders.filter((o) => o.status === 'VIRTUAL_ACCOUNT_ISSUED').length;
    if (virtualCount === 0) return BASE_TABS;
    return [
      BASE_TABS[0],
      { id: 'VIRTUAL_ACCOUNT_ISSUED' as FilterTabId, label: '입금대기' },
      ...BASE_TABS.slice(1),
    ];
  }, [orders]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return orders.filter((o) => {
      if (!matchesOrderTab(o, tab)) return false;
      if (!s) return true;
      const linkedUser = o.userId ? usersById.get(o.userId) : undefined;
      const tier = linkedUser ? normalizeMembershipTier(linkedUser.membershipStatus) : 'guest';
      const tierLabel = MEMBERSHIP_STAGE_LABEL[tier].toLowerCase();
      return (
        o.orderId.toLowerCase().includes(s) ||
        o.orderName.toLowerCase().includes(s) ||
        o.items.some((it) => it.name.toLowerCase().includes(s)) ||
        o.customer.name.toLowerCase().includes(s) ||
        o.customer.phone.toLowerCase().includes(s) ||
        o.customer.email.toLowerCase().includes(s) ||
        (linkedUser?.displayName ?? '').toLowerCase().includes(s) ||
        (linkedUser?.memberId ?? '').toLowerCase().includes(s) ||
        (linkedUser?.membershipNote ?? '').toLowerCase().includes(s) ||
        tierLabel.includes(s) ||
        o.shippingAddress.address1.toLowerCase().includes(s) ||
        o.shippingAddress.address2.toLowerCase().includes(s) ||
        (o.adminMemo ?? '').toLowerCase().includes(s) ||
        (o.shipment?.trackingNo ?? '').toLowerCase().includes(s) ||
        (o.history ?? []).some((h) => (h.note ?? '').toLowerCase().includes(s))
      );
    });
  }, [orders, tab, q, usersById]);

  const courierNameOf = (code?: string) => {
    if (!code) return '-';
    return couriers.find((c) => c.code === code)?.name || code;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-gray-900">주문관리</h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-gray-100 text-gray-700 border border-gray-200">
              <Eye className="w-3.5 h-3.5 text-gray-500" />
              읽기 전용 통합 조회
            </span>
          </div>
          <p className="text-sm text-gray-500 mt-0.5">
            이 화면은 읽기 전용 통합 현황판입니다. <b>고객관리</b>에서 변경한 고객 등급·정보와 <b>택배관리</b>에서 등록·수정한 택배사·송장번호·배송메모·처리 이력·취소 내역이 자동으로 연동되어 표시됩니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onNav && (
            <>
              <button
                type="button"
                onClick={() => onNav('customers')}
                className="h-9 px-3 rounded-xl border border-gray-200 bg-white text-gray-700 text-xs font-semibold hover:bg-gray-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Users className="w-3.5 h-3.5 text-gray-500" />
                고객관리 이동
                <ArrowUpRight className="w-3 h-3 text-gray-400" />
              </button>
              <button
                type="button"
                onClick={() => onNav('shipping')}
                className="h-9 px-3 rounded-xl border border-brand/30 bg-brand-soft/60 text-brand-dark text-xs font-bold hover:bg-brand-soft inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Truck className="w-3.5 h-3.5" />
                택배관리에서 송장·이력 처리
                <ArrowUpRight className="w-3 h-3" />
              </button>
            </>
          )}
          <button
            type="button"
            disabled={syncingTracking || loading}
            onClick={() => runTrackingSync(orders, true)}
            className="h-9 px-3.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-bold hover:bg-emerald-100 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingTracking ? 'animate-spin' : ''}`} />
            {syncingTracking ? '택배사 실시간 추적 중…' : '택배사 배송상태 자동추적'}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {tabs.map((t) => {
          const count = orders.filter((o) => matchesOrderTab(o, t.id)).length;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`h-9 px-3.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                tab === t.id
                  ? 'bg-gray-900 text-white border-gray-900'
                  : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
              }`}
            >
              {t.label} <span className="opacity-70 ml-1">{count}</span>
            </button>
          );
        })}
      </div>

      <div className="bg-white border border-gray-200 rounded-2xl p-4 space-y-3">
        {notice && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm rounded-xl px-4 py-2.5 font-medium">
            {notice}
          </div>
        )}
        {err && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm rounded-xl px-4 py-2.5">
            {err}
          </div>
        )}
        <div className="flex gap-3">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="주문번호, 주문자, 회원등급, 연락처, 배송지, 상품명, 송장번호, 메모, 처리이력 검색…"
            className="flex-1 h-10 px-3.5 rounded-lg border border-gray-300 text-sm outline-none focus:border-brand"
          />
          <button
            onClick={load}
            className="h-10 px-4 rounded-lg border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50 whitespace-nowrap cursor-pointer"
          >
            새로고침
          </button>
        </div>
      </div>

      <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-gray-400">Firestore에서 주문·고객·택배 연동 내역을 불러오는 중…</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-gray-400">해당하는 주문이 없습니다.</div>
        ) : (
          <StickyScrollTable
            maxHeightClass="max-h-[calc(100vh-280px)] min-h-[340px]"
            footerHint={
              <span>
                총 {filtered.length}건 표시 · 읽기 전용 화면 (고객 등급·메모는 <b>고객관리</b>, 송장·처리이력·취소는 <b>택배관리</b>에서 변경 시 자동 연동됩니다)
              </span>
            }
            footerActions={
              <>
                {onNav && (
                  <>
                    <button
                      type="button"
                      onClick={() => onNav('customers')}
                      className="h-8 px-3 rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Users className="w-3 h-3" />
                      고객관리
                    </button>
                    <button
                      type="button"
                      onClick={() => onNav('shipping')}
                      className="h-8 px-3 rounded-lg border border-brand/30 bg-brand-soft/60 text-xs font-bold text-brand-dark hover:bg-brand-soft inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Truck className="w-3 h-3" />
                      택배관리
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => runTrackingSync(orders, true)}
                  disabled={loading || syncingTracking}
                  className="h-8 px-3 rounded-lg border border-emerald-200 bg-emerald-50 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Truck className="w-3 h-3" />
                  {syncingTracking ? '추적 중…' : '배송 자동추적'}
                </button>
                <button
                  type="button"
                  onClick={load}
                  disabled={loading}
                  className="h-8 px-3 rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
                  새로고침
                </button>
              </>
            }
          >
            <table className="min-w-[1820px] w-full text-sm">
              <thead className="sticky top-0 z-10 bg-gray-50 text-xs text-gray-500 shadow-[0_1px_0_0_rgba(229,231,235,1)]">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold whitespace-nowrap bg-gray-50">주문번호 / 주문일시</th>
                  <th className="text-left px-4 py-3 font-semibold whitespace-nowrap bg-gray-50">주문 상품 내역</th>
                  <th className="text-right px-4 py-3 font-semibold whitespace-nowrap bg-gray-50">결제수단 / 금액 상세</th>
                  <th className="text-left px-4 py-3 font-semibold whitespace-nowrap bg-gray-50">주문자 · 고객관리 연동</th>
                  <th className="text-left px-4 py-3 font-semibold whitespace-nowrap bg-gray-50">배송지 / 배송메모</th>
                  <th className="text-left px-4 py-3 font-semibold whitespace-nowrap bg-gray-50">주문 상태 (택배관리 연동)</th>
                  <th className="text-left px-4 py-3 font-semibold whitespace-nowrap bg-gray-50">택배사 / 송장번호 (택배관리 연동)</th>
                  <th className="text-left px-4 py-3 font-semibold whitespace-nowrap bg-gray-50">택배 · 관리 메모 (택배관리 연동)</th>
                  <th className="text-left px-4 py-3 font-semibold whitespace-nowrap bg-gray-50">처리 이력 (택배관리 연동)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 align-top">
                {filtered.map((o) => {
                  const hasTracking = Boolean(o.shipment?.trackingNo?.trim());
                  const liveTrack = trackingMap[o.orderId];
                  const linkedUser = o.userId ? usersById.get(o.userId) : undefined;
                  const { tier, benefit } = getCustomerBenefitText(linkedUser);

                  return (
                    <tr key={o.orderId} className="hover:bg-gray-50/70">
                      {/* 1. 주문번호 / 일시 */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="font-mono text-xs font-semibold text-gray-800">{o.orderId}</div>
                        <div className="text-[11px] text-gray-400 mt-0.5 tabular-nums">
                          주문: {new Date(o.createdAt).toLocaleString('ko-KR')}
                        </div>
                        {o.paidAt && (
                          <div className="text-[11px] text-sky-600 mt-0.5 tabular-nums">
                            결제: {new Date(o.paidAt).toLocaleString('ko-KR')}
                          </div>
                        )}
                      </td>

                      {/* 2. 주문 상품 내역 */}
                      <td className="px-4 py-3.5 min-w-[230px] max-w-[290px]">
                        {o.items && o.items.length > 0 ? (
                          <div className="space-y-1">
                            {o.items.map((it, idx) => (
                              <div key={idx} className="flex items-start justify-between gap-2 text-xs">
                                <span className="text-gray-900 font-medium leading-snug">
                                  {it.name} <b className="text-gray-600">× {it.qty}</b>
                                </span>
                                <span className="text-gray-600 font-semibold whitespace-nowrap tabular-nums">
                                  {won(it.unitPrice * it.qty)}
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="font-medium text-gray-900 text-xs">{o.orderName}</div>
                        )}
                      </td>

                      {/* 3. 결제수단 / 금액 상세 */}
                      <td className="px-4 py-3.5 text-right whitespace-nowrap tabular-nums">
                        <div className="font-extrabold text-gray-900 text-sm">{won(o.totalAmount)}</div>
                        <div className="text-[11px] text-gray-500 mt-0.5">
                          상품 {won(o.subtotal)} + 배송비 {won(o.shipping)}
                        </div>
                        <div className="text-[11px] text-gray-400 mt-0.5">
                          {PAY_METHOD_LABEL[o.payMethod] || o.payMethod} · {o.mode === 'mock' ? '테스트' : 'PortOne'}
                        </div>
                      </td>

                      {/* 4. 주문자 · 고객관리 연동 */}
                      <td className="px-4 py-3.5 min-w-[220px] max-w-[260px]">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-gray-900 text-xs">{o.customer.name || '-'}</span>
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-bold ${TIER_BADGE_STYLE[tier]}`}
                          >
                            {MEMBERSHIP_STAGE_LABEL[tier]}
                          </span>
                        </div>
                        <div className="text-[11px] text-gray-500 mt-0.5">
                          현재 등급 혜택: <b className="text-gray-700">{benefit}</b>
                        </div>
                        <div className="text-[11px] text-gray-600 mt-0.5 tabular-nums">
                          {o.customer.phone || linkedUser?.phone || '-'}
                        </div>
                        {(o.customer.email || linkedUser?.email) && (
                          <div className="text-[11px] text-gray-400 mt-0.5 truncate">
                            {o.customer.email || linkedUser?.email}
                          </div>
                        )}
                        {linkedUser?.memberId && (
                          <div className="text-[10px] text-gray-400 font-mono mt-0.5">
                            회원ID: {linkedUser.memberId}
                          </div>
                        )}
                        {linkedUser?.membershipNote && (
                          <div className="mt-1 rounded-md bg-amber-50/70 border border-amber-200/70 px-2 py-1 text-[11px] text-amber-900 leading-snug">
                            고객관리 메모: {linkedUser.membershipNote}
                          </div>
                        )}
                      </td>

                      {/* 5. 배송지 / 배송메모 */}
                      <td className="px-4 py-3.5 min-w-[230px] max-w-[290px] text-xs">
                        <div className="text-gray-800 leading-snug">
                          {o.shippingAddress.zip ? `(${o.shippingAddress.zip}) ` : ''}
                          {o.shippingAddress.address1} {o.shippingAddress.address2}
                        </div>
                        {o.shippingAddress.memo ? (
                          <div className="text-[11px] text-brand-dark font-medium mt-1">
                            배송메모: {o.shippingAddress.memo}
                          </div>
                        ) : (
                          <div className="text-[11px] text-gray-300 mt-1">배송메모 없음</div>
                        )}
                        {hasTracking && (
                          <div className="mt-1 inline-flex items-center gap-1 text-[10px] text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded">
                            <Lock className="w-2.5 h-2.5" />
                            고객 배송지변경·취소 잠금됨
                          </div>
                        )}
                      </td>

                      {/* 6. 주문 상태 (택배관리 연동 · 읽기 전용) */}
                      <td className="px-4 py-3.5 whitespace-nowrap min-w-[160px]">
                        <div className="space-y-1">
                          <span
                            className={`inline-block px-2.5 py-1 rounded-full text-xs font-bold ${STATUS_BADGE[o.status]}`}
                          >
                            {displayAutoStatusLabel(o.status)}
                          </span>
                          <div className="text-[10px] text-gray-400">
                            {o.status === 'PREPARING' || o.status === 'PAID'
                              ? '택배관리 송장 등록 대기'
                              : o.status === 'SHIPPED'
                                ? '택배사 자동추적 중'
                                : o.status === 'DELIVERED'
                                  ? '배달 완료됨'
                                  : o.status === 'CANCELLED'
                                    ? '취소/환불 완료'
                                    : '자동 상태 연동'}
                          </div>
                          {o.status === 'CANCELLED' && (
                            <div className="whitespace-normal rounded-lg bg-red-50 border border-red-100 px-2 py-1.5 text-[11px] text-red-700 leading-snug max-w-[200px]">
                              <div className="font-bold">환불 {won(o.cancel?.amount ?? o.totalAmount)}</div>
                              {o.cancel?.reason && <div>사유: {o.cancel.reason}</div>}
                              {o.cancel?.at && (
                                <div className="text-[10px] text-red-500 tabular-nums mt-0.5">
                                  {new Date(o.cancel.at).toLocaleString('ko-KR')}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </td>

                      {/* 7. 택배사 / 송장번호 (택배관리 연동 · 읽기 전용) */}
                      <td className="px-4 py-3.5 min-w-[220px] max-w-[260px]">
                        {hasTracking ? (
                          <div className="space-y-1 text-xs">
                            <div className="font-semibold text-gray-900">
                              {courierNameOf(o.shipment?.courier)}
                            </div>
                            <div className="font-mono text-xs text-gray-700 font-bold">
                              {o.shipment?.trackingNo}
                            </div>
                            {liveTrack && (
                              <div
                                className={`text-[11px] px-2 py-1 rounded-md leading-snug ${
                                  liveTrack.derivedStatus === 'DELIVERED'
                                    ? 'bg-emerald-50 text-emerald-800 font-semibold'
                                    : liveTrack.ok
                                      ? 'bg-sky-50 text-sky-800'
                                      : 'bg-gray-100 text-gray-500'
                                }`}
                              >
                                {liveTrack.summaryText}
                              </div>
                            )}
                            {o.trackingUrl && (
                              <a
                                href={o.trackingUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand hover:underline"
                              >
                                <span>택배사 배송조회</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        ) : (
                          <div className="text-xs text-gray-400">
                            송장 미등록
                            {(o.status === 'PREPARING' || o.status === 'PAID') && (
                              <span className="block text-[11px] text-gray-400 mt-0.5">
                                택배관리에서 송장 등록 시 연동
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      {/* 8. 택배 · 관리 메모 (택배관리 연동 · 읽기 전용) */}
                      <td className="px-4 py-3.5 min-w-[190px] max-w-[240px] text-xs">
                        {o.adminMemo ? (
                          <div className="text-gray-700 whitespace-pre-wrap leading-snug">{o.adminMemo}</div>
                        ) : (
                          <span className="text-gray-300">-</span>
                        )}
                      </td>

                      {/* 9. 처리 이력 (택배관리 연동 · 읽기 전용) */}
                      <td className="px-4 py-3.5 min-w-[250px] max-w-[310px]">
                        {o.history && o.history.length > 0 ? (
                          <ul className="space-y-1 text-[11px] text-gray-500">
                            {o.history.map((h, idx) => (
                              <li key={idx} className="leading-snug">
                                <b className="text-gray-700">{ORDER_STATUS_LABEL[h.status]}</b>
                                {h.note ? ` · ${h.note}` : ''}
                                <span className="block text-[10px] text-gray-400 tabular-nums">
                                  {new Date(h.at).toLocaleString('ko-KR')}
                                </span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <span className="text-xs text-gray-300">-</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </StickyScrollTable>
        )}
      </div>
    </div>
  );
}
