import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Percent,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  UserCheck,
  Users,
  UserX,
} from 'lucide-react';
import { won } from './api';
import { KOREAN_PROVIDER_LABEL, isSyntheticAuthEmail } from '../lib/auth';
import {
  bulkUpdateUsersMembershipAdmin,
  fetchAllOrdersAdmin,
  fetchAllUsersAdmin,
  fetchShopSettings,
  updatePricingDisplayAdmin,
  updateUserMembershipAdmin,
} from '../lib/firestoreStore';
import {
  calculateDiscountedPrice,
  clampDiscountRate,
  DEFAULT_PRICING_DISPLAY,
  getCommonMemberPolicy,
} from '../lib/pricing';
import { NumericInput } from '../components/NumericInput';
import type {
  MemberPricingType,
  MembershipStatus,
  OrderRecord,
  OrderStatus,
  PricingDisplaySettings,
  UserProfile,
} from '../types';

const PROVIDER_LABEL: Record<string, string> = {
  password: '아이디',
  google: 'Google',
  apple: 'Apple',
  emailLink: '이메일 링크',
  ...KOREAN_PROVIDER_LABEL,
};

const PAID_STATUSES: OrderStatus[] = ['PAID', 'PREPARING', 'SHIPPED', 'DELIVERED'];
const QUICK_RATES = [5, 10, 15, 20, 25, 30];

