import { useEffect, useState } from 'react';
import { Database, HardDrive, ImagePlus, Minimize2, RefreshCw } from 'lucide-react';
import { won } from './api';
import { ORDER_STATUS_LABEL, type CatalogItem, type OrderRecord, type OrderStatus } from '../types';
import {
  fetchAllOrdersAdmin,
  fetchAllProductsAdmin,
  fetchShopSettings,
  fetchUsersCountAdmin,
  optimizeExistingProductImages,
  type StorageMigrationProgress,
} from '../lib/firestoreStore';
import {
  formatBytes,
  isFirebaseStorageUrl,
  isOptimizedStorageImageUrl,
} from '../lib/firebaseStorage';
import { requiresV8DetailPosters } from '../catalog';
import { hasSevenDetailPosters } from '../lib/detailBanners';
import {
  batchGenerateSevenDetailPosters,
  type DetailBatchProgress,
} from '../lib/detailPosterGenerator';
import { FirebaseSyncPanel } from '../components/FirebaseSyncPanel';

export type AdminTab = 'dashboard' | 'products' | 'orders' | 'customers' | 'shipping' | 'settings';

interface DashStats {
  ordersToday: number;
  revenueToday: number;
  revenueTotal: number;
  toShip: number;
  shipping: number;
  products: number;
  productsActive: number;
  productsNoPrice: number;
  productsUnverified: number;
  storageImagesCount: number;
  withImageCount: number;
  optimizedImagesCount: number;
  detailSevenCount: number;
  allProducts: CatalogItem[];
  usersCount: number;
  recentOrders: OrderRecord[];
  paymentLive: boolean;
}

