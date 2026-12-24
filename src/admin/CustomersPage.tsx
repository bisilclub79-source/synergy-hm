import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  Check,
  Crown,
  Percent,
  RefreshCw,
  RotateCcw,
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
  ALL_MEMBERSHIP_STAGES,
  clampDiscountAmount,
  clampDiscountRate,
  DEFAULT_PRICING_DISPLAY,
  DEFAULT_TIER_RULES,
  formatTierRuleBenefit,
  getTierRules,
  MEMBER_TIERS,
  MEMBERSHIP_STAGE_LABEL,
  MEMBERSHIP_STAGE_SHORT_LABEL,
  normalizeMembershipTier,
  previewTierSamplePrice,
  resolveEffectiveMemberRule,
} from '../lib/pricing';
import { NumericInput } from '../components/NumericInput';
import { StickyScrollTable } from './StickyScrollTable';
import type {
  ActiveMembershipTier,
  MemberTier,
  OrderRecord,
  OrderStatus,
  PricingDisplaySettings,
  TierPricingRule,
  TierRuleMode,
  TierRulesMap,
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
const QUICK_AMOUNTS = [3000, 5000, 10000, 20000, 30000];

const TIER_BADGE_STYLE: Record<ActiveMembershipTier, string> = {
  guest: 'bg-gray-100 text-gray-600 border-gray-200',
  basic: 'bg-brand-soft text-brand-dark border-brand/30',
  welcome: 'bg-sky-50 text-sky-700 border-sky-200',
  premium: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  vip: 'bg-amber-50 text-amber-800 border-amber-300',
};

const TIER_ACTIVE_BTN_STYLE: Record<ActiveMembershipTier, string> = {
  guest: 'bg-gray-900 text-white shadow-xs',
  basic: 'bg-brand text-white shadow-xs',
  welcome: 'bg-sky-600 text-white shadow-xs',
  premium: 'bg-indigo-600 text-white shadow-xs',
  vip: 'bg-amber-600 text-white shadow-xs',
};

const TIER_CARD_ACCENT: Record<
  MemberTier,
  { border: string; badge: string; desc: string }
> = {
  basic: {
    border: 'border-brand/35 bg-brand-soft/20',
    badge: 'bg-brand-soft text-brand-dark border-brand/30',
    desc: '회원가입 즉시 자동 부여 (초기 5%)',
  },
  welcome: {
    border: 'border-sky-200 bg-sky-50/40',
    badge: 'bg-sky-100/80 text-sky-800 border-sky-200',
    desc: '2단계 웰컴 멤버십 (초기 10%)',
  },
  premium: {
    border: 'border-indigo-200 bg-indigo-50/40',
    badge: 'bg-indigo-100/80 text-indigo-800 border-indigo-200',
    desc: '3단계 프리미엄 멤버십 (초기 20%)',
  },
  vip: {
    border: 'border-amber-300 bg-amber-50/45',
    badge: 'bg-amber-100 text-amber-900 border-amber-300',
    desc: '최상위 VIP 멤버십 (초기 30%)',
  },
};

function areTierRulesEqual(a: TierRulesMap, b: TierRulesMap): boolean {
  return MEMBER_TIERS.every(
    (t) =>
      a[t].mode === b[t].mode &&
      clampDiscountRate(a[t].discountRate) === clampDiscountRate(b[t].discountRate) &&
      clampDiscountAmount(a[t].discountAmount) === clampDiscountAmount(b[t].discountAmount),
  );
}

export function CustomersPage({ onOpenPricingSettings }: { onOpenPricingSettings?: () => void }) {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [pricingDisplay, setPricingDisplay] = useState<PricingDisplaySettings>(DEFAULT_PRICING_DISPLAY);
  const [tierRulesDraft, setTierRulesDraft] = useState<TierRulesMap>(() => getTierRules(DEFAULT_PRICING_DISPLAY));
  const [savingCommon, setSavingCommon] = useState(false);

  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [notice, setNotice] = useState('');
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'all' | ActiveMembershipTier>('all');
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
        setTierRulesDraft(getTierRules(pd));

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

  const savedTierRules = useMemo(() => getTierRules(pricingDisplay), [pricingDisplay]);
  const commonDirty = useMemo(
    () => !areTierRulesEqual(tierRulesDraft, savedTierRules),
    [tierRulesDraft, savedTierRules],
  );

  const patchTierRule = (tier: MemberTier, patch: Partial<TierPricingRule>) => {
    setTierRulesDraft((prev) => ({
      ...prev,
      [tier]: { ...prev[tier], ...patch },
    }));
  };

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
    const c: Record<'total' | ActiveMembershipTier, number> = {
      total: users.length,
      guest: 0,
      basic: 0,
      welcome: 0,
      premium: 0,
      vip: 0,
    };
    for (const u of users) {
      const stage = normalizeMembershipTier(u.membershipStatus);
      c[stage] += 1;
    }
    return c;
  }, [users]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return users.filter((u) => {
      const stage = normalizeMembershipTier(u.membershipStatus);
      if (filter !== 'all' && stage !== filter) return false;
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

  const handleResetDefaultTierRules = () => {
    setTierRulesDraft({
      basic: { ...DEFAULT_TIER_RULES.basic },
      welcome: { ...DEFAULT_TIER_RULES.welcome },
      premium: { ...DEFAULT_TIER_RULES.premium },
      vip: { ...DEFAULT_TIER_RULES.vip },
    });
  };

  const handleSaveTierPricing = async () => {
    setSavingCommon(true);
    setErr('');
    setNotice('');
    try {
      const saved = await updatePricingDisplayAdmin({
        tierRules: tierRulesDraft,
        memberPricingType: tierRulesDraft.basic.mode === 'eagles' ? 'eagles' : 'discount_rate',
        memberDiscountRate: clampDiscountRate(tierRulesDraft.basic.discountRate),
      });
      setPricingDisplay(saved);
      setTierRulesDraft(getTierRules(saved));
      const summary = MEMBER_TIERS.map(
        (t) => `${MEMBERSHIP_STAGE_LABEL[t]} ${formatTierRuleBenefit(tierRulesDraft[t])}`,
      ).join(' · ');
      setNotice(`단계별 회원 할인 설정이 저장되었습니다. (${summary})`);
    } catch (e: any) {
      setErr(e?.message || '단계별 할인 설정 저장에 실패했습니다.');
    } finally {
      setSavingCommon(false);
    }
  };

  const persistUserUpdate = async (
    u: UserProfile,
    nextStage: ActiveMembershipTier,
    successMessage: string,
  ) => {
    setSavingUid(u.uid);
    setErr('');
    setNotice('');
    try {
      const note = memoDrafts[u.uid] ?? u.membershipNote ?? '';
      const updated = await updateUserMembershipAdmin(u.uid, {
        membershipStatus: nextStage,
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

  const handleSetMembership = async (u: UserProfile, nextStage: ActiveMembershipTier) => {
    const currentStage = normalizeMembershipTier(u.membershipStatus);
    if (currentStage === nextStage) return;
    await persistUserUpdate(
      u,
      nextStage,
      `"${u.displayName}" 고객을 [${MEMBERSHIP_STAGE_LABEL[nextStage]}] 단계로 변경했습니다.`,
    );
  };

  const handleSaveMemo = async (u: UserProfile) => {
    const stage = normalizeMembershipTier(u.membershipStatus);
    await persistUserUpdate(u, stage, `"${u.displayName}" 고객의 메모가 저장되었습니다.`);
  };

  const handleBulkAction = async (targetStage: ActiveMembershipTier) => {
    if (selectedUids.length === 0) return;
    setBulkBusy(true);
    setErr('');
    setNotice('');
    try {
      const count = await bulkUpdateUsersMembershipAdmin(selectedUids, {
        membershipStatus: targetStage,
      });
      setUsers((prev) =>
        prev.map((u) => (selectedUids.includes(u.uid) ? { ...u, membershipStatus: targetStage } : u)),
      );
      setNotice(
        `선택한 ${count}명 고객을 일괄 [${MEMBERSHIP_STAGE_LABEL[targetStage]}] 단계로 변경했습니다.`,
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
      {/* 1. Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">고객관리 · 단계별 회원 할인</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            <b>비회원 → 회원(베이직) → 회원(웰컴) → 회원(프리미엄) → 회원(VIP)</b> 5단계 자격과 단계별 할인율(%)·할인가격(원)을 관리합니다.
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

      {/* 2. 단계별 회원 할인율 · 할인가격 설정 카드 (Focus Mode Selector 2) */}
      <div className="bg-white border border-brand/30 rounded-2xl p-5 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-dark">
              <Percent className="w-3.5 h-3.5 text-brand" />
              단계별 회원 할인율(%) · 할인가격(원) 일괄 설정
            </div>
            <p className="text-xs text-gray-500 leading-relaxed">
              회원가입 시 즉시 <b>회원(베이직)</b>이 자동 부여됩니다. 각 단계별로 <b>할인율(%)</b> 또는 <b>할인가격(원 차감)</b>을 지정할 수 있으며, 특정 제품만 다르게 지정하려면 <b>제품관리 → 편집 → 단계별 노출회원가</b>에서 개별 설정할 수 있습니다.
            </p>
            {/* 5-Stage Progression Strip */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] font-bold">
              <span className="px-2.5 py-1 rounded-lg border bg-gray-100 text-gray-700 border-gray-200">
                비회원 (일반가 0%)
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-gray-400 shrink-0" />
              {MEMBER_TIERS.map((tier, idx) => (
                <div key={tier} className="inline-flex items-center gap-1.5">
                  <span className={`px-2.5 py-1 rounded-lg border ${TIER_BADGE_STYLE[tier]}`}>
                    {MEMBERSHIP_STAGE_LABEL[tier]} · {formatTierRuleBenefit(tierRulesDraft[tier])}
                    {tier === 'basic' ? ' (가입 즉시)' : ''}
                  </span>
                  {idx < MEMBER_TIERS.length - 1 && (
                    <ArrowRight className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                  )}
                </div>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={handleResetDefaultTierRules}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-gray-200 bg-gray-50 text-[11px] font-bold text-gray-600 hover:bg-gray-100 shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            초기값 복원 (5%·10%·20%·30%)
          </button>
        </div>

        {/* 4-Tier Configuration Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
          {MEMBER_TIERS.map((tier) => {
            const rule = tierRulesDraft[tier];
            const accent = TIER_CARD_ACCENT[tier];
            const samplePrice = previewTierSamplePrice(100000, rule);

            return (
              <div
                key={tier}
                className={`rounded-xl border p-4 flex flex-col justify-between space-y-3 transition-all ${accent.border}`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className={`px-2 py-0.5 rounded-md text-xs font-extrabold border ${accent.badge}`}>
                          {MEMBERSHIP_STAGE_LABEL[tier]}
                        </span>
                        {tier === 'vip' && <Crown className="w-3.5 h-3.5 text-amber-600" />}
                      </div>
                      <p className="text-[11px] text-gray-500 mt-1">{accent.desc}</p>
                    </div>
                  </div>

                  {/* Mode Switcher: 할인율(%) | 할인가격(원) | 이글스 */}
                  <div className="grid grid-cols-3 rounded-lg border border-gray-200 bg-white p-0.5 text-[11px] font-bold">
                    {(
                      [
                        ['rate', '할인율(%)'],
                        ['price', '할인가격(원)'],
                        ['eagles', '이글스가'],
                      ] as [TierRuleMode, string][]
                    ).map(([m, label]) => {
                      const active = rule.mode === m;
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => patchTierRule(tier, { mode: m })}
                          className={`h-7 rounded-md transition-colors ${
                            active
                              ? 'bg-gray-900 text-white shadow-2xs'
                              : 'text-gray-500 hover:text-gray-900'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Mode Input Controls */}
                  {rule.mode === 'rate' && (
                    <div className="space-y-2">
                      <div className="flex items-center gap-1.5 bg-white border border-gray-300 rounded-lg px-2.5 h-9 focus-within:border-brand">
                        <NumericInput
                          value={rule.discountRate}
                          min={0}
                          max={99}
                          onChange={(val) => patchTierRule(tier, { mode: 'rate', discountRate: val })}
                          placeholder="0"
                          aria-label={`${MEMBERSHIP_STAGE_LABEL[tier]} 할인율`}
                          className="flex-1 text-right text-sm font-extrabold text-gray-900 outline-none tabular-nums bg-transparent"
                        />
                        <span className="text-xs font-bold text-gray-500 shrink-0">% 할인</span>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {QUICK_RATES.map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => patchTierRule(tier, { mode: 'rate', discountRate: r })}
                            className={`h-6 px-2 rounded-md text-[11px] font-bold border transition-colors ${
                              rule.discountRate === r
                                ? 'bg-brand text-white border-brand'
                                : 'bg-white text-gray-600 border-gray-200 hover:border-brand/50'
                            }`}
                          >
                            {r}%
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {rule.mode === 'price' && (
                    <div className="space-y-2">
                      <div className="flex items-center gap-1.5 bg-white border border-gray-300 rounded-lg px-2.5 h-9 focus-within:border-brand">
                        <NumericInput
                          value={rule.discountAmount}
                          min={0}
                          max={100000000}
                          onChange={(val) => patchTierRule(tier, { mode: 'price', discountAmount: val })}
                          placeholder="0"
                          aria-label={`${MEMBERSHIP_STAGE_LABEL[tier]} 할인 금액`}
                          className="flex-1 text-right text-sm font-extrabold text-gray-900 outline-none tabular-nums bg-transparent"
                        />
                        <span className="text-xs font-bold text-gray-500 shrink-0">원 할인</span>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {QUICK_AMOUNTS.map((amt) => (
                          <button
                            key={amt}
                            type="button"
                            onClick={() => patchTierRule(tier, { mode: 'price', discountAmount: amt })}
                            className={`h-6 px-1.5 rounded-md text-[10.5px] font-bold border transition-colors tabular-nums ${
                              rule.discountAmount === amt
                                ? 'bg-brand text-white border-brand'
                                : 'bg-white text-gray-600 border-gray-200 hover:border-brand/50'
                            }`}
                          >
                            -{(amt / 1000).toLocaleString()}천
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {rule.mode === 'eagles' && (
                    <div className="rounded-lg bg-white/90 border border-gray-200 p-2.5 text-[11px] text-gray-600 leading-relaxed">
                      <span className="inline-flex items-center gap-1 font-bold text-gray-900">
                        <Sparkles className="w-3 h-3 text-brand" />
                        이글스 가격 적용
                      </span>
                      <p className="mt-0.5 text-gray-500">
                        제품관리의 제품별 <b>이글스 가격</b>을 이 단계 회원가로 적용합니다.
                      </p>
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-black/5 flex items-center justify-between text-[11px] tabular-nums">
                  <span className="text-gray-500">예: 일반가 100,000원</span>
                  <b className="text-gray-900 font-extrabold">→ {won(samplePrice)}</b>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-1.5 text-[11px] text-gray-500">
            <ShieldCheck className="w-3.5 h-3.5 text-brand shrink-0" />
            <span>
              신규 회원가입 고객은 가입 즉시 <b>회원(베이직)</b>으로 시작하며, 아래 목록에서 고객별로 언제든 단계를 변경할 수 있습니다.
            </span>
          </div>
          <button
            type="button"
            disabled={savingCommon || !commonDirty}
            onClick={handleSaveTierPricing}
            className="h-9 px-4 rounded-xl bg-brand text-white text-xs font-bold hover:bg-brand-dark disabled:opacity-40 inline-flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" />
            {savingCommon ? '저장 중…' : '단계별 할인 설정 저장'}
          </button>
        </div>
      </div>

      {/* 3. Summary KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <button
          type="button"
          onClick={() => setFilter('all')}
          className={`text-left rounded-2xl border p-3.5 transition-colors ${
            filter === 'all'
              ? 'border-gray-900 bg-white ring-1 ring-gray-900/10'
              : 'border-gray-200 bg-white hover:border-gray-300'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-gray-500">
            <span>전체 계정</span>
            <Users className="w-3.5 h-3.5 text-gray-400" />
          </div>
          <div className="text-xl font-extrabold text-gray-900 mt-1 tabular-nums">{counts.total}명</div>
        </button>

        <button
          type="button"
          onClick={() => setFilter('guest')}
          className={`text-left rounded-2xl border p-3.5 transition-colors ${
            filter === 'guest'
              ? 'border-gray-900 bg-gray-50 ring-1 ring-gray-900/10'
              : 'border-gray-200 bg-white hover:border-gray-300'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-gray-500">
            <span>비회원 (일반가)</span>
            <UserX className="w-3.5 h-3.5 text-gray-400" />
          </div>
          <div className="text-xl font-extrabold text-gray-900 mt-1 tabular-nums">{counts.guest}명</div>
        </button>

        {MEMBER_TIERS.map((tier) => (
          <button
            key={tier}
            type="button"
            onClick={() => setFilter(tier)}
            className={`text-left rounded-2xl border p-3.5 transition-colors ${
              filter === tier
                ? 'border-brand bg-brand-soft/30 ring-1 ring-brand/20'
                : 'border-gray-200 bg-white hover:border-brand/40'
            }`}
          >
            <div className="flex items-center justify-between text-[11px] font-bold text-gray-700">
              <span>{MEMBERSHIP_STAGE_LABEL[tier]}</span>
              {tier === 'vip' ? (
                <Crown className="w-3.5 h-3.5 text-amber-500" />
              ) : tier === 'premium' ? (
                <Award className="w-3.5 h-3.5 text-indigo-500" />
              ) : (
                <UserCheck className="w-3.5 h-3.5 text-brand" />
              )}
            </div>
            <div className="text-xl font-extrabold text-gray-900 mt-1 tabular-nums">{counts[tier]}명</div>
            <div className="text-[10.5px] text-gray-500 mt-0.5 truncate">
              {formatTierRuleBenefit(savedTierRules[tier])}
            </div>
          </button>
        ))}
      </div>

      {/* 4. Search, Filter & Bulk Actions Bar (+ Feedback Banner inside so table stays div:nth-of-type(5)) */}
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
            {(
              [
                ['all', `전체 (${counts.total})`],
                ['guest', `비회원 (${counts.guest})`],
                ['basic', `베이직 (${counts.basic})`],
                ['welcome', `웰컴 (${counts.welcome})`],
                ['premium', `프리미엄 (${counts.premium})`],
                ['vip', `VIP (${counts.vip})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`h-10 px-3 rounded-lg border transition-colors ${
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

        {/* 일괄 단계 변경 바 */}
        {selectedUids.length > 0 && (
          <div className="pt-3 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-gray-800">
              선택된 고객 <b className="text-brand-dark">{selectedUids.length}명</b> 단계 일괄 변경:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {ALL_MEMBERSHIP_STAGES.map((stage) => (
                <button
                  key={stage}
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => handleBulkAction(stage)}
                  className={`h-8 px-3 rounded-lg text-xs font-bold transition-colors disabled:opacity-50 ${TIER_ACTIVE_BTN_STYLE[stage]}`}
                >
                  {MEMBERSHIP_STAGE_LABEL[stage]}
                </button>
              ))}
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

      {/* 5. Customer List Table (Focus Mode Selector 1 targets tbody > tr > td:nth-of-type(3)) */}
      <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-gray-400">Firestore에서 고객 목록 불러오는 중…</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-gray-400">
            {users.length === 0 ? '아직 가입한 고객이 없습니다.' : '검색 조건에 맞는 고객이 없습니다.'}
          </div>
        ) : (
          <StickyScrollTable
            maxHeightClass="max-h-[calc(100vh-300px)] min-h-[320px]"
            footerHint={<span>총 {filtered.length}명 고객 표시</span>}
            footerActions={
              <>
                {selectedUids.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold text-gray-700 mr-0.5">
                      선택 {selectedUids.length}명:
                    </span>
                    {ALL_MEMBERSHIP_STAGES.map((stage) => (
                      <button
                        key={stage}
                        type="button"
                        disabled={bulkBusy}
                        onClick={() => handleBulkAction(stage)}
                        className={`h-7 px-2.5 rounded-lg text-[11px] font-bold transition-colors disabled:opacity-50 cursor-pointer ${TIER_ACTIVE_BTN_STYLE[stage]}`}
                      >
                        {MEMBERSHIP_STAGE_SHORT_LABEL[stage]}
                      </button>
                    ))}
                  </div>
                )}
                {commonDirty && (
                  <button
                    type="button"
                    disabled={savingCommon}
                    onClick={handleSaveTierPricing}
                    className="h-8 px-3.5 rounded-lg bg-brand text-white text-xs font-bold hover:bg-brand-dark disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {savingCommon ? '저장 중…' : '단계별 할인 설정 저장'}
                  </button>
                )}
              </>
            }
          >
            <table className="min-w-[920px] w-full text-sm">
              <thead className="sticky top-0 z-10 bg-gray-50 text-xs text-gray-500 shadow-[0_1px_0_0_rgba(229,231,235,1)]">
                <tr>
                  <th className="w-10 px-4 py-3 text-center bg-gray-50">
                    <input
                      type="checkbox"
                      checked={allFilteredSelected}
                      onChange={toggleSelectAllFiltered}
                      aria-label="전체 선택"
                      className="accent-brand w-4 h-4"
                    />
                  </th>
                  <th className="text-left px-3 py-3 font-semibold bg-gray-50">고객 정보 · 현재 등급</th>
                  <th className="text-center px-3 py-3 font-semibold bg-gray-50">
                    회원 단계 지정 (비회원 → 베이직 → 웰컴 → 프리미엄 → VIP)
                  </th>
                  <th className="text-left px-4 py-3 font-semibold bg-gray-50">관리자 메모</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.map((u) => {
                  const stage = normalizeMembershipTier(u.membershipStatus);
                  const effectiveRule = resolveEffectiveMemberRule(stage, pricingDisplay);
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

                      <td className="px-3 py-4 min-w-[230px]">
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
                              {u.memberId && (
                                <span className="text-[11px] font-mono text-gray-400">@{u.memberId}</span>
                              )}
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${TIER_BADGE_STYLE[stage]}`}
                              >
                                {MEMBERSHIP_STAGE_LABEL[stage]}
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

                      {/* 5단계 자격 선택 셀 (Focus Mode CSS selector 1) */}
                      <td className="px-3 py-4">
                        <div className="flex flex-col items-center gap-1.5">
                          <div className="inline-flex flex-wrap justify-center rounded-xl border border-gray-200 bg-gray-100 p-0.5 gap-0.5">
                            {ALL_MEMBERSHIP_STAGES.map((optionStage) => {
                              const active = stage === optionStage;
                              return (
                                <button
                                  key={optionStage}
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleSetMembership(u, optionStage)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                                    active
                                      ? TIER_ACTIVE_BTN_STYLE[optionStage]
                                      : 'text-gray-600 hover:text-gray-900 hover:bg-white/70'
                                  }`}
                                >
                                  {active && <Check className="w-3 h-3" />}
                                  {MEMBERSHIP_STAGE_SHORT_LABEL[optionStage]}
                                </button>
                              );
                            })}
                          </div>
                          <span className="text-[11px] font-semibold text-gray-500 whitespace-nowrap tabular-nums">
                            {effectiveRule.appliedLabel}
                          </span>
                        </div>
                      </td>

                      {/* 관리자 메모 */}
                      <td className="px-4 py-4 min-w-[210px]">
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
          </StickyScrollTable>
        )}
      </div>
    </div>
  );
}
