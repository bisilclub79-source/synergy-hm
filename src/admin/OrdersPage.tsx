import { useEffect, useMemo, useState } from 'react';
import { won } from './api';
import { ORDER_STATUS_LABEL, type Courier, type OrderRecord, type OrderStatus } from '../types';
import { fetchAllOrdersAdmin, fetchShopSettings, updateOrderAdminFirestore } from '../lib/firestoreStore';

const STATUS_BADGE: Record<OrderStatus, string> = {
  READY: 'bg-gray-100 text-gray-600',
  VIRTUAL_ACCOUNT_ISSUED: 'bg-amber-50 text-amber-700',
  PAID: 'bg-sky-50 text-sky-700',
  PREPARING: 'bg-indigo-50 text-indigo-700',
  SHIPPED: 'bg-emerald-50 text-emerald-700',
  DELIVERED: 'bg-emerald-100 text-emerald-800',
  CANCELLED: 'bg-red-50 text-red-600',
  FAILED: 'bg-red-50 text-red-600',
};

const TABS: { id: 'ALL' | OrderStatus; label: string }[] = [
  { id: 'ALL', label: '전체' },
  { id: 'PAID', label: '결제완료' },
  { id: 'PREPARING', label: '배송준비중' },
  { id: 'SHIPPED', label: '배송중' },
  { id: 'DELIVERED', label: '배송완료' },
  { id: 'CANCELLED', label: '취소/환불' },
];