export function CustomersPage({ onOpenPricingSettings }: { onOpenPricingSettings?: () => void }) {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [pricingDisplay, setPricingDisplay] = useState<PricingDisplaySettings>(DEFAULT_PRICING_DISPLAY);
  const [commonTypeDraft, setCommonTypeDraft] = useState<MemberPricingType>('eagles');
  const [commonRateDraft, setCommonRateDraft] = useState<number>(10);
  const [savingCommon, setSavingCommon] = useState(false);

  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [notice, setNotice] = useState('');
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'all' | MembershipStatus>('all');
  const [savingUid, setSavingUid] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const [memoDrafts, setMemoDrafts] = useState<Record<string, string>>({});

  const load = () => {
    setLoading(true);
    setErr('');
    Promise.all([
      fetchAllUsersAdmin(),
      fetchAllOrdersAdmin().catch(() => [] as OrderRecord[]),
      fetchShopSettings().catch(() => null),
    ])
      .then(([userList, orderList, settings]) => {
        setUsers(userList);
        setOrders(orderList);
        const pd = settings?.pricingDisplay ?? DEFAULT_PRICING_DISPLAY;
        setPricingDisplay(pd);
        const common = getCommonMemberPolicy(pd);
        setCommonTypeDraft(common.type);
        setCommonRateDraft(common.discountRate);

        const nextMemos: Record<string, string> = {};
        userList.forEach((u) => {
          nextMemos[u.uid] = u.membershipNote ?? '';
        });
        setMemoDrafts(nextMemos);
        setSelectedUids((prev) => prev.filter((id) => userList.some((u) => u.uid === id)));
      })
      .catch((e) => setErr(e?.message || '고객 목록을 불러오지 못했습니다.'))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const commonPolicy = useMemo(() => getCommonMemberPolicy(pricingDisplay), [pricingDisplay]);
  const commonDirty =
    commonTypeDraft !== commonPolicy.type ||
    (commonTypeDraft === 'discount_rate' && clampDiscountRate(commonRateDraft) !== commonPolicy.discountRate);

  const orderStatsByUid = useMemo(() => {
    const map: Record<string, { count: number; total: number }> = {};
    for (const o of orders) {
      if (!o.userId || !PAID_STATUSES.includes(o.status)) continue;
      if (!map[o.userId]) map[o.userId] = { count: 0, total: 0 };
      map[o.userId].count += 1;
      map[o.userId].total += o.totalAmount || 0;
    }
    return map;
  }, [orders]);

  const counts = useMemo(() => {
    const memberCount = users.filter((u) => u.membershipStatus === 'member').length;
    return {
      total: users.length,
      member: memberCount,
      guest: users.length - memberCount,
    };
  }, [users]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return users.filter((u) => {
      const status: MembershipStatus = u.membershipStatus === 'member' ? 'member' : 'guest';
      if (filter === 'member' && status !== 'member') return false;
      if (filter === 'guest' && status !== 'guest') return false;
      if (!s) return true;
      const cleanEmail = isSyntheticAuthEmail(u.email) ? '' : (u.email || '').toLowerCase();
      return (
        u.displayName.toLowerCase().includes(s) ||
        (u.memberId ?? '').toLowerCase().includes(s) ||
        cleanEmail.includes(s) ||
        (u.phone ?? '').toLowerCase().includes(s) ||
        (u.membershipNote ?? '').toLowerCase().includes(s)
      );
    });
  }, [users, q, filter]);

  const allFilteredSelected =
    filtered.length > 0 && filtered.every((u) => selectedUids.includes(u.uid));

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      const filteredSet = new Set(filtered.map((u) => u.uid));
      setSelectedUids((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      setSelectedUids((prev) => Array.from(new Set([...prev, ...filtered.map((u) => u.uid)])));
    }
  };

  const toggleSelectOne = (uid: string) => {
    setSelectedUids((prev) => (prev.includes(uid) ? prev.filter((x) => x !== uid) : [...prev, uid]));
  };

  const handleSaveCommonPricing = async () => {
    setSavingCommon(true);
    setErr('');
    setNotice('');
    try {
      const rate = clampDiscountRate(commonRateDraft);
      const saved = await updatePricingDisplayAdmin({
        memberPricingType: commonTypeDraft,
        memberDiscountRate: rate,
      });
      setPricingDisplay(saved);
      setNotice(
        commonTypeDraft === 'eagles'
          ? '공통회원가가 [이글스 가격]으로 저장되었습니다. (제품별 노출회원가가 별도 지정되지 않은 모든 상품에 적용)'
          : `공통회원가가 [일반가 ${rate}% 할인]으로 저장되었습니다. (제품별 노출회원가가 별도 지정되지 않은 모든 상품에 적용)`,
      );
    } catch (e: any) {
      setErr(e?.message || '공통회원가 설정 저장에 실패했습니다.');
    } finally {
      setSavingCommon(false);
    }
  };

  const persistUserUpdate = async (
    u: UserProfile,
    nextStatus: MembershipStatus,
    successMessage: string,
  ) => {
    setSavingUid(u.uid);
    setErr('');
    setNotice('');
    try {
      const note = memoDrafts[u.uid] ?? u.membershipNote ?? '';
      const updated = await updateUserMembershipAdmin(u.uid, {
        membershipStatus: nextStatus,
        membershipNote: note,
      });
      setUsers((prev) =>
        prev.map((item) =>
          item.uid === u.uid
            ? {
                ...item,
                membershipStatus: updated.membershipStatus,
                membershipNote: updated.membershipNote,
                membershipUpdatedAt: updated.membershipUpdatedAt,
              }
            : item,
        ),
      );
      setNotice(successMessage);
    } catch (e: any) {
      setErr(e?.message || '고객 설정 저장에 실패했습니다.');
    } finally {
      setSavingUid(null);
    }
  };

  const handleSetMembership = async (u: UserProfile, nextStatus: MembershipStatus) => {
    const currentStatus: MembershipStatus = u.membershipStatus === 'member' ? 'member' : 'guest';
    if (currentStatus === nextStatus) return;
    await persistUserUpdate(
      u,
      nextStatus,
      `"${u.displayName}" 고객을 [${nextStatus === 'member' ? '회원' : '비회원'}] 자격으로 변경했습니다.`,
    );
  };

  const handleSaveMemo = async (u: UserProfile) => {
    const status: MembershipStatus = u.membershipStatus === 'member' ? 'member' : 'guest';
    await persistUserUpdate(u, status, `"${u.displayName}" 고객의 메모가 저장되었습니다.`);
  };

  const handleBulkAction = async (action: 'member' | 'guest') => {
    if (selectedUids.length === 0) return;
    setBulkBusy(true);
    setErr('');
    setNotice('');
    try {
      const count = await bulkUpdateUsersMembershipAdmin(selectedUids, { membershipStatus: action });
      setUsers((prev) =>
        prev.map((u) => (selectedUids.includes(u.uid) ? { ...u, membershipStatus: action } : u)),
      );
      setNotice(
        action === 'member'
          ? `선택한 ${count}명 고객을 일괄 [회원] 자격으로 변경했습니다.`
          : `선택한 ${count}명 고객을 일괄 [비회원] 자격으로 변경했습니다.`,
      );
      setSelectedUids([]);
    } catch (e: any) {
      setErr(e?.message || '일괄 변경 처리 중 오류가 발생했습니다.');
    } finally {
      setBulkBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">고객관리</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            고객별 <b>회원 / 비회원</b> 자격을 부여하고 전체 회원 공통 할인 기준을 관리합니다.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {onOpenPricingSettings && (
            <button
              type="button"
              onClick={onOpenPricingSettings}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl border border-brand/30 bg-brand-soft/60 text-brand-dark text-xs font-bold hover:bg-brand-soft"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              화면 가격 표시 설정
            </button>
          )}
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-600 hover:bg-gray-50 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            새로고침
          </button>
        </div>
      </div>

      {/* 공통회원가 일괄 적용 설정 카드 */}
      <div className="bg-white border border-brand/30 rounded-2xl p-5 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-dark">
              <Percent className="w-3.5 h-3.5 text-brand" />
              공통회원가 일괄 설정 (회원 전체 기본 적용)
            </div>
            <p className="text-xs text-gray-500 leading-relaxed">
              <b>회원</b> 자격 고객에게 적용되는 기본 회원가 기준입니다. 개별 제품마다 다른 할인율(%)이나 할인가격을 지정하려면 <b>제품관리 → 노출회원가</b>에서 설정할 수 있습니다.
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-brand-soft text-brand-dark text-xs font-bold border border-brand/25 shrink-0">
            현재 공통회원가: {commonPolicy.summaryLabel}
          </span>
        </div>

        <div className="grid md:grid-cols-2 gap-3">
          {/* Option A: 자유 할인율 (%) */}
          <div
            onClick={() => setCommonTypeDraft('discount_rate')}
            className={`rounded-xl border p-4 cursor-pointer transition-all space-y-3 ${
              commonTypeDraft === 'discount_rate'
                ? 'border-brand bg-brand-soft/30 ring-1 ring-brand/20'
                : 'border-gray-200 bg-gray-50/50 hover:border-gray-300'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <input
                  type="radio"
                  name="commonPricingType"
                  checked={commonTypeDraft === 'discount_rate'}
                  onChange={() => setCommonTypeDraft('discount_rate')}
                  className="accent-brand"
                />
                <span className="text-sm font-bold text-gray-900">일반가 대비 할인율 (%) 직접 입력</span>
              </div>
              {commonTypeDraft === 'discount_rate' && (
                <span className="text-[11px] font-bold text-brand-dark">선택됨</span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2" onClick={(e) => e.stopPropagation()}>
              <div className="inline-flex items-center gap-1.5 bg-white border border-gray-300 rounded-lg px-2.5 h-9 focus-within:border-brand">
                <NumericInput
                  value={commonRateDraft}
                  min={0}
                  max={99}
                  onChange={(v) => {
                    setCommonTypeDraft('discount_rate');
                    setCommonRateDraft(v);
                  }}
                  placeholder="0"
                  aria-label="공통회원가 할인율"
                  className="w-14 text-right text-sm font-extrabold text-gray-900 outline-none tabular-nums"
                />
                <span className="text-xs font-bold text-gray-500">% 할인</span>
              </div>
              <div className="flex flex-wrap gap-1">
                {QUICK_RATES.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      setCommonTypeDraft('discount_rate');
                      setCommonRateDraft(r);
                    }}
                    className={`h-8 px-2.5 rounded-lg text-xs font-bold border transition-colors ${
                      commonTypeDraft === 'discount_rate' && commonRateDraft === r
                        ? 'bg-brand text-white border-brand'
                        : 'bg-white text-gray-600 border-gray-200 hover:border-brand/50'
                    }`}
                  >
                    {r}%
                  </button>
                ))}
              </div>
            </div>
            <div className="text-[11px] text-gray-500 tabular-nums">
              예시: 일반가 100,000원 → <b className="text-brand-dark">{won(calculateDiscountedPrice(100000, commonRateDraft))}</b>
            </div>
          </div>

          {/* Option B: 이글스 가격 */}
          <div
            onClick={() => setCommonTypeDraft('eagles')}
            className={`rounded-xl border p-4 cursor-pointer transition-all flex flex-col justify-between space-y-2 ${
              commonTypeDraft === 'eagles'
                ? 'border-brand bg-brand-soft/30 ring-1 ring-brand/20'
                : 'border-gray-200 bg-gray-50/50 hover:border-gray-300'
            }`}
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="commonPricingType"
                    checked={commonTypeDraft === 'eagles'}
                    onChange={() => setCommonTypeDraft('eagles')}
                    className="accent-brand"
                  />
                  <span className="text-sm font-bold text-gray-900 inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-brand" />
                    이글스 가격 (제품별 특별 지정가)
                  </span>
                </div>
                {commonTypeDraft === 'eagles' && (
                  <span className="text-[11px] font-bold text-brand-dark">선택됨</span>
                )}
              </div>
              <p className="text-xs text-gray-500 leading-relaxed pl-5">
                제품관리의 <b>이글스 가격</b> 칸에 입력된 제품별 특별 가격을 공통회원가로 일괄 적용합니다. (이글스 가격 미설정 제품은 일반가 적용)
              </p>
            </div>
            <div className="text-[11px] text-gray-500 pl-5">
              제품관리 → 각 제품의 <b className="text-gray-800">이글스 가격</b> 기준
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-1.5 text-[11px] text-gray-500">
            <ShieldCheck className="w-3.5 h-3.5 text-brand shrink-0" />
            <span>정기구독(오토십) 유무와는 별개로 회원 자격 고객에게 즉시 적용됩니다.</span>
          </div>
          <button
            type="button"
            disabled={savingCommon || !commonDirty}
            onClick={handleSaveCommonPricing}
            className="h-9 px-4 rounded-xl bg-brand text-white text-xs font-bold hover:bg-brand-dark disabled:opacity-40 inline-flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" />
            {savingCommon ? '저장 중…' : '공통회원가 저장'}
          </button>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => setFilter('all')}
          className={`text-left rounded-2xl border p-4 transition-colors ${
            filter === 'all' ? 'border-gray-900 bg-white ring-1 ring-gray-900/10' : 'border-gray-200 bg-white hover:border-gray-300'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold text-gray-500">
            <span>전체 가입 고객</span>
            <Users className="w-4 h-4 text-gray-400" />
          </div>
          <div className="text-2xl font-extrabold text-gray-900 mt-1.5 tabular-nums">{counts.total}명</div>
        </button>

        <button
          type="button"
          onClick={() => setFilter('member')}
          className={`text-left rounded-2xl border p-4 transition-colors ${
            filter === 'member' ? 'border-brand bg-brand-soft/30 ring-1 ring-brand/20' : 'border-gray-200 bg-white hover:border-brand/40'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold text-brand-dark">
            <span>회원 (회원가 적용)</span>
            <UserCheck className="w-4 h-4 text-brand" />
          </div>
          <div className="text-2xl font-extrabold text-brand-dark mt-1.5 tabular-nums">{counts.member}명</div>
        </button>

        <button
          type="button"
          onClick={() => setFilter('guest')}
          className={`text-left rounded-2xl border p-4 transition-colors ${
            filter === 'guest' ? 'border-gray-900 bg-gray-50 ring-1 ring-gray-900/10' : 'border-gray-200 bg-white hover:border-gray-300'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold text-gray-500">
            <span>비회원 (일반가)</span>
            <UserX className="w-4 h-4 text-gray-400" />
          </div>
          <div className="text-2xl font-extrabold text-gray-900 mt-1.5 tabular-nums">{counts.guest}명</div>
        </button>
      </div>

      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm rounded-xl px-4 py-3 font-medium">
          {notice}
        </div>
      )}
      {err && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">
          {err}
        </div>
      )}

      {/* Search, Filter & Bulk Actions Bar */}
      <div className="bg-white border border-gray-200 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap gap-3 items-center">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="고객명, 아이디, 이메일, 연락처, 관리자 메모 검색…"
              className="w-full h-10 pl-9 pr-3.5 rounded-lg border border-gray-300 text-sm outline-none focus:border-brand"
            />
          </div>
          <div className="flex flex-wrap gap-1.5 text-xs font-semibold">
            {([
              ['all', `전체 (${counts.total})`],
              ['member', `회원 (${counts.member})`],
              ['guest', `비회원 (${counts.guest})`],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`h-10 px-3.5 rounded-lg border transition-colors ${
                  filter === key
                    ? 'bg-gray-900 text-white border-gray-900'
                    : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* 일괄 자격 변경 바 */}
        {selectedUids.length > 0 && (
          <div className="pt-3 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-gray-800">
              선택된 고객 <b className="text-brand-dark">{selectedUids.length}명</b> 일괄 적용:
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => handleBulkAction('member')}
                className="h-8 px-3 rounded-lg bg-brand text-white font-bold hover:bg-brand-dark disabled:opacity-50"
              >
                일괄 회원 전환
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => handleBulkAction('guest')}
                className="h-8 px-3 rounded-lg bg-gray-900 text-white font-bold hover:bg-black disabled:opacity-50"
              >
                일괄 비회원 전환
              </button>
              <button
                type="button"
                onClick={() => setSelectedUids([])}
                className="h-8 px-2.5 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50"
              >
                선택 해제
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Customer List Table */}
      <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-gray-400">Firestore에서 고객 목록 불러오는 중…</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-gray-400">
            {users.length === 0 ? '아직 가입한 고객이 없습니다.' : '검색 조건에 맞는 고객이 없습니다.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs text-gray-500">
                <tr>
                  <th className="w-10 px-4 py-3 text-center">
                    <input
                      type="checkbox"
                      checked={allFilteredSelected}
                      onChange={toggleSelectAllFiltered}
                      aria-label="전체 선택"
                      className="accent-brand w-4 h-4"
                    />
                  </th>
                  <th className="text-left px-3 py-3 font-semibold">고객 정보 · 자격</th>
                  <th className="text-center px-3 py-3 font-semibold">회원 / 비회원</th>
                  <th className="text-left px-4 py-3 font-semibold">관리자 메모</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.map((u) => {
                  const status: MembershipStatus = u.membershipStatus === 'member' ? 'member' : 'guest';
                  const isMember = status === 'member';
                  const isBusy = savingUid === u.uid;
                  const cleanEmail = isSyntheticAuthEmail(u.email) ? '' : u.email;
                  const stats = orderStatsByUid[u.uid] ?? { count: 0, total: 0 };
                  const draftMemo = memoDrafts[u.uid] ?? '';
                  const memoChanged = draftMemo !== (u.membershipNote ?? '');

                  return (
                    <tr key={u.uid} className="hover:bg-gray-50/70 align-top">
                      <td className="px-4 py-4 text-center">
                        <input
                          type="checkbox"
                          checked={selectedUids.includes(u.uid)}
                          onChange={() => toggleSelectOne(u.uid)}
                          aria-label={`${u.displayName} 선택`}
                          className="accent-brand w-4 h-4 mt-1"
                        />
                      </td>

                      <td className="px-3 py-4 min-w-[240px]">
                        <div className="flex items-start gap-2.5">
                          {u.photoURL ? (
                            <img
                              src={u.photoURL}
                              alt=""
                              className="w-9 h-9 rounded-full object-cover border border-gray-200 shrink-0 mt-0.5"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-full bg-gray-100 text-gray-700 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                              {(u.displayName || 'U').slice(0, 1).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-gray-900">{u.displayName}</span>
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                                  isMember
                                    ? 'bg-brand-soft text-brand-dark border-brand/30'
                                    : 'bg-gray-100 text-gray-600 border-gray-200'
                                }`}
                              >
                                {isMember ? '회원' : '비회원'}
                              </span>
                            </div>
                            <div className="text-[11px] text-gray-500 tabular-nums">
                              {u.phone || '연락처 미등록'}
                              {cleanEmail ? ` · ${cleanEmail}` : ''}
                            </div>
                            <div className="text-[11px] text-gray-400 tabular-nums flex flex-wrap items-center gap-1.5">
                              {u.authProvider && (
                                <span className="px-1.5 py-0.2 rounded bg-gray-100 text-gray-600 text-[10px] font-semibold">
                                  {PROVIDER_LABEL[u.authProvider] || u.authProvider}
                                </span>
                              )}
                              <span>{u.createdAt ? new Date(u.createdAt).toLocaleDateString('ko-KR') : '-'}</span>
                              <span>·</span>
                              <span>
                                결제 {stats.count}건 ({won(stats.total)})
                              </span>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* 회원 / 비회원 자격 토글 */}
                      <td className="px-3 py-4">
                        <div className="flex flex-col items-center gap-1.5">
                          <div className="inline-flex rounded-xl border border-gray-200 bg-gray-100 p-0.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleSetMembership(u, 'member')}
                              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                                isMember
                                  ? 'bg-brand text-white shadow-xs'
                                  : 'text-gray-500 hover:text-gray-900'
                              }`}
                            >
                              {isMember && <Check className="w-3 h-3" />}
                              회원
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleSetMembership(u, 'guest')}
                              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                                !isMember
                                  ? 'bg-gray-900 text-white shadow-xs'
                                  : 'text-gray-500 hover:text-gray-900'
                              }`}
                            >
                              {!isMember && <Check className="w-3 h-3" />}
                              비회원
                            </button>
                          </div>
                          <span className="text-[11px] font-semibold text-gray-400 whitespace-nowrap">
                            {isMember ? '회원가 적용' : '일반가 적용'}
                          </span>
                        </div>
                      </td>

                      {/* 관리자 메모 */}
                      <td className="px-4 py-4 min-w-[220px]">
                        <div className="flex items-center gap-1.5">
                          <input
                            value={draftMemo}
                            onChange={(e) =>
                              setMemoDrafts((prev) => ({ ...prev, [u.uid]: e.target.value }))
                            }
                            placeholder="고객 메모 입력…"
                            className="flex-1 h-8 px-2.5 rounded-lg border border-gray-200 text-xs text-gray-800 bg-white outline-none focus:border-brand"
                          />
                          {memoChanged && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleSaveMemo(u)}
                              className="h-8 px-2.5 rounded-lg bg-gray-900 text-white text-[11px] font-bold hover:bg-black disabled:opacity-50 shrink-0"
                            >
                              저장
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
