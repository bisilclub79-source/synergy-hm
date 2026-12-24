import { useEffect, useMemo, useState } from 'react';
import { CloudUpload, Database, Download, HardDrive, Image as ImageIcon, ImagePlus, Minimize2, Plus, RefreshCw } from 'lucide-react';
import { won } from './api';
import {
  CATEGORIES, LEGAL_TYPES,
  type CatalogItem, type Category, type ConcernTag, type ExposedMemberPriceType,
  type LegalType, type MemberTier, type PricingDisplaySettings, type ProductStatus,
  type ProductTierPriceRule,
} from '../types';
import { CONCERN_LABEL, CONCERN_ORDER, LEGAL_COLOR, LEGAL_LABEL, requiresV8DetailPosters } from '../catalog';
import {
  applyOfficialMemberPricesAdmin,
  deleteProductFirestore,
  fetchAllProductsAdmin,
  fetchShopSettings,
  migrateProductImagesToStorage,
  optimizeExistingProductImages,
  saveProductFirestore,
  seedCatalogToFirestore,
  syncAllCatalogAndImagesToFirebase,
  updateProductPricesBatchAdmin,
  type StorageMigrationProgress,
} from '../lib/firestoreStore';
import {
  calculateDiscountedPrice,
  clampDiscountRate,
  DEFAULT_PRICING_DISPLAY,
  DEFAULT_TIER_DISCOUNT_RATES,
  formatTierRuleBenefit,
  getCommonMemberPolicy,
  getTierRules,
  MEMBER_TIERS,
  MEMBERSHIP_STAGE_LABEL,
  MEMBERSHIP_STAGE_SHORT_LABEL,
  resolveAllTierPrices,
  resolveExposedMemberPrice,
  sanitizeProductTierPricing,
} from '../lib/pricing';
import { OFFICIAL_MEMBER_PRICES } from '../data';
import {
  formatBytes,
  isFirebaseStorageUrl,
  isOptimizedStorageImageUrl,
  uploadProductImage,
} from '../lib/firebaseStorage';
import { getDetailPosterCount, hasSevenDetailPosters, isAutoDetailPosterUrl } from '../lib/detailBanners';
import {
  batchGenerateSevenDetailPosters,
  generateAndUploadDetailPosters,
  generateDetailPosterBlobs,
} from '../lib/detailPosterGenerator';
import { FirebaseSyncPanel } from '../components/FirebaseSyncPanel';
import { NumericInput, OptionalNumericInput } from '../components/NumericInput';
import { StickyScrollTable } from './StickyScrollTable';

const CAT_LABEL: Record<Category, string> = {
  'Core Nutrition': '코어 뉴트리션',
  'Fitness': '피트니스',
  'Skincare & Beauty': '스킨케어 & 뷰티',
  'Weight Management': '체중 관리',
  'Microbiome': '마이크로바이옴',
  "L'amara": '라마라',
  'Package': '제품 패키지',
  'Accessories': '판매보조용품',
};

const STATUS_LABEL: Record<ProductStatus, string> = { active: '판매중', soldout: '품절', hidden: '숨김' };
const STATUS_COLOR: Record<ProductStatus, string> = {
  active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  soldout: 'bg-amber-50 text-amber-700 border-amber-200',
  hidden: 'bg-gray-100 text-gray-500 border-gray-200',
};

const inputCls = 'w-full h-10 px-3 rounded-lg border border-gray-300 text-sm text-gray-900 bg-white outline-none focus:border-brand focus:ring-2 focus:ring-brand/20';
const textareaCls = 'w-full p-3 rounded-lg border border-gray-300 text-sm text-gray-900 bg-white outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 leading-relaxed';

const emptyItem = (nextOrder: number): CatalogItem => ({
  id: '',
  name: '',
  englishName: '',
  price: 0,
  memberPrice: 0,
  exposedMemberPriceType: 'common',
  exposedMemberPrice: 0,
  exposedMemberDiscountRate: 0,
  category: 'Core Nutrition',
  legalType: 'health',
  status: 'active',
  sortOrder: nextOrder,
  imageUrl: '',
  imageStoragePath: '',
  gallery: [],
  badge: '',
  spec: '',
  headline: '',
  targets: [],
  ingredients: [],
  claims: [],
  features: [],
  usage: '',
  nutrition: [],
  faq: [],
  cautions: [],
  verify: [],
  components: [],
  crossSell: [],
  concerns: [],
  keywords: [],
});

const linesToArr = (s: string) => s.split('\n').map(v => v.trim()).filter(Boolean);
const arrToLines = (a?: string[]) => (a ?? []).join('\n');

type EditorTab = 'basic' | 'media' | 'detail' | 'search' | 'internal';

