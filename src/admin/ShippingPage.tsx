import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Edit3,
  ExternalLink,
  KeyRound,
  Lock,
  RefreshCw,
  Save,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import { adminApi, won } from './api';
import {
  ORDER_STATUS_LABEL,
  type Courier,
  type FullShopSettings,
  type OrderRecord,
  type OrderStatus,
} from '../types';
import {
  bulkShipOrdersAdminFirestore,
  fetchAllOrdersAdmin,
  fetchShopSettings,
  saveShopSettingsFirestore,
  syncOrdersTrackingStatusFirestore,
  updateOrderAdminFirestore,
} from '../lib/firestoreStore';
import {
  fetchTrackingIntegrationStatus,
  type TrackingIntegrationStatus,
  type TrackingLookupResult,
} from '../lib/trackingClient';
import { NumericInput } from '../components/NumericInput';
import { StickyScrollTable } from './StickyScrollTable';

const inputCls =
  'w-full h-10 px-3 rounded-lg border border-gray-300 text-sm bg-white outline-none focus:border-brand';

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

function displayAutoStatusLabel(status: OrderStatus): string {
  if (status === 'PAID') return '배송준비중';
  return ORDER_STATUS_LABEL[status];
}

interface RowEditDraft {
  courier: string;
  trackingNo: string;
  memo: string;
  historyNotes: Record<number, string>;
  newHistoryNote: string;
}

function buildRowEditDraft(
  order: OrderRecord,
  defaultCourier: string,
  bulkDraft?: { courier: string; trackingNo: string },
): RowEditDraft {
  const historyNotes: Record<number, string> = {};
  (order.history ?? []).forEach((h, idx) => {
    historyNotes[idx] = h.note || '';
  });
  return {
    courier: bulkDraft?.courier || order.shipment?.courier || defaultCourier,
    trackingNo: bulkDraft?.trackingNo || order.shipment?.trackingNo || '',
    memo: order.adminMemo || '',
    historyNotes,
    newHistoryNote: '',
  };
}

type ShippingTab = 'pending' | 'shipped' | 'cancelled' | 'all' | 'policy';

