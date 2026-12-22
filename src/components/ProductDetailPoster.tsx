import { useEffect, useState } from 'react';
import type { CatalogItem, LegalType, Product, ProductInfo } from '../types';
import { formatKRW, useI18n } from '../i18n';
import { displayName } from '../productNames';
import { requiresV8DetailPosters } from '../catalog';
import {
  getCutoutDataUrl,
  getDetailTheme,
  hasSevenDetailPosters,
  isAutoDetailPosterUrl,
} from '../lib/detailBanners';
import { generateAndUploadDetailPosters } from '../lib/detailPosterGenerator';
import { useAuth } from '../lib/auth';
import { ProductVisual } from './ProductVisual';

interface TranslatedShape {
  headline: string;
  spec?: string;
  targets: string[];
  ingredients: { name: string; amount?: string; note?: string }[];
  claims: string[];
  features?: string[];
  usage?: string;
  faq?: { q: string; a: string }[];
  cautions: string[];
  nutritionNames?: string[];
}

interface ComponentRow {
  id?: string;
  name: string;
  qty: number;
  label: string;
  product?: Product;
  legalType: LegalType;
  unit: number;
}

interface PosterProps {
  product: Product;
  products: Product[];
  catalogItem?: CatalogItem;
  info: ProductInfo;
  data: TranslatedShape;
  componentRows: ComponentRow[];
  packageSum: number;
  packageHasUnknown: boolean;
  onSelectProduct: (p: Product) => void;
}

// Tracks products already queued for silent 7-image Firebase Storage upgrade during this session
const autoUpgradeAttemptedIds = new Set<string>();

