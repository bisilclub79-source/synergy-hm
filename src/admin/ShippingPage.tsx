import { useEffect, useState } from 'react';
import { won } from './api';
import { ORDER_STATUS_LABEL, type Courier, type FullShopSettings, type OrderRecord } from '../types';
import {
  bulkShipOrdersAdminFirestore,
  fetchAllOrdersAdmin,
  fetchShopSettings,
  saveShopSettingsFirestore,
  updateOrderAdminFirestore,
} from '../lib/firestoreStore';
import { NumericInput } from '../components/NumericInput';

const inputCls = 'w-full h-10 px-3 rounded-lg border border-gray-300 text-sm bg-white outline-none focus:border-brand';

export function ShippingPage() {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [settings, setSettings] = useState<FullShopSettings | null>(null);
  const [drafts, setDrafts] = useState<Record<string, { courier: string; trackingNo: string }>>({});
  const [tab, setTab] = useState<'pending' | 'shipped' | 'policy'>('pending');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const load = () => {
    fetchShopSettings()
      .then(async (s) => {
        const o = await fetchAllOrdersAdmin(s.shipping.couriers);
        setOrders(o);
        setSettings(s);
        const def = s.shipping.defaultCourier || 'cj';
        setDrafts(prev => {
          const next = { ...prev };
          o.filter(x => x.status === 'PAID' || x.status === 'PREPARING').forEach(x => {
            if (!next[x.orderId]) next[x.orderId] = { courier: x.shipment?.courier || def, trackingNo: x.shipment?.trackingNo || '' };
          });
          return next;
        });
      })
      .catch(e => setMsg(e.message));
  };

  useEffect(load, []);

  const toShip = orders.filter(o => o.status === 'PAID' || o.status === 'PREPARING');
  const shipped = orders.filter(o => o.status === 'SHIPPED' || o.status === 'DELIVERED');
  const enabledCouriers = (settings?.shipping.couriers ?? []).filter(c => c.enabled);

  const submitBulk = async () => {
    const items = Object.entries(drafts)
      .filter(([, d]) => d.trackingNo.trim())
      .map(([orderId, d]) => ({ orderId, courier: d.courier, trackingNo: d.trackingNo.trim() }));
    if (items.length === 0) { setMsg('송장번호를 1건 이상 입력하세요.'); return; }
    setBusy(true);
    setMsg('');
    try {
      const res = await bulkShipOrdersAdminFirestore(items);
      setMsg(`${res.updated}건 출고 처리되어 Firestore에 반영되었습니다.`);
      setDrafts({});
      load();
    } catch (e: any) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  };

  const markStatus = async (orderId: string, status: 'PREPARING' | 'DELIVERED') => {
    setBusy(true);
    try {
      await updateOrderAdminFirestore(orderId, { status });
      load();
    } catch (e: any) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  };

  const saveShippingPolicy = async () => {
    if (!settings) return;
    setBusy(true);
    setMsg('');
    try {
      const saved = await saveShopSettingsFirestore(settings);
      setSettings(saved);
      setMsg('택배사 및 배송비 정책이 Firestore에 저장되었습니다.');
    } catch (e: any) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  };

  const patchShip = <K extends keyof FullShopSettings['shipping']>(k: K, v: FullShopSettings['shipping'][K]) => {
    setSettings(s => (s ? { ...s, shipping: { ...s.shipping, [k]: v } } : s));
  };

  const updateCourier = (idx: number, patch: Partial<Courier>) => {
    if (!settings) return;
    patchShip('couriers', settings.shipping.couriers.map((c, i) => (i === idx ? { ...c, ...patch } : c)));
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">택배관리</h1>
        <p className="text-sm text-gray-500 mt-0.5">출고 대기 주문의 송장을 일괄 등록하고, 택배사와 배송비 정책을 Firestore에 저장합니다.</p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-gray-200">
        {([
          ['pending', `출고 대기 (${toShip.length})`],
          ['shipped', `배송중 · 완료 (${shipped.length})`],
          ['policy', '택배사 · 배송비 정책'],
        ] as const).map(([k, label]) => (
          <button
            key={k}
            onClick={() => { setTab(k); setMsg(''); }}
            className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${tab === k ? 'border-brand text-brand-dark' : 'border-transparent text-gray-500 hover:text-gray-900'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {msg && <div className="bg-brand-soft border border-brand/20 text-brand-dark text-sm rounded-xl px-4 py-3 font-medium">{msg}</div>}

      {tab === 'pending' && (
        <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-gray-500">송장번호를 입력하고 일괄 출고 버튼을 누르면 주문 상태가 <b>배송중</b>으로 변경됩니다.</div>
            <button onClick={submitBulk} disabled={busy || toShip.length === 0} className="h-9 px-4 rounded-xl bg-brand text-white text-xs font-bold hover:bg-brand-dark disabled:opacity-40">
              입력한 송장 일괄 출고
            </button>
          </div>
          {toShip.length === 0 ? (
            <div className="p-12 text-center text-sm text-gray-400">출고 대기 중인 주문이 없습니다.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-xs text-gray-500">
                  <tr>
                    <th className="text-left px-5 py-3 font-semibold">주문 / 상품</th>
                    <th className="text-left px-4 py-3 font-semibold">수령인 · 배송지</th>
                    <th className="text-left px-4 py-3 font-semibold">상태</th>
                    <th className="text-left px-4 py-3 font-semibold w-36">택배사</th>
                    <th className="text-left px-4 py-3 font-semibold w-52">송장번호</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {toShip.map(o => {
                    const d = drafts[o.orderId] ?? { courier: settings?.shipping.defaultCourier || 'cj', trackingNo: '' };
                    return (
                      <tr key={o.orderId}>
                        <td className="px-5 py-3.5">
                          <div className="font-medium text-gray-900">{o.orderName}</div>
                          <div className="font-mono text-[11px] text-gray-400">{o.orderId} · {won(o.totalAmount)}</div>
                        </td>
                        <td className="px-4 py-3.5 text-xs">
                          <div className="font-semibold text-gray-800">{o.customer.name} ({o.customer.phone})</div>
                          <div className="text-gray-500">({o.shippingAddress.zip}) {o.shippingAddress.address1} {o.shippingAddress.address2}</div>
                          {o.shippingAddress.memo && <div className="text-brand-dark mt-0.5">메모: {o.shippingAddress.memo}</div>}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="flex flex-col gap-1 items-start">
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-50 text-sky-700">{ORDER_STATUS_LABEL[o.status]}</span>
                            {o.status === 'PAID' && (
                              <button onClick={() => markStatus(o.orderId, 'PREPARING')} className="text-[11px] text-gray-500 hover:text-gray-900 underline">준비중 표시</button>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <select
                            value={d.courier}
                            onChange={e => setDrafts(p => ({ ...p, [o.orderId]: { ...d, courier: e.target.value } }))}
                            className="w-full h-9 px-2 rounded-lg border border-gray-300 text-xs bg-white"
                          >
                            {enabledCouriers.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}
                          </select>
                        </td>
                        <td className="px-4 py-3.5">
                          <input
                            value={d.trackingNo}
                            onChange={e => setDrafts(p => ({ ...p, [o.orderId]: { ...d, trackingNo: e.target.value } }))}
                            placeholder="송장번호 입력"
                            className="w-full h-9 px-3 rounded-lg border border-gray-300 text-xs font-mono"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'shipped' && (
        <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
          {shipped.length === 0 ? (
            <div className="p-12 text-center text-sm text-gray-400">배송중 또는 완료된 주문이 없습니다.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-xs text-gray-500">
                  <tr>
                    <th className="text-left px-5 py-3 font-semibold">주문 / 상품</th>
                    <th className="text-left px-4 py-3 font-semibold">수령인</th>
                    <th className="text-left px-4 py-3 font-semibold">택배사 · 송장번호</th>
                    <th className="text-left px-4 py-3 font-semibold">상태</th>
                    <th className="text-right px-5 py-3 font-semibold">처리</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {shipped.map(o => {
                    const cName = settings?.shipping.couriers.find(c => c.code === o.shipment?.courier)?.name ?? o.shipment?.courier;
                    return (
                      <tr key={o.orderId}>
                        <td className="px-5 py-3.5">
                          <div className="font-medium text-gray-900">{o.orderName}</div>
                          <div className="font-mono text-[11px] text-gray-400">{o.orderId}</div>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-gray-700">{o.customer.name} · {o.customer.phone}</td>
                        <td className="px-4 py-3.5 text-xs">
                          <span className="font-semibold text-gray-700 mr-2">{cName}</span>
                          {o.trackingUrl
                            ? <a href={o.trackingUrl} target="_blank" rel="noreferrer" className="font-mono text-brand underline">{o.shipment?.trackingNo}</a>
                            : <span className="font-mono">{o.shipment?.trackingNo}</span>}
                        </td>
                        <td className="px-4 py-3.5">
                          <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${o.status === 'DELIVERED' ? 'bg-emerald-100 text-emerald-800' : 'bg-emerald-50 text-emerald-700'}`}>
                            {ORDER_STATUS_LABEL[o.status]}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          {o.status === 'SHIPPED' && (
                            <button onClick={() => markStatus(o.orderId, 'DELIVERED')} disabled={busy} className="px-3 py-1.5 rounded-lg bg-gray-900 text-white text-xs font-semibold hover:bg-black">
                              배송완료 처리
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'policy' && settings && (
        <div className="space-y-5">
          <div className="bg-white border border-gray-200 rounded-2xl p-6 space-y-5">
            <h2 className="text-base font-bold text-gray-900">배송비 정책</h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <label className="block">
                <span className="block text-xs font-semibold text-gray-600 mb-1.5">기본 배송비 (원)</span>
                <NumericInput className={inputCls} value={settings.shipping.fee} onChange={val => patchShip('fee', val)} placeholder="0" />
              </label>
              <label className="block">
                <span className="block text-xs font-semibold text-gray-600 mb-1.5">무료배송 기준금액 (원)</span>
                <NumericInput className={inputCls} value={settings.shipping.freeThreshold} onChange={val => patchShip('freeThreshold', val)} placeholder="0" />
              </label>
              <label className="block">
                <span className="block text-xs font-semibold text-gray-600 mb-1.5">제주 추가 배송비 (원)</span>
                <NumericInput className={inputCls} value={settings.shipping.jejuExtraFee} onChange={val => patchShip('jejuExtraFee', val)} placeholder="0" />
              </label>
              <label className="block">
                <span className="block text-xs font-semibold text-gray-600 mb-1.5">반품 왕복 배송비 (원)</span>
                <NumericInput className={inputCls} value={settings.shipping.returnFee} onChange={val => patchShip('returnFee', val)} placeholder="0" />
              </label>
            </div>
            <label className="block">
              <span className="block text-xs font-semibold text-gray-600 mb-1.5">기본 택배사</span>
              <select className="h-10 px-3 rounded-lg border border-gray-300 text-sm bg-white" value={settings.shipping.defaultCourier} onChange={e => patchShip('defaultCourier', e.target.value)}>
                {settings.shipping.couriers.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="block text-xs font-semibold text-gray-600 mb-1.5">교환/반품 안내 문구</span>
              <textarea rows={2} className="w-full p-3 rounded-lg border border-gray-300 text-sm" value={settings.shipping.exchangeInfo} onChange={e => patchShip('exchangeInfo', e.target.value)} />
            </label>
          </div>

          <div className="bg-white border border-gray-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-gray-900">택배사 목록</h2>
                <p className="text-xs text-gray-400 mt-0.5">추적 URL의 <code>{'{no}'}</code> 자리에 송장번호가 자동으로 들어갑니다.</p>
              </div>
              <button
                type="button"
                onClick={() => patchShip('couriers', [...settings.shipping.couriers, { code: `c${Date.now().toString(36)}`, name: '', trackingUrl: '', enabled: true }])}
                className="text-xs font-bold text-brand"
              >
                + 택배사 추가
              </button>
            </div>
            <div className="space-y-2.5">
              {settings.shipping.couriers.map((c, idx) => (
                <div key={idx} className="grid sm:grid-cols-[auto_110px_140px_1fr_auto] gap-2 items-center">
                  <input type="checkbox" checked={c.enabled} onChange={e => updateCourier(idx, { enabled: e.target.checked })} className="accent-brand w-4 h-4" />
                  <input className={inputCls} placeholder="코드" value={c.code} onChange={e => updateCourier(idx, { code: e.target.value })} />
                  <input className={inputCls} placeholder="택배사명" value={c.name} onChange={e => updateCourier(idx, { name: e.target.value })} />
                  <input className={inputCls} placeholder="https://...{no}" value={c.trackingUrl} onChange={e => updateCourier(idx, { trackingUrl: e.target.value })} />
                  <button type="button" onClick={() => patchShip('couriers', settings.shipping.couriers.filter((_, i) => i !== idx))} className="px-3 h-10 rounded-lg border border-gray-200 text-xs text-red-500">삭제</button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end">
            <button onClick={saveShippingPolicy} disabled={busy} className="h-11 px-6 rounded-xl bg-brand text-white text-sm font-bold hover:bg-brand-dark disabled:opacity-50">
              택배·배송 설정 저장
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
