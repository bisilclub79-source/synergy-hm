import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Calendar,
  Edit3,
  ExternalLink,
  LogIn,
  LogOut,
  MapPin,
  Package,
  Phone,
  Save,
  Search,
  ShieldCheck,
  Tag,
  User,
  X,
} from 'lucide-react';
import { formatKRW } from '../i18n';
import { getPublicMemberEmail, KOREAN_PROVIDER_LABEL, useAuth } from '../lib/auth';
import { useCatalog } from '../store/catalog';
import { fetchMyOrdersFirestore } from '../lib/firestoreStore';
import { resolveEffectiveMemberRule } from '../lib/pricing';
import type { OrderRecord, OrderStatus } from '../types';

interface OrderLookupProps {
  open: boolean;
  onClose: () => void;
}

const inputCls =
  'w-full h-10 px-3.5 rounded-lg border border-gray-300 text-sm text-gray-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand/20';

function formatJoinDate(iso?: string, fallbackCreationTime?: string): string {
  const raw = iso || fallbackCreationTime;
  if (!raw) return '확인 중';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '확인 중';
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
}

function computeMemberGrade(paidTotal: number, isAdmin: boolean): {
  grade: string;
  subtitle: string;
  nextHint: string;
} {
  if (isAdmin) {
    return {
      grade: 'ADMIN · 공식 관리자',
      subtitle: '스토어 총괄 운영 등급',
      nextHint: '모든 관리자 권한 활성화됨',
    };
  }
  if (paidTotal >= 1_000_000) {
    return {
      grade: 'ROYAL VIP',
      subtitle: '최우수 프레스티지 회원',
      nextHint: '최고 회원 등급 달성',
    };
  }
  if (paidTotal >= 500_000) {
    return {
      grade: 'VIP',
      subtitle: '우수 단골 회원',
      nextHint: `ROYAL VIP까지 ${formatKRW(1_000_000 - paidTotal)} 남음`,
    };
  }
  if (paidTotal >= 200_000) {
    return {
      grade: 'GOLD',
      subtitle: '골드 멤버십 회원',
      nextHint: `VIP까지 ${formatKRW(500_000 - paidTotal)} 남음`,
    };
  }
  return {
    grade: 'FAMILY · 일반회원',
    subtitle: '시너지 HM 공식 멤버십',
    nextHint:
      paidTotal > 0
        ? `GOLD 등급까지 ${formatKRW(200_000 - paidTotal)} 남음`
        : '누적 구매 금액에 따라 GOLD · VIP 등급으로 자동 승급됩니다',
  };
}

