import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Calendar,
  Check,
  Edit3,
  ExternalLink,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  Package,
  Phone,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Tag,
  Truck,
  User,
  X,
  XCircle,
} from 'lucide-react';
import { formatKRW } from '../i18n';
import { getPublicMemberEmail, KOREAN_PROVIDER_LABEL, useAuth } from '../lib/auth';
import { useCatalog } from '../store/catalog';
import {
  cancelCustomerOrderFirestore,
  fetchMyOrdersFirestore,
  syncOrdersTrackingStatusFirestore,
  updateCustomerOrderShippingFirestore,
} from '../lib/firestoreStore';
import {
  formatKoreanPhone,
  loadRecentGuestOrders,
  verifyOfficialKoreanAddress,
  type OfficialAddressProof,
  type RecentGuestOrderRef,
} from '../lib/koreanAddress';
import { navigateApp } from '../lib/navigation';
import {
  MEMBERSHIP_STAGE_LABEL,
  MEMBERSHIP_STAGE_SHORT_LABEL,
  resolveEffectiveMemberRule,
} from '../lib/pricing';
import type { TrackingLookupResult } from '../lib/trackingClient';
import {
  ORDER_STATUS_LABEL,
  type ActiveMembershipTier,
  type OrderRecord,
  type OrderStatus,
  type ShippingAddress,
} from '../types';
import { TierBenefitsGuide } from './TierBenefitsGuide';
import { OfficialAddressModal, type SelectedOfficialAddress } from './OfficialAddressModal';

interface OrderLookupProps {
  open: boolean;
  onClose: () => void;
}

const inputCls =
  'w-full h-10 px-3.5 rounded-lg border border-gray-300 text-sm text-gray-900 bg-white outline-none focus:border-brand focus:ring-2 focus:ring-brand/20';

const compactInputCls =
  'w-full h-9 px-3 rounded-lg border border-gray-300 text-xs text-gray-900 bg-white outline-none focus:border-brand';

const ORDER_BADGE_CLS: Record<OrderStatus, string> = {
  READY: 'bg-gray-100 text-gray-700 border-gray-200',
  VIRTUAL_ACCOUNT_ISSUED: 'bg-amber-50 text-amber-700 border-amber-200',
  PAID: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  PREPARING: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  SHIPPED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  DELIVERED: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  CANCELLED: 'bg-red-50 text-red-600 border-red-200',
  FAILED: 'bg-red-50 text-red-600 border-red-200',
};

function customerStatusLabel(status: OrderStatus): string {
  if (status === 'PAID') return '배송준비중';
  return ORDER_STATUS_LABEL[status] || status;
}

function isOrderPreShipmentModifiable(status: OrderStatus, trackingNo?: string): boolean {
  const hasTracking = Boolean(trackingNo && trackingNo.trim().length > 0);
  return !hasTracking && ['READY', 'VIRTUAL_ACCOUNT_ISSUED', 'PAID', 'PREPARING'].includes(status);
}

const DELIVERY_STEPS = [
  { key: 'ordered', label: '주문접수' },
  { key: 'preparing', label: '배송준비중' },
  { key: 'shipped', label: '발송·배송중' },
  { key: 'delivered', label: '배송완료' },
] as const;

function getDeliveryStepIndex(status: OrderStatus): number {
  switch (status) {
    case 'READY':
    case 'VIRTUAL_ACCOUNT_ISSUED':
      return 0;
    case 'PAID':
    case 'PREPARING':
      return 1;
    case 'SHIPPED':
      return 2;
    case 'DELIVERED':
      return 3;
    default:
      return -1;
  }
}