export function DashboardPage({ onNav }: { onNav: (tab: AdminTab) => void }) {
  const [data, setData] = useState<DashStats | null>(null);
  const [err, setErr] = useState('');
  const [notice, setNotice] = useState('');
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchProg, setBatchProg] = useState<DetailBatchProgress | null>(null);
  const [optBusy, setOptBusy] = useState(false);
  const [optProg, setOptProg] = useState<StorageMigrationProgress | null>(null);

  const load = () => {
    setErr('');
    Promise.all([
      fetchAllProductsAdmin(),
      fetchAllOrdersAdmin(),
      fetchShopSettings(),
      fetchUsersCountAdmin(),
    ])
      .then(([products, orders, settings, usersCount]) => {
        const today = new Date().toISOString().slice(0, 10);
        const paidStatuses: OrderStatus[] = ['PAID', 'PREPARING', 'SHIPPED', 'DELIVERED'];
        const paid = orders.filter((o) => paidStatuses.includes(o.status));
        setData({
          ordersToday: orders.filter((o) => o.createdAt.startsWith(today)).length,
          revenueToday: paid
            .filter((o) => (o.paidAt ?? o.createdAt).startsWith(today))
            .reduce((a, o) => a + o.totalAmount, 0),
          revenueTotal: paid.reduce((a, o) => a + o.totalAmount, 0),
          toShip: orders.filter((o) => o.status === 'PAID' || o.status === 'PREPARING').length,
          shipping: orders.filter((o) => o.status === 'SHIPPED').length,
          products: products.length,
          productsActive: products.filter((p: CatalogItem) => p.status === 'active').length,
          productsNoPrice: products.filter(
            (p: CatalogItem) => p.price <= 0 && p.status !== 'hidden',
          ).length,
          productsUnverified: products.filter((p: CatalogItem) => p.legalType === 'unverified')
            .length,
          storageImagesCount: products.filter((p: CatalogItem) =>
            isFirebaseStorageUrl(p.imageUrl),
          ).length,
          withImageCount: products.filter((p: CatalogItem) => Boolean(p.imageUrl)).length,
          optimizedImagesCount: products.filter((p: CatalogItem) =>
            isOptimizedStorageImageUrl(p.imageUrl),
          ).length,
          detailSevenCount: products.filter((p: CatalogItem) =>
            hasSevenDetailPosters(p.gallery, requiresV8DetailPosters(p.id)),
          ).length,
          allProducts: products,
          usersCount,
          recentOrders: orders.slice(0, 8),
          paymentLive: settings.paymentMode === 'portone',
        });
      })
      .catch((e) => setErr(e?.message || '대시보드 데이터를 불러오지 못했습니다.'));
  };

  useEffect(load, []);

  const handleBatchSevenPosters = async () => {
    if (!data || data.allProducts.length === 0) return;
    setBatchBusy(true);
    setErr('');
    setNotice('');
    try {
      const res = await batchGenerateSevenDetailPosters(
        data.allProducts,
        (p) => setBatchProg(p),
        { forceRegenerateAll: data.detailSevenCount >= data.products },
      );
      setNotice(
        `상세페이지 7장 이미지 생성 및 Firebase Storage 저장 완료! (신규·업데이트 ${res.migrated}개 제품 · 기존 7장 보유 ${res.skipped}개 · 실패 ${res.failed}개)`,
      );
      load();
    } catch (e: any) {
      setErr(e?.message || '상세페이지 7장 이미지 일괄 저장 중 오류가 발생했습니다.');
    } finally {
      setBatchBusy(false);
    }
  };

  const handleOptimizeImages = async () => {
    if (!data || data.allProducts.length === 0) return;
    setOptBusy(true);
    setErr('');
    setNotice('');
    try {
      const res = await optimizeExistingProductImages(
        data.allProducts,
        (p) => setOptProg(p),
        { force: data.optimizedImagesCount >= data.withImageCount && data.withImageCount > 0 },
      );
      const orig = res.totalOriginalBytes ?? 0;
      const comp = res.totalCompressedBytes ?? 0;
      const savedPct = orig > 0 ? Math.max(0, Math.round(((orig - comp) / orig) * 100)) : 0;
      const sizeText =
        orig > 0 ? ` · 용량 ${formatBytes(orig)} → ${formatBytes(comp)} (${savedPct}% 절감)` : '';
      setNotice(
        `대표 이미지 WebP 용량 압축 완료! (압축 ${res.migrated}개 · 완료됨 ${res.skipped}개 · 실패 ${res.failed}개${sizeText})`,
      );
      load();
    } catch (e: any) {
      setErr(e?.message || '대표 이미지 용량 압축 중 오류가 발생했습니다.');
    } finally {
      setOptBusy(false);
    }
  };

  if (err && !data) return <div className="p-6 text-sm text-red-600">{err}</div>;
  if (!data)
    return (
      <div className="p-6 text-sm text-gray-400">Firestore에서 운영 현황을 불러오는 중…</div>
    );

  const cards = [
    {
      label: '오늘 주문',
      value: `${data.ordersToday}건`,
      sub: `오늘 매출 ${won(data.revenueToday)} · 가입고객 ${data.usersCount}명`,
      tab: 'orders' as AdminTab,
    },
    {
      label: '가입 고객',
      value: `${data.usersCount}명`,
      sub: '회원 · 비회원 가격 자격 관리',
      tab: 'customers' as AdminTab,
    },
    {
      label: '출고 대기',
      value: `${data.toShip}건`,
      sub: `배송중 ${data.shipping}건`,
      tab: 'shipping' as AdminTab,
      accent: data.toShip > 0,
    },
    {
      label: 'Firestore 제품',
      value: `${data.products}개`,
      sub: `누적 매출 ${won(data.revenueTotal)} · 상세 7장 ${data.detailSevenCount}/${data.products}`,
      tab: 'products' as AdminTab,
    },
  ];

  const batchPct =
    batchProg && batchProg.total > 0
      ? Math.min(100, Math.round((batchProg.done / batchProg.total) * 100))
      : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">대시보드</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Firebase Firestore 및 Storage에 보관된 제품·상세페이지 이미지·주문 현황을 실시간으로 확인합니다.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
          <button
            onClick={() => onNav('settings')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border bg-emerald-50 text-emerald-700 border-emerald-200"
          >
            <Database className="w-3.5 h-3.5" />
            Firestore 연결됨
          </button>
          <button
            onClick={() => onNav('products')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border bg-brand-soft text-brand-dark border-brand/25"
          >
            <HardDrive className="w-3.5 h-3.5" />
            상세 7장 Storage {data.detailSevenCount}/{data.products}
          </button>
          <button
            onClick={load}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            새로고침
          </button>
        </div>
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

      {(data.products === 0 || data.storageImagesCount === 0) && (
        <FirebaseSyncPanel compact onCompleted={load} />
      )}

      {data.withImageCount > 0 && (data.optimizedImagesCount < data.withImageCount || optBusy) && (
        <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-sm font-bold text-emerald-950">
                대표 제품 이미지 WebP 경량화 ({data.optimizedImagesCount} / {data.withImageCount}개 완료)
              </div>
              <p className="text-xs text-emerald-900/75">
                기존 제품 사진을 600px 초경량 WebP로 압축해 모바일 로딩 속도를 크게 높이고 기존 원본 파일은 자동 정리합니다.
              </p>
            </div>
            <button
              type="button"
              onClick={handleOptimizeImages}
              disabled={optBusy || batchBusy}
              className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap"
            >
              {optBusy ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Minimize2 className="w-3.5 h-3.5" />
              )}
              {optBusy ? 'WebP 용량 압축 중…' : '기존 제품 이미지 일괄 압축 (WebP)'}
            </button>
          </div>
          {optBusy && optProg && (
            <div className="space-y-1.5 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-emerald-900">
                <span className="truncate">{optProg.currentName}</span>
                <span className="font-mono tabular-nums shrink-0">
                  {optProg.done}/{optProg.total}
                  {optProg.totalOriginalBytes && optProg.totalOriginalBytes > 0
                    ? ` · ${formatBytes(optProg.totalOriginalBytes)} → ${formatBytes(optProg.totalCompressedBytes ?? 0)}`
                    : ''}
                </span>
              </div>
              <div className="h-2 rounded-full bg-white overflow-hidden">
                <div
                  className="h-full bg-emerald-600 transition-all duration-200"
                  style={{
                    width: `${optProg.total > 0 ? Math.min(100, Math.round((optProg.done / optProg.total) * 100)) : 0}%`,
                  }}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {data.products > 0 && (data.detailSevenCount < data.products || batchBusy) && (
        <div className="bg-white border border-gray-200 rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-sm font-bold text-gray-900">
                제품별 7장 상세페이지 이미지 Firebase Storage 보관 ({data.detailSevenCount} /{' '}
                {data.products}개 완료)
              </div>
              <p className="text-xs text-gray-500">
                웹 조사로 보강된 제품 상세정보를 Firestore에 반영하고, 7장 미만 제품의 상세페이지를
                7장씩 고해상도 이미지(.webp)로 제작하여 Firebase Storage에 영구 저장합니다.
              </p>
            </div>
            <button
              type="button"
              onClick={handleBatchSevenPosters}
              disabled={batchBusy}
              className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-gray-900 text-white text-xs font-bold hover:bg-black disabled:opacity-50 whitespace-nowrap"
            >
              {batchBusy ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ImagePlus className="w-3.5 h-3.5" />
              )}
              {batchBusy
                ? '7장씩 생성 · Firebase 저장 중…'
                : '전체 제품 상세페이지(7장씩) 제작 · Firebase 저장'}
            </button>
          </div>
          {batchBusy && batchProg && (
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-xs font-semibold text-gray-700">
                <span className="truncate">{batchProg.currentName}</span>
                <span className="font-mono tabular-nums shrink-0">
                  {batchProg.done}/{batchProg.total} ({batchPct}%)
                </span>
              </div>
              <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
                <div
                  className="h-full bg-brand transition-all duration-200"
                  style={{ width: `${batchPct}%` }}
                />
              </div>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c) => (
          <button
            key={c.label}
            onClick={() => onNav(c.tab)}
            className="text-left bg-white border border-gray-200 hover:border-brand rounded-2xl p-5 transition-colors"
          >
            <div className="text-xs font-semibold text-gray-500">{c.label}</div>
            <div
              className={`text-2xl font-extrabold mt-2 tabular-nums ${
                c.accent ? 'text-brand-dark' : 'text-gray-900'
              }`}
            >
              {c.value}
            </div>
            <div className="text-xs text-gray-400 mt-1.5">{c.sub}</div>
          </button>
        ))}
      </div>

      {(data.productsNoPrice > 0 || data.productsUnverified > 0) && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm text-amber-900">
            <b>확인 필요 제품:</b> 가격 미확인 {data.productsNoPrice}개 · 라벨 확인 필요{' '}
            {data.productsUnverified}개
          </div>
          <button
            onClick={() => onNav('products')}
            className="px-4 py-2 rounded-lg bg-amber-600 text-white text-xs font-bold hover:bg-amber-700"
          >
            제품관리로 이동
          </button>
        </div>
      )}

      <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
          <h2 className="text-sm font-bold text-gray-900">최근 주문</h2>
          <button
            onClick={() => onNav('orders')}
            className="text-xs font-semibold text-brand hover:underline"
          >
            전체 보기
          </button>
        </div>
        {data.recentOrders.length === 0 ? (
          <div className="p-10 text-center text-sm text-gray-400">아직 접수된 주문이 없습니다.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs text-gray-500">
                <tr>
                  <th className="text-left px-6 py-3 font-semibold">주문번호</th>
                  <th className="text-left px-4 py-3 font-semibold">상품</th>
                  <th className="text-left px-4 py-3 font-semibold">주문자</th>
                  <th className="text-right px-4 py-3 font-semibold">금액</th>
                  <th className="text-left px-4 py-3 font-semibold">상태</th>
                  <th className="text-right px-6 py-3 font-semibold">일시</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {data.recentOrders.map((o) => (
                  <tr
                    key={o.orderId}
                    className="hover:bg-gray-50 cursor-pointer"
                    onClick={() => onNav('orders')}
                  >
                    <td className="px-6 py-3 font-mono text-xs text-gray-500">{o.orderId}</td>
                    <td className="px-4 py-3 font-medium text-gray-900">{o.orderName}</td>
                    <td className="px-4 py-3 text-gray-600">{o.customer.name}</td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">
                      {won(o.totalAmount)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-gray-100 text-gray-700">
                        {o.status === 'PAID' ? '배송준비중' : ORDER_STATUS_LABEL[o.status]}
                      </span>
                    </td>
                    <td className="px-6 py-3 text-right text-xs text-gray-400">
                      {new Date(o.createdAt).toLocaleString('ko-KR')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