export function ShippingPage() {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [settings, setSettings] = useState<FullShopSettings | null>(null);
  const [drafts, setDrafts] = useState<Record<string, { courier: string; trackingNo: string }>>({});
  const [trackingMap, setTrackingMap] = useState<Record<string, TrackingLookupResult>>({});
  const [trackingStatus, setTrackingStatus] = useState<TrackingIntegrationStatus | null>(null);
  const [sweetTrackerKey, setSweetTrackerKey] = useState('');
  const [tab, setTab] = useState<ShippingTab>('pending');
  const [q, setQ] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<RowEditDraft>({
    courier: 'cj',
    trackingNo: '',
    memo: '',
    historyNotes: {},
    newHistoryNote: '',
  });
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedNoticeId, setSavedNoticeId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [testingApi, setTestingApi] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const syncTracking = async (list: OrderRecord[], force = false) => {
    setSyncing(true);
    try {
      const res = await syncOrdersTrackingStatusFirestore(list, 'admin', force);
      setTrackingMap((prev) => ({ ...prev, ...res.trackingMap }));
      if (res.updatedCount > 0) {
        setOrders(res.orders);
        setMsg(`택배사 실시간 추적 결과 ${res.updatedCount}건의 배송 상태가 자동 갱신되었습니다.`);
      } else if (force) {
        setMsg('택배사 실시간 배송 추적을 최신 상태로 확인했습니다.');
      }
    } catch {
      // Ignore external tracking errors
    } finally {
      setSyncing(false);
    }
  };

  const load = () => {
    setLoading(true);
    Promise.all([
      fetchShopSettings(),
      fetchTrackingIntegrationStatus(),
      adminApi.getSettings().catch(() => null),
    ])
      .then(async ([s, tStatus, serverSettings]) => {
        const o = await fetchAllOrdersAdmin(s.shipping.couriers);
        setOrders(o);
        setSettings(s);
        setTrackingStatus(tStatus);
        setErr('');
        if (serverSettings?.shipping?.sweetTrackerApiKey !== undefined) {
          setSweetTrackerKey(serverSettings.shipping.sweetTrackerApiKey || '');
        }
        const def = s.shipping.defaultCourier || 'cj';
        setDrafts((prev) => {
          const next = { ...prev };
          o.filter((x) => x.status === 'PAID' || x.status === 'PREPARING').forEach((x) => {
            if (!next[x.orderId]) {
              next[x.orderId] = {
                courier: x.shipment?.courier || def,
                trackingNo: x.shipment?.trackingNo || '',
              };
            }
          });
          return next;
        });
        void syncTracking(o, false);
      })
      .catch((e) => setErr(e?.message || '택배관리 데이터를 불러오지 못했습니다.'))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const defaultCourier =
    settings?.shipping.defaultCourier ||
    settings?.shipping.couriers.find((c) => c.enabled)?.code ||
    'cj';
  const allCouriers = settings?.shipping.couriers ?? [];
  const enabledCouriers = allCouriers.filter((c) => c.enabled);
  const selectableCouriers = enabledCouriers.length > 0 ? enabledCouriers : allCouriers;

  const toShip = useMemo(
    () => orders.filter((o) => o.status === 'PAID' || o.status === 'PREPARING'),
    [orders],
  );
  const shipped = useMemo(
    () => orders.filter((o) => o.status === 'SHIPPED' || o.status === 'DELIVERED'),
    [orders],
  );
  const cancelled = useMemo(
    () => orders.filter((o) => o.status === 'CANCELLED'),
    [orders],
  );

  const visibleOrders = useMemo(() => {
    const base =
      tab === 'pending'
        ? toShip
        : tab === 'shipped'
          ? shipped
          : tab === 'cancelled'
            ? cancelled
            : orders;
    const s = q.trim().toLowerCase();
    if (!s) return base;
    return base.filter(
      (o) =>
        o.orderId.toLowerCase().includes(s) ||
        o.orderName.toLowerCase().includes(s) ||
        o.items.some((it) => it.name.toLowerCase().includes(s)) ||
        o.customer.name.toLowerCase().includes(s) ||
        o.customer.phone.toLowerCase().includes(s) ||
        o.shippingAddress.address1.toLowerCase().includes(s) ||
        o.shippingAddress.address2.toLowerCase().includes(s) ||
        (o.adminMemo ?? '').toLowerCase().includes(s) ||
        (o.shipment?.trackingNo ?? '').toLowerCase().includes(s) ||
        (o.history ?? []).some((h) => (h.note ?? '').toLowerCase().includes(s)),
    );
  }, [tab, toShip, shipped, cancelled, orders, q]);

  const courierNameOf = (code?: string) => {
    if (!code) return '-';
    return allCouriers.find((c) => c.code === code)?.name || code;
  };

  const openEditRow = (order: OrderRecord) => {
    setEditingId(order.orderId);
    setEditDraft(buildRowEditDraft(order, defaultCourier, drafts[order.orderId]));
    setConfirmCancelId(null);
    setCancelReason('');
    setErr('');
  };

  const closeEditRow = () => {
    setEditingId(null);
    setConfirmCancelId(null);
    setCancelReason('');
  };

  const handleSaveRow = async (order: OrderRecord) => {
    const trimmedTracking = editDraft.trackingNo.replace(/[\s-]/g, '').trim();
    const isPreShipment = ['READY', 'VIRTUAL_ACCOUNT_ISSUED', 'PAID', 'PREPARING'].includes(
      order.status,
    );

    setSavingId(order.orderId);
    setErr('');
    setMsg('');
    try {
      const updated = await updateOrderAdminFirestore(order.orderId, {
        adminMemo: editDraft.memo,
        historyItemNotes: editDraft.historyNotes,
        newHistoryNote: editDraft.newHistoryNote,
        shipment:
          trimmedTracking || order.shipment?.trackingNo
            ? { courier: editDraft.courier, trackingNo: trimmedTracking }
            : undefined,
      });
      setSavedNoticeId(order.orderId);
      setEditingId(null);
      setConfirmCancelId(null);
      if (trimmedTracking) {
        setDrafts((prev) => {
          const next = { ...prev };
          delete next[order.orderId];
          return next;
        });
      }
      if (isPreShipment && trimmedTracking) {
        setMsg(
          updated.status === 'DELIVERED'
            ? `주문(${order.orderId}) 송장 등록 및 택배사 배달완료가 자동 반영되었습니다. (주문관리에 자동 연동됨)`
            : `주문(${order.orderId}) 송장이 등록되어 발송처리(배송중)로 자동 이동되었습니다. (주문관리에 자동 연동됨)`,
        );
      } else {
        setMsg(`주문(${order.orderId}) 택배·메모·처리이력 수정 사항이 저장되었습니다. (주문관리에 자동 연동됨)`);
      }
      setTimeout(() => {
        setSavedNoticeId((cur) => (cur === order.orderId ? null : cur));
      }, 2200);
      load();
    } catch (e: any) {
      setErr(e?.message || '택배 및 처리 이력 저장 중 오류가 발생했습니다.');
    } finally {
      setSavingId(null);
    }
  };

  const handleQuickSingleShip = async (order: OrderRecord) => {
    const d = drafts[order.orderId];
    const trimmedTracking = (d?.trackingNo ?? '').replace(/[\s-]/g, '').trim();
    if (!trimmedTracking) {
      setErr('발송처리할 송장번호를 먼저 입력해 주세요.');
      return;
    }
    setSavingId(order.orderId);
    setErr('');
    setMsg('');
    try {
      const updated = await updateOrderAdminFirestore(order.orderId, {
        shipment: {
          courier: d?.courier || defaultCourier,
          trackingNo: trimmedTracking,
        },
      });
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[order.orderId];
        return next;
      });
      setMsg(
        updated.status === 'DELIVERED'
          ? `주문(${order.orderId}) 송장 등록 및 배달완료가 자동 반영되었습니다.`
          : `주문(${order.orderId}) 발송처리(배송중)가 완료되었습니다.`,
      );
      load();
    } catch (e: any) {
      setErr(e?.message || '발송처리 중 오류가 발생했습니다.');
    } finally {
      setSavingId(null);
    }
  };

  const submitBulk = async () => {
    const items = Object.entries(drafts)
      .filter(([orderId, d]) => d.trackingNo.trim() && toShip.some((o) => o.orderId === orderId))
      .map(([orderId, d]) => ({ orderId, courier: d.courier, trackingNo: d.trackingNo.trim() }));
    if (items.length === 0) {
      setErr('송장번호를 1건 이상 입력해 주세요.');
      return;
    }
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      const res = await bulkShipOrdersAdminFirestore(items);
      setMsg(`${res.updated}건 일괄 발송처리(배송중/배송완료 자동추적 및 주문관리 연동)가 완료되었습니다.`);
      setDrafts({});
      setEditingId(null);
      load();
    } catch (e: any) {
      setErr(e?.message || '일괄 발송처리 중 오류가 발생했습니다.');
    } finally {
      setBusy(false);
    }
  };

  const markDelivered = async (orderId: string) => {
    setSavingId(orderId);
    setErr('');
    setMsg('');
    try {
      await updateOrderAdminFirestore(orderId, {
        status: 'DELIVERED',
        note: '택배관리 배송완료 확인 처리',
      });
      setEditingId(null);
      setMsg(`주문(${orderId})이 배송완료로 이동되었습니다. (주문관리에 자동 연동됨)`);
      load();
    } catch (e: any) {
      setErr(e?.message || '배송완료 처리 중 오류가 발생했습니다.');
    } finally {
      setSavingId(null);
    }
  };

  const handleCancelOrder = async (order: OrderRecord) => {
    setSavingId(order.orderId);
    setErr('');
    setMsg('');
    try {
      const reason = cancelReason.trim() || '택배관리 주문 취소/환불';
      await updateOrderAdminFirestore(order.orderId, {
        cancel: { reason },
      });
      setConfirmCancelId(null);
      setEditingId(null);
      setCancelReason('');
      setMsg(`주문(${order.orderId})이 취소/환불 처리되었습니다. (주문관리에 자동 연동됨)`);
      load();
    } catch (e: any) {
      setErr(e?.message || '주문 취소/환불 처리 중 오류가 발생했습니다.');
    } finally {
      setSavingId(null);
    }
  };

  const saveShippingPolicy = async () => {
    if (!settings) return;
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      const saved = await saveShopSettingsFirestore(settings);
      await adminApi
        .saveSettings({
          shipping: {
            ...settings.shipping,
            sweetTrackerApiKey: sweetTrackerKey,
          },
        })
        .catch(() => null);
      const nextStatus = await fetchTrackingIntegrationStatus();
      setTrackingStatus(nextStatus);
      setSettings(saved);
      setMsg('택배사 · 배송비 정책 및 택배 자동추적 API 설정이 저장되었습니다.');
    } catch (e: any) {
      setErr(e?.message || '설정 저장 중 오류가 발생했습니다.');
    } finally {
      setBusy(false);
    }
  };

  const testTrackingApi = async () => {
    setTestingApi(true);
    setErr('');
    setMsg('');
    try {
      const res = await fetch('/api/shipping/tracking-test', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      setMsg(data?.message || '연결 확인 완료');
      const nextStatus = await fetchTrackingIntegrationStatus();
      setTrackingStatus(nextStatus);
    } catch {
      setErr('연결 테스트 요청 중 오류가 발생했습니다.');
    } finally {
      setTestingApi(false);
    }
  };

  const patchShip = <K extends keyof FullShopSettings['shipping']>(
    k: K,
    v: FullShopSettings['shipping'][K],
  ) => {
    setSettings((s) => (s ? { ...s, shipping: { ...s.shipping, [k]: v } } : s));
  };

  const updateCourier = (idx: number, patch: Partial<Courier>) => {
    if (!settings) return;
    patchShip(
      'couriers',
      settings.shipping.couriers.map((c, i) => (i === idx ? { ...c, ...patch } : c)),
    );
  };

  const isOrderTableTab = tab !== 'policy';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">택배관리</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            택배사·송장번호 등록, 실시간 배송추적, 배송·관리 메모, 처리 이력, 취소/환불을 통합 관리합니다. 변경 사항은 읽기 전용 <b>주문관리</b>에 즉시 연동됩니다.
          </p>
        </div>
        <button
          type="button"
          disabled={syncing || loading}
          onClick={() => syncTracking(orders, true)}
          className="h-9 px-3.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-bold hover:bg-emerald-100 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Truck className={`w-3.5 h-3.5 ${syncing ? 'animate-pulse' : ''}`} />
          {syncing ? '택배사 추적 중…' : '택배사 배송상태 자동추적'}
        </button>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-gray-200">
        {(
          [
            ['pending', `배송준비중 · 출고 대기 (${toShip.length})`],
            ['shipped', `배송중 · 배송완료 (${shipped.length})`],
            ['cancelled', `취소/환불 (${cancelled.length})`],
            ['all', `전체 택배 · 이력 (${orders.length})`],
            ['policy', '택배사 · 자동추적 API · 배송비 정책'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            onClick={() => {
              setTab(k);
              setEditingId(null);
              setConfirmCancelId(null);
              setMsg('');
              setErr('');
            }}
            className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
              tab === k
                ? 'border-brand text-brand-dark'
                : 'border-transparent text-gray-500 hover:text-gray-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {msg && (
        <div className="bg-brand-soft border border-brand/20 text-brand-dark text-sm rounded-xl px-4 py-3 font-medium">
          {msg}
        </div>
      )}
      {err && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3 font-medium">
          {err}
        </div>
      )}

      {isOrderTableTab && (
        <>
          <div className="bg-white border border-gray-200 rounded-2xl p-4 flex flex-wrap items-center gap-3">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="주문번호, 수령인, 연락처, 배송지, 상품명, 송장번호, 메모, 처리이력 검색…"
              className="flex-1 min-w-[240px] h-10 px-3.5 rounded-lg border border-gray-300 text-sm outline-none focus:border-brand"
            />
            {tab === 'pending' && (
              <button
                type="button"
                onClick={submitBulk}
                disabled={busy || savingId !== null || toShip.length === 0}
                className="h-10 px-4 rounded-xl bg-brand text-white text-xs font-bold hover:bg-brand-dark disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                입력한 송장 일괄 발송처리
              </button>
            )}
            <button
              type="button"
              onClick={load}
              disabled={loading || busy}
              className="h-10 px-4 rounded-lg border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50 whitespace-nowrap cursor-pointer"
            >
              새로고침
            </button>
          </div>

          <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
            {tab === 'pending' && (
              <div className="px-5 py-3.5 border-b border-gray-100 bg-gray-50/50 text-xs text-gray-500">
                송장번호를 입력해 일괄/개별 발송처리하면 스마트택배 조회와 함께 <b>배송중</b>(배달완료 송장은 <b>배송완료</b>)으로 자동 이동하며 고객 취소·배송지 변경이 잠금됩니다. 메모나 처리 이력 수정·취소가 필요하면 우측 <b>[수정]</b>을 클릭하세요.
              </div>
            )}

            {loading ? (
              <div className="p-10 text-center text-sm text-gray-400">
                Firestore에서 택배 및 처리 이력을 불러오는 중…
              </div>
            ) : visibleOrders.length === 0 ? (
              <div className="p-12 text-center text-sm text-gray-400">
                {tab === 'pending'
                  ? '배송준비중(출고 대기) 주문이 없습니다.'
                  : tab === 'shipped'
                    ? '배송중 또는 배송완료된 주문이 없습니다.'
                    : tab === 'cancelled'
                      ? '취소/환불된 주문이 없습니다.'
                      : '해당하는 주문이 없습니다.'}
              </div>
            ) : (
              <StickyScrollTable
                maxHeightClass="max-h-[calc(100vh-300px)] min-h-[320px]"
                footerHint={
                  <span>
                    총 {visibleOrders.length}건 표시 · 우측 <b>수정</b> 클릭 시 택배사·송장번호·메모·처리이력 셀을 직접 입력할 수 있으며 <b>주문관리</b>에 자동 반영됩니다
                  </span>
                }
                footerActions={
                  <>
                    {tab === 'pending' && (
                      <button
                        type="button"
                        onClick={submitBulk}
                        disabled={busy || savingId !== null || toShip.length === 0}
                        className="h-8 px-3.5 rounded-lg bg-brand text-white text-xs font-bold hover:bg-brand-dark disabled:opacity-40 cursor-pointer"
                      >
                        입력한 송장 일괄 발송처리
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={syncing || loading || savingId !== null}
                      onClick={() => syncTracking(orders, true)}
                      className="h-8 px-3 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-bold hover:bg-emerald-100 disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Truck className="w-3 h-3" />
                      {syncing ? '추적 중…' : '배송 자동추적'}
                    </button>
                    <button
                      type="button"
                      onClick={load}
                      disabled={loading || savingId !== null}
                      className="h-8 px-3 rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
                      새로고침
                    </button>
                  </>
                }
              >
                <table className="min-w-[1680px] w-full text-sm">
                  <thead className="sticky top-0 z-10 bg-gray-50 text-xs text-gray-500 shadow-[0_1px_0_0_rgba(229,231,235,1)]">
                    <tr>
                      <th className="text-left px-4 py-3 font-semibold whitespace-nowrap bg-gray-50">
                        주문번호 / 상품
                      </th>
                      <th className="text-left px-4 py-3 font-semibold whitespace-nowrap bg-gray-50">
                        수령인 · 배송지
                      </th>
                      <th className="text-left px-4 py-3 font-semibold whitespace-nowrap bg-gray-50">
                        상태 (자동)
                      </th>
                      <th className="text-left px-4 py-3 font-semibold whitespace-nowrap bg-gray-50">
                        택배사 / 송장번호
                      </th>
                      <th className="text-left px-4 py-3 font-semibold whitespace-nowrap bg-gray-50">
                        택배 · 관리 메모
                      </th>
                      <th className="text-left px-4 py-3 font-semibold whitespace-nowrap bg-gray-50">
                        처리 이력
                      </th>
                      <th className="text-left px-4 py-3 font-semibold whitespace-nowrap bg-gray-50">
                        관리
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 align-top">
                    {visibleOrders.map((o) => {
                      const isEditing = editingId === o.orderId;
                      const rowBusy = savingId === o.orderId || busy;
                      const justSaved = savedNoticeId === o.orderId;
                      const isConfirmingCancel = confirmCancelId === o.orderId;
                      const hasTracking = Boolean(o.shipment?.trackingNo?.trim());
                      const live = trackingMap[o.orderId];
                      const isPreShipment = [
                        'READY',
                        'VIRTUAL_ACCOUNT_ISSUED',
                        'PAID',
                        'PREPARING',
                      ].includes(o.status);
                      const draftHasTracking =
                        editDraft.trackingNo.replace(/[\s-]/g, '').trim().length > 0;
                      const bulkDraft = drafts[o.orderId] ?? {
                        courier: o.shipment?.courier || defaultCourier,
                        trackingNo: o.shipment?.trackingNo || '',
                      };
                      const showQuickBulkInputs =
                        tab === 'pending' && !isEditing && (o.status === 'PAID' || o.status === 'PREPARING');

                      return (
                        <tr
                          key={o.orderId}
                          className={isEditing ? 'bg-brand-soft/30' : 'hover:bg-gray-50/70'}
                        >
                          {/* 1. 주문번호 / 상품 */}
                          <td className="px-4 py-3.5 min-w-[230px] max-w-[290px]">
                            <div className="font-mono text-xs font-semibold text-gray-800">{o.orderId}</div>
                            <div className="text-[11px] text-gray-400 mt-0.5 tabular-nums">
                              {new Date(o.createdAt).toLocaleString('ko-KR')} · <b>{won(o.totalAmount)}</b>
                            </div>
                            {o.items && o.items.length > 0 ? (
                              <div className="space-y-0.5 mt-1.5">
                                {o.items.map((it, idx) => (
                                  <div key={idx} className="text-xs text-gray-800 leading-snug">
                                    {it.name} <b className="text-gray-600">× {it.qty}</b>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div className="font-medium text-gray-900 text-xs mt-1">{o.orderName}</div>
                            )}
                          </td>

                          {/* 2. 수령인 · 배송지 */}
                          <td className="px-4 py-3.5 min-w-[240px] max-w-[300px] text-xs">
                            <div className="font-semibold text-gray-900">
                              {o.customer.name || '-'} ·{' '}
                              <span className="tabular-nums text-gray-600">{o.customer.phone || '-'}</span>
                            </div>
                            <div className="text-gray-700 leading-snug mt-0.5">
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

                          {/* 3. 상태 (자동) */}
                          <td className="px-4 py-3.5 whitespace-nowrap min-w-[140px]">
                            <div className="space-y-1">
                              <span
                                className={`inline-block px-2.5 py-1 rounded-full text-xs font-bold ${STATUS_BADGE[o.status]}`}
                              >
                                {displayAutoStatusLabel(o.status)}
                              </span>
                              <div className="text-[10px] text-gray-400">
                                {o.status === 'PREPARING' || o.status === 'PAID'
                                  ? '송장 입력 시 발송처리'
                                  : o.status === 'SHIPPED'
                                    ? '택배사 자동추적 중'
                                    : o.status === 'DELIVERED'
                                      ? '배달 완료됨'
                                      : o.status === 'CANCELLED'
                                        ? '취소/환불 완료'
                                        : '자동 상태 관리'}
                              </div>
                            </div>
                          </td>

                          {/* 4. 택배사 / 송장번호 */}
                          <td className="px-4 py-3.5 min-w-[250px] max-w-[290px]">
                            {isEditing ? (
                              <div className="space-y-1.5">
                                <select
                                  value={editDraft.courier}
                                  disabled={rowBusy}
                                  aria-label={`${o.orderId} 택배사`}
                                  onChange={(e) =>
                                    setEditDraft((d) => ({ ...d, courier: e.target.value }))
                                  }
                                  className="w-full h-8 px-2.5 rounded-lg border border-brand/50 bg-white text-xs font-semibold text-gray-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
                                >
                                  {selectableCouriers.map((c) => (
                                    <option key={c.code} value={c.code}>
                                      {c.name}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  value={editDraft.trackingNo}
                                  disabled={rowBusy}
                                  aria-label={`${o.orderId} 송장번호`}
                                  onChange={(e) =>
                                    setEditDraft((d) => ({ ...d, trackingNo: e.target.value }))
                                  }
                                  placeholder="송장번호 입력"
                                  className="w-full h-8 px-2.5 rounded-lg border border-brand/50 bg-white text-xs font-mono text-gray-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
                                />
                                {isPreShipment && (
                                  <div className="text-[10px] text-brand-dark font-semibold">
                                    송장 입력 후 [저장 · 발송처리] 클릭 시 배송중 자동 이동
                                  </div>
                                )}
                              </div>
                            ) : showQuickBulkInputs ? (
                              <div className="space-y-1.5">
                                <select
                                  value={bulkDraft.courier}
                                  disabled={rowBusy}
                                  aria-label={`${o.orderId} 일괄발송 택배사`}
                                  onChange={(e) =>
                                    setDrafts((p) => ({
                                      ...p,
                                      [o.orderId]: { ...bulkDraft, courier: e.target.value },
                                    }))
                                  }
                                  className="w-full h-8 px-2.5 rounded-lg border border-gray-300 bg-white text-xs font-medium text-gray-900 outline-none focus:border-brand"
                                >
                                  {selectableCouriers.map((c) => (
                                    <option key={c.code} value={c.code}>
                                      {c.name}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  value={bulkDraft.trackingNo}
                                  disabled={rowBusy}
                                  aria-label={`${o.orderId} 일괄발송 송장번호`}
                                  onChange={(e) =>
                                    setDrafts((p) => ({
                                      ...p,
                                      [o.orderId]: { ...bulkDraft, trackingNo: e.target.value },
                                    }))
                                  }
                                  placeholder="송장번호 입력 (일괄/개별 발송)"
                                  className="w-full h-8 px-2.5 rounded-lg border border-gray-300 bg-white text-xs font-mono text-gray-900 outline-none focus:border-brand"
                                />
                              </div>
                            ) : hasTracking ? (
                              <div className="space-y-1 text-xs">
                                <div className="font-semibold text-gray-900">
                                  {courierNameOf(o.shipment?.courier)}
                                </div>
                                <div className="font-mono text-xs text-gray-700 font-bold">
                                  {o.shipment?.trackingNo}
                                </div>
                                {live && (
                                  <div
                                    className={`text-[11px] px-2 py-1 rounded-md leading-snug ${
                                      live.derivedStatus === 'DELIVERED'
                                        ? 'bg-emerald-50 text-emerald-800 font-semibold'
                                        : live.ok
                                          ? 'bg-sky-50 text-sky-800'
                                          : 'bg-gray-100 text-gray-500'
                                    }`}
                                  >
                                    {live.summaryText}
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
                                {isPreShipment && (
                                  <span className="block text-[11px] text-indigo-600 mt-0.5">
                                    [수정] 클릭 후 송장 등록 가능
                                  </span>
                                )}
                              </div>
                            )}
                          </td>

                          {/* 5. 택배 · 관리 메모 */}
                          <td className="px-4 py-3.5 min-w-[200px] max-w-[240px] text-xs">
                            {isEditing ? (
                              <textarea
                                rows={3}
                                value={editDraft.memo}
                                disabled={rowBusy}
                                aria-label={`${o.orderId} 택배 관리 메모`}
                                onChange={(e) =>
                                  setEditDraft((d) => ({ ...d, memo: e.target.value }))
                                }
                                placeholder="택배 · 관리 메모 입력…"
                                className="w-full p-2 rounded-lg border border-brand/50 bg-white text-xs text-gray-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand/15 resize-y"
                              />
                            ) : o.adminMemo ? (
                              <div className="text-gray-700 whitespace-pre-wrap leading-snug">
                                {o.adminMemo}
                              </div>
                            ) : (
                              <span className="text-gray-300">-</span>
                            )}
                          </td>

                          {/* 6. 처리 이력 */}
                          <td className="px-4 py-3.5 min-w-[260px] max-w-[310px]">
                            {isEditing ? (
                              <div className="space-y-1.5">
                                {o.history && o.history.length > 0 && (
                                  <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                                    {o.history.map((h, idx) => (
                                      <div
                                        key={idx}
                                        className="rounded-lg bg-white/80 border border-gray-200 p-1.5 space-y-1"
                                      >
                                        <div className="flex items-center justify-between gap-1 text-[10px] text-gray-500">
                                          <b className="text-gray-700">
                                            {ORDER_STATUS_LABEL[h.status]}
                                          </b>
                                          <span className="tabular-nums">
                                            {new Date(h.at).toLocaleDateString('ko-KR')}
                                          </span>
                                        </div>
                                        <input
                                          value={editDraft.historyNotes[idx] ?? ''}
                                          disabled={rowBusy}
                                          aria-label={`${o.orderId} 처리 이력 ${idx + 1}`}
                                          onChange={(e) =>
                                            setEditDraft((d) => ({
                                              ...d,
                                              historyNotes: {
                                                ...d.historyNotes,
                                                [idx]: e.target.value,
                                              },
                                            }))
                                          }
                                          placeholder="이력 내용 입력"
                                          className="w-full h-7 px-2 rounded border border-gray-300 bg-white text-[11px] text-gray-800 outline-none focus:border-brand"
                                        />
                                      </div>
                                    ))}
                                  </div>
                                )}
                                <input
                                  value={editDraft.newHistoryNote}
                                  disabled={rowBusy}
                                  aria-label={`${o.orderId} 새 처리 이력 추가`}
                                  onChange={(e) =>
                                    setEditDraft((d) => ({
                                      ...d,
                                      newHistoryNote: e.target.value,
                                    }))
                                  }
                                  placeholder="+ 새 처리 이력 추가 입력…"
                                  className="w-full h-8 px-2.5 rounded-lg border border-brand/50 bg-white text-xs text-gray-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
                                />
                              </div>
                            ) : o.history && o.history.length > 0 ? (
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

                          {/* 7. 관리 */}
                          <td className="px-4 py-3.5 min-w-[190px] whitespace-nowrap">
                            {!isEditing ? (
                              <div className="space-y-1.5">
                                {justSaved && (
                                  <div className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-2 py-1">
                                    <Check className="w-3 h-3" /> 저장 완료
                                  </div>
                                )}

                                {o.status === 'CANCELLED' && (
                                  <div className="whitespace-normal rounded-lg bg-red-50 border border-red-100 px-2.5 py-2 text-[11px] text-red-700 leading-snug">
                                    <div className="font-bold">
                                      취소/환불 ({won(o.cancel?.amount ?? o.totalAmount)})
                                    </div>
                                    {o.cancel?.reason && <div>사유: {o.cancel.reason}</div>}
                                    {o.cancel?.at && (
                                      <div className="text-[10px] text-red-500 tabular-nums mt-0.5">
                                        {new Date(o.cancel.at).toLocaleString('ko-KR')}
                                      </div>
                                    )}
                                  </div>
                                )}

                                <div className="flex flex-wrap items-center gap-1.5">
                                  {showQuickBulkInputs && bulkDraft.trackingNo.trim() && (
                                    <button
                                      type="button"
                                      disabled={rowBusy}
                                      onClick={() => handleQuickSingleShip(o)}
                                      className="h-8 px-3 rounded-lg bg-brand text-white text-xs font-bold hover:bg-brand-dark disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <Truck className="w-3.5 h-3.5" />
                                      개별 발송
                                    </button>
                                  )}

                                  {o.status === 'SHIPPED' && (
                                    <button
                                      type="button"
                                      disabled={rowBusy}
                                      onClick={() => markDelivered(o.orderId)}
                                      className="h-8 px-2.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
                                    >
                                      배송완료 처리
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    disabled={rowBusy}
                                    onClick={() => openEditRow(o)}
                                    className="h-8 px-3 rounded-lg border border-gray-300 bg-white text-gray-800 text-xs font-bold hover:border-brand hover:text-brand-dark inline-flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    수정
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="space-y-1.5 whitespace-normal">
                                <button
                                  type="button"
                                  disabled={rowBusy}
                                  onClick={() => handleSaveRow(o)}
                                  className="w-full h-8 px-3 rounded-lg bg-brand text-white text-xs font-bold hover:bg-brand-dark disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                                >
                                  {isPreShipment && draftHasTracking ? (
                                    <Truck className="w-3.5 h-3.5" />
                                  ) : (
                                    <Save className="w-3.5 h-3.5" />
                                  )}
                                  {rowBusy
                                    ? '처리 중…'
                                    : isPreShipment && draftHasTracking
                                      ? '저장 · 발송처리'
                                      : '저장'}
                                </button>

                                {o.status === 'SHIPPED' && (
                                  <button
                                    type="button"
                                    disabled={rowBusy}
                                    onClick={() => markDelivered(o.orderId)}
                                    className="w-full h-7 px-2.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 text-[11px] font-bold hover:bg-emerald-100 inline-flex items-center justify-center gap-1 disabled:opacity-50 cursor-pointer"
                                  >
                                    <CheckCircle2 className="w-3 h-3" />
                                    배송완료로 이동
                                  </button>
                                )}

                                {o.status !== 'CANCELLED' &&
                                  (isConfirmingCancel ? (
                                    <div className="rounded-lg border border-red-200 bg-red-50/80 p-2 space-y-1.5">
                                      <input
                                        value={cancelReason}
                                        onChange={(e) => setCancelReason(e.target.value)}
                                        placeholder="취소/환불 사유 (선택)"
                                        className="w-full h-7 px-2 rounded border border-red-200 bg-white text-xs text-gray-800 outline-none focus:border-red-400"
                                      />
                                      <div className="flex gap-1">
                                        <button
                                          type="button"
                                          disabled={rowBusy}
                                          onClick={() => handleCancelOrder(o)}
                                          className="flex-1 h-7 px-2 rounded bg-red-600 text-white text-[11px] font-bold hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                                        >
                                          취소/환불 확정
                                        </button>
                                        <button
                                          type="button"
                                          disabled={rowBusy}
                                          onClick={() => setConfirmCancelId(null)}
                                          className="h-7 px-2 rounded border border-gray-300 bg-white text-[11px] font-semibold text-gray-600 hover:bg-gray-50 cursor-pointer"
                                        >
                                          이전
                                        </button>
                                      </div>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={rowBusy}
                                      onClick={() => setConfirmCancelId(o.orderId)}
                                      className="w-full h-7 px-2.5 rounded-lg border border-red-200 bg-white text-red-600 text-[11px] font-bold hover:bg-red-50 inline-flex items-center justify-center gap-1 disabled:opacity-50 cursor-pointer"
                                    >
                                      <XCircle className="w-3 h-3" />
                                      주문 취소 / 환불
                                    </button>
                                  ))}

                                <button
                                  type="button"
                                  disabled={rowBusy}
                                  onClick={closeEditRow}
                                  className="w-full h-7 px-2.5 rounded-lg border border-gray-300 bg-white text-gray-600 text-[11px] font-semibold hover:bg-gray-50 inline-flex items-center justify-center gap-1 disabled:opacity-50 cursor-pointer"
                                >
                                  <X className="w-3 h-3" />
                                  수정 닫기
                                </button>
                              </div>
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
        </>
      )}

      {tab === 'policy' && settings && (
        <div className="space-y-5">
          {/* 택배사 실시간 자동추적 API 연동 카드 */}
          <div className="bg-white border border-emerald-200 rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-emerald-700" />
                  <h2 className="text-base font-bold text-gray-900">
                    택배사 실시간 자동추적 API 연동 (배송중 → 배송완료 자동 전환)
                  </h2>
                </div>
                <p className="text-xs text-gray-500 mt-1 leading-relaxed">
                  별도 키가 없어도 내장된 공개 택배추적 엔진(CJ대한통운·롯데·한진·우체국·로젠·경동)으로 즉시 조회가 작동합니다.
                  안정적인 상용 대량 조회가 필요한 경우 국내 표준 <b>스마트택배(SweetTracker) API Key</b>를 등록하세요.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1 ${
                    trackingStatus?.sweetTrackerConfigured
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-sky-50 text-sky-800'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {trackingStatus?.sweetTrackerConfigured
                    ? `스마트택배 정식 API 활성${trackingStatus.sweetTrackerFromEnv ? ' (Secrets)' : ''}`
                    : '기본 공개 택배추적 엔진 활성'}
                </span>
                <button
                  type="button"
                  disabled={testingApi}
                  onClick={testTrackingApi}
                  className="h-7 px-3 rounded-full border border-emerald-300 bg-white text-emerald-800 text-xs font-bold hover:bg-emerald-50 disabled:opacity-50 cursor-pointer"
                >
                  {testingApi ? '확인 중…' : 'API 연결 테스트'}
                </button>
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-4 items-start">
              <label className="block">
                <span className="block text-xs font-semibold text-gray-700 mb-1.5">
                  스마트택배 (SweetTracker) API Key (선택 · 서버 전용 암호화 보관)
                </span>
                <input
                  type="password"
                  className={inputCls}
                  value={sweetTrackerKey}
                  disabled={Boolean(trackingStatus?.sweetTrackerFromEnv)}
                  onChange={(e) => setSweetTrackerKey(e.target.value)}
                  placeholder={
                    trackingStatus?.sweetTrackerFromEnv
                      ? 'AI Studio Secrets(SWEETTRACKER_API_KEY)에서 적용 중'
                      : '발급받은 SweetTracker API Key 입력 (미입력 시 기본 공개 추적 사용)'
                  }
                />
              </label>

              <div className="rounded-xl bg-gray-50 border border-gray-200 p-3.5 text-xs text-gray-600 space-y-1 leading-relaxed">
                <div className="font-bold text-gray-900">상용 택배사 API 발급 및 연결 방법</div>
                <div>
                  1. <b>스마트택배 API</b> (<code>https://info.sweettracker.co.kr</code>) 접속 후 무료/스탠다드 회원가입
                </div>
                <div>
                  2. 마이페이지에서 발급된 <b>API Key</b> 복사 (일 무료 제공량 포함, 전 택배사 공식 연동)
                </div>
                <div>
                  3. 좌측 입력란에 붙여넣고 하단 <b>[택배·배송 설정 저장]</b>을 누르거나, AI Studio의 <b>Settings → Secrets</b>에 <code>SWEETTRACKER_API_KEY</code> 이름으로 등록
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white border border-gray-200 rounded-2xl p-6 space-y-5">
            <h2 className="text-base font-bold text-gray-900">배송비 정책</h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <label className="block">
                <span className="block text-xs font-semibold text-gray-600 mb-1.5">기본 배송비 (원)</span>
                <NumericInput
                  className={inputCls}
                  value={settings.shipping.fee}
                  onChange={(val) => patchShip('fee', val)}
                  placeholder="0"
                />
              </label>
              <label className="block">
                <span className="block text-xs font-semibold text-gray-600 mb-1.5">
                  무료배송 기준금액 (원)
                </span>
                <NumericInput
                  className={inputCls}
                  value={settings.shipping.freeThreshold}
                  onChange={(val) => patchShip('freeThreshold', val)}
                  placeholder="0"
                />
              </label>
              <label className="block">
                <span className="block text-xs font-semibold text-gray-600 mb-1.5">
                  제주 추가 배송비 (원)
                </span>
                <NumericInput
                  className={inputCls}
                  value={settings.shipping.jejuExtraFee}
                  onChange={(val) => patchShip('jejuExtraFee', val)}
                  placeholder="0"
                />
              </label>
              <label className="block">
                <span className="block text-xs font-semibold text-gray-600 mb-1.5">
                  반품 왕복 배송비 (원)
                </span>
                <NumericInput
                  className={inputCls}
                  value={settings.shipping.returnFee}
                  onChange={(val) => patchShip('returnFee', val)}
                  placeholder="0"
                />
              </label>
            </div>
            <label className="block">
              <span className="block text-xs font-semibold text-gray-600 mb-1.5">기본 택배사</span>
              <select
                className="h-10 px-3 rounded-lg border border-gray-300 text-sm bg-white"
                value={settings.shipping.defaultCourier}
                onChange={(e) => patchShip('defaultCourier', e.target.value)}
              >
                {settings.shipping.couriers.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="block text-xs font-semibold text-gray-600 mb-1.5">교환/반품 안내 문구</span>
              <textarea
                rows={2}
                className="w-full p-3 rounded-lg border border-gray-300 text-sm"
                value={settings.shipping.exchangeInfo}
                onChange={(e) => patchShip('exchangeInfo', e.target.value)}
              />
            </label>
          </div>

          <div className="bg-white border border-gray-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-gray-900">택배사 목록</h2>
                <p className="text-xs text-gray-400 mt-0.5">
                  추적 URL의 <code>{'{no}'}</code> 자리에 송장번호가 자동으로 들어갑니다.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  patchShip('couriers', [
                    ...settings.shipping.couriers,
                    { code: `c${Date.now().toString(36)}`, name: '', trackingUrl: '', enabled: true },
                  ])
                }
                className="text-xs font-bold text-brand cursor-pointer"
              >
                + 택배사 추가
              </button>
            </div>
            <div className="space-y-2.5">
              {settings.shipping.couriers.map((c, idx) => (
                <div
                  key={idx}
                  className="grid sm:grid-cols-[auto_110px_140px_1fr_auto] gap-2 items-center"
                >
                  <input
                    type="checkbox"
                    checked={c.enabled}
                    onChange={(e) => updateCourier(idx, { enabled: e.target.checked })}
                    className="accent-brand w-4 h-4"
                  />
                  <input
                    className={inputCls}
                    placeholder="코드"
                    value={c.code}
                    onChange={(e) => updateCourier(idx, { code: e.target.value })}
                  />
                  <input
                    className={inputCls}
                    placeholder="택배사명"
                    value={c.name}
                    onChange={(e) => updateCourier(idx, { name: e.target.value })}
                  />
                  <input
                    className={inputCls}
                    placeholder="https://...{no}"
                    value={c.trackingUrl}
                    onChange={(e) => updateCourier(idx, { trackingUrl: e.target.value })}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      patchShip(
                        'couriers',
                        settings.shipping.couriers.filter((_, i) => i !== idx),
                      )
                    }
                    className="px-3 h-10 rounded-lg border border-gray-200 text-xs text-red-500 cursor-pointer"
                  >
                    삭제
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="sticky bottom-0 z-20 bg-white/95 backdrop-blur border border-gray-200 rounded-2xl px-5 py-3 flex justify-end shadow-[0_-4px_16px_-4px_rgba(0,0,0,0.08)]">
            <button
              onClick={saveShippingPolicy}
              disabled={busy}
              className="h-10 px-6 rounded-xl bg-brand text-white text-sm font-bold hover:bg-brand-dark disabled:opacity-50 cursor-pointer"
            >
              택배·배송 설정 저장
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