export function OrdersPage() {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [couriers, setCouriers] = useState<Courier[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState<'ALL' | OrderStatus>('ALL');
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState<OrderRecord | null>(null);

  const load = () => {
    setLoading(true);
    fetchShopSettings()
      .then(async (s) => {
        const list = await fetchAllOrdersAdmin(s.shipping.couriers);
        setCouriers(s.shipping.couriers);
        setOrders(list);
        setSelected((cur) => (cur ? list.find((x) => x.orderId === cur.orderId) ?? null : null));
        setErr('');
      })
      .catch((e) => setErr(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return orders.filter(o => {
      if (tab !== 'ALL' && o.status !== tab) return false;
      if (!s) return true;
      return (
        o.orderId.toLowerCase().includes(s) ||
        o.orderName.toLowerCase().includes(s) ||
        o.customer.name.toLowerCase().includes(s) ||
        o.customer.phone.toLowerCase().includes(s) ||
        (o.shipment?.trackingNo ?? '').toLowerCase().includes(s)
      );
    });
  }, [orders, tab, q]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">주문관리</h1>
        <p className="text-sm text-gray-500 mt-0.5">Firestore에 보관된 고객 주문 내역 확인, 상태 변경, 송장 등록 및 취소/환불을 처리합니다.</p>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {TABS.map(t => {
          const count = t.id === 'ALL' ? orders.length : orders.filter(o => o.status === t.id).length;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`h-9 px-3.5 rounded-full text-xs font-semibold border transition-colors ${tab === t.id ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}`}
            >
              {t.label} <span className="opacity-70 ml-1">{count}</span>
            </button>
          );
        })}
      </div>

      <div className="bg-white border border-gray-200 rounded-2xl p-4 flex gap-3">
        <input
          value={q}
          onChange={e => setQ(e.target.value)}
          placeholder="주문번호, 주문자, 휴대폰, 상품명, 송장번호 검색…"
          className="flex-1 h-10 px-3.5 rounded-lg border border-gray-300 text-sm outline-none focus:border-brand"
        />
        <button onClick={load} className="h-10 px-4 rounded-lg border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50">새로고침</button>
      </div>

      {err && <div className="text-sm text-red-600">{err}</div>}

      <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-gray-400">Firestore에서 주문 내역 불러오는 중…</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-gray-400">해당하는 주문이 없습니다.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs text-gray-500">
                <tr>
                  <th className="text-left px-5 py-3 font-semibold">주문번호 / 일시</th>
                  <th className="text-left px-4 py-3 font-semibold">주문 상품</th>
                  <th className="text-left px-4 py-3 font-semibold">주문자</th>
                  <th className="text-right px-4 py-3 font-semibold">결제금액</th>
                  <th className="text-left px-4 py-3 font-semibold">상태</th>
                  <th className="text-left px-4 py-3 font-semibold">송장번호</th>
                  <th className="text-right px-5 py-3 font-semibold">관리</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.map(o => (
                  <tr key={o.orderId} className="hover:bg-gray-50">
                    <td className="px-5 py-3.5">
                      <div className="font-mono text-xs text-gray-700">{o.orderId}</div>
                      <div className="text-[11px] text-gray-400 mt-0.5">{new Date(o.createdAt).toLocaleString('ko-KR')}</div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-medium text-gray-900">{o.orderName}</div>
                      <div className="text-[11px] text-gray-400">{o.payMethod} · {o.mode === 'mock' ? '테스트' : 'PortOne'}</div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="text-gray-800">{o.customer.name}</div>
                      <div className="text-[11px] text-gray-400">{o.customer.phone}</div>
                    </td>
                    <td className="px-4 py-3.5 text-right font-bold whitespace-nowrap">{won(o.totalAmount)}</td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${STATUS_BADGE[o.status]}`}>
                        {ORDER_STATUS_LABEL[o.status]}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-gray-600 font-mono">
                      {o.shipment?.trackingNo ? (
                        o.trackingUrl
                          ? <a href={o.trackingUrl} target="_blank" rel="noreferrer" className="text-brand underline">{o.shipment.trackingNo}</a>
                          : o.shipment.trackingNo
                      ) : <span className="text-gray-300">-</span>}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        onClick={() => setSelected(o)}
                        className="px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700 hover:border-brand hover:text-brand-dark"
                      >
                        상세
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selected && (
        <OrderDetailModal
          order={selected}
          couriers={couriers}
          onClose={() => setSelected(null)}
          onChanged={load}
        />
      )}
    </div>
  );
}

function OrderDetailModal({
  order, couriers, onClose, onChanged,
}: {
  order: OrderRecord;
  couriers: Courier[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const [status, setStatus] = useState<OrderStatus>(order.status);
  const [courier, setCourier] = useState(order.shipment?.courier || couriers.find(c => c.enabled)?.code || 'cj');
  const [trackingNo, setTrackingNo] = useState(order.shipment?.trackingNo || '');
  const [memo, setMemo] = useState(order.adminMemo || '');
  const [cancelReason, setCancelReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const save = async () => {
    setBusy(true);
    setMsg('');
    try {
      await updateOrderAdminFirestore(order.orderId, {
        status,
        adminMemo: memo,
        shipment: trackingNo.trim() ? { courier, trackingNo: trackingNo.trim() } : undefined,
      });
      setMsg('Firestore에 저장되었습니다.');
      onChanged();
    } catch (e: any) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    if (!confirm('이 주문을 취소/환불 처리하시겠습니까?')) return;
    setBusy(true);
    setMsg('');
    try {
      await updateOrderAdminFirestore(order.orderId, {
        cancel: { reason: cancelReason || '관리자 취소' },
      });
      setMsg('취소 처리되었습니다.');
      onChanged();
    } catch (e: any) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="px-6 h-14 border-b border-gray-200 flex items-center justify-between shrink-0">
          <div>
            <span className="font-bold text-gray-900">주문 상세</span>
            <span className="ml-2 font-mono text-xs text-gray-400">{order.orderId}</span>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-full hover:bg-gray-100 flex items-center justify-center text-gray-500">✕</button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6 text-sm">
          <div className="grid sm:grid-cols-2 gap-4 bg-gray-50 rounded-xl p-4 text-xs">
            <div className="space-y-1">
              <div className="font-bold text-gray-900 mb-1.5">주문자</div>
              <div>{order.customer.name} · {order.customer.phone}</div>
              <div className="text-gray-500">{order.customer.email}</div>
            </div>
            <div className="space-y-1">
              <div className="font-bold text-gray-900 mb-1.5">배송지</div>
              <div>({order.shippingAddress.zip}) {order.shippingAddress.address1} {order.shippingAddress.address2}</div>
              {order.shippingAddress.memo && <div className="text-gray-500">메모: {order.shippingAddress.memo}</div>}
            </div>
          </div>

          <div>
            <div className="text-xs font-bold text-gray-700 mb-2">주문 상품</div>
            <div className="border border-gray-200 rounded-xl divide-y divide-gray-100">
              {order.items.map((it, i) => (
                <div key={i} className="px-4 py-2.5 flex justify-between text-xs">
                  <span className="text-gray-800">{it.name} × {it.qty}</span>
                  <span className="font-semibold">{won(it.unitPrice * it.qty)}</span>
                </div>
              ))}
              <div className="px-4 py-2.5 bg-gray-50 flex justify-between text-xs text-gray-500">
                <span>상품 {won(order.subtotal)} + 배송비 {won(order.shipping)}</span>
                <span className="font-bold text-gray-900 text-sm">총 {won(order.totalAmount)}</span>
              </div>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="block text-xs font-semibold text-gray-600 mb-1">주문 상태</span>
              <select
                value={status}
                onChange={e => setStatus(e.target.value as OrderStatus)}
                disabled={order.status === 'CANCELLED'}
                className="w-full h-10 px-3 rounded-lg border border-gray-300 text-sm bg-white"
              >
                {(['READY', 'VIRTUAL_ACCOUNT_ISSUED', 'PAID', 'PREPARING', 'SHIPPED', 'DELIVERED', 'FAILED'] as OrderStatus[]).map(s => (
                  <option key={s} value={s}>{ORDER_STATUS_LABEL[s]}</option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-[120px_1fr] gap-2">
              <label className="block">
                <span className="block text-xs font-semibold text-gray-600 mb-1">택배사</span>
                <select value={courier} onChange={e => setCourier(e.target.value)} className="w-full h-10 px-2 rounded-lg border border-gray-300 text-xs bg-white">
                  {couriers.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="block text-xs font-semibold text-gray-600 mb-1">송장번호</span>
                <input value={trackingNo} onChange={e => setTrackingNo(e.target.value)} placeholder="숫자만 입력" className="w-full h-10 px-3 rounded-lg border border-gray-300 text-sm" />
              </label>
            </div>
          </div>

          <label className="block">
            <span className="block text-xs font-semibold text-gray-600 mb-1">관리자 메모</span>
            <textarea rows={2} value={memo} onChange={e => setMemo(e.target.value)} className="w-full p-3 rounded-lg border border-gray-300 text-sm" />
          </label>

          {order.status !== 'CANCELLED' && (
            <div className="border-t border-gray-100 pt-4 flex flex-wrap gap-2 items-center">
              <input value={cancelReason} onChange={e => setCancelReason(e.target.value)} placeholder="취소 사유 (선택)" className="flex-1 min-w-[180px] h-9 px-3 rounded-lg border border-gray-300 text-xs" />
              <button type="button" onClick={cancel} disabled={busy} className="h-9 px-4 rounded-lg border border-red-200 text-red-600 text-xs font-bold hover:bg-red-50">
                주문 취소 / 환불
              </button>
            </div>
          )}

          {order.history && order.history.length > 0 && (
            <div className="border-t border-gray-100 pt-4">
              <div className="text-xs font-bold text-gray-700 mb-2">처리 이력</div>
              <ul className="space-y-1.5 text-xs text-gray-500">
                {order.history.map((h, i) => (
                  <li key={i} className="flex justify-between gap-2">
                    <span><b>{ORDER_STATUS_LABEL[h.status]}</b>{h.note ? ` · ${h.note}` : ''}</span>
                    <span className="text-gray-400">{new Date(h.at).toLocaleString('ko-KR')}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {msg && <div className="text-xs font-semibold text-brand-dark">{msg}</div>}
        </div>

        <div className="px-6 py-4 border-t border-gray-200 flex justify-end gap-2 bg-gray-50 shrink-0">
          <button onClick={onClose} className="h-10 px-4 rounded-xl border border-gray-300 text-sm font-semibold text-gray-700 bg-white">닫기</button>
          <button onClick={save} disabled={busy} className="h-10 px-6 rounded-xl bg-brand text-white text-sm font-bold hover:bg-brand-dark disabled:opacity-50">변경 저장</button>
        </div>
      </div>
    </div>
  );
}
