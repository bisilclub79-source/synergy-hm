import { useEffect, useMemo, useState } from 'react';
import { Check, RefreshCw, Save, Search, ShieldCheck, SlidersHorizontal, UserCheck, Users, UserX } from 'lucide-react';
import { won } from './api';
import { KOREAN_PROVIDER_LABEL, isSyntheticAuthEmail } from '../lib/auth';
import {
  fetchAllOrdersAdmin,
  fetchAllUsersAdmin,
  updateUserMembershipAdmin,
} from '../lib/firestoreStore';
import type { MembershipStatus, OrderRecord, OrderStatus, UserProfile } from '../types';

const PROVIDER_LABEL: Record<string, string> = {
  password: '아이디',
  google: 'Google',
  apple: 'Apple',
  emailLink: '이메일 링크',
  ...KOREAN_PROVIDER_LABEL,
};

const PAID_STATUSES: OrderStatus[] = ['PAID', 'PREPARING', 'SHIPPED', 'DELIVERED'];

export function CustomersPage({ onOpenPricingSettings }: { onOpenPricingSettings?: () => void }) {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [notice, setNotice] = useState('');
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'all' | MembershipStatus>('all');
  const [savingUid, setSavingUid] = useState<string | null>(null);
  const [memoDrafts, setMemoDrafts] = useState<Record<string, string>>({});

  const load = () => {
    setLoading(true);
    setErr('');
    Promise.all([fetchAllUsersAdmin(), fetchAllOrdersAdmin().catch(() => [] as OrderRecord[])])
      .then(([userList, orderList]) => {
        setUsers(userList);
        setOrders(orderList);
        const drafts: Record<string, string> = {};
        userList.forEach((u) => {
          drafts[u.uid] = u.membershipNote ?? '';
        });
        setMemoDrafts(drafts);
      })
      .catch((e) => setErr(e?.message || '고객 목록을 불러오지 못했습니다.'))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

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
      if (filter !== 'all' && status !== filter) return false;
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

  const handleSetMembership = async (u: UserProfile, nextStatus: MembershipStatus) => {
    const currentStatus: MembershipStatus = u.membershipStatus === 'member' ? 'member' : 'guest';
    if (currentStatus === nextStatus) return;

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
      setNotice(
        `"${u.displayName}" 고객을 [${nextStatus === 'member' ? '회원 (회원가 적용)' : '비회원 (일반가 적용)'}] 자격으로 변경했습니다.`,
      );
    } catch (e: any) {
      setErr(e?.message || '회원 자격 변경에 실패했습니다.');
    } finally {
      setSavingUid(null);
    }
  };

  const handleSaveMemo = async (u: UserProfile) => {
    setSavingUid(u.uid);
    setErr('');
    setNotice('');
    try {
      const nextNote = memoDrafts[u.uid] ?? '';
      const status: MembershipStatus = u.membershipStatus === 'member' ? 'member' : 'guest';
      const updated = await updateUserMembershipAdmin(u.uid, {
        membershipStatus: status,
        membershipNote: nextNote,
      });
      setUsers((prev) =>
        prev.map((item) =>
          item.uid === u.uid
            ? {
                ...item,
                membershipNote: updated.membershipNote,
                membershipUpdatedAt: updated.membershipUpdatedAt,
              }
            : item,
        ),
      );
      setNotice(`"${u.displayName}" 고객의 메모가 저장되었습니다.`);
    } catch (e: any) {
      setErr(e?.message || '고객 메모 저장에 실패했습니다.');
    } finally {
      setSavingUid(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">고객관리</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            가입 고객에게 <b>회원 / 비회원</b> 가격 자격을 부여하고 관리합니다. (정기구독 유무와 무관한 회원가 적용 자격)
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
              회원 · 비회원 가격 표시 설정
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

      {/* Policy Clarification Banner */}
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-700">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 text-brand shrink-0 mt-0.5" />
          <div className="space-y-0.5 leading-relaxed">
            <div className="font-bold text-slate-900">
              회원 · 비회원 자격은 정기구독(오토십) 여부와 별개로 적용됩니다
            </div>
            <p className="text-slate-600">
              아래에서 <b>회원</b>으로 지정한 고객은 로그인 시 제품별 <b>회원가</b>로 주문·결제되며, <b>비회원</b> 고객은 <b>일반가</b>로 적용됩니다. 비회원/회원 화면의 가격 노출 방식은 <b>세팅 → 회원 · 가격 표시 설정</b>에서 선택할 수 있습니다.
            </p>
          </div>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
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
            <span>회원 자격 (회원가 적용)</span>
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
            <span>비회원 자격 (일반가 적용)</span>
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

      {/* Search & Filter Bar */}
      <div className="bg-white border border-gray-200 rounded-2xl p-4 flex flex-wrap gap-3 items-center">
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
                  <th className="text-left px-5 py-3 font-semibold">고객 정보</th>
                  <th className="text-left px-4 py-3 font-semibold">연락처 · 이메일</th>
                  <th className="text-left px-4 py-3 font-semibold">가입일 · 주문이력</th>
                  <th className="text-center px-4 py-3 font-semibold">회원 자격 (정기구독 무관)</th>
                  <th className="text-left px-5 py-3 font-semibold">관리자 메모</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.map((u) => {
                  const status: MembershipStatus = u.membershipStatus === 'member' ? 'member' : 'guest';
                  const isBusy = savingUid === u.uid;
                  const cleanEmail = isSyntheticAuthEmail(u.email) ? '' : u.email;
                  const stats = orderStatsByUid[u.uid] ?? { count: 0, total: 0 };
                  const draftMemo = memoDrafts[u.uid] ?? '';
                  const memoChanged = draftMemo !== (u.membershipNote ?? '');

                  return (
                    <tr key={u.uid} className="hover:bg-gray-50/70 align-top">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          {u.photoURL ? (
                            <img
                              src={u.photoURL}
                              alt=""
                              className="w-9 h-9 rounded-full object-cover border border-gray-200 shrink-0"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-full bg-gray-100 text-gray-700 font-bold text-xs flex items-center justify-center shrink-0">
                              {(u.displayName || 'U').slice(0, 1).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-gray-900">{u.displayName}</span>
                              {u.authProvider && (
                                <span className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 text-[10px] font-semibold">
                                  {PROVIDER_LABEL[u.authProvider] || u.authProvider}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-gray-400 font-mono mt-0.5">
                              {u.memberId ? `@${u.memberId} · ` : ''}UID: {u.uid.slice(0, 10)}…
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-4 text-xs text-gray-600 space-y-0.5">
                        <div className="font-medium text-gray-900 tabular-nums">{u.phone || '연락처 미등록'}</div>
                        <div className="text-gray-400">{cleanEmail || '이메일 미등록'}</div>
                      </td>

                      <td className="px-4 py-4 text-xs text-gray-600 space-y-0.5 tabular-nums">
                        <div>
                          {u.createdAt ? new Date(u.createdAt).toLocaleDateString('ko-KR') : '-'}
                        </div>
                        <div className="text-gray-500">
                          결제 {stats.count}건 · <b className="text-gray-800">{won(stats.total)}</b>
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        <div className="flex flex-col items-center gap-1.5">
                          <div className="inline-flex rounded-xl border border-gray-200 bg-gray-100 p-0.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleSetMembership(u, 'member')}
                              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                                status === 'member'
                                  ? 'bg-brand text-white shadow-xs'
                                  : 'text-gray-500 hover:text-gray-900'
                              }`}
                            >
                              {status === 'member' && <Check className="w-3 h-3" />}
                              회원
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleSetMembership(u, 'guest')}
                              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                                status === 'guest'
                                  ? 'bg-gray-900 text-white shadow-xs'
                                  : 'text-gray-500 hover:text-gray-900'
                              }`}
                            >
                              {status === 'guest' && <Check className="w-3 h-3" />}
                              비회원
                            </button>
                          </div>
                          <span className={`text-[11px] font-semibold ${status === 'member' ? 'text-brand-dark' : 'text-gray-400'}`}>
                            {status === 'member' ? '회원가 적용중' : '일반가 적용중'}
                          </span>
                        </div>
                      </td>

                      <td className="px-5 py-4 min-w-[220px]">
                        <div className="flex items-center gap-1.5">
                          <input
                            value={draftMemo}
                            onChange={(e) => setMemoDrafts((prev) => ({ ...prev, [u.uid]: e.target.value }))}
                            placeholder="예: 정회원 승인, 지인 소개 등"
                            className="flex-1 h-9 px-2.5 rounded-lg border border-gray-200 text-xs bg-white outline-none focus:border-brand"
                          />
                          <button
                            type="button"
                            disabled={isBusy || !memoChanged}
                            onClick={() => handleSaveMemo(u)}
                            className="h-9 px-2.5 rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40 inline-flex items-center gap-1 shrink-0"
                            title="메모 저장"
                          >
                            <Save className="w-3.5 h-3.5" />
                            저장
                          </button>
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