function DeliveryProgressBar({ status }: { status: OrderStatus }) {
  const activeIdx = getDeliveryStepIndex(status);
  if (activeIdx < 0) return null;
  return (
    <div className="rounded-xl bg-gray-50/90 border border-gray-100 px-3 py-2.5">
      <div className="grid grid-cols-4 gap-1 relative">
        {DELIVERY_STEPS.map((step, idx) => {
          const done = idx < activeIdx;
          const active = idx === activeIdx;
          return (
            <div key={step.key} className="flex flex-col items-center text-center relative">
              {idx < DELIVERY_STEPS.length - 1 && (
                <div
                  aria-hidden="true"
                  className={`absolute top-2.5 left-1/2 w-full h-0.5 ${
                    done ? 'bg-brand' : 'bg-gray-200'
                  }`}
                />
              )}
              <div
                className={`relative z-10 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold border transition-colors ${
                  done
                    ? 'bg-brand border-brand text-white'
                    : active
                      ? 'bg-white border-2 border-brand text-brand-dark shadow-xs'
                      : 'bg-white border-gray-300 text-gray-400'
                }`}
              >
                {done ? <Check className="w-3 h-3" /> : idx + 1}
              </div>
              <span
                className={`mt-1 text-[10px] leading-tight whitespace-nowrap ${
                  active
                    ? 'font-extrabold text-brand-dark'
                    : done
                      ? 'font-semibold text-gray-700'
                      : 'text-gray-400'
                }`}
              >
                {step.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function formatJoinDate(iso?: string, fallbackCreationTime?: string): string {
  const raw = iso || fallbackCreationTime;
  if (!raw) return '확인 중';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '확인 중';
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
}

function computeMemberGrade(
  memberTier: ActiveMembershipTier,
  benefitSummary: string,
  isAdmin: boolean,
): {
  grade: string;
  subtitle: string;
  nextHint: string;
} {
  if (isAdmin) {
    return {
      grade: `ADMIN · ${MEMBERSHIP_STAGE_LABEL[memberTier]}`,
      subtitle: '스토어 총괄 운영 관리자',
      nextHint: `${benefitSummary} · 모든 관리자 권한 활성화됨`,
    };
  }
  switch (memberTier) {
    case 'vip':
      return {
        grade: '회원(VIP)',
        subtitle: '최상위 VIP 멤버십',
        nextHint: '최고 회원 단계 혜택이 적용 중입니다',
      };
    case 'premium':
      return {
        grade: '회원(프리미엄)',
        subtitle: '프리미엄 멤버십 회원',
        nextHint: '다음 단계: 회원(VIP)',
      };
    case 'welcome':
      return {
        grade: '회원(웰컴)',
        subtitle: '웰컴 멤버십 회원',
        nextHint: '다음 단계: 회원(프리미엄) → 회원(VIP)',
      };
    case 'basic':
      return {
        grade: '회원(베이직)',
        subtitle: '신규 가입 기본 멤버십',
        nextHint: '단계 순서: 회원(베이직) → 회원(웰컴) → 회원(프리미엄) → 회원(VIP)',
      };
    default:
      return {
        grade: '비회원',
        subtitle: '일반가 적용 계정',
        nextHint: '회원(베이직) 전환 시 단계별 회원가 혜택이 적용됩니다',
      };
  }
}

interface GuestOrderView {
  orderId: string;
  orderName: string;
  status: OrderStatus;
  totalAmount: number;
  createdAt: string;
  items: { name: string; qty: number }[];
  shippingAddress?: ShippingAddress;
  cancel?: { reason: string; at: string; amount: number } | null;
  canModify?: boolean;
  shipment: {
    courier?: string;
    courierName: string;
    trackingNo: string;
    url: string;
    shippedAt?: string;
    deliveredAt?: string;
  } | null;
  liveTracking?: TrackingLookupResult | null;
}

export function OrderLookup({ open, onClose }: OrderLookupProps) {
  const {
    user,
    profile,
    isAdmin,
    isMember,
    memberTier,
    openAuthModal,
    signOut,
    updateProfile,
    busy: authBusy,
  } = useAuth();
  const { fullSettings, config } = useCatalog();
  const pricingRule = resolveEffectiveMemberRule(user ? memberTier : 'guest', config.pricingDisplay);

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [trackingMap, setTrackingMap] = useState<Record<string, TrackingLookupResult>>({});
  const [syncingMemberTracking, setSyncingMemberTracking] = useState(false);

  // Member order inline actions (address edit / cancel)
  const [editingAddrOrderId, setEditingAddrOrderId] = useState<string | null>(null);
  const [addrDraft, setAddrDraft] = useState<ShippingAddress>({ zip: '', address1: '', address2: '', memo: '' });
  const [memberAddrProof, setMemberAddrProof] = useState<OfficialAddressProof | null>(null);
  const [memberAddrVerified, setMemberAddrVerified] = useState(false);
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
  const [cancelReasonDraft, setCancelReasonDraft] = useState('');
  const [orderActionBusyId, setOrderActionBusyId] = useState<string | null>(null);
  const [orderActionNotice, setOrderActionNotice] = useState('');
  const [orderActionError, setOrderActionError] = useState('');

  const [editing, setEditing] = useState(false);
  const [viewTab, setViewTab] = useState<'orders' | 'info' | 'tiers'>('orders');

  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [zip, setZip] = useState('');
  const [address1, setAddress1] = useState('');
  const [address2, setAddress2] = useState('');
  const [memo, setMemo] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');

  // Official address search modal target
  const [addressModalTarget, setAddressModalTarget] = useState<'member-order' | 'guest-order' | 'profile' | null>(null);

  // Guest order lookup & self-service state
  const [guestLookupMode, setGuestLookupMode] = useState<'namePhone' | 'orderIdPhone'>('namePhone');
  const [guestName, setGuestName] = useState('');
  const [guestOrderId, setGuestOrderId] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [recentGuestOrders, setRecentGuestOrders] = useState<RecentGuestOrderRef[]>([]);
  const [guestLookupBusy, setGuestLookupBusy] = useState(false);
  const [guestLookupError, setGuestLookupError] = useState('');
  const [guestActionNotice, setGuestActionNotice] = useState('');
  const [guestOrders, setGuestOrders] = useState<GuestOrderView[]>([]);
  const [guestEditingOrderId, setGuestEditingOrderId] = useState<string | null>(null);
  const [guestAddrDraft, setGuestAddrDraft] = useState<ShippingAddress>({
    zip: '',
    address1: '',
    address2: '',
    memo: '',
  });
  const [guestAddrProof, setGuestAddrProof] = useState<OfficialAddressProof | null>(null);
  const [guestAddrToken, setGuestAddrToken] = useState<string | undefined>(undefined);
  const [guestAddrVerified, setGuestAddrVerified] = useState(false);
  const [guestCancellingOrderId, setGuestCancellingOrderId] = useState<string | null>(null);
  const [guestCancelReason, setGuestCancelReason] = useState('');
  const [guestActionBusy, setGuestActionBusy] = useState(false);

  const uid = user?.uid ?? null;

  const loadMemberOrders = async (forceTrack = false) => {
    if (!uid) return;
    setOrdersLoading(true);
    try {
      const list = await fetchMyOrdersFirestore(uid, fullSettings.shipping.couriers);
      setOrders(list);
      setSyncingMemberTracking(true);
      const synced = await syncOrdersTrackingStatusFirestore(list, 'customer', forceTrack);
      setOrders(synced.orders);
      setTrackingMap((prev) => ({ ...prev, ...synced.trackingMap }));
    } catch {
      setOrders([]);
    } finally {
      setOrdersLoading(false);
      setSyncingMemberTracking(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    setOrderActionNotice('');
    setOrderActionError('');
    setEditingAddrOrderId(null);
    setCancellingOrderId(null);
    setRecentGuestOrders(loadRecentGuestOrders());
    if (uid) {
      setViewTab('orders');
      void loadMemberOrders(false);
    } else {
      setViewTab('orders');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, uid]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !profile) return;
    setDisplayName(profile.displayName || user?.displayName || '');
    setPhone(profile.phone || '');
    setZip(profile.shippingAddress?.zip || '');
    setAddress1(profile.shippingAddress?.address1 || '');
    setAddress2(profile.shippingAddress?.address2 || '');
    setMemo(profile.shippingAddress?.memo || '');
    const hasAddress = Boolean(
      profile.shippingAddress?.address1 || profile.shippingAddress?.zip,
    );
    setEditing(!hasAddress);
    setProfileMsg('');
  }, [open, profile, user?.displayName]);

  const paidStats = useMemo(() => {
    const paidStatuses: OrderStatus[] = ['PAID', 'PREPARING', 'SHIPPED', 'DELIVERED'];
    const paidOrders = orders.filter((o) => paidStatuses.includes(o.status));
    const total = paidOrders.reduce((sum, o) => sum + (o.totalAmount || 0), 0);
    return { count: paidOrders.length, total };
  }, [orders]);

  if (!open) return null;

  const tier = computeMemberGrade(memberTier, pricingRule.appliedLabel, isAdmin);
  const joinDateLabel = formatJoinDate(profile?.createdAt, user?.metadata?.creationTime);
  const hasSavedAddress = Boolean(
    profile?.shippingAddress?.address1 || profile?.shippingAddress?.zip,
  );
  const courierNameOf = (code?: string) => {
    if (!code) return '';
    return fullSettings.shipping.couriers.find((c) => c.code === code)?.name || code;
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMsg('');
    try {
      await updateProfile({
        displayName,
        phone,
        shippingAddress: { zip, address1, address2, memo },
      });
      setProfileMsg('개인정보 및 기본 배송지가 저장되었습니다.');
      setEditing(false);
    } catch (error: any) {
      setProfileMsg(error?.message || '저장에 실패했습니다.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleOfficialAddressPicked = async (selected: SelectedOfficialAddress) => {
    const target = addressModalTarget;
    if (target === 'profile') {
      setZip(selected.zip);
      setAddress1(selected.address1);
      return;
    }
    const verified = await verifyOfficialKoreanAddress({
      zip: selected.zip,
      address1: selected.address1,
      proof: selected.proof,
    });
    if (target === 'member-order') {
      setAddrDraft((d) => ({
        ...d,
        zip: verified.normalizedZip || selected.zip,
        address1: verified.normalizedAddress1 || selected.address1,
      }));
      setMemberAddrProof(selected.proof);
      setMemberAddrVerified(verified.verified);
      if (!verified.verified) {
        setOrderActionError(verified.reason || '정식 주소 확인에 실패했습니다.');
      } else {
        setOrderActionError('');
      }
    } else if (target === 'guest-order') {
      setGuestAddrDraft((d) => ({
        ...d,
        zip: verified.normalizedZip || selected.zip,
        address1: verified.normalizedAddress1 || selected.address1,
      }));
      setGuestAddrProof(selected.proof);
      setGuestAddrToken(verified.verifiedToken);
      setGuestAddrVerified(verified.verified);
      if (!verified.verified) {
        setGuestLookupError(verified.reason || '정식 주소 확인에 실패했습니다.');
      } else {
        setGuestLookupError('');
      }
    }
  };

  const handleMemberSaveOrderAddress = async (order: OrderRecord) => {
    if (!addrDraft.zip.trim() || !addrDraft.address1.trim()) {
      setOrderActionError('정식 주소 검색으로 우편번호와 기본 주소를 선택해 주세요.');
      return;
    }
    setOrderActionBusyId(order.orderId);
    setOrderActionError('');
    setOrderActionNotice('');
    try {
      const check = await verifyOfficialKoreanAddress({
        zip: addrDraft.zip,
        address1: addrDraft.address1,
        proof: memberAddrProof,
      });
      if (!check.verified) {
        setOrderActionError(check.reason || '대한민국 정식 주소만 등록할 수 있습니다. "정식 주소 검색"을 이용해 주세요.');
        return;
      }
      const updated = await updateCustomerOrderShippingFirestore(
        order.orderId,
        {
          ...addrDraft,
          zip: check.normalizedZip,
          address1: check.normalizedAddress1,
        },
        fullSettings.shipping.couriers,
      );
      setOrders((prev) => prev.map((x) => (x.orderId === order.orderId ? updated : x)));
      setEditingAddrOrderId(null);
      setMemberAddrProof(null);
      setMemberAddrVerified(false);
      setOrderActionNotice(`주문(${order.orderId})의 배송지가 정식 주소로 변경되었습니다.`);
    } catch (e: any) {
      setOrderActionError(e?.message || '배송지 변경 중 오류가 발생했습니다.');
    } finally {
      setOrderActionBusyId(null);
    }
  };

  const handleMemberCancelOrder = async (order: OrderRecord) => {
    setOrderActionBusyId(order.orderId);
    setOrderActionError('');
    setOrderActionNotice('');
    try {
      const updated = await cancelCustomerOrderFirestore(
        order.orderId,
        cancelReasonDraft.trim() || '고객 주문 취소/환불 요청',
        fullSettings.shipping.couriers,
      );
      setOrders((prev) => prev.map((x) => (x.orderId === order.orderId ? updated : x)));
      setCancellingOrderId(null);
      setCancelReasonDraft('');
      setOrderActionNotice(`주문(${order.orderId})이 취소/환불 처리되었습니다.`);
    } catch (e: any) {
      setOrderActionError(e?.message || '주문 취소/환불 중 오류가 발생했습니다.');
    } finally {
      setOrderActionBusyId(null);
    }
  };

  const runGuestLookup = async (payload: { orderId?: string; name?: string; phone: string }) => {
    setGuestLookupError('');
    setGuestActionNotice('');
    setGuestEditingOrderId(null);
    setGuestCancellingOrderId(null);
    setGuestOrders([]);
    setGuestLookupBusy(true);
    try {
      const res = await fetch('/api/orders/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setGuestLookupError(data?.error || '일치하는 주문을 찾을 수 없습니다.');
      } else {
        const list: GuestOrderView[] = Array.isArray(data?.orders) ? data.orders : [data];
        setGuestOrders(list);
      }
    } catch {
      setGuestLookupError('주문 조회 중 네트워크 오류가 발생했습니다.');
    } finally {
      setGuestLookupBusy(false);
    }
  };

  const handleGuestSaveAddress = async (targetOrder: GuestOrderView) => {
    if (!guestAddrDraft.zip.trim() || !guestAddrDraft.address1.trim()) {
      setGuestLookupError('정식 주소 검색으로 우편번호와 기본 주소를 선택해 주세요.');
      return;
    }
    setGuestActionBusy(true);
    setGuestLookupError('');
    setGuestActionNotice('');
    try {
      const res = await fetch('/api/orders/guest-shipping', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: targetOrder.orderId,
          phone: guestPhone.trim(),
          shippingAddress: guestAddrDraft,
          addressProof: guestAddrProof ?? undefined,
          addressVerifiedToken: guestAddrToken ?? undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setGuestLookupError(data?.error || '배송지 변경에 실패했습니다.');
      } else {
        setGuestOrders((prev) => prev.map((x) => (x.orderId === targetOrder.orderId ? data : x)));
        setGuestEditingOrderId(null);
        setGuestAddrProof(null);
        setGuestAddrToken(undefined);
        setGuestAddrVerified(false);
        setGuestActionNotice(`주문(${targetOrder.orderId})의 배송지가 변경되었습니다.`);
      }
    } catch {
      setGuestLookupError('배송지 변경 중 네트워크 오류가 발생했습니다.');
    } finally {
      setGuestActionBusy(false);
    }
  };

  const handleGuestCancelOrder = async (targetOrder: GuestOrderView) => {
    setGuestActionBusy(true);
    setGuestLookupError('');
    setGuestActionNotice('');
    try {
      const res = await fetch('/api/orders/guest-cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: targetOrder.orderId,
          phone: guestPhone.trim(),
          reason: guestCancelReason.trim() || '고객 주문 취소/환불 요청',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setGuestLookupError(data?.error || '주문 취소에 실패했습니다.');
      } else {
        setGuestOrders((prev) => prev.map((x) => (x.orderId === targetOrder.orderId ? data : x)));
        setGuestCancellingOrderId(null);
        setGuestCancelReason('');
        setGuestActionNotice(`주문(${targetOrder.orderId})이 취소/환불 처리되었습니다.`);
      }
    } catch {
      setGuestLookupError('주문 취소 중 네트워크 오류가 발생했습니다.');
    } finally {
      setGuestActionBusy(false);
    }
  };

  return (
    <>
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/45 backdrop-blur-[1px]" onClick={onClose} />
      <div className="relative bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 h-15 border-b border-gray-200 shrink-0">
          <div className="flex items-center gap-2">
            <Package className="w-4 h-4 text-brand" />
            <h2 className="text-base font-bold text-gray-900">
              {user ? '주문내역 · 배송과정 · 내 정보' : '주문내역 / 배송과정'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-gray-100 flex items-center justify-center text-gray-500 cursor-pointer"
            aria-label="close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sub-page Tabs */}
        <div className="px-6 border-b border-gray-200 bg-white flex gap-1.5 overflow-x-auto shrink-0">
          <button
            type="button"
            onClick={() => setViewTab('orders')}
            className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-sm font-bold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              viewTab === 'orders'
                ? 'border-gray-900 text-gray-900'
                : 'border-transparent text-gray-400 hover:text-gray-700'
            }`}
          >
            <Truck className="w-4 h-4" />
            <span>{user ? `주문내역/배송과정 (${orders.length})` : '비회원 주문내역/배송과정'}</span>
          </button>
          {user && (
            <button
              type="button"
              onClick={() => setViewTab('info')}
              className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-sm font-bold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                viewTab === 'info'
                  ? 'border-gray-900 text-gray-900'
                  : 'border-transparent text-gray-400 hover:text-gray-700'
              }`}
            >
              <MapPin className="w-4 h-4" />
              <span>내 정보 · 기본배송지</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setViewTab('tiers')}
            className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-sm font-bold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              viewTab === 'tiers'
                ? 'border-gray-900 text-gray-900'
                : 'border-transparent text-gray-400 hover:text-gray-700'
            }`}
          >
            <Award className="w-4 h-4" />
            <span>등급별 할인율</span>
          </button>
        </div>

        {viewTab === 'tiers' ? (
          <div className="flex-1 overflow-y-auto p-6 sm:p-7">
            <div className="mb-4">
              <h3 className="text-base font-extrabold text-gray-900">멤버십 등급별 할인율 안내</h3>
              <p className="text-xs text-gray-500 mt-0.5">
                비회원부터 회원(VIP)까지 단계별 할인율 및 예상 적용 가격을 한눈에 확인하실 수 있습니다.
              </p>
            </div>
            <TierBenefitsGuide
              pricingDisplay={config.pricingDisplay}
              currentTier={memberTier}
              isLoggedIn={Boolean(user)}
              onRequestSignup={() => {
                onClose();
                openAuthModal('signup');
              }}
            />
          </div>
        ) : !user ? (
          <div className="flex-1 overflow-y-auto p-6 sm:p-7 space-y-6">
            {/* 비회원 주문내역 · 배송과정 조회 최우선 배치 */}
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-sm font-extrabold text-gray-900">
                    <Truck className="w-4 h-4 text-brand" />
                    <span>비회원 주문내역 · 배송과정 조회</span>
                  </div>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    주문 시 입력한 <b>이름 + 휴대폰 번호</b> 또는 <b>주문번호 + 휴대폰 번호</b>로 배송과정을 바로 확인할 수 있습니다.
                  </p>
                </div>
                <div className="inline-flex rounded-lg border border-gray-200 bg-gray-100 p-0.5 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setGuestLookupMode('namePhone')}
                    className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                      guestLookupMode === 'namePhone'
                        ? 'bg-white text-gray-900 shadow-xs'
                        : 'text-gray-500 hover:text-gray-800'
                    }`}
                  >
                    이름 + 휴대폰
                  </button>
                  <button
                    type="button"
                    onClick={() => setGuestLookupMode('orderIdPhone')}
                    className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                      guestLookupMode === 'orderIdPhone'
                        ? 'bg-white text-gray-900 shadow-xs'
                        : 'text-gray-500 hover:text-gray-800'
                    }`}
                  >
                    주문번호 + 휴대폰
                  </button>
                </div>
              </div>

              {recentGuestOrders.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-gray-500">이 기기에서 최근 비회원 주문</div>
                  <div className="flex flex-wrap gap-1.5">
                    {recentGuestOrders.map((rec) => (
                      <button
                        key={rec.orderId}
                        type="button"
                        onClick={() => {
                          setGuestLookupMode('orderIdPhone');
                          setGuestOrderId(rec.orderId);
                          setGuestName(rec.name);
                          setGuestPhone(formatKoreanPhone(rec.phone));
                          void runGuestLookup({ orderId: rec.orderId, phone: rec.phone });
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-brand/30 bg-brand-soft/60 hover:bg-brand-soft text-[11px] font-semibold text-brand-dark cursor-pointer transition-colors"
                      >
                        {rec.name} · {rec.orderName.slice(0, 14)} ({rec.orderId.slice(-6)})
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (guestLookupMode === 'namePhone') {
                    void runGuestLookup({ name: guestName.trim(), phone: guestPhone.trim() });
                  } else {
                    void runGuestLookup({ orderId: guestOrderId.trim(), phone: guestPhone.trim() });
                  }
                }}
                className="rounded-2xl border border-gray-200 bg-gray-50/70 p-4 space-y-3"
              >
                <div className="grid sm:grid-cols-2 gap-2.5">
                  {guestLookupMode === 'namePhone' ? (
                    <label className="block">
                      <span className="block text-[11px] font-semibold text-gray-600 mb-1">주문자 이름</span>
                      <input
                        className={inputCls}
                        value={guestName}
                        onChange={(e) => setGuestName(e.target.value)}
                        placeholder="홍길동"
                        required
                      />
                    </label>
                  ) : (
                    <label className="block">
                      <span className="block text-[11px] font-semibold text-gray-600 mb-1">주문번호</span>
                      <input
                        className={inputCls}
                        value={guestOrderId}
                        onChange={(e) => setGuestOrderId(e.target.value)}
                        placeholder="ord-..."
                        required
                      />
                    </label>
                  )}
                  <label className="block">
                    <span className="block text-[11px] font-semibold text-gray-600 mb-1">주문자 휴대폰 번호</span>
                    <input
                      className={inputCls}
                      value={guestPhone}
                      onChange={(e) => setGuestPhone(formatKoreanPhone(e.target.value))}
                      inputMode="tel"
                      placeholder="010-0000-0000"
                      required
                    />
                  </label>
                </div>
                <button
                  type="submit"
                  disabled={guestLookupBusy}
                  className="w-full h-10 rounded-xl bg-brand text-white text-xs font-bold hover:bg-brand-dark disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5" />
                  {guestLookupBusy ? '주문 및 배송과정 조회 중…' : '비회원 주문내역 · 배송과정 조회'}
                </button>
                {guestLookupError && <p className="text-xs text-red-600 font-medium">{guestLookupError}</p>}
                {guestActionNotice && (
                  <p className="text-xs text-emerald-700 font-semibold">{guestActionNotice}</p>
                )}
              </form>

              {guestOrders.length > 0 && (
                <div className="space-y-3">
                  {guestOrders.map((gOrder) => {
                    const isEditingThis = guestEditingOrderId === gOrder.orderId;
                    const isCancellingThis = guestCancellingOrderId === gOrder.orderId;
                    return (
                      <div
                        key={gOrder.orderId}
                        className="rounded-2xl border border-gray-200 bg-white p-4 space-y-3 text-xs shadow-sm"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <span className="font-mono font-bold text-gray-900">{gOrder.orderId}</span>
                            <span className="block text-[11px] text-gray-400 tabular-nums">
                              {new Date(gOrder.createdAt).toLocaleString('ko-KR')}
                            </span>
                          </div>
                          <span
                            className={`px-2.5 py-1 rounded-full border font-bold ${
                              ORDER_BADGE_CLS[gOrder.status] || 'bg-gray-100 text-gray-700 border-gray-200'
                            }`}
                          >
                            {customerStatusLabel(gOrder.status)}
                          </span>
                        </div>

                        <DeliveryProgressBar status={gOrder.status} />

                        <div className="text-gray-900 font-bold text-sm">{gOrder.orderName}</div>
                        <div className="flex justify-between text-gray-600">
                          <span>결제 금액</span>
                          <span className="font-extrabold text-gray-900 tabular-nums">
                            {formatKRW(gOrder.totalAmount)}
                          </span>
                        </div>

                        {gOrder.items?.length > 0 && (
                          <ul className="pt-2 border-t border-gray-100 space-y-1 text-gray-600">
                            {gOrder.items.map((it, idx) => (
                              <li key={idx} className="flex justify-between">
                                <span className="truncate pr-2">{it.name}</span>
                                <span className="shrink-0 tabular-nums">× {it.qty}</span>
                              </li>
                            ))}
                          </ul>
                        )}

                        {gOrder.shippingAddress && (
                          <div className="pt-2 border-t border-gray-100 space-y-0.5 text-gray-700">
                            <div className="text-[11px] font-semibold text-gray-400">배송지</div>
                            <div>
                              {gOrder.shippingAddress.zip ? `[${gOrder.shippingAddress.zip}] ` : ''}
                              {gOrder.shippingAddress.address1} {gOrder.shippingAddress.address2}
                            </div>
                            {gOrder.shippingAddress.memo && (
                              <div className="text-[11px] text-gray-500">
                                메모: {gOrder.shippingAddress.memo}
                              </div>
                            )}
                          </div>
                        )}

                        {gOrder.shipment && (
                          <div className="pt-2 border-t border-gray-100 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-gray-800 font-semibold">
                                {gOrder.shipment.courierName} ·{' '}
                                <b className="font-mono">{gOrder.shipment.trackingNo}</b>
                              </span>
                              {gOrder.shipment.url && (
                                <a
                                  href={gOrder.shipment.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-brand-dark font-bold hover:underline"
                                >
                                  택배사 배송조회 <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </div>
                            {gOrder.liveTracking && (
                              <div className="rounded-lg bg-sky-50 border border-sky-100 px-2.5 py-1.5 text-[11px] text-sky-900">
                                실시간 배송추적: <b>{gOrder.liveTracking.summaryText}</b>
                              </div>
                            )}
                          </div>
                        )}

                        {gOrder.status === 'CANCELLED' ? (
                          <div className="rounded-xl bg-red-50 border border-red-100 px-3 py-2 text-[11px] text-red-700">
                            <b>취소/환불 완료</b>
                            {gOrder.cancel?.reason ? ` · 사유: ${gOrder.cancel.reason}` : ''}
                          </div>
                        ) : gOrder.canModify ? (
                          <div className="pt-2 border-t border-gray-100 space-y-2.5">
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={guestActionBusy}
                                onClick={() => {
                                  setGuestCancellingOrderId(null);
                                  setGuestAddrProof(null);
                                  setGuestAddrToken(undefined);
                                  setGuestAddrVerified(false);
                                  if (isEditingThis) {
                                    setGuestEditingOrderId(null);
                                  } else {
                                    setGuestEditingOrderId(gOrder.orderId);
                                    setGuestAddrDraft(
                                      gOrder.shippingAddress || { zip: '', address1: '', address2: '', memo: '' },
                                    );
                                  }
                                }}
                                className="h-8 px-3 rounded-lg border border-gray-300 bg-white text-gray-800 font-bold hover:border-brand hover:text-brand-dark inline-flex items-center gap-1 cursor-pointer"
                              >
                                <MapPin className="w-3.5 h-3.5" />
                                배송지 변경
                              </button>
                              <button
                                type="button"
                                disabled={guestActionBusy}
                                onClick={() => {
                                  setGuestEditingOrderId(null);
                                  setGuestCancellingOrderId(isCancellingThis ? null : gOrder.orderId);
                                }}
                                className="h-8 px-3 rounded-lg border border-red-200 bg-white text-red-600 font-bold hover:bg-red-50 inline-flex items-center gap-1 cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                주문 취소 / 환불
                              </button>
                            </div>

                            {isEditingThis && (
                              <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] font-bold text-gray-800">
                                    변경할 정식 배송지 선택
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setAddressModalTarget('guest-order')}
                                    className="h-7 px-2.5 rounded-md bg-gray-900 text-white text-[11px] font-bold hover:bg-black inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Search className="w-3 h-3" />
                                    정식 주소 검색
                                  </button>
                                </div>
                                {guestAddrVerified && (
                                  <div className="text-[11px] font-bold text-emerald-700 inline-flex items-center gap-1">
                                    <ShieldCheck className="w-3.5 h-3.5" />
                                    정식 주소 인증 완료
                                  </div>
                                )}
                                <div className="grid grid-cols-[100px_1fr] gap-2">
                                  <input
                                    className={`${compactInputCls} bg-gray-100 cursor-pointer`}
                                    placeholder="우편번호"
                                    value={guestAddrDraft.zip}
                                    readOnly
                                    onClick={() => setAddressModalTarget('guest-order')}
                                  />
                                  <input
                                    className={`${compactInputCls} bg-gray-100 cursor-pointer`}
                                    placeholder="'정식 주소 검색'을 눌러 선택하세요"
                                    value={guestAddrDraft.address1}
                                    readOnly
                                    onClick={() => setAddressModalTarget('guest-order')}
                                  />
                                </div>
                                <input
                                  className={compactInputCls}
                                  placeholder="상세 주소"
                                  value={guestAddrDraft.address2}
                                  onChange={(e) =>
                                    setGuestAddrDraft((d) => ({ ...d, address2: e.target.value }))
                                  }
                                />
                                <input
                                  className={compactInputCls}
                                  placeholder="배송 메모"
                                  value={guestAddrDraft.memo}
                                  onChange={(e) =>
                                    setGuestAddrDraft((d) => ({ ...d, memo: e.target.value }))
                                  }
                                />
                                <div className="flex gap-2">
                                  <button
                                    type="button"
                                    disabled={guestActionBusy}
                                    onClick={() => handleGuestSaveAddress(gOrder)}
                                    className="h-8 px-3.5 rounded-lg bg-brand text-white font-bold hover:bg-brand-dark disabled:opacity-50 cursor-pointer"
                                  >
                                    {guestActionBusy ? '저장 중…' : '변경 배송지 저장'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={guestActionBusy}
                                    onClick={() => setGuestEditingOrderId(null)}
                                    className="h-8 px-3 rounded-lg border border-gray-300 bg-white text-gray-600 font-semibold cursor-pointer"
                                  >
                                    취소
                                  </button>
                                </div>
                              </div>
                            )}

                            {isCancellingThis && (
                              <div className="rounded-xl border border-red-200 bg-red-50/70 p-3 space-y-2">
                                <input
                                  className={compactInputCls}
                                  placeholder="취소/환불 사유 (선택)"
                                  value={guestCancelReason}
                                  onChange={(e) => setGuestCancelReason(e.target.value)}
                                />
                                <div className="flex gap-2">
                                  <button
                                    type="button"
                                    disabled={guestActionBusy}
                                    onClick={() => handleGuestCancelOrder(gOrder)}
                                    className="h-8 px-3.5 rounded-lg bg-red-600 text-white font-bold hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                                  >
                                    {guestActionBusy ? '처리 중…' : '주문 취소/환불 확정'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={guestActionBusy}
                                    onClick={() => setGuestCancellingOrderId(null)}
                                    className="h-8 px-3 rounded-lg border border-gray-300 bg-white text-gray-600 font-semibold cursor-pointer"
                                  >
                                    닫기
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="pt-2 border-t border-gray-100 flex items-center gap-1.5 text-[11px] text-gray-500">
                            <Lock className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                            <span>송장 등록(출고)이 완료되어 배송지 변경 및 취소/환불이 불가합니다.</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 회원이신 경우 로그인 유도 카드 */}
            <div className="rounded-2xl border border-gray-200 bg-gray-50/60 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-full bg-brand-soft text-brand flex items-center justify-center shrink-0">
                  <User className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-gray-900">회원으로 구매하셨나요?</div>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    로그인하면 내 모든 주문내역과 배송과정을 자동으로 확인할 수 있습니다.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    openAuthModal('login');
                  }}
                  disabled={authBusy}
                  className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-xl bg-gray-900 text-white text-xs font-bold hover:bg-black disabled:opacity-50 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  로그인
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    openAuthModal('signup');
                  }}
                  disabled={authBusy}
                  className="inline-flex items-center justify-center h-9 px-3.5 rounded-xl border border-gray-300 bg-white text-gray-800 text-xs font-bold hover:bg-gray-50 disabled:opacity-50 cursor-pointer"
                >
                  회원가입
                </button>
              </div>
            </div>
          </div>
        ) : viewTab === 'orders' ? (
          /* 회원 주문내역 · 배송지 변경 · 취소/환불 · 실시간 배송추적 탭 */
          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-gray-100">
              <div>
                <h3 className="text-sm font-extrabold text-gray-900">내 주문 내역 ({orders.length}건)</h3>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  관리자가 배송 송장을 등록하기 전(배송준비중)까지만 배송지 변경 및 주문 취소/환불이 가능합니다.
                </p>
              </div>
              <button
                type="button"
                disabled={ordersLoading || syncingMemberTracking}
                onClick={() => void loadMemberOrders(true)}
                className="h-8 px-3 rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${ordersLoading || syncingMemberTracking ? 'animate-spin' : ''}`} />
                {syncingMemberTracking ? '배송추적 동기화 중…' : '배송상태 새로고침'}
              </button>
            </div>

            {orderActionNotice && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
                {orderActionNotice}
              </div>
            )}
            {orderActionError && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                {orderActionError}
              </div>
            )}

            {ordersLoading && orders.length === 0 ? (
              <div className="py-12 text-center text-sm text-gray-400">주문 내역을 불러오는 중입니다…</div>
            ) : orders.length === 0 ? (
              <div className="py-14 text-center space-y-2 rounded-2xl border border-dashed border-gray-200 bg-gray-50/50">
                <Package className="w-8 h-8 mx-auto text-gray-300" />
                <div className="text-sm font-bold text-gray-600">아직 주문 내역이 없습니다.</div>
                <p className="text-xs text-gray-400">상품을 주문하시면 이곳에서 배송지 변경, 취소/환불, 실시간 배송추적이 가능합니다.</p>
              </div>
            ) : (
              <div className="space-y-3.5">
                {orders.map((o) => {
                  const hasTracking = Boolean(o.shipment?.trackingNo?.trim());
                  const canModify = isOrderPreShipmentModifiable(o.status, o.shipment?.trackingNo);
                  const isEditingAddr = editingAddrOrderId === o.orderId;
                  const isCancelling = cancellingOrderId === o.orderId;
                  const busy = orderActionBusyId === o.orderId;
                  const liveTrack = trackingMap[o.orderId];

                  return (
                    <div
                      key={o.orderId}
                      className="rounded-2xl border border-gray-200 bg-white p-4 space-y-3 text-xs shadow-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-mono font-bold text-gray-900">{o.orderId}</span>
                          <span className="block text-[11px] text-gray-400 tabular-nums mt-0.5">
                            주문일시: {new Date(o.createdAt).toLocaleString('ko-KR')}
                          </span>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full border text-xs font-bold ${
                            ORDER_BADGE_CLS[o.status]
                          }`}
                        >
                          {customerStatusLabel(o.status)}
                        </span>
                      </div>

                      <DeliveryProgressBar status={o.status} />

                      {/* 상품 목록 및 금액 */}
                      <div className="rounded-xl bg-gray-50/80 border border-gray-100 p-3 space-y-1.5">
                        {o.items.map((it, idx) => (
                          <div key={idx} className="flex items-center justify-between gap-2">
                            <span className="text-gray-800 font-medium truncate">
                              {it.name} <b className="text-gray-500">× {it.qty}</b>
                            </span>
                            <span className="text-gray-700 font-semibold tabular-nums shrink-0">
                              {formatKRW(it.unitPrice * it.qty)}
                            </span>
                          </div>
                        ))}
                        <div className="pt-1.5 border-t border-gray-200/70 flex items-center justify-between font-bold text-gray-900">
                          <span>총 결제 금액</span>
                          <span className="text-sm tabular-nums">{formatKRW(o.totalAmount)}</span>
                        </div>
                      </div>

                      {/* 현재 배송지 */}
                      <div className="space-y-0.5 text-gray-700">
                        <div className="text-[11px] font-semibold text-gray-400">배송지 정보</div>
                        <div className="leading-relaxed">
                          {o.shippingAddress.zip ? `[${o.shippingAddress.zip}] ` : ''}
                          {o.shippingAddress.address1} {o.shippingAddress.address2}
                        </div>
                        {o.shippingAddress.memo && (
                          <div className="text-[11px] text-gray-500">배송메모: {o.shippingAddress.memo}</div>
                        )}
                      </div>

                      {/* 송장 및 실시간 택배 추적 */}
                      {hasTracking && (
                        <div className="pt-2 border-t border-gray-100 space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="inline-flex items-center gap-1.5 font-semibold text-gray-900">
                              <Truck className="w-3.5 h-3.5 text-brand" />
                              <span>{courierNameOf(o.shipment?.courier)}</span>
                              <span className="font-mono font-bold text-gray-700">
                                {o.shipment?.trackingNo}
                              </span>
                            </div>
                            {o.trackingUrl && (
                              <a
                                href={o.trackingUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-brand-dark font-bold hover:underline"
                              >
                                택배사 배송조회 <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                          {liveTrack && (
                            <div
                              className={`rounded-lg px-3 py-2 text-[11px] ${
                                liveTrack.derivedStatus === 'DELIVERED'
                                  ? 'bg-emerald-50 border border-emerald-200 text-emerald-900 font-semibold'
                                  : liveTrack.ok
                                    ? 'bg-sky-50 border border-sky-200 text-sky-900'
                                    : 'bg-gray-50 border border-gray-200 text-gray-600'
                              }`}
                            >
                              실시간 배송상태: <b>{liveTrack.summaryText}</b>
                            </div>
                          )}
                        </div>
                      )}

                      {/* 고객 액션 영역: 송장 등록 전(배송지 변경 · 취소/환불) vs 송장 등록 후(잠금) */}
                      {o.status === 'CANCELLED' ? (
                        <div className="rounded-xl bg-red-50 border border-red-100 px-3 py-2 text-[11px] text-red-700">
                          <div className="font-bold">
                            취소/환불 완료 ({formatKRW(o.cancel?.amount ?? o.totalAmount)})
                          </div>
                          {o.cancel?.reason && <div>사유: {o.cancel.reason}</div>}
                        </div>
                      ) : canModify ? (
                        <div className="pt-2 border-t border-gray-100 space-y-2.5">
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                setCancellingOrderId(null);
                                setOrderActionError('');
                                if (isEditingAddr) {
                                  setEditingAddrOrderId(null);
                                } else {
                                  setEditingAddrOrderId(o.orderId);
                                  setAddrDraft({
                                    zip: o.shippingAddress.zip || '',
                                    address1: o.shippingAddress.address1 || '',
                                    address2: o.shippingAddress.address2 || '',
                                    memo: o.shippingAddress.memo || '',
                                  });
                                }
                              }}
                              className="h-8 px-3 rounded-lg border border-gray-300 bg-white text-gray-800 font-bold hover:border-brand hover:text-brand-dark inline-flex items-center gap-1 cursor-pointer"
                            >
                              <MapPin className="w-3.5 h-3.5" />
                              배송지 변경
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                setEditingAddrOrderId(null);
                                setOrderActionError('');
                                setCancelReasonDraft('');
                                setCancellingOrderId(isCancelling ? null : o.orderId);
                              }}
                              className="h-8 px-3 rounded-lg border border-red-200 bg-white text-red-600 font-bold hover:bg-red-50 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              주문 취소 / 환불
                            </button>
                          </div>

                          {isEditingAddr && (
                            <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <div className="text-[11px] font-bold text-gray-800">변경할 정식 배송지 선택</div>
                                <button
                                  type="button"
                                  onClick={() => setAddressModalTarget('member-order')}
                                  className="h-7 px-2.5 rounded-md bg-gray-900 text-white text-[11px] font-bold hover:bg-black inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Search className="w-3 h-3" />
                                  정식 주소 검색
                                </button>
                              </div>
                              {memberAddrVerified && (
                                <div className="text-[11px] font-bold text-emerald-700 inline-flex items-center gap-1">
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  정식 주소 인증 완료
                                </div>
                              )}
                              <div className="grid grid-cols-[100px_1fr] gap-2">
                                <input
                                  className={`${compactInputCls} bg-gray-100 cursor-pointer`}
                                  placeholder="우편번호"
                                  value={addrDraft.zip}
                                  readOnly
                                  onClick={() => setAddressModalTarget('member-order')}
                                />
                                <input
                                  className={`${compactInputCls} bg-gray-100 cursor-pointer`}
                                  placeholder="'정식 주소 검색'을 눌러 선택하세요"
                                  value={addrDraft.address1}
                                  readOnly
                                  onClick={() => setAddressModalTarget('member-order')}
                                />
                              </div>
                              <input
                                className={compactInputCls}
                                placeholder="상세 주소"
                                value={addrDraft.address2}
                                onChange={(e) => setAddrDraft((d) => ({ ...d, address2: e.target.value }))}
                              />
                              <input
                                className={compactInputCls}
                                placeholder="배송 메모"
                                value={addrDraft.memo}
                                onChange={(e) => setAddrDraft((d) => ({ ...d, memo: e.target.value }))}
                              />
                              <div className="flex gap-2 pt-0.5">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleMemberSaveOrderAddress(o)}
                                  className="h-8 px-3.5 rounded-lg bg-brand text-white font-bold hover:bg-brand-dark disabled:opacity-50 cursor-pointer"
                                >
                                  {busy ? '저장 중…' : '변경 배송지 저장'}
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => setEditingAddrOrderId(null)}
                                  className="h-8 px-3 rounded-lg border border-gray-300 bg-white text-gray-600 font-semibold cursor-pointer"
                                >
                                  닫기
                                </button>
                              </div>
                            </div>
                          )}

                          {isCancelling && (
                            <div className="rounded-xl border border-red-200 bg-red-50/70 p-3 space-y-2">
                              <div className="text-[11px] font-bold text-red-800">
                                주문을 취소/환불하시겠습니까?
                              </div>
                              <input
                                className={compactInputCls}
                                placeholder="취소/환불 사유 (선택 입력)"
                                value={cancelReasonDraft}
                                onChange={(e) => setCancelReasonDraft(e.target.value)}
                              />
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleMemberCancelOrder(o)}
                                  className="h-8 px-3.5 rounded-lg bg-red-600 text-white font-bold hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                                >
                                  {busy ? '처리 중…' : '취소/환불 확정'}
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => setCancellingOrderId(null)}
                                  className="h-8 px-3 rounded-lg border border-gray-300 bg-white text-gray-600 font-semibold cursor-pointer"
                                >
                                  닫기
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="pt-2 border-t border-gray-100 flex items-center gap-1.5 text-[11px] text-gray-500">
                          <Lock className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                          <span>
                            송장 등록(출고)이 완료되어 배송지 변경 및 취소/환불이 불가합니다.
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* 회원 내 정보 · 기본배송지 탭 */
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Top Member Identity Header */}
            <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-gray-100">
              <div className="flex items-center gap-3.5 min-w-0">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt=""
                    className="w-13 h-13 rounded-full object-cover border border-gray-200 shrink-0"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-13 h-13 rounded-full bg-brand-soft text-brand-dark font-extrabold text-lg flex items-center justify-center shrink-0">
                    {(profile?.displayName || user.displayName || profile?.memberId || 'U')
                      .slice(0, 1)
                      .toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-lg font-extrabold text-gray-900 truncate">
                      {profile?.displayName || user.displayName || profile?.memberId || '회원'}
                    </span>
                    {profile?.memberId && (
                      <span className="px-2 py-0.5 rounded-md bg-gray-100 text-gray-700 font-mono text-xs font-semibold">
                        ID: {profile.memberId}
                      </span>
                    )}
                    {profile?.authProvider && profile.authProvider in KOREAN_PROVIDER_LABEL && (
                      <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
                        {KOREAN_PROVIDER_LABEL[profile.authProvider as keyof typeof KOREAN_PROVIDER_LABEL]} 간편인증
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-gray-500 truncate mt-0.5">
                    {getPublicMemberEmail(user, profile) || '휴대폰 간편인증 회원'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {isAdmin && (
                  <a
                    href="/admin"
                    onClick={(e) => {
                      e.preventDefault();
                      onClose();
                      navigateApp('/admin');
                    }}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-brand-soft text-brand-dark text-xs font-bold hover:bg-brand/15 whitespace-nowrap"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    관리자 페이지
                  </a>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    await signOut();
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-gray-200 text-xs font-semibold text-gray-600 hover:text-red-600 hover:border-red-200 hover:bg-red-50/50 whitespace-nowrap cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  로그아웃
                </button>
              </div>
            </div>

            {/* Customer Pricing Qualification Card */}
            <div
              className={`rounded-2xl border p-4 flex items-center justify-between gap-3 ${
                isMember ? 'border-brand/30 bg-brand-soft/60' : 'border-gray-200 bg-gray-50/80'
              }`}
            >
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-500">
                  <Tag className={`w-3.5 h-3.5 ${isMember ? 'text-brand-dark' : 'text-gray-400'}`} />
                  <span>고객 가격 자격</span>
                </div>
                <div className={`text-base font-extrabold ${isMember ? 'text-brand-dark' : 'text-gray-900'}`}>
                  {pricingRule.appliedLabel}
                </div>
                <p className="text-[11px] text-gray-500">
                  회원가입 시 회원(베이직)이 자동 부여되며, 비회원 → 베이직 → 웰컴 → 프리미엄 → VIP 단계별 혜택이 적용됩니다.
                </p>
                <button
                  type="button"
                  onClick={() => setViewTab('tiers')}
                  className="text-xs font-bold text-brand-dark hover:underline pt-0.5 cursor-pointer"
                >
                  전체 등급별 할인율 보기 →
                </button>
              </div>
              <span
                className={`shrink-0 px-2.5 py-1 rounded-lg text-xs font-bold border ${
                  isMember ? 'bg-white border-brand/30 text-brand-dark' : 'bg-white border-gray-200 text-gray-600'
                }`}
              >
                {MEMBERSHIP_STAGE_SHORT_LABEL[memberTier]}
              </span>
            </div>

            {/* Membership Summary Grid: 개인등급 & 가입일 */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="rounded-2xl border border-gray-200 bg-gray-50/80 p-4 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-500">
                  <Award className="w-3.5 h-3.5 text-brand" />
                  <span>개인등급</span>
                </div>
                <div className="text-lg font-extrabold text-gray-900">{tier.grade}</div>
                <div className="text-xs text-gray-500 tabular-nums">
                  누적 결제 {paidStats.count}건 · {formatKRW(paidStats.total)}
                </div>
                <div className="text-[11px] text-brand-dark font-medium pt-0.5">{tier.nextHint}</div>
              </div>

              <div className="rounded-2xl border border-gray-200 bg-gray-50/80 p-4 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-500">
                  <Calendar className="w-3.5 h-3.5 text-brand" />
                  <span>가입일</span>
                </div>
                <div className="text-lg font-extrabold text-gray-900 tabular-nums">{joinDateLabel}</div>
                <div className="flex items-center gap-1.5 text-xs text-gray-500 pt-0.5 tabular-nums">
                  <Phone className="w-3.5 h-3.5 text-gray-400" />
                  <span>{profile?.phone ? profile.phone : '연락처 미등록'}</span>
                </div>
              </div>
            </div>

            {/* Address Information View & Edit */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-sm font-bold text-gray-900">
                  <MapPin className="w-4 h-4 text-brand" />
                  <span>기본 배송지 · 연락처</span>
                </div>
                {hasSavedAddress && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditing((v) => !v);
                      setProfileMsg('');
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-brand-dark hover:underline cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    {editing ? '수정 취소' : '정보 수정'}
                  </button>
                )}
              </div>

              {!editing && hasSavedAddress ? (
                <div className="rounded-2xl border border-gray-200 p-5 space-y-3 bg-white text-sm">
                  <div className="grid grid-cols-[96px_1fr] gap-2">
                    <span className="text-gray-400 text-xs font-semibold">수령인 · 연락처</span>
                    <span className="text-gray-900 font-semibold tabular-nums">
                      {profile?.displayName || user.displayName}
                      {profile?.phone ? ` · ${profile.phone}` : ''}
                    </span>
                  </div>
                  <div className="grid grid-cols-[96px_1fr] gap-2">
                    <span className="text-gray-400 text-xs font-semibold">주소</span>
                    <div className="text-gray-800 leading-relaxed">
                      {profile?.shippingAddress?.zip && (
                        <span className="font-mono text-xs text-gray-500 mr-1.5">
                          [{profile.shippingAddress.zip}]
                        </span>
                      )}
                      <span>{profile?.shippingAddress?.address1}</span>
                      {profile?.shippingAddress?.address2 && (
                        <div className="text-gray-600 mt-0.5">{profile.shippingAddress.address2}</div>
                      )}
                    </div>
                  </div>
                  {profile?.shippingAddress?.memo && (
                    <div className="grid grid-cols-[96px_1fr] gap-2 pt-2 border-t border-gray-100">
                      <span className="text-gray-400 text-xs font-semibold">배송 메모</span>
                      <span className="text-gray-600 text-xs">{profile.shippingAddress.memo}</span>
                    </div>
                  )}
                </div>
              ) : (
                <form onSubmit={saveProfile} className="rounded-2xl border border-gray-200 p-5 space-y-3.5 bg-gray-50/50">
                  <div className="grid sm:grid-cols-2 gap-3">
                    <label className="block">
                      <span className="block text-xs font-semibold text-gray-600 mb-1">이름</span>
                      <input
                        className={inputCls}
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        required
                      />
                    </label>
                    <label className="block">
                      <span className="block text-xs font-semibold text-gray-600 mb-1">휴대폰 번호</span>
                      <input
                        className={inputCls}
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="010-0000-0000"
                      />
                    </label>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-gray-600">정식 주소</span>
                    <button
                      type="button"
                      onClick={() => setAddressModalTarget('profile')}
                      className="h-8 px-3 rounded-lg bg-gray-900 text-white text-xs font-bold hover:bg-black inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Search className="w-3.5 h-3.5" />
                      정식 주소 검색
                    </button>
                  </div>

                  <div className="grid grid-cols-[120px_1fr] gap-3">
                    <label className="block">
                      <span className="block text-xs font-semibold text-gray-600 mb-1">우편번호</span>
                      <input
                        className={`${inputCls} bg-gray-100 cursor-pointer`}
                        value={zip}
                        readOnly
                        onClick={() => setAddressModalTarget('profile')}
                        placeholder="06000"
                      />
                    </label>
                    <label className="block">
                      <span className="block text-xs font-semibold text-gray-600 mb-1">기본 주소</span>
                      <input
                        className={`${inputCls} bg-gray-100 cursor-pointer`}
                        value={address1}
                        readOnly
                        onClick={() => setAddressModalTarget('profile')}
                        placeholder="'정식 주소 검색'으로 선택하세요"
                      />
                    </label>
                  </div>

                  <label className="block">
                    <span className="block text-xs font-semibold text-gray-600 mb-1">상세 주소</span>
                    <input
                      className={inputCls}
                      value={address2}
                      onChange={(e) => setAddress2(e.target.value)}
                      placeholder="동·호수 등 상세 주소"
                    />
                  </label>

                  <label className="block">
                    <span className="block text-xs font-semibold text-gray-600 mb-1">기본 배송 메모</span>
                    <input
                      className={inputCls}
                      value={memo}
                      onChange={(e) => setMemo(e.target.value)}
                      placeholder="문 앞에 놓아주세요"
                    />
                  </label>

                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="w-full h-11 rounded-xl bg-brand text-white text-sm font-bold hover:bg-brand-dark disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    {savingProfile ? '저장 중…' : '개인정보 · 기본 배송지 저장'}
                  </button>
                </form>
              )}

              {profileMsg && (
                <div className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5">
                  {profileMsg}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>

    <OfficialAddressModal
      open={Boolean(addressModalTarget)}
      onClose={() => setAddressModalTarget(null)}
      onSelect={handleOfficialAddressPicked}
    />
    </>
  );
}