function StudioCutoutProduct({
  product,
  products,
}: {
  product: Product;
  products: Product[];
}) {
  const [cutoutSrc, setCutoutSrc] = useState<string>('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setCutoutSrc('');
    setFailed(false);
    if (!product.imageUrl) return;

    getCutoutDataUrl(product.imageUrl)
      .then((url) => {
        if (active && url) setCutoutSrc(url);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
    };
  }, [product.imageUrl]);

  if (product.imageUrl && !failed) {
    return (
      <img
        src={cutoutSrc || product.imageUrl}
        alt={product.name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="max-h-[300px] sm:max-h-[370px] w-auto object-contain select-none drop-shadow-[0_26px_28px_rgba(15,23,42,0.38)] transition-opacity duration-200"
      />
    );
  }

  return (
    <div className="w-64 h-64 sm:w-80 sm:h-80 rounded-3xl bg-white/90 backdrop-blur-sm shadow-2xl flex items-center justify-center p-4">
      <ProductVisual product={product} products={products} size="hero" />
    </div>
  );
}

export function ProductDetailPoster({
  product,
  products,
  catalogItem,
  info,
  data,
  componentRows,
  packageSum,
  packageHasUnknown,
  onSelectProduct,
}: PosterProps) {
  const { t, lang } = useI18n();
  const { isAdmin } = useAuth();
  const theme = getDetailTheme(product.category);
  const isCosmetic = info.legalType === 'cosmetic' || info.legalType === 'functionalCosmetic';
  const isPackage = info.legalType === 'package';
  const isAccessory = info.legalType === 'accessory';

  const gallery = catalogItem?.gallery ?? [];
  const needsV8 = requiresV8DetailPosters(catalogItem?.id || product.id);
  const hasSevenSaved = hasSevenDetailPosters(gallery, needsV8);
  const customGallery = gallery.filter((u) => !isAutoDetailPosterUrl(u));

  // Automatically generate & store all 7 detail poster images (.webp) into Firebase Storage
  // whenever an admin views a product that doesn't yet have the 7-image set (including upgrading old 4-image items).
  const itemId = catalogItem?.id ?? '';
  useEffect(() => {
    if (!isAdmin || !catalogItem || !itemId) return;
    if (hasSevenSaved) return;
    if (autoUpgradeAttemptedIds.has(itemId)) return;

    autoUpgradeAttemptedIds.add(itemId);
    generateAndUploadDetailPosters(catalogItem).catch(() => {
      autoUpgradeAttemptedIds.delete(itemId);
    });
  }, [isAdmin, itemId, hasSevenSaved, catalogItem]);

  // Display saved 7-image Firebase Storage detail posters seamlessly in Korean mode
  const showSavedPosters = hasSevenSaved && lang === 'ko';

  const points = [...data.claims, ...(data.features ?? [])].filter(Boolean);
  const effectivePoints =
    points.length >= 3
      ? points.slice(0, 4)
      : [
          ...points,
          data.headline || theme.subCopy,
          '까다로운 원료 선별과 체계적인 배합 설계 기준 적용',
          '원료 입고부터 출하까지 600여 가지 글로벌 품질 관리 테스트 통과',
        ]
          .filter((v, idx, arr) => Boolean(v) && arr.indexOf(v) === idx)
          .slice(0, 4);

  const effectiveTargets =
    data.targets.length >= 3
      ? data.targets.slice(0, 4)
      : [
          ...data.targets,
          '바쁜 일상 속 부족해지기 쉬운 균형 잡힌 데일리 루틴을 채우고 싶은 분',
          '원료부터 제조 공정까지 검증된 글로벌 품질 기준의 제품을 선호하는 분',
          '매일 간편하고 꾸준하게 실천할 수 있는 웰니스 솔루션을 찾는 분',
        ]
          .filter((v, idx, arr) => Boolean(v) && arr.indexOf(v) === idx)
          .slice(0, 4);

  const claimsHeading =
    info.legalType === 'health'
      ? t.detail.claimsHealth
      : info.legalType === 'functionalCosmetic'
      ? t.detail.claimsFuncCos
      : isPackage
      ? t.detail.claimsPackage
      : t.detail.features;

  const routineSteps = isCosmetic
    ? [
        ['STEP 01 · 피부 결 정돈', '세안 후 깨끗한 피부 상태에서 적당량을 준비합니다.'],
        ['STEP 02 · 부드러운 흡수', data.usage || '얼굴 안쪽에서 바깥쪽으로 피부 결을 따라 부드럽게 펴 바릅니다.'],
        ['STEP 03 · 직사광선 차단 보관', '사용 후 캡을 닫아 직사광선과 고온다습한 곳을 피해 실온 보관하세요.'],
      ]
    : isAccessory
    ? [
        ['STEP 01 · 사용 전 점검', '첫 사용 전 미온수로 가볍게 세척하거나 제품 상태를 확인합니다.'],
        ['STEP 02 · 데일리 휴대 활용', data.usage || '분말·캡슐 뉴트리션 혼합 또는 외출·운동 시 간편하게 휴대하세요.'],
        ['STEP 03 · 건조 및 청결 유지', '사용 후 물기를 완전히 건조하여 통풍이 잘되는 서늘한 곳에 보관하세요.'],
      ]
    : [
        ['STEP 01 · 권장량 확인', '섭취 전 제품 라벨의 1회 권장 분량과 원료명을 확인하고 충분한 물을 준비합니다.'],
        ['STEP 02 · 규칙적인 섭취', data.usage || '매일 일정한 시간대에 충분한 물과 함께 권장 섭취 방법에 따라 섭취하세요.'],
        ['STEP 03 · 안심 보관 가이드', '직사광선과 습기를 피해 서늘하고 건조한 곳에 보관하시기 바랍니다.'],
      ];

  const effectiveCautions =
    data.cautions.length > 0
      ? data.cautions
      : isCosmetic
      ? [
          '화장품 사용 시 또는 사용 후 직사광선에 의하여 붉은 반점, 부어오름 또는 가려움증 등의 이상 증상이 있는 경우 전문의와 상담하십시오.',
          '상처가 있는 부위 등에는 사용을 자제하고 어린이의 손이 닿지 않는 곳에 보관하십시오.',
        ]
      : [
          '특이체질 및 알레르기 체질이신 경우 원료 성분을 확인하신 후 섭취하시기 바랍니다.',
          '임산부, 수유부, 질환 치료 중이거나 의약품 복용 중이신 분은 전문가와 상담 후 섭취하십시오.',
        ];

  return (
    <div className="max-w-[860px] mx-auto">
      {/* ── SEAMLESS 860PX NAVER BRAND STORE 7-SLICE LONG-FORM DETAIL CANVAS ── */}
      <div className="border border-slate-200/80 bg-white overflow-hidden">
        {showSavedPosters ? (
          <div>
            {gallery.map((src, idx) => {
              const sectionId =
                idx === 0
                  ? 'detail-story'
                  : idx === 2
                  ? 'detail-points'
                  : idx === 3
                  ? 'detail-formula'
                  : undefined;
              return (
                <img
                  key={`${src}-${idx}`}
                  id={sectionId}
                  src={src}
                  alt={`${displayName(product, lang)} 상세페이지 ${idx + 1}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-auto block select-none"
                />
              );
            })}
          </div>
        ) : (
          <>
            {/* ── POSTER 01: EDITORIAL INTRO & STUDIO PODIUM HERO ── */}
            <section
              id="detail-story"
              className="relative overflow-hidden text-white"
              style={{ backgroundColor: theme.darkSurfaceHex }}
            >
              <div className="px-6 sm:px-14 pt-12 sm:pt-16 pb-8 text-center relative z-10">
                <div className="text-xs font-bold tracking-[0.2em] text-sky-300">
                  {theme.seriesLabel} · {t.legal[info.legalType]}
                </div>
                <h2 className="mt-4 text-3xl sm:text-[42px] font-extrabold tracking-tight leading-[1.18] text-balance max-w-2xl mx-auto">
                  {displayName(product, lang)}
                </h2>
                {(info.englishName || lang !== 'ko') && (
                  <p className="mt-2 text-sm sm:text-base text-slate-400 font-medium">
                    {lang === 'ko' ? info.englishName : product.name}
                  </p>
                )}
                <p className="mt-5 text-base sm:text-lg text-slate-200/90 leading-relaxed max-w-xl mx-auto text-balance">
                  {data.headline || theme.subCopy}
                </p>
              </div>

              <div className="relative h-[420px] sm:h-[560px] w-full">
                <img
                  src={theme.heroBackdrop}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover object-center"
                />
                <div
                  className="absolute inset-x-0 top-0 h-36"
                  style={{
                    background: `linear-gradient(to bottom, ${theme.darkSurfaceHex} 0%, rgba(15,23,42,0.35) 55%, rgba(15,23,42,0) 100%)`,
                  }}
                />
                <div
                  className="absolute inset-x-0 bottom-0 h-32"
                  style={{
                    background: `linear-gradient(to top, ${theme.darkSurfaceHex} 0%, rgba(15,23,42,0) 100%)`,
                  }}
                />

                <div className="absolute inset-0 flex items-center justify-center px-6 pb-8 sm:pb-10">
                  <div className="relative flex flex-col items-center">
                    <StudioCutoutProduct product={product} products={products} />
                    <div
                      aria-hidden="true"
                      className="w-48 sm:w-64 h-6 -mt-3 rounded-full bg-slate-950/35 blur-md"
                    />
                  </div>
                </div>
              </div>

              <div className="px-6 sm:px-14 py-8 border-t border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-6 text-center">
                <div>
                  <div className="text-xs font-medium text-slate-400">제품 분류</div>
                  <div className="mt-1.5 text-base font-bold text-white">
                    {t.legal[info.legalType]}
                  </div>
                </div>
                <div className="sm:border-x sm:border-white/10 sm:px-4">
                  <div className="text-xs font-medium text-slate-400">{t.detail.spec}</div>
                  <div className="mt-1.5 text-base font-bold text-white tabular-nums">
                    {data.spec ||
                      (isPackage
                        ? t.detail.itemsCount(componentRows.length)
                        : t.detail.labelCheck)}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-medium text-slate-400">글로벌 품질 검증</div>
                  <div className="mt-1.5 text-base font-bold text-white tabular-nums">
                    600+ Quality Tests
                  </div>
                </div>
              </div>
            </section>

            {/* ── POSTER 02: MORNING LIFESTYLE EMPATHY & TARGET AUDIENCE ── */}
            <section className="bg-white border-t border-slate-200/80">
              <div className="relative h-72 sm:h-96 overflow-hidden text-white flex items-center justify-center text-center px-6">
                <img
                  src={theme.lifestyleBackdrop}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-b from-slate-950/55 via-slate-950/45 to-slate-950/85" />
                <div className="relative z-10 max-w-xl">
                  <div className="text-xs font-bold tracking-[0.2em] text-sky-300">
                    DAILY WELLNESS CURATION
                  </div>
                  <h3 className="mt-3 text-2xl sm:text-4xl font-extrabold tracking-tight text-balance">
                    매일의 컨디션을 바꾸는 작은 습관
                  </h3>
                  <p className="mt-3 text-sm sm:text-base text-slate-200 text-balance">
                    {displayName(product, lang)}과(와) 함께 일상 속 균형 잡힌 웰니스 루틴을 시작해 보세요.
                  </p>
                </div>
              </div>

              <div className="px-6 sm:px-14 py-12 sm:py-14">
                <div
                  className="text-xs font-bold tracking-[0.2em]"
                  style={{ color: theme.accentHex }}
                >
                  RECOMMENDED FOR YOU
                </div>
                <h4 className="mt-2 text-2xl sm:text-[30px] font-extrabold text-slate-900 tracking-tight">
                  {t.detail.forYou}
                </h4>
                <div className="mt-6 space-y-3">
                  {effectiveTargets.map((tg, i) => (
                    <div
                      key={i}
                      className="rounded-2xl bg-slate-900 text-white px-6 py-5 flex items-start sm:items-center gap-4"
                    >
                      <span className="text-xs font-extrabold tracking-widest text-sky-300 shrink-0 tabular-nums">
                        CHECK 0{i + 1}
                      </span>
                      <p className="text-sm sm:text-base text-slate-100 font-medium leading-relaxed">
                        {tg}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* ── POSTER 03: KEY CHECK POINTS ── */}
            <section id="detail-points" className="bg-white border-t border-slate-200/80">
              <div className="bg-slate-50 px-6 sm:px-14 py-12 sm:py-16 text-center border-b border-slate-100">
                <div
                  className="text-xs font-bold tracking-[0.2em]"
                  style={{ color: theme.accentHex }}
                >
                  KEY CHECK POINTS
                </div>
                <h3 className="mt-3 text-2xl sm:text-[34px] font-extrabold text-slate-900 tracking-tight text-balance">
                  {claimsHeading}
                </h3>
                <p className="mt-3 text-sm sm:text-base text-slate-500 max-w-lg mx-auto text-balance">
                  까다로운 원료 기준과 과학적 배합으로 완성한 핵심 설계 포인트를 확인하세요.
                </p>
              </div>

              <div className="px-6 sm:px-14 py-10 sm:py-14 space-y-4">
                {effectivePoints.map((pt, idx) => (
                  <div
                    key={idx}
                    className="rounded-2xl border border-slate-200/90 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-7"
                    style={{
                      backgroundColor: idx % 2 === 0 ? '#F8FAFC' : theme.accentSoftHex,
                    }}
                  >
                    <div className="shrink-0">
                      <span
                        className="text-xs font-extrabold tracking-[0.18em] block"
                        style={{ color: theme.accentHex }}
                      >
                        POINT 0{idx + 1}
                      </span>
                      <span className="text-3xl sm:text-4xl font-black text-slate-900/15 tabular-nums leading-none mt-1 block">
                        0{idx + 1}
                      </span>
                    </div>
                    <p className="text-base sm:text-[19px] font-bold text-slate-900 leading-snug text-balance">
                      {pt}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* ── POSTER 04: BOTANICAL EXTRACTION SCIENCE & CORE INGREDIENTS / PACKAGE ── */}
            <section id="detail-formula" className="bg-slate-50 border-t border-slate-200/80">
              <div className="relative h-64 sm:h-80 overflow-hidden text-white flex items-center justify-center text-center px-6">
                <img
                  src={theme.scienceBackdrop}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-b from-slate-950/60 via-slate-950/55 to-slate-950/88" />
                <div className="relative z-10 max-w-xl">
                  <div className="text-xs font-bold tracking-[0.2em] text-sky-300">
                    FORMULA &amp; RAW MATERIAL SCIENCE
                  </div>
                  <h3 className="mt-3 text-2xl sm:text-[34px] font-extrabold tracking-tight text-balance">
                    {isPackage
                      ? t.detail.components
                      : info.legalType === 'health'
                      ? t.detail.ingredientsHealth
                      : t.detail.ingredients}
                  </h3>
                  <p className="mt-2 text-sm text-slate-200">
                    까다로운 원료 검수와 과학적 배합 비율로 완성도를 높였습니다.
                  </p>
                </div>
              </div>

              <div className="px-6 sm:px-14 py-12 sm:py-14">
                {isPackage && componentRows.length > 0 ? (
                  <>
                    <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
                      {componentRows.map((r, i) => (
                        <button
                          key={i}
                          type="button"
                          disabled={!r.product}
                          onClick={() => r.product && onSelectProduct(r.product)}
                          className="w-full flex items-center gap-4 px-5 py-4 text-left hover:bg-slate-50 disabled:cursor-default transition-colors"
                        >
                          <div className="w-14 h-14 shrink-0 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center overflow-hidden">
                            {r.product ? (
                              <ProductVisual product={r.product} products={products} size="thumb" />
                            ) : (
                              <span className="text-[10px] text-slate-400">IMG</span>
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-xs text-slate-500">{t.legal[r.legalType]}</div>
                            <div className="text-sm sm:text-base text-slate-900 font-bold truncate mt-0.5">
                              {r.label}
                            </div>
                            <div className="text-xs text-slate-400 tabular-nums mt-0.5">
                              {r.unit ? `${formatKRW(r.unit)} × ${r.qty}` : t.detail.unitUnknown}
                            </div>
                          </div>
                          <div className="text-base font-extrabold text-slate-900 tabular-nums">
                            × {r.qty}
                          </div>
                        </button>
                      ))}
                    </div>
                    {packageSum > 0 && (
                      <div className="mt-5 text-right text-sm text-slate-500 tabular-nums">
                        {t.detail.sumRef}:{' '}
                        <span className="text-slate-900 font-extrabold text-lg ml-2">
                          {formatKRW(packageSum)}
                          {packageHasUnknown ? t.detail.plusUnknown : ''}
                        </span>
                      </div>
                    )}
                  </>
                ) : data.ingredients.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {data.ingredients.map((ing, i) => (
                      <div
                        key={i}
                        className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between"
                      >
                        <div>
                          <div className="text-xs font-bold text-slate-400 tabular-nums">
                            INGREDIENT 0{i + 1}
                          </div>
                          <div className="text-lg font-bold text-slate-900 mt-1">{ing.name}</div>
                        </div>
                        {(ing.amount || ing.note) && (
                          <div className="mt-4 pt-3 border-t border-slate-100">
                            {ing.amount && (
                              <div
                                className="text-xl font-extrabold tabular-nums"
                                style={{ color: theme.accentHex }}
                              >
                                {ing.amount}
                              </div>
                            )}
                            {ing.note && (
                              <div className="text-xs text-slate-500 mt-1 leading-relaxed">
                                {ing.note}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {[
                      ['FORMULA PILLAR 01', '공식 품목 분류', t.legal[info.legalType]],
                      ['FORMULA PILLAR 02', '표준 포장 규격', data.spec || t.detail.labelCheck],
                      ['FORMULA PILLAR 03', '라인업 설계', product.category],
                      ['FORMULA PILLAR 04', '글로벌 품질 검증', '600+ Quality Tests'],
                    ].map(([k, title, val]) => (
                      <div key={k} className="bg-white border border-slate-200 rounded-2xl p-6">
                        <div className="text-xs font-bold text-slate-400">{k}</div>
                        <div className="text-base font-bold text-slate-900 mt-1">{title}</div>
                        <div
                          className="text-lg font-extrabold mt-3 tabular-nums"
                          style={{ color: theme.accentHex }}
                        >
                          {val}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* ── POSTER 05: NUTRITION FACTS INFOGRAPHIC OR PRODUCT SPEC SHEET ── */}
            <section className="bg-white border-t border-slate-200/80">
              <div
                className="px-6 sm:px-14 py-12 text-center text-white"
                style={{ backgroundColor: theme.darkSurfaceHex }}
              >
                <div className="text-xs font-bold tracking-[0.2em] text-sky-300">
                  {info.nutrition && info.nutrition.length > 0
                    ? 'DAILY NUTRITION FACTS'
                    : 'PRODUCT SPECIFICATION MATRIX'}
                </div>
                <h3 className="mt-3 text-2xl sm:text-[34px] font-extrabold tracking-tight text-balance">
                  {info.nutrition && info.nutrition.length > 0
                    ? info.nutrition.some((n) => n.pct)
                      ? t.detail.nutritionPct
                      : t.detail.nutrition
                    : '상세 규격 및 포뮬러 밸런스 시트'}
                </h3>
                <p className="mt-2 text-sm text-slate-300">
                  {info.nutrition && info.nutrition.length > 0
                    ? '일일 섭취량 기준 영양소 함량과 기준치 대비 비율을 투명하게 공개합니다.'
                    : '제품 선택 전 확인해야 할 공식 분류·규격·품질 설계 기준입니다.'}
                </p>
              </div>

              <div className="px-6 sm:px-14 py-12">
                {info.nutrition && info.nutrition.length > 0 ? (
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5">
                    {info.nutrition.map((n, i) => (
                      <div key={i}>
                        <div className="flex justify-between items-baseline text-sm mb-2">
                          <span className="text-slate-900 font-bold">
                            {data.nutritionNames?.[i] ?? n.name}
                            <span className="text-slate-400 font-medium ml-2 tabular-nums">
                              {n.amount}
                            </span>
                          </span>
                          {n.pct !== undefined && (
                            <span
                              className="font-extrabold tabular-nums"
                              style={{
                                color: n.pct >= 100 ? theme.accentHex : '#475569',
                              }}
                            >
                              {n.pct}%
                            </span>
                          )}
                        </div>
                        <div className="h-2.5 rounded-full bg-slate-200 overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${n.pct !== undefined ? Math.min(n.pct, 100) : 65}%`,
                              backgroundColor:
                                n.pct !== undefined && n.pct >= 100 ? theme.accentHex : '#64748B',
                            }}
                          />
                        </div>
                      </div>
                    ))}
                    <p className="text-[11px] text-slate-400 pt-2">{t.detail.nutritionNote}</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {[
                      ['공식 제품명', displayName(product, lang)],
                      ['품목 분류', t.legal[info.legalType]],
                      [t.detail.spec, data.spec || t.detail.labelCheck],
                      ['핵심 설계 방향', data.headline || theme.subCopy],
                    ].map(([k, v], idx) => (
                      <div
                        key={k}
                        className={`rounded-2xl border border-slate-200 px-6 py-5 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-6 ${
                          idx % 2 === 0 ? 'bg-slate-50' : 'bg-white'
                        }`}
                      >
                        <span className="w-40 shrink-0 text-xs font-bold text-slate-500">{k}</span>
                        <span className="text-sm sm:text-base font-bold text-slate-900">{v}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* ── POSTER 06: 3-STEP DAILY ROUTINE & STORAGE GUIDE ── */}
            <section className="bg-slate-50 px-6 sm:px-14 py-12 sm:py-16 border-t border-slate-200/80">
              <div className="text-center">
                <div
                  className="text-xs font-bold tracking-[0.2em]"
                  style={{ color: theme.accentHex }}
                >
                  HOW TO USE · DAILY ROUTINE
                </div>
                <h3 className="mt-2 text-2xl sm:text-[32px] font-extrabold text-slate-900 tracking-tight">
                  {isCosmetic ? t.detail.usageCosmetic : t.detail.usageIntake}
                </h3>
              </div>

              <div className="mt-8 rounded-2xl bg-slate-900 text-white p-6 sm:p-8">
                <div className="text-xs font-bold tracking-[0.18em] text-sky-300">
                  OFFICIAL USAGE GUIDE
                </div>
                <p className="mt-2 text-base sm:text-lg font-medium leading-relaxed">
                  {data.usage ||
                    '제품 패키지 라벨에 표기된 공식 권장 섭취·사용 방법 및 일일 권장량을 확인한 후 이용하십시오.'}
                </p>
              </div>

              <div className="mt-5 space-y-3">
                {routineSteps.map(([step, desc]) => (
                  <div
                    key={step}
                    className="rounded-2xl bg-white border border-slate-200 p-6"
                  >
                    <div
                      className="text-xs font-extrabold tracking-[0.16em]"
                      style={{ color: theme.accentHex }}
                    >
                      {step}
                    </div>
                    <p className="mt-2 text-sm sm:text-base font-semibold text-slate-800 leading-relaxed">
                      {desc}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* ── POSTER 07: 50-YEAR QUALITY ASSURANCE LAB & OFFICIAL LEGAL NOTICE ── */}
            <section className="bg-white border-t border-slate-200/80">
              <div className="relative overflow-hidden text-white">
                <img
                  src={theme.trustBackdrop}
                  alt="Synergy Quality Assurance Laboratory"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-b from-slate-950/85 via-slate-950/75 to-slate-950/92" />

                <div className="relative z-10 px-6 sm:px-14 py-14 sm:py-20 text-center">
                  <div className="text-xs font-bold tracking-[0.22em] text-sky-300">
                    QUALITY ASSURANCE · NATURE’S SUNSHINE HERITAGE
                  </div>
                  <h3 className="mt-3 text-2xl sm:text-[34px] font-extrabold tracking-tight text-balance">
                    {t.detail.whySynergy}
                  </h3>
                  <p className="mt-3 text-sm sm:text-base text-slate-300 max-w-xl mx-auto">
                    원료 입고부터 출하까지 자체 제조 시설에서 수백 가지 정밀 품질 검사를 거칩니다.
                  </p>

                  <div className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-4 text-left">
                    {t.trust.map(([stat, title, desc]) => (
                      <div
                        key={title}
                        className="rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15 p-6"
                      >
                        <div className="text-2xl sm:text-3xl font-extrabold text-sky-300 tabular-nums">
                          {stat}
                        </div>
                        <div className="text-sm font-bold text-white mt-2">{title}</div>
                        <p className="text-xs text-slate-300 leading-relaxed mt-2">{desc}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="px-6 sm:px-14 py-10 bg-white space-y-4">
                <h4 className="text-base sm:text-lg font-extrabold text-slate-900">
                  {isCosmetic ? t.detail.noticeCosmetic : t.detail.noticeIntake}
                </h4>
                <ul className="space-y-2 text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {effectiveCautions.map((c, idx) => (
                    <li key={idx}>• {c}</li>
                  ))}
                </ul>
              </div>
            </section>

            {/* Custom uploaded extra images (if any non-auto images were manually added) */}
            {customGallery.length > 0 && (
              <section className="bg-white border-t border-slate-200/80">
                {customGallery.map((src, idx) => (
                  <img
                    key={`${src}-${idx}`}
                    src={src}
                    alt={`${displayName(product, lang)} 추가 상세 이미지 ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-auto block"
                  />
                ))}
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