export function ProductsPage() {
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [notice, setNotice] = useState('');
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string>('ALL');
  const [filter, setFilter] = useState<'all' | 'underSevenDetail' | 'noPrice' | 'noMemberPrice' | 'unverified' | 'hidden' | 'externalImg'>('all');
  const [editing, setEditing] = useState<{ item: CatalogItem; isNew: boolean } | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [migProgress, setMigProgress] = useState<StorageMigrationProgress | null>(null);
  const [quickPriceMode, setQuickPriceMode] = useState(false);
  const [pricingDisplay, setPricingDisplay] = useState<PricingDisplaySettings>(DEFAULT_PRICING_DISPLAY);
  const [priceDrafts, setPriceDrafts] = useState<
    Record<
      string,
      {
        price: number;
        memberPrice: number;
        exposedMemberPriceType: ExposedMemberPriceType;
        exposedMemberPrice: number;
        exposedMemberDiscountRate: number;
        tierPricing?: CatalogItem['tierPricing'];
      }
    >
  >({});

  const load = () => {
    setLoading(true);
    Promise.all([
      fetchAllProductsAdmin(),
      fetchShopSettings().catch(() => null),
    ])
      .then(([list, settings]) => {
        setItems(list);
        if (settings?.pricingDisplay) {
          setPricingDisplay(settings.pricingDisplay);
        }
        const drafts: Record<
          string,
          {
            price: number;
            memberPrice: number;
            exposedMemberPriceType: ExposedMemberPriceType;
            exposedMemberPrice: number;
            exposedMemberDiscountRate: number;
            tierPricing?: CatalogItem['tierPricing'];
          }
        > = {};
        list.forEach((it) => {
          drafts[it.id] = {
            price: it.price || 0,
            memberPrice: it.memberPrice || 0,
            exposedMemberPriceType: it.exposedMemberPriceType ?? 'common',
            exposedMemberPrice: it.exposedMemberPrice || 0,
            exposedMemberDiscountRate: clampDiscountRate(it.exposedMemberDiscountRate ?? 0),
            tierPricing: it.tierPricing ? structuredClone(it.tierPricing) : undefined,
          };
        });
        setPriceDrafts(drafts);
        setErr('');
      })
      .catch(e => setErr(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const storageCount = useMemo(() => items.filter((i) => isFirebaseStorageUrl(i.imageUrl)).length, [items]);
  const withImageCount = useMemo(() => items.filter((i) => Boolean(i.imageUrl)).length, [items]);
  const optimizedCount = useMemo(
    () => items.filter((i) => isOptimizedStorageImageUrl(i.imageUrl)).length,
    [items],
  );
  const detailPosterCount = useMemo(
    () => items.filter((i) => hasSevenDetailPosters(i.gallery, requiresV8DetailPosters(i.id))).length,
    [items],
  );
  const underSevenCount = items.length - detailPosterCount;
  const globalTierRules = useMemo(() => getTierRules(pricingDisplay), [pricingDisplay]);

  const changedPrices = useMemo(() => {
    return items
      .filter((it) => {
        const d = priceDrafts[it.id];
        if (!d) return false;
        const origType = it.exposedMemberPriceType ?? 'common';
        const origTiersJson = JSON.stringify(sanitizeProductTierPricing(it.tierPricing) ?? null);
        const draftTiersJson = JSON.stringify(sanitizeProductTierPricing(d.tierPricing) ?? null);
        return (
          (d.price || 0) !== (it.price || 0) ||
          (d.memberPrice || 0) !== (it.memberPrice || 0) ||
          d.exposedMemberPriceType !== origType ||
          (d.exposedMemberPrice || 0) !== (it.exposedMemberPrice || 0) ||
          clampDiscountRate(d.exposedMemberDiscountRate) !== clampDiscountRate(it.exposedMemberDiscountRate ?? 0) ||
          origTiersJson !== draftTiersJson
        );
      })
      .map((it) => {
        const d = priceDrafts[it.id];
        return {
          id: it.id,
          price: d.price || 0,
          memberPrice: d.memberPrice || 0,
          exposedMemberPriceType: d.exposedMemberPriceType,
          exposedMemberPrice: d.exposedMemberPrice || 0,
          exposedMemberDiscountRate: clampDiscountRate(d.exposedMemberDiscountRate),
          tierPricing: sanitizeProductTierPricing(d.tierPricing),
        };
      });
  }, [items, priceDrafts]);

  const handleSaveQuickPrices = async () => {
    if (changedPrices.length === 0) return;
    setSyncing(true);
    setErr('');
    setNotice('');
    try {
      const updatedCount = await updateProductPricesBatchAdmin(changedPrices);
      setNotice(`${updatedCount}개 제품의 일반가 · 이글스 가격 · 등급별(베이직·웰컴·프리미엄·VIP) 회원가가 Firestore에 일괄 저장되었습니다.`);
      setQuickPriceMode(false);
      load();
    } catch (e: any) {
      setErr(e?.message || '가격 일괄 저장 중 오류가 발생했습니다.');
    } finally {
      setSyncing(false);
    }
  };

  const handleApplyOfficialMemberPrices = async () => {
    setSyncing(true);
    setErr('');
    setNotice('이글스 가격 64건을 Firestore에 일괄 반영하는 중…');
    try {
      const res = await applyOfficialMemberPricesAdmin();
      setNotice(
        res.updated > 0
          ? `이글스 가격 ${res.updated}건(총 ${res.totalMatched}건 확인)이 Firestore에 반영되었습니다.`
          : `확인된 ${res.totalMatched}개 제품의 이글스 가격이 이미 Firestore에 최신 상태로 반영되어 있습니다.`,
      );
      load();
    } catch (e: any) {
      setErr(e?.message || '이글스 가격 일괄 반영 중 오류가 발생했습니다.');
      setNotice('');
    } finally {
      setSyncing(false);
    }
  };

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return items.filter(i => {
      if (cat !== 'ALL' && i.category !== cat) return false;
      if (filter === 'underSevenDetail' && hasSevenDetailPosters(i.gallery, requiresV8DetailPosters(i.id))) return false;
      if (filter === 'noPrice' && i.price > 0) return false;
      if (filter === 'noMemberPrice' && (i.memberPrice ?? 0) > 0) return false;
      if (filter === 'unverified' && i.legalType !== 'unverified') return false;
      if (filter === 'hidden' && i.status !== 'hidden') return false;
      if (filter === 'externalImg' && (!i.imageUrl || isFirebaseStorageUrl(i.imageUrl))) return false;
      if (!s) return true;
      return (
        i.name.toLowerCase().includes(s) ||
        (i.englishName ?? '').toLowerCase().includes(s) ||
        i.id.toLowerCase().includes(s) ||
        (i.keywords ?? []).some(k => k.toLowerCase().includes(s))
      );
    });
  }, [items, q, cat, filter]);

  const handleSeedFirestore = async () => {
    setSyncing(true);
    setErr('');
    setNotice('기본 카탈로그를 Firestore에 동기화하는 중…');
    try {
      const res = await seedCatalogToFirestore((done, total) => {
        setNotice(`Firestore 제품 동기화 중… (${done} / ${total})`);
      });
      setNotice(`Firestore 동기화 완료! (총 ${res.count}건: 신규 ${res.created}건, 업데이트 ${res.updated}건)`);
      load();
    } catch (e: any) {
      setErr(e?.message || 'Firestore 동기화에 실패했습니다.');
      setNotice('');
    } finally {
      setSyncing(false);
    }
  };

  const handleMigrateImages = async () => {
    if (items.length === 0) {
      setSyncing(true);
      setErr('');
      setNotice('');
      try {
        const res = await syncAllCatalogAndImagesToFirebase((p) => setMigProgress(p));
        setNotice(
          `전체 제품(${res.seed.count}개) Firestore 저장 + 이미지 파일(${res.storage.migrated + res.storage.skipped}개) Firebase Storage 업로드 완료!`,
        );
        load();
      } catch (e: any) {
        setErr(e?.message || 'Firebase 일괄 저장 중 오류가 발생했습니다.');
      } finally {
        setSyncing(false);
      }
      return;
    }
    setSyncing(true);
    setErr('');
    setNotice('');
    try {
      const res = await migrateProductImagesToStorage(items, (p) => setMigProgress(p));
      setNotice(`Firebase Storage 이미지 이전 완료! (이전 ${res.migrated}건 · 이미 연동됨 ${res.skipped}건 · 실패 ${res.failed}건)`);
      load();
    } catch (e: any) {
      setErr(e?.message || '이미지 Storage 이전 중 오류가 발생했습니다.');
    } finally {
      setSyncing(false);
    }
  };

  const handleBatchGenerateDetailPosters = async () => {
    if (items.length === 0) {
      setErr('먼저 제품을 Firestore에 동기화해 주세요.');
      return;
    }
    setSyncing(true);
    setErr('');
    setNotice('');
    try {
      const forceRegenerateAll = detailPosterCount >= items.length;
      const res = await batchGenerateSevenDetailPosters(
        items,
        (p) => setMigProgress(p),
        { forceRegenerateAll },
      );
      setNotice(
        `웹 조사 제품정보 반영 및 상세페이지 7장 이미지 Firebase 저장 완료! (제작·저장 ${res.migrated}개 제품 · 기존 7장 완료 ${res.skipped}개 · 실패 ${res.failed}개)`,
      );
      load();
    } catch (e: any) {
      setErr(e?.message || '상세페이지 7장 이미지 일괄 생성 중 오류가 발생했습니다.');
    } finally {
      setSyncing(false);
    }
  };

  const handleOptimizeImages = async () => {
    if (items.length === 0) {
      setErr('먼저 제품을 Firestore에 동기화해 주세요.');
      return;
    }
    setSyncing(true);
    setErr('');
    setNotice('');
    try {
      const force = optimizedCount >= withImageCount && withImageCount > 0;
      const res = await optimizeExistingProductImages(
        items,
        (p) => setMigProgress(p),
        { force },
      );
      const orig = res.totalOriginalBytes ?? 0;
      const comp = res.totalCompressedBytes ?? 0;
      const savedPct = orig > 0 ? Math.max(0, Math.round(((orig - comp) / orig) * 100)) : 0;
      const sizeText =
        orig > 0 ? ` · 용량 ${formatBytes(orig)} → ${formatBytes(comp)} (${savedPct}% 절감)` : '';
      setNotice(
        `대표 이미지 WebP 경량화 완료! (압축 ${res.migrated}건 · 이미 경량화됨 ${res.skipped}건 · 실패 ${res.failed}건${sizeText})`,
      );
      load();
    } catch (e: any) {
      setErr(e?.message || '이미지 용량 압축 중 오류가 발생했습니다.');
    } finally {
      setSyncing(false);
    }
  };

  if (editing) {
    return (
      <ProductEditor
        initial={editing.item}
        isNew={editing.isNew}
        allProducts={items}
        pricingDisplay={pricingDisplay}
        onCancel={() => setEditing(null)}
        onSaved={(name, created) => {
          setEditing(null);
          setErr('');
          setNotice(created ? `"${name}" 제품이 Firebase에 등록되었습니다.` : `"${name}" 제품 수정 내용이 Firebase에 즉시 저장되었습니다.`);
          load();
        }}
        onDeleted={(name) => {
          setEditing(null);
          setErr('');
          setNotice(`"${name}" 제품이 Firebase에서 영구 삭제되었습니다.`);
          load();
        }}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">제품관리</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            제품 정보는 <b>Firestore</b>, 제품 이미지는 <b>Firebase Storage</b>에 보관하고 쇼핑몰에 실시간 반영합니다.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleApplyOfficialMemberPrices}
            disabled={syncing || items.length === 0}
            className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl border border-brand/40 bg-brand-soft text-brand-dark text-xs font-bold hover:bg-brand/15 disabled:opacity-50"
          >
            <Database className="w-3.5 h-3.5" />
            이글스 가격 {Object.keys(OFFICIAL_MEMBER_PRICES).length}건 Firestore 반영
          </button>
          <button
            onClick={handleSeedFirestore}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl border border-gray-300 bg-white text-gray-800 text-xs font-bold hover:bg-gray-50 disabled:opacity-50"
          >
            <Database className="w-3.5 h-3.5 text-brand" />
            Firestore 카탈로그 동기화
          </button>
          <button
            onClick={handleOptimizeImages}
            disabled={syncing || withImageCount === 0}
            className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl border border-emerald-600 bg-emerald-50 text-emerald-800 text-xs font-bold hover:bg-emerald-100 disabled:opacity-50"
          >
            <Minimize2 className="w-3.5 h-3.5" />
            이미지 용량 압축 WebP ({optimizedCount}/{withImageCount})
          </button>
          <button
            onClick={handleMigrateImages}
            disabled={syncing || items.length === 0}
            className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-gray-900 text-white text-xs font-bold hover:bg-black disabled:opacity-50"
          >
            <CloudUpload className="w-3.5 h-3.5" />
            대표 이미지 Storage 이전 ({storageCount}/{items.length})
          </button>
          <button
            onClick={handleBatchGenerateDetailPosters}
            disabled={syncing || items.length === 0}
            className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl border border-brand bg-brand-soft text-brand-dark text-xs font-bold hover:bg-brand/15 disabled:opacity-50"
          >
            <ImagePlus className="w-3.5 h-3.5" />
            상세페이지 7장 일괄 제작 · Firebase 저장 ({detailPosterCount}/{items.length})
          </button>
          <button
            onClick={() => setEditing({ item: emptyItem(items.length + 1), isNew: true })}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-brand text-white text-sm font-bold hover:bg-brand-dark transition-colors"
          >
            <Plus className="w-4 h-4" />
            새 제품 등록
          </button>
        </div>
      </div>

      {migProgress && syncing && (
        <div className="bg-brand-soft/60 border border-brand/25 rounded-2xl p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-gray-800">
            <span>Firebase Storage 처리 중: {migProgress.currentName}</span>
            <span>
              {migProgress.done} / {migProgress.total} (성공 {migProgress.migrated} · 건너뜀 {migProgress.skipped} · 실패 {migProgress.failed})
              {migProgress.totalOriginalBytes && migProgress.totalOriginalBytes > 0
                ? ` · ${formatBytes(migProgress.totalOriginalBytes)} → ${formatBytes(migProgress.totalCompressedBytes ?? 0)}`
                : ''}
            </span>
          </div>
          <div className="h-2 rounded-full bg-white overflow-hidden">
            <div
              className="h-full bg-brand transition-all duration-300"
              style={{ width: `${migProgress.total > 0 ? Math.round((migProgress.done / migProgress.total) * 100) : 0}%` }}
            />
          </div>
        </div>
      )}

      {notice && <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm rounded-xl px-4 py-3 font-medium">{notice}</div>}
      {err && <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">{err}</div>}

      <div className="bg-white border border-gray-200 rounded-2xl p-4 flex flex-wrap gap-3 items-center">
        <input
          value={q}
          onChange={e => setQ(e.target.value)}
          placeholder="제품명, 영문명, ID, 검색 키워드…"
          className="flex-1 min-w-[200px] h-10 px-3.5 rounded-lg border border-gray-300 text-sm outline-none focus:border-brand"
        />
        <select value={cat} onChange={e => setCat(e.target.value)} className="h-10 px-3 rounded-lg border border-gray-300 text-sm bg-white">
          <option value="ALL">전체 카테고리 ({items.length})</option>
          {CATEGORIES.map(c => (
            <option key={c} value={c}>{CAT_LABEL[c]} ({items.filter(i => i.category === c).length})</option>
          ))}
        </select>
        <div className="flex flex-wrap gap-1.5 text-xs font-semibold items-center">
          {([
            ['all', '전체'],
            ['underSevenDetail', `상세 7장 미완료 (${underSevenCount})`],
            ['noPrice', '일반가 미확인'],
            ['noMemberPrice', '이글스 가격 미설정'],
            ['unverified', '라벨 확인 필요'],
            ['externalImg', 'Storage 미이전 이미지'],
            ['hidden', '숨김'],
          ] as const).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setFilter(k)}
              className={`h-10 px-3 rounded-lg border transition-colors ${filter === k ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}`}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setQuickPriceMode((v) => !v)}
            className={`h-10 px-3.5 rounded-lg border transition-colors ${
              quickPriceMode
                ? 'bg-brand text-white border-brand'
                : 'bg-brand-soft/60 text-brand-dark border-brand/30 hover:bg-brand-soft'
            }`}
          >
            {quickPriceMode ? '가격 빠른 편집 종료' : '가격 빠른 편집 (일반가·이글스·베이직~VIP)'}
          </button>
          {quickPriceMode && changedPrices.length > 0 && (
            <button
              type="button"
              disabled={syncing}
              onClick={handleSaveQuickPrices}
              className="h-10 px-4 rounded-lg bg-emerald-600 text-white font-bold hover:bg-emerald-700 disabled:opacity-50"
            >
              변경된 가격 {changedPrices.length}건 저장
            </button>
          )}
        </div>
      </div>

      <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-3 border-b border-gray-100 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
          <span>표시 중: {filtered.length}개</span>
          <span>
            대표 이미지 Storage: <b>{storageCount}</b>/{items.length}개 · 상세페이지 7장 Storage: <b>{detailPosterCount}</b>/{items.length}개
          </span>
        </div>
        {loading ? (
          <div className="p-10 text-center text-sm text-gray-400">Firestore에서 제품 목록 불러오는 중…</div>
        ) : items.length === 0 ? (
          <div className="p-6">
            <FirebaseSyncPanel compact onCompleted={load} />
          </div>
        ) : (
          <StickyScrollTable
            maxHeightClass="max-h-[calc(100vh-300px)] min-h-[340px]"
            footerHint={<span>총 {filtered.length}개 제품 표시</span>}
            footerActions={
              <>
                <button
                  type="button"
                  onClick={() => setQuickPriceMode((v) => !v)}
                  className={`h-8 px-3 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                    quickPriceMode
                      ? 'bg-gray-900 text-white border-gray-900'
                      : 'bg-brand-soft/60 text-brand-dark border-brand/30 hover:bg-brand-soft'
                  }`}
                >
                  {quickPriceMode ? '가격 빠른 편집 종료' : '가격 빠른 편집'}
                </button>
                {quickPriceMode && changedPrices.length > 0 && (
                  <button
                    type="button"
                    disabled={syncing}
                    onClick={handleSaveQuickPrices}
                    className="h-8 px-3.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                  >
                    변경된 가격 {changedPrices.length}건 저장
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setEditing({ item: emptyItem(items.length + 1), isNew: true })}
                  className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-brand text-white text-xs font-bold hover:bg-brand-dark cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  새 제품 등록
                </button>
              </>
            }
          >
            <table className="min-w-[1380px] w-full text-sm">
              <thead className="sticky top-0 z-10 bg-gray-50 text-xs text-gray-500 shadow-[0_1px_0_0_rgba(229,231,235,1)]">
                <tr>
                  <th className="hidden xl:table-cell text-left px-4 py-3 font-semibold w-14 bg-gray-50">순서</th>
                  <th className="text-left px-3 py-3 font-semibold bg-gray-50">제품</th>
                  <th className="text-left px-3 py-3 font-semibold bg-gray-50">카테고리</th>
                  <th className="text-left px-3 py-3 font-semibold bg-gray-50">법적 분류</th>
                  <th className="text-center px-3 py-3 font-semibold bg-gray-50">이미지 저장소</th>
                  <th className="text-right px-3 py-3 font-semibold whitespace-nowrap bg-gray-50">일반가</th>
                  <th className="text-right px-3 py-3 font-semibold whitespace-nowrap bg-gray-50">이글스 가격</th>
                  {MEMBER_TIERS.map((tier) => (
                    <th key={tier} className="text-right px-3 py-3 font-semibold whitespace-nowrap bg-gray-50">
                      <div className="text-gray-700 font-bold">{MEMBERSHIP_STAGE_SHORT_LABEL[tier]}</div>
                      <div className="text-[10px] font-normal text-gray-400 tabular-nums">
                        {formatTierRuleBenefit(globalTierRules[tier])}
                      </div>
                    </th>
                  ))}
                  <th className="text-center px-3 py-3 font-semibold whitespace-nowrap bg-gray-50">상태</th>
                  <th className="text-right px-4 py-3 font-semibold whitespace-nowrap bg-gray-50">관리</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.map(item => {
                  const inStorage = isFirebaseStorageUrl(item.imageUrl);
                  const draft = priceDrafts[item.id] ?? {
                    price: item.price || 0,
                    memberPrice: item.memberPrice || 0,
                    exposedMemberPriceType: item.exposedMemberPriceType ?? 'common',
                    exposedMemberPrice: item.exposedMemberPrice || 0,
                    exposedMemberDiscountRate: clampDiscountRate(item.exposedMemberDiscountRate ?? 0),
                    tierPricing: item.tierPricing,
                  };
                  const allTiers = resolveAllTierPrices(
                    quickPriceMode ? draft : item,
                    pricingDisplay,
                  );
                  return (
                    <tr key={item.id} className="hover:bg-gray-50">
                      <td className="hidden xl:table-cell px-4 py-3 text-xs text-gray-400 font-mono">{item.sortOrder}</td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-3">
                          <div className="w-11 h-11 rounded-lg bg-gray-50 border border-gray-100 flex items-center justify-center overflow-hidden shrink-0">
                            {item.imageUrl
                              ? <img src={item.imageUrl} alt="" className="w-full h-full object-contain p-1" referrerPolicy="no-referrer" />
                              : <span className="text-[9px] text-gray-400">없음</span>}
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-gray-900 truncate max-w-[180px] xl:max-w-[260px]">{item.name}</div>
                            <div className="text-[11px] text-gray-400 font-mono">ID: {item.id}{item.badge ? ` · ${item.badge}` : ''}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-xs text-gray-600 whitespace-nowrap">{CAT_LABEL[item.category]}</td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span className={`px-2 py-0.5 text-[11px] font-semibold rounded-full border ${LEGAL_COLOR[item.legalType]}`}>
                          {LEGAL_LABEL[item.legalType]}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-center whitespace-nowrap">
                        {(() => {
                          const needsV8 = requiresV8DetailPosters(item.id);
                          const detailCnt = getDetailPosterCount(item.gallery, needsV8);
                          const hasSeven = detailCnt >= 7;
                          return (
                            <div className="inline-flex flex-col items-center gap-1">
                              {inStorage ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  <HardDrive className="w-3 h-3" /> Storage
                                </span>
                              ) : item.imageUrl ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-full bg-gray-100 text-gray-500 border border-gray-200">
                                  <ImageIcon className="w-3 h-3" /> 외부 URL
                                </span>
                              ) : null}
                              <span
                                className={`inline-flex items-center px-2 py-0.5 text-[10.5px] font-bold rounded-full border ${
                                  hasSeven
                                    ? 'bg-sky-50 text-sky-700 border-sky-200'
                                    : 'bg-amber-50 text-amber-700 border-amber-200'
                                }`}
                              >
                                {hasSeven ? `상세 ${detailCnt}장` : `상세 ${detailCnt}/7장`}
                              </span>
                            </div>
                          );
                        })()}
                      </td>
                      <td className="px-3 py-3 text-right font-semibold whitespace-nowrap tabular-nums">
                        {quickPriceMode ? (
                          <NumericInput
                            value={draft.price}
                            onChange={(val) =>
                              setPriceDrafts((prev) => ({
                                ...prev,
                                [item.id]: { ...draft, price: val },
                              }))
                            }
                            placeholder="0"
                            className="w-24 h-8 px-2 text-right rounded border border-gray-300 text-xs font-semibold bg-white outline-none focus:border-brand"
                          />
                        ) : item.price > 0 ? (
                          won(item.price)
                        ) : (
                          <span className="text-gray-400 font-normal">미확인</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-semibold whitespace-nowrap tabular-nums">
                        {quickPriceMode ? (
                          <NumericInput
                            value={draft.memberPrice}
                            onChange={(val) =>
                              setPriceDrafts((prev) => ({
                                ...prev,
                                [item.id]: { ...draft, memberPrice: val },
                              }))
                            }
                            placeholder="0"
                            className="w-24 h-8 px-2 text-right rounded border border-brand/40 text-xs font-semibold text-brand-dark bg-white outline-none focus:border-brand"
                          />
                        ) : (item.memberPrice ?? 0) > 0 ? (
                          <span className="text-brand-dark">{won(item.memberPrice!)}</span>
                        ) : (
                          <span className="text-gray-400 font-normal text-xs">미설정</span>
                        )}
                      </td>
                      {MEMBER_TIERS.map((tier) => {
                        const tierResolved = allTiers[tier];
                        const tierOverride = draft.tierPricing?.[tier];
                        const tierMode: ExposedMemberPriceType =
                          tierOverride?.mode === 'rate' || tierOverride?.mode === 'price'
                            ? tierOverride.mode
                            : 'common';
                        const tierRateVal = clampDiscountRate(
                          tierOverride?.discountRate ?? DEFAULT_TIER_DISCOUNT_RATES[tier],
                        );
                        const tierPriceVal = tierOverride?.price ?? 0;

                        return (
                          <td key={tier} className="px-2.5 py-3 text-right whitespace-nowrap tabular-nums">
                            {quickPriceMode ? (
                              <div className="inline-flex flex-col items-end gap-1 min-w-[132px]">
                                <div className="inline-flex rounded-md border border-gray-200 bg-gray-100 p-0.5 text-[10px] font-bold">
                                  {([
                                    ['common', '공통'],
                                    ['rate', '%'],
                                    ['price', '가격'],
                                  ] as const).map(([mode, label]) => {
                                    const active = tierMode === mode;
                                    return (
                                      <button
                                        key={mode}
                                        type="button"
                                        onClick={() => {
                                          const nextRule: ProductTierPriceRule = {
                                            mode,
                                            discountRate:
                                              mode === 'rate' && !tierOverride?.discountRate
                                                ? tierResolved.discountRate || DEFAULT_TIER_DISCOUNT_RATES[tier]
                                                : tierRateVal,
                                            price:
                                              mode === 'price' && !tierPriceVal
                                                ? tierResolved.price || draft.memberPrice || draft.price
                                                : tierPriceVal,
                                          };
                                          setPriceDrafts((prev) => ({
                                            ...prev,
                                            [item.id]: {
                                              ...draft,
                                              tierPricing: {
                                                ...(draft.tierPricing ?? {}),
                                                [tier]: nextRule,
                                              },
                                            },
                                          }));
                                        }}
                                        className={`px-1.5 py-0.5 rounded transition-colors cursor-pointer ${
                                          active
                                            ? 'bg-emerald-600 text-white'
                                            : 'text-gray-600 hover:text-gray-900'
                                        }`}
                                      >
                                        {label}
                                      </button>
                                    );
                                  })}
                                </div>
                                {tierMode === 'rate' ? (
                                  <div className="flex items-center gap-1">
                                    <div className="inline-flex items-center gap-0.5 bg-white border border-emerald-400 rounded px-1.5 h-7 focus-within:border-emerald-600">
                                      <NumericInput
                                        value={tierRateVal}
                                        min={0}
                                        max={99}
                                        onChange={(val) =>
                                          setPriceDrafts((prev) => ({
                                            ...prev,
                                            [item.id]: {
                                              ...draft,
                                              tierPricing: {
                                                ...(draft.tierPricing ?? {}),
                                                [tier]: {
                                                  mode: 'rate',
                                                  discountRate: val,
                                                  price: tierPriceVal,
                                                },
                                              },
                                            },
                                          }))
                                        }
                                        placeholder="0"
                                        className="w-9 text-right text-xs font-extrabold text-emerald-700 outline-none"
                                      />
                                      <span className="text-[10px] font-bold text-gray-500">%</span>
                                    </div>
                                    <span className="text-[10.5px] font-bold text-emerald-700">
                                      {tierResolved.price > 0 ? won(tierResolved.price) : '-'}
                                    </span>
                                  </div>
                                ) : tierMode === 'price' ? (
                                  <div className="flex items-center gap-1">
                                    <NumericInput
                                      value={tierPriceVal}
                                      onChange={(val) =>
                                        setPriceDrafts((prev) => ({
                                          ...prev,
                                          [item.id]: {
                                            ...draft,
                                            tierPricing: {
                                              ...(draft.tierPricing ?? {}),
                                              [tier]: {
                                                mode: 'price',
                                                discountRate: tierRateVal,
                                                price: val,
                                              },
                                            },
                                          },
                                        }))
                                      }
                                      placeholder="0"
                                      className="w-22 h-7 px-1.5 text-right rounded border border-emerald-400 text-xs font-extrabold text-emerald-700 bg-white outline-none focus:border-emerald-600"
                                    />
                                    {tierResolved.discountRate > 0 && (
                                      <span className="text-[10px] font-bold text-emerald-600">
                                        {tierResolved.discountRate}%↓
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <div className="text-[10.5px] font-semibold text-gray-500">
                                    {tierResolved.price > 0
                                      ? `${won(tierResolved.price)} (${tierResolved.discountRate}%↓)`
                                      : '미설정'}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setEditing({ item: structuredClone(item), isNew: false })}
                                title={`${MEMBERSHIP_STAGE_LABEL[tier]} 가격 편집`}
                                className="text-right group cursor-pointer"
                              >
                                {tierResolved.price > 0 ? (
                                  <div className="flex flex-col items-end leading-tight gap-0.5">
                                    <span className="font-extrabold text-emerald-700 group-hover:underline">
                                      {won(tierResolved.price)}
                                    </span>
                                    <span className="text-[10px] font-medium text-gray-400">
                                      {tierResolved.adminSourceLabel}
                                    </span>
                                  </div>
                                ) : (
                                  <span className="text-gray-400 font-normal text-xs group-hover:text-emerald-700">
                                    미설정
                                  </span>
                                )}
                              </button>
                            )}
                          </td>
                        );
                      })}
                      <td className="px-3 py-3 text-center whitespace-nowrap">
                        <span className={`px-2 py-0.5 text-[11px] font-semibold rounded-full border ${STATUS_COLOR[item.status]}`}>
                          {STATUS_LABEL[item.status]}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          onClick={() => setEditing({ item: structuredClone(item), isNew: false })}
                          className="px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700 hover:border-brand hover:text-brand-dark"
                        >
                          편집
                        </button>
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

function ProductEditor({
  initial, isNew, allProducts, pricingDisplay, onCancel, onSaved, onDeleted,
}: {
  initial: CatalogItem;
  isNew: boolean;
  allProducts: CatalogItem[];
  pricingDisplay: PricingDisplaySettings;
  onCancel: () => void;
  onSaved: (name: string, created: boolean) => void;
  onDeleted: (name: string) => void;
}) {
  const [form, setForm] = useState<CatalogItem>(initial);
  const [tab, setTab] = useState<EditorTab>('basic');
  const [busy, setBusy] = useState(false);
  const [saveStatus, setSaveStatus] = useState('');
  const [autoSyncPosters, setAutoSyncPosters] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [err, setErr] = useState('');
  const [keywordsText, setKeywordsText] = useState((initial.keywords ?? []).join(', '));
  const [galleryUrlInput, setGalleryUrlInput] = useState('');

  const patch = <K extends keyof CatalogItem>(k: K, v: CatalogItem[K]) => setForm(f => ({ ...f, [k]: v }));

  const uploadFile = async (file: File, target: 'main' | 'gallery') => {
    setUploading(true);
    setErr('');
    try {
      const uploaded = await uploadProductImage(form.id || 'product', file, file.name);
      if (target === 'main') {
        setForm((f) => ({ ...f, imageUrl: uploaded.url, imageStoragePath: uploaded.path }));
      } else {
        patch('gallery', [...(form.gallery ?? []), uploaded.url]);
      }
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setUploading(false);
    }
  };

  const toggleConcern = (c: ConcernTag) => {
    const cur = form.concerns ?? [];
    patch('concerns', cur.includes(c) ? cur.filter(x => x !== c) : [...cur, c]);
  };

  const toggleCrossSell = (id: string) => {
    const cur = form.crossSell ?? [];
    patch('crossSell', cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id]);
  };

  const save = async () => {
    if (!form.name.trim()) { setErr('제품명을 입력하세요.'); setTab('basic'); return; }
    setBusy(true);
    setErr('');
    setSaveStatus('Firestore에 제품 정보 저장 중…');
    const payload: CatalogItem = {
      ...form,
      keywords: keywordsText.split(/[,\n]/).map(s => s.trim()).filter(Boolean),
    };
    try {
      const saved = await saveProductFirestore(payload, isNew, {
        imageUrl: initial.imageUrl,
        imageStoragePath: initial.imageStoragePath,
        gallery: initial.gallery,
      });
      if (autoSyncPosters) {
        await generateAndUploadDetailPosters(saved, (msg) => setSaveStatus(msg));
      }
      onSaved(saved.name, isNew);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setSaveStatus('');
      setBusy(false);
    }
  };

  const confirmRemove = async () => {
    setBusy(true);
    setErr('');
    try {
      const extraUrls = [
        ...(initial.imageUrl ? [initial.imageUrl] : []),
        ...(form.imageUrl ? [form.imageUrl] : []),
        ...(initial.gallery ?? []),
        ...(form.gallery ?? []),
      ];
      await deleteProductFirestore(form.id, form.imageStoragePath || initial.imageStoragePath, extraUrls);
      setConfirmDeleteOpen(false);
      onDeleted(form.name);
    } catch (e: any) {
      setErr(e.message);
      setConfirmDeleteOpen(false);
      setBusy(false);
    }
  };

  const tabs: { id: EditorTab; label: string }[] = [
    { id: 'basic', label: '기본 정보 · 가격' },
    { id: 'media', label: '이미지' },
    { id: 'detail', label: '상세페이지 내용' },
    { id: 'search', label: '제품 검색 키워드 · FAQ' },
    { id: 'internal', label: '검수 메모 · 패키지/연관' },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button onClick={onCancel} className="px-3 h-9 rounded-lg border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50">← 목록</button>
          <div>
            <h1 className="text-xl font-bold text-gray-900">{isNew ? '새 제품 등록' : form.name}</h1>
            {!isNew && <div className="text-xs text-gray-400 font-mono">Firestore ID: {form.id}</div>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-gray-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoSyncPosters}
              onChange={(e) => setAutoSyncPosters(e.target.checked)}
              className="rounded border-gray-300 text-brand focus:ring-brand"
            />
            저장 시 상세페이지 7장 Firebase 자동 반영
          </label>
          {!isNew && (
            <button onClick={() => setConfirmDeleteOpen(true)} disabled={busy} className="h-10 px-4 rounded-xl border border-red-200 text-red-600 text-sm font-semibold hover:bg-red-50 disabled:opacity-50">
              삭제
            </button>
          )}
          <button onClick={save} disabled={busy} className="h-10 px-6 rounded-xl bg-brand text-white text-sm font-bold hover:bg-brand-dark disabled:opacity-50">
            {busy ? (saveStatus || '저장 중…') : '저장'}
          </button>
        </div>
      </div>

      {confirmDeleteOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-gray-200 shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="space-y-1.5">
              <h2 className="text-lg font-bold text-gray-900">정말로 삭제하시겠습니까?</h2>
              <p className="text-sm text-gray-600 leading-relaxed">
                <span className="font-semibold text-gray-900">“{form.name}”</span> 제품의 정보와 연결된 이미지 파일이 Firebase(Firestore · Storage)에서도 즉시 영구 삭제되며 되돌릴 수 없습니다.
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                disabled={busy}
                className="h-10 px-4 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                취소
              </button>
              <button
                type="button"
                onClick={confirmRemove}
                disabled={busy}
                className="h-10 px-5 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700 disabled:opacity-50"
              >
                {busy ? '삭제 중…' : '정말 삭제'}
              </button>
            </div>
          </div>
        </div>
      )}

      {err && <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">{err}</div>}

      <div className="flex flex-wrap gap-1 border-b border-gray-200">
        {tabs.map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${tab === t.id ? 'border-brand text-brand-dark' : 'border-transparent text-gray-500 hover:text-gray-900'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="bg-white border border-gray-200 rounded-2xl p-6 space-y-6">
        {tab === 'basic' && (
          <div className="grid sm:grid-cols-2 gap-5">
            {isNew && (
              <Label text="제품 ID (비우면 자동 생성, 영문/숫자/-/_)">
                <input className={inputCls} value={form.id} onChange={e => patch('id', e.target.value)} placeholder="예: p101 또는 pk6" />
              </Label>
            )}
            <Label text="제품명 (한국어) *">
              <input className={inputCls} value={form.name} onChange={e => patch('name', e.target.value)} />
            </Label>
            <Label text="영문명 (외국어 화면 표시용)">
              <input className={inputCls} value={form.englishName ?? ''} onChange={e => patch('englishName', e.target.value)} placeholder="예: ProArgi-9+" />
            </Label>
            <Label text="카테고리">
              <select className={inputCls} value={form.category} onChange={e => patch('category', e.target.value as Category)}>
                {CATEGORIES.map(c => <option key={c} value={c}>{CAT_LABEL[c]}</option>)}
              </select>
            </Label>
            <Label text="법적 분류 (상세페이지 법적 구분선 자동 적용)">
              <select className={inputCls} value={form.legalType} onChange={e => patch('legalType', e.target.value as LegalType)}>
                {LEGAL_TYPES.map(l => <option key={l} value={l}>{LEGAL_LABEL[l]}</option>)}
              </select>
            </Label>
            <Label text="일반가 / 소비자가 (원) — 0이면 '가격 미확인' 표시">
              <NumericInput className={inputCls} value={form.price} onChange={val => patch('price', val)} placeholder="0" />
            </Label>
            <Label
              text={
                form.price > 0 && (form.memberPrice ?? 0) > 0 && (form.memberPrice ?? 0) < form.price
                  ? `이글스 가격 (원) — 일반가 대비 ${Math.round(((form.price - (form.memberPrice ?? 0)) / form.price) * 100)}% 할인`
                  : '이글스 가격 (원) — 0이면 이글스 가격 미설정'
              }
            >
              <NumericInput className={inputCls} value={form.memberPrice ?? 0} onChange={val => patch('memberPrice', val)} placeholder="0" />
            </Label>
            <div className="sm:col-span-2 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-4">
              {(() => {
                const expType: ExposedMemberPriceType = form.exposedMemberPriceType ?? 'common';
                const allTierResolved = resolveAllTierPrices(form, pricingDisplay);
                const globalTierRules = getTierRules(pricingDisplay);
                const commonPolicy = getCommonMemberPolicy(pricingDisplay);

                const updateProductTierRule = (
                  tier: MemberTier,
                  rulePatch: Partial<ProductTierPriceRule>,
                ) => {
                  setForm((f) => {
                    const prevEntry: ProductTierPriceRule = f.tierPricing?.[tier] ?? {
                      mode: 'common',
                      discountRate: DEFAULT_TIER_DISCOUNT_RATES[tier],
                      price: allTierResolved[tier].price || f.price || 0,
                    };
                    const nextEntry: ProductTierPriceRule = { ...prevEntry, ...rulePatch };
                    return {
                      ...f,
                      tierPricing: {
                        ...(f.tierPricing ?? {}),
                        [tier]: nextEntry,
                      },
                    };
                  });
                };

                return (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-emerald-800">
                          단계별 회원가 설정 (베이직 · 웰컴 · 프리미엄 · VIP)
                        </div>
                        <p className="text-[11px] text-gray-500 mt-0.5">
                          기본은 고객관리의 단계별 공통 정책({commonPolicy.allTiersSummaryLabel})을 따르며, 이 제품만 단계별 할인율(%) 또는 할인가격(원)을 개별 지정할 수도 있습니다.
                        </p>
                      </div>
                    </div>

                    {/* 4-Tier Per-Product Override Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      {MEMBER_TIERS.map((tier) => {
                        const entry = form.tierPricing?.[tier];
                        const tierMode: ExposedMemberPriceType = entry?.mode ?? 'common';
                        const resolved = allTierResolved[tier];
                        const globalBenefit = formatTierRuleBenefit(globalTierRules[tier]);

                        return (
                          <div
                            key={tier}
                            className="rounded-xl border border-emerald-200/80 bg-white p-3 space-y-2.5 flex flex-col justify-between"
                          >
                            <div className="space-y-2">
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-xs font-extrabold text-gray-900">
                                  {MEMBERSHIP_STAGE_LABEL[tier]}
                                </span>
                                <span className="text-xs font-extrabold text-emerald-700 tabular-nums">
                                  {resolved.price > 0 ? won(resolved.price) : '미설정'}
                                </span>
                              </div>

                              <div className="grid grid-cols-3 rounded-lg border border-gray-200 bg-gray-100 p-0.5 text-[10.5px] font-bold">
                                {(
                                  [
                                    ['common', '공통기준'],
                                    ['rate', '% 할인'],
                                    ['price', '할인가격'],
                                  ] as [ExposedMemberPriceType, string][]
                                ).map(([m, label]) => (
                                  <button
                                    key={m}
                                    type="button"
                                    onClick={() =>
                                      updateProductTierRule(tier, {
                                        mode: m,
                                        discountRate:
                                          entry?.discountRate ??
                                          (resolved.discountRate || DEFAULT_TIER_DISCOUNT_RATES[tier]),
                                        price:
                                          entry?.price && entry.price > 0
                                            ? entry.price
                                            : resolved.price || form.price || 0,
                                      })
                                    }
                                    className={`h-6 rounded transition-colors ${
                                      tierMode === m
                                        ? 'bg-emerald-600 text-white'
                                        : 'text-gray-600 hover:text-gray-900'
                                    }`}
                                  >
                                    {label}
                                  </button>
                                ))}
                              </div>

                              {tierMode === 'common' && (
                                <div className="text-[11px] text-gray-500">
                                  공통 정책 적용 ({globalBenefit})
                                </div>
                              )}

                              {tierMode === 'rate' && (
                                <div className="flex items-center gap-1.5 bg-gray-50 border border-emerald-300 rounded-lg px-2 h-8">
                                  <NumericInput
                                    value={entry?.discountRate ?? DEFAULT_TIER_DISCOUNT_RATES[tier]}
                                    min={0}
                                    max={99}
                                    onChange={(val) =>
                                      updateProductTierRule(tier, { mode: 'rate', discountRate: val })
                                    }
                                    placeholder="0"
                                    className="flex-1 text-right text-xs font-extrabold text-gray-900 outline-none bg-transparent tabular-nums"
                                  />
                                  <span className="text-[11px] font-bold text-gray-500">% 할인</span>
                                </div>
                              )}

                              {tierMode === 'price' && (
                                <div className="flex items-center gap-1.5 bg-gray-50 border border-emerald-300 rounded-lg px-2 h-8">
                                  <NumericInput
                                    value={entry?.price ?? 0}
                                    min={0}
                                    max={100000000}
                                    onChange={(val) =>
                                      updateProductTierRule(tier, { mode: 'price', price: val })
                                    }
                                    placeholder="할인가격"
                                    className="flex-1 text-right text-xs font-extrabold text-gray-900 outline-none bg-transparent tabular-nums"
                                  />
                                  <span className="text-[11px] font-bold text-gray-500">원</span>
                                </div>
                              )}
                            </div>

                            <div className="text-[10.5px] text-emerald-700 font-semibold tabular-nums pt-1 border-t border-gray-100 flex justify-between">
                              <span>{MEMBERSHIP_STAGE_SHORT_LABEL[tier]} 적용가</span>
                              <span>
                                {resolved.discountRate > 0 ? `${resolved.discountRate}%↓` : resolved.adminSourceLabel}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Optional All-Tier Single Fixed Override */}
                    <div className="pt-2 border-t border-emerald-200/70 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-gray-600">
                          전 등급 동일 단일 고정 회원가 (선택 — 단계별 차등 적용 시 [단계별 정책 따름] 유지)
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {([
                            ['common', '단계별 정책 따름 (권장)'],
                            ['rate', '전 등급 동일 %'],
                            ['price', '전 등급 동일 할인가격(원)'],
                          ] as const).map(([mode, label]) => (
                            <button
                              key={mode}
                              type="button"
                              onClick={() => {
                                setForm((f) => ({
                                  ...f,
                                  exposedMemberPriceType: mode,
                                  exposedMemberDiscountRate:
                                    mode === 'rate' && !(f.exposedMemberDiscountRate ?? 0)
                                      ? allTierResolved.basic.discountRate || 10
                                      : f.exposedMemberDiscountRate,
                                  exposedMemberPrice:
                                    mode === 'price' && !(f.exposedMemberPrice ?? 0)
                                      ? allTierResolved.basic.price || f.memberPrice || f.price
                                      : f.exposedMemberPrice,
                                }));
                              }}
                              className={`h-7 px-2.5 rounded-lg text-[11px] font-bold border transition-colors ${
                                expType === mode
                                  ? 'bg-emerald-700 text-white border-emerald-700'
                                  : 'bg-white text-gray-600 border-gray-200 hover:border-emerald-400'
                              }`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {expType === 'rate' && (
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="inline-flex items-center gap-1.5 bg-white border border-emerald-300 rounded-lg px-3 h-9">
                            <NumericInput
                              value={form.exposedMemberDiscountRate ?? 0}
                              min={0}
                              max={99}
                              onChange={(val) => patch('exposedMemberDiscountRate', val)}
                              placeholder="0"
                              className="w-14 text-right text-sm font-extrabold text-gray-900 outline-none tabular-nums"
                            />
                            <span className="text-xs font-bold text-gray-500">% 할인</span>
                          </div>
                          {form.price > 0 && (
                            <span className="text-xs text-gray-600 tabular-nums">
                              → <b className="text-emerald-700">{won(calculateDiscountedPrice(form.price, form.exposedMemberDiscountRate ?? 0))}</b>
                            </span>
                          )}
                        </div>
                      )}

                      {expType === 'price' && (
                        <div className="flex flex-wrap items-center gap-2.5">
                          <div className="w-48">
                            <NumericInput
                              className={inputCls}
                              value={form.exposedMemberPrice ?? 0}
                              onChange={(val) => patch('exposedMemberPrice', val)}
                              placeholder="할인가격 입력 (원)"
                            />
                          </div>
                          <span className="text-xs text-gray-600 tabular-nums">
                            전 등급 동일 고정 회원가 (단계별 개별 설정이 없는 등급에 적용)
                          </span>
                        </div>
                      )}
                    </div>
                  </>
                );
              })()}
            </div>
            <Label text="판매 상태">
              <select className={inputCls} value={form.status} onChange={e => patch('status', e.target.value as ProductStatus)}>
                <option value="active">판매중</option>
                <option value="soldout">품절</option>
                <option value="hidden">숨김 (쇼핑몰 비노출)</option>
              </select>
            </Label>
            <Label text="배지 (선택)">
              <input className={inputCls} value={form.badge ?? ''} onChange={e => patch('badge', e.target.value)} placeholder="예: BEST SELLER, 2026 NEW" />
            </Label>
            <Label text="규격 / 용량">
              <input className={inputCls} value={form.spec ?? ''} onChange={e => patch('spec', e.target.value)} placeholder="예: 총 360g (12g × 30포)" />
            </Label>
            <Label text="목록 정렬 순서 (작을수록 앞)">
              <NumericInput className={inputCls} value={form.sortOrder} onChange={val => patch('sortOrder', val)} placeholder="0" />
            </Label>
          </div>
        )}

        {tab === 'media' && (
          <div className="space-y-6">
            <div>
              <div className="flex items-center gap-2 mb-3">
                <h3 className="text-sm font-bold text-gray-900">대표 이미지 (Firebase Storage)</h3>
                {isFirebaseStorageUrl(form.imageUrl) && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
                    Firebase Storage 연동됨
                  </span>
                )}
              </div>
              <div className="flex flex-col sm:flex-row gap-5 items-start">
                <div className="w-40 h-40 rounded-2xl bg-gray-50 border border-gray-200 flex items-center justify-center overflow-hidden shrink-0">
                  {form.imageUrl
                    ? <img src={form.imageUrl} alt="" className="w-full h-full object-contain p-3" referrerPolicy="no-referrer" />
                    : <span className="text-xs text-gray-400">이미지 없음</span>}
                </div>
                <div className="flex-1 w-full space-y-3">
                  <Label text="이미지 URL (Firebase Storage 또는 외부 URL)">
                    <input className={inputCls} value={form.imageUrl ?? ''} onChange={e => patch('imageUrl', e.target.value)} placeholder="https://firebasestorage.googleapis.com/..." />
                  </Label>
                  {form.imageStoragePath && (
                    <div className="text-[11px] font-mono text-gray-400">Storage 경로: {form.imageStoragePath}</div>
                  )}
                  <div className="flex flex-wrap gap-2 items-center">
                    <label className="cursor-pointer inline-flex items-center gap-1.5 px-4 h-10 rounded-lg bg-gray-900 text-white text-xs font-semibold hover:bg-black">
                      <CloudUpload className="w-4 h-4" />
                      {uploading ? 'Firebase Storage 업로드 중…' : 'Firebase Storage에 파일 업로드 (5MB 이하)'}
                      <input type="file" accept="image/*" className="hidden" disabled={uploading} onChange={e => { const f = e.target.files?.[0]; if (f) uploadFile(f, 'main'); e.target.value = ''; }} />
                    </label>
                    {form.imageUrl && (
                      <button type="button" onClick={() => setForm(f => ({ ...f, imageUrl: '', imageStoragePath: '' }))} className="px-3 h-10 rounded-lg border border-gray-200 text-xs text-gray-600 hover:bg-gray-50">제거</button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="border-t border-gray-100 pt-6 space-y-5">
              <div className="rounded-2xl border border-gray-200 bg-gray-50 p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1 max-w-xl">
                  <div className="text-sm font-bold text-gray-900">
                    네이버 브랜드스토어형 상세페이지 7장 통이미지 자동 제작 (860px 고해상도)
                  </div>
                  <p className="text-xs text-gray-600 leading-relaxed">
                    입력된 제품명·추천 대상·핵심 포인트·원료 과학·영양성분·섭취 루틴·품질 보증을 합성해 7장의 세로형 상세페이지 이미지 파일(.webp)을 자동 제작하고 Firebase Storage 및 Firestore에 즉시 저장합니다.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={uploading || busy}
                    onClick={async () => {
                      setUploading(true);
                      setErr('');
                      try {
                        const slices = await generateDetailPosterBlobs(form);
                        slices.forEach((s) => {
                          const url = URL.createObjectURL(s.blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = `${form.id || 'product'}-${s.filename}`;
                          document.body.appendChild(a);
                          a.click();
                          a.remove();
                          setTimeout(() => URL.revokeObjectURL(url), 3000);
                        });
                      } catch (e: any) {
                        setErr(e?.message || '상세페이지 7장 이미지 다운로드 생성 실패');
                      } finally {
                        setUploading(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl border border-gray-300 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    7장 이미지 다운로드
                  </button>
                  {!isNew && (
                    <button
                      type="button"
                      disabled={uploading || busy}
                      onClick={async () => {
                        setUploading(true);
                        setErr('');
                        try {
                          const nextGallery = await generateAndUploadDetailPosters(form);
                          patch('gallery', nextGallery);
                        } catch (e: any) {
                          setErr(e?.message || '상세페이지 7장 이미지 Storage 업로드 실패');
                        } finally {
                          setUploading(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-gray-900 text-white text-xs font-bold hover:bg-black disabled:opacity-50"
                    >
                      {uploading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <ImagePlus className="w-3.5 h-3.5" />}
                      상세페이지 7장 제작 · Firebase 저장
                    </button>
                  )}
                </div>
              </div>

              <div>
                <h3 className="text-sm font-bold text-gray-900 mb-1">상세페이지 이미지 목록 (Firebase Storage)</h3>
                <p className="text-xs text-gray-500 mb-4">자동 제작된 7장의 상세 이미지 또는 직접 업로드한 상세컷이 순서대로 상세페이지 본문에 세로 통이미지로 연결되어 표시됩니다.</p>
                <div className="flex flex-wrap gap-2 mb-4">
                  <label className="cursor-pointer inline-flex items-center gap-1.5 px-4 h-10 rounded-lg bg-brand text-white text-xs font-semibold hover:bg-brand-dark">
                    <CloudUpload className="w-4 h-4" />
                    {uploading ? '업로드 중…' : '+ 직접 제작한 상세컷 파일 추가'}
                    <input type="file" accept="image/*" className="hidden" disabled={uploading} onChange={e => { const f = e.target.files?.[0]; if (f) uploadFile(f, 'gallery'); e.target.value = ''; }} />
                  </label>
                  <div className="flex gap-2 flex-1 min-w-[240px]">
                    <input className={inputCls} value={galleryUrlInput} onChange={e => setGalleryUrlInput(e.target.value)} placeholder="외부 이미지 URL 입력 후 추가" />
                    <button
                      type="button"
                      onClick={() => { if (galleryUrlInput.trim()) { patch('gallery', [...(form.gallery ?? []), galleryUrlInput.trim()]); setGalleryUrlInput(''); } }}
                      className="px-4 h-10 rounded-lg border border-gray-300 text-xs font-semibold shrink-0 hover:bg-gray-50"
                    >
                      URL 추가
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {(form.gallery ?? []).map((url, idx) => (
                    <div key={idx} className="border border-gray-200 rounded-xl p-2 bg-gray-50 flex flex-col gap-2">
                      <img src={url} alt="" className="w-full h-44 object-contain rounded bg-white" referrerPolicy="no-referrer" />
                      <div className="flex justify-between items-center text-[11px]">
                        <span className="text-gray-500 font-medium">
                          #{idx + 1} {isAutoDetailPosterUrl(url) ? '· 자동 상세컷' : ''}
                        </span>
                        <button type="button" onClick={() => patch('gallery', (form.gallery ?? []).filter((_, i) => i !== idx))} className="text-red-500 font-semibold">삭제</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'detail' && (
          <div className="space-y-6">
            <Label text="한줄 소개 (상세페이지 대표 문구)">
              <textarea rows={2} className={textareaCls} value={form.headline} onChange={e => patch('headline', e.target.value)} />
            </Label>

            <div>
              <span className="block text-xs font-semibold text-gray-600 mb-2">고민별 추천 태그 (쇼핑몰 필터 & 제품 검색에 사용)</span>
              <div className="flex flex-wrap gap-2">
                {CONCERN_ORDER.map(c => {
                  const on = (form.concerns ?? []).includes(c);
                  return (
                    <button
                      type="button"
                      key={c}
                      onClick={() => toggleConcern(c)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${on ? 'bg-brand text-white border-brand' : 'bg-white text-gray-600 border-gray-200 hover:border-gray-400'}`}
                    >
                      #{CONCERN_LABEL[c]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-5">
              <Label text="이런 분께 추천합니다 (한 줄에 하나씩)">
                <textarea rows={4} className={textareaCls} value={arrToLines(form.targets)} onChange={e => patch('targets', linesToArr(e.target.value))} />
              </Label>
              <Label text="식약처 인정 기능성 / 제품 특징 (한 줄에 하나씩)">
                <textarea rows={4} className={textareaCls} value={arrToLines(form.claims)} onChange={e => patch('claims', linesToArr(e.target.value))} />
              </Label>
            </div>

            <div className="grid sm:grid-cols-2 gap-5">
              <Label text="추가 특징 (선택, 한 줄에 하나씩)">
                <textarea rows={3} className={textareaCls} value={arrToLines(form.features)} onChange={e => patch('features', linesToArr(e.target.value))} />
              </Label>
              <Label text="섭취 / 사용 방법">
                <textarea rows={3} className={textareaCls} value={form.usage ?? ''} onChange={e => patch('usage', e.target.value)} />
              </Label>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-gray-600">핵심 원료 / 성분</span>
                <button type="button" onClick={() => patch('ingredients', [...(form.ingredients ?? []), { name: '', amount: '', note: '' }])} className="text-xs font-bold text-brand">+ 원료 추가</button>
              </div>
              <div className="space-y-2">
                {(form.ingredients ?? []).map((ing, i) => (
                  <div key={i} className="grid sm:grid-cols-[1fr_1fr_1fr_auto] gap-2">
                    <input className={inputCls} placeholder="원료명" value={ing.name} onChange={e => patch('ingredients', form.ingredients.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                    <input className={inputCls} placeholder="함량 (예: 60mg)" value={ing.amount ?? ''} onChange={e => patch('ingredients', form.ingredients.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} />
                    <input className={inputCls} placeholder="비고 (예: 부원료)" value={ing.note ?? ''} onChange={e => patch('ingredients', form.ingredients.map((x, j) => (j === i ? { ...x, note: e.target.value } : x)))} />
                    <button type="button" onClick={() => patch('ingredients', form.ingredients.filter((_, j) => j !== i))} className="px-3 h-10 rounded-lg border border-gray-200 text-xs text-red-500">삭제</button>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-gray-600">영양성분 기준치 그래프</span>
                <button type="button" onClick={() => patch('nutrition', [...(form.nutrition ?? []), { name: '', amount: '', pct: undefined }])} className="text-xs font-bold text-brand">+ 항목 추가</button>
              </div>
              <div className="space-y-2">
                {(form.nutrition ?? []).map((n, i) => (
                  <div key={i} className="grid sm:grid-cols-[1fr_1fr_120px_auto] gap-2">
                    <input className={inputCls} placeholder="영양소명" value={n.name} onChange={e => patch('nutrition', (form.nutrition ?? []).map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                    <input className={inputCls} placeholder="함량 (예: 60mg)" value={n.amount} onChange={e => patch('nutrition', (form.nutrition ?? []).map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} />
                    <OptionalNumericInput className={inputCls} placeholder="기준치 %" value={n.pct} onChange={val => patch('nutrition', (form.nutrition ?? []).map((x, j) => (j === i ? { ...x, pct: val } : x)))} />
                    <button type="button" onClick={() => patch('nutrition', (form.nutrition ?? []).filter((_, j) => j !== i))} className="px-3 h-10 rounded-lg border border-gray-200 text-xs text-red-500">삭제</button>
                  </div>
                ))}
              </div>
            </div>

            <Label text="제품별 추가 주의사항 (한 줄에 하나씩)">
              <textarea rows={3} className={textareaCls} value={arrToLines(form.cautions)} onChange={e => patch('cautions', linesToArr(e.target.value))} placeholder="예: 우유, 대두를 함유하고 있습니다." />
            </Label>
          </div>
        )}

        {tab === 'search' && (
          <div className="space-y-6">
            <Label text="검색 키워드 · 동의어 (쉼표 또는 줄바꿈 구분)">
              <textarea
                rows={3}
                className={textareaCls}
                value={keywordsText}
                onChange={e => setKeywordsText(e.target.value)}
                placeholder="예: 프로알지, 아르지닌, 혈행, 활력, 원팩, 스틱비타민"
              />
            </Label>

            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold text-gray-600">제품별 자주 묻는 질문 (FAQ)</span>
                <button type="button" onClick={() => patch('faq', [...(form.faq ?? []), { q: '', a: '' }])} className="text-xs font-bold text-brand">+ FAQ 추가</button>
              </div>
              <div className="space-y-3">
                {(form.faq ?? []).map((f, i) => (
                  <div key={i} className="border border-gray-200 rounded-xl p-4 space-y-2 bg-gray-50">
                    <div className="flex gap-2">
                      <input className={inputCls} placeholder="질문" value={f.q} onChange={e => patch('faq', (form.faq ?? []).map((x, j) => (j === i ? { ...x, q: e.target.value } : x)))} />
                      <button type="button" onClick={() => patch('faq', (form.faq ?? []).filter((_, j) => j !== i))} className="px-3 h-10 rounded-lg border border-gray-200 bg-white text-xs text-red-500 shrink-0">삭제</button>
                    </div>
                    <textarea rows={2} className={textareaCls} placeholder="답변" value={f.a} onChange={e => patch('faq', (form.faq ?? []).map((x, j) => (j === i ? { ...x, a: e.target.value } : x)))} />
                  </div>
                ))}
                {(form.faq ?? []).length === 0 && <p className="text-xs text-gray-400">등록된 제품 FAQ가 없습니다.</p>}
              </div>
            </div>
          </div>
        )}

        {tab === 'internal' && (
          <div className="space-y-6">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-gray-600">패키지 구성품 (혼합 패키지인 경우)</span>
                <button type="button" onClick={() => patch('components', [...(form.components ?? []), { id: '', name: '', qty: 1 }])} className="text-xs font-bold text-brand">+ 구성품 추가</button>
              </div>
              <div className="space-y-2">
                {(form.components ?? []).map((c, i) => (
                  <div key={i} className="grid sm:grid-cols-[180px_1fr_90px_auto] gap-2">
                    <select
                      className={inputCls}
                      value={c.id ?? ''}
                      onChange={e => {
                        const found = allProducts.find(p => p.id === e.target.value);
                        patch('components', (form.components ?? []).map((x, j) => (j === i ? { ...x, id: e.target.value, name: found ? found.name : x.name } : x)));
                      }}
                    >
                      <option value="">직접 입력</option>
                      {allProducts.filter(p => p.id !== form.id).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                    <input className={inputCls} placeholder="구성품명" value={c.name} onChange={e => patch('components', (form.components ?? []).map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                    <NumericInput className={inputCls} min={1} value={c.qty} onChange={val => patch('components', (form.components ?? []).map((x, j) => (j === i ? { ...x, qty: val } : x)))} />
                    <button type="button" onClick={() => patch('components', (form.components ?? []).filter((_, j) => j !== i))} className="px-3 h-10 rounded-lg border border-gray-200 text-xs text-red-500">삭제</button>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-gray-600 mb-2">함께 추천하는 제품 (최대 4개 권장)</span>
              <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto p-3 border border-gray-200 rounded-xl bg-gray-50">
                {allProducts.filter(p => p.id !== form.id && p.status !== 'hidden').slice(0, 60).map(p => {
                  const on = (form.crossSell ?? []).includes(p.id);
                  return (
                    <button
                      type="button"
                      key={p.id}
                      onClick={() => toggleCrossSell(p.id)}
                      className={`px-2.5 py-1 rounded-full text-xs border ${on ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-600 border-gray-200'}`}
                    >
                      {p.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <Label text="오픈 전 검수 메모 (관리자 전용 productInternal 컬렉션에 별도 분리 저장)">
              <textarea rows={3} className={textareaCls} value={arrToLines(form.verify)} onChange={e => patch('verify', linesToArr(e.target.value))} />
            </Label>

            <div className="grid sm:grid-cols-2 gap-4">
              <Label text="글로벌(EU) 대응 품목명 (관리자 전용)">
                <input className={inputCls} value={form.globalMap?.name ?? ''} onChange={e => patch('globalMap', { name: e.target.value, note: form.globalMap?.note ?? '' })} />
              </Label>
              <Label text="글로벌 대응 주의사항 (관리자 전용)">
                <input className={inputCls} value={form.globalMap?.note ?? ''} onChange={e => patch('globalMap', { name: form.globalMap?.name ?? '', note: e.target.value })} />
              </Label>
            </div>
          </div>
        )}
      </div>

      {/* 하단 고정 액션 바 */}
      <div className="sticky bottom-0 z-20 bg-white/95 backdrop-blur border border-gray-200 rounded-2xl px-5 py-3 flex flex-wrap items-center justify-between gap-3 shadow-[0_-4px_16px_-4px_rgba(0,0,0,0.08)]">
        <button
          type="button"
          onClick={onCancel}
          className="px-3.5 h-9 rounded-xl border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
        >
          ← 목록으로 돌아가기
        </button>
        <div className="flex flex-wrap items-center gap-2.5">
          {!isNew && (
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(true)}
              disabled={busy}
              className="h-9 px-4 rounded-xl border border-red-200 text-red-600 text-xs font-semibold hover:bg-red-50 disabled:opacity-50 cursor-pointer"
            >
              삭제
            </button>
          )}
          <button
            type="button"
            onClick={save}
            disabled={busy}
            className="h-9 px-6 rounded-xl bg-brand text-white text-xs font-bold hover:bg-brand-dark disabled:opacity-50 cursor-pointer"
          >
            {busy ? saveStatus || '저장 중…' : '변경사항 저장'}
          </button>
        </div>
      </div>
    </div>
  );
}

function Label({ text, children }: { text: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-semibold text-gray-600 mb-1.5">{text}</span>
      {children}
    </label>
  );
}