export function OrderLookup({ open, onClose }: OrderLookupProps) {
  const {
    user,
    profile,
    isAdmin,
    isMember,
    openAuthModal,
    signOut,
    updateProfile,
    busy: authBusy,
  } = useAuth();
  const { fullSettings, config } = useCatalog();
  const pricingRule = resolveEffectiveMemberRule(Boolean(user) && isMember, config.pricingDisplay);

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [editing, setEditing] = useState(false);

  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [zip, setZip] = useState('');
  const [address1, setAddress1] = useState('');
  const [address2, setAddress2] = useState('');
  const [memo, setMemo] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');

  const [guestOrderId, setGuestOrderId] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [guestLookupBusy, setGuestLookupBusy] = useState(false);
  const [guestLookupError, setGuestLookupError] = useState('');
  const [guestOrder, setGuestOrder] = useState<{
    orderId: string;
    orderName: string;
    status: string;
    totalAmount: number;
    createdAt: string;
    items: { name: string; qty: number }[];
    shipment: { courierName: string; trackingNo: string; url: string; shippedAt?: string } | null;
  } | null>(null);

  const uid = user?.uid ?? null;

  useEffect(() => {
    if (!open || !uid) return;
    fetchMyOrdersFirestore(uid, fullSettings.shipping.couriers)
      .then(list => setOrders(list))
      .catch(() => setOrders([]));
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
    const paidOrders = orders.filter(o => paidStatuses.includes(o.status));
    const total = paidOrders.reduce((sum, o) => sum + (o.totalAmount || 0), 0);
    return { count: paidOrders.length, total };
  }, [orders]);

  if (!open) return null;

  const tier = computeMemberGrade(paidStats.total, isAdmin);
  const joinDateLabel = formatJoinDate(profile?.createdAt, user?.metadata?.creationTime);
  const hasSavedAddress = Boolean(
    profile?.shippingAddress?.address1 || profile?.shippingAddress?.zip,
  );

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
      setProfileMsg('개인정보 및 주소정보가 저장되었습니다.');
      setEditing(false);
    } catch (error: any) {
      setProfileMsg(error?.message || '저장에 실패했습니다.');
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/45 backdrop-blur-[1px]" onClick={onClose} />
      <div className="relative bg-white rounded-2xl w-full max-w-xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 h-15 border-b border-gray-200 shrink-0">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-brand" />
            <h2 className="text-base font-bold text-gray-900">내 개인정보</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-gray-100 flex items-center justify-center text-gray-500"
            aria-label="close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!user ? (
          <div className="flex-1 overflow-y-auto p-6 sm:p-7 space-y-6">
            <div className="text-center space-y-3.5 pb-6 border-b border-gray-100">
              <div className="w-12 h-12 mx-auto rounded-full bg-brand-soft text-brand flex items-center justify-center">
                <User className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-gray-900">회원 로그인 · 개인정보 확인</h3>
                <p className="text-xs text-gray-500 mt-1 leading-relaxed">
                  로그인하시면 회원가 혜택, 개인 등급, 기본 배송지 및 회원 주문 내역을 확인하실 수 있습니다.
                </p>
              </div>
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    openAuthModal('login');
                  }}
                  disabled={authBusy}
                  className="inline-flex items-center justify-center gap-2 h-10 px-5 rounded-xl bg-gray-900 text-white text-xs font-bold hover:bg-black disabled:opacity-50 cursor-pointer"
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
                  className="inline-flex items-center justify-center h-10 px-5 rounded-xl border border-gray-300 text-gray-800 text-xs font-bold hover:bg-gray-50 disabled:opacity-50 cursor-pointer"
                >
                  회원가입
                </button>
              </div>
            </div>

            {/* 비회원 주문 · 배송 조회 */}
            <div className="space-y-3">
              <div className="flex items-center gap-1.5 text-sm font-bold text-gray-900">
                <Package className="w-4 h-4 text-brand" />
                <span>비회원 주문 · 배송 조회</span>
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setGuestLookupError('');
                  setGuestOrder(null);
                  setGuestLookupBusy(true);
                  try {
                    const res = await fetch('/api/orders/lookup', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ orderId: guestOrderId.trim(), phone: guestPhone.trim() }),
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok) {
                      setGuestLookupError(data?.error || '일치하는 주문을 찾을 수 없습니다.');
                    } else {
                      setGuestOrder(data);
                    }
                  } catch {
                    setGuestLookupError('주문 조회 중 네트워크 오류가 발생했습니다.');
                  } finally {
                    setGuestLookupBusy(false);
                  }
                }}
                className="rounded-2xl border border-gray-200 bg-gray-50/70 p-4 space-y-3"
              >
                <div className="grid sm:grid-cols-2 gap-2.5">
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
                  <label className="block">
                    <span className="block text-[11px] font-semibold text-gray-600 mb-1">주문자 휴대폰 번호</span>
                    <input
                      className={inputCls}
                      value={guestPhone}
                      onChange={(e) => setGuestPhone(e.target.value)}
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
                  {guestLookupBusy ? '조회 중…' : '비회원 주문 조회'}
                </button>
                {guestLookupError && (
                  <p className="text-xs text-red-600 font-medium">{guestLookupError}</p>
                )}
              </form>

              {guestOrder && (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-gray-900">{guestOrder.orderId}</span>
                    <span className="px-2 py-0.5 rounded-md bg-white border border-emerald-200 text-emerald-700 font-bold">
                      {guestOrder.status}
                    </span>
                  </div>
                  <div className="text-gray-800 font-semibold">{guestOrder.orderName}</div>
                  <div className="flex justify-between text-gray-600">
                    <span>결제 금액</span>
                    <span className="font-bold text-gray-900 tabular-nums">{formatKRW(guestOrder.totalAmount)}</span>
                  </div>
                  {guestOrder.items?.length > 0 && (
                    <ul className="pt-2 border-t border-emerald-200/60 space-y-1 text-gray-600">
                      {guestOrder.items.map((it, idx) => (
                        <li key={idx} className="flex justify-between">
                          <span className="truncate pr-2">{it.name}</span>
                          <span className="shrink-0 tabular-nums">× {it.qty}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {guestOrder.shipment && (
                    <div className="pt-2 border-t border-emerald-200/60 flex items-center justify-between gap-2">
                      <span className="text-gray-700">
                        {guestOrder.shipment.courierName} · <b className="font-mono">{guestOrder.shipment.trackingNo}</b>
                      </span>
                      {guestOrder.shipment.url && (
                        <a
                          href={guestOrder.shipment.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-brand-dark font-bold hover:underline"
                        >
                          배송추적 <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : (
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
                    {(profile?.displayName || user.displayName || profile?.memberId || 'U').slice(0, 1).toUpperCase()}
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
                    {profile?.authProvider &&
                      profile.authProvider in KOREAN_PROVIDER_LABEL && (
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
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-gray-200 text-xs font-semibold text-gray-600 hover:text-red-600 hover:border-red-200 hover:bg-red-50/50 whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  로그아웃
                </button>
              </div>
            </div>

            {/* Customer Pricing Qualification Card */}
            <div
              className={`rounded-2xl border p-4 flex items-center justify-between gap-3 ${
                isMember
                  ? 'border-brand/30 bg-brand-soft/60'
                  : 'border-gray-200 bg-gray-50/80'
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
                  관리자 고객관리에서 지정하는 가격 자격이며 정기구독(오토십) 유무와는 별개입니다.
                </p>
              </div>
              <span
                className={`shrink-0 px-2.5 py-1 rounded-lg text-xs font-bold border ${
                  isMember
                    ? 'bg-white border-brand/30 text-brand-dark'
                    : 'bg-white border-gray-200 text-gray-600'
                }`}
              >
                {isMember ? '회원' : '비회원'}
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
                <div className="text-lg font-extrabold text-gray-900 tabular-nums">
                  {joinDateLabel}
                </div>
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
                  <span>주소정보 · 연락처</span>
                </div>
                {hasSavedAddress && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(v => !v);
                      setProfileMsg('');
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-brand-dark hover:underline"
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
                        onChange={e => setDisplayName(e.target.value)}
                        required
                      />
                    </label>
                    <label className="block">
                      <span className="block text-xs font-semibold text-gray-600 mb-1">휴대폰 번호</span>
                      <input
                        className={inputCls}
                        value={phone}
                        onChange={e => setPhone(e.target.value)}
                        placeholder="010-0000-0000"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-[120px_1fr] gap-3">
                    <label className="block">
                      <span className="block text-xs font-semibold text-gray-600 mb-1">우편번호</span>
                      <input
                        className={inputCls}
                        value={zip}
                        onChange={e => setZip(e.target.value)}
                        placeholder="06000"
                      />
                    </label>
                    <label className="block">
                      <span className="block text-xs font-semibold text-gray-600 mb-1">기본 주소</span>
                      <input
                        className={inputCls}
                        value={address1}
                        onChange={e => setAddress1(e.target.value)}
                        placeholder="도로명 또는 지번 주소"
                      />
                    </label>
                  </div>

                  <label className="block">
                    <span className="block text-xs font-semibold text-gray-600 mb-1">상세 주소</span>
                    <input
                      className={inputCls}
                      value={address2}
                      onChange={e => setAddress2(e.target.value)}
                      placeholder="동·호수 등 상세 주소"
                    />
                  </label>

                  <label className="block">
                    <span className="block text-xs font-semibold text-gray-600 mb-1">기본 배송 메모</span>
                    <input
                      className={inputCls}
                      value={memo}
                      onChange={e => setMemo(e.target.value)}
                      placeholder="문 앞에 놓아주세요"
                    />
                  </label>

                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="w-full h-11 rounded-xl bg-brand text-white text-sm font-bold hover:bg-brand-dark disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    <Save className="w-4 h-4" />
                    {savingProfile ? '저장 중…' : '개인정보 · 주소 저장'}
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
  );
}
