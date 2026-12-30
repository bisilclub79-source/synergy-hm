import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ChevronDown, LogIn, ShoppingBag, X } from 'lucide-react';
import { Product, LegalType } from '../types';
import { useI18n, formatKRW } from '../i18n';
import { useCatalog } from '../store/catalog';
import { displayName } from '../productNames';
import { useTranslatedInfo } from '../lib/translate';
import { useCart, isPurchasable } from '../cart';
import { MAX_QTY_PER_ITEM } from '../config/shop';
import { useAuth } from '../lib/auth';
import { getVisiblePrices, resolveUnitPrice } from '../lib/pricing';
import { ProductVisual } from './ProductVisual';
import { ProductDetailPoster } from './ProductDetailPoster';
import { NumericInput } from './NumericInput';

interface ProductDetailProps {
  product: Product;
  products: Product[];
  onBack: () => void;
  onSelect: (product: Product) => void;
  onAdded: () => void;
}

function QtyStepper({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <div className="inline-flex items-center border border-slate-300 rounded-lg overflow-hidden">
      <button
        type="button"
        onClick={() => onChange(Math.max(1, value - 1))}
        className="w-10 h-10 text-slate-600 hover:bg-slate-50 text-lg transition-colors"
        aria-label="수량 감소"
      >
        −
      </button>
      <NumericInput
        value={value}
        min={1}
        max={MAX_QTY_PER_ITEM}
        onChange={onChange}
        aria-label="수량 입력"
        className="w-12 h-10 text-center text-sm font-semibold text-slate-900 tabular-nums outline-none border-x border-slate-300"
      />
      <button
        type="button"
        onClick={() => onChange(Math.min(MAX_QTY_PER_ITEM, value + 1))}
        className="w-10 h-10 text-slate-600 hover:bg-slate-50 text-lg transition-colors"
        aria-label="수량 증가"
      >
        +
      </button>
    </div>
  );
}

type DetailTabId = 'detail-story' | 'detail-points' | 'detail-formula' | 'detail-spec';

export function ProductDetail({
  product,
  products,
  onBack,
  onSelect,
  onAdded,
}: ProductDetailProps) {
  const { t, lang } = useI18n();
  const cart = useCart();
  const { user, isMember, memberTier, openAuthModal } = useAuth();
  const { getInfo, items, config } = useCatalog();
  const catalogItem = items.find((i) => i.id === product.id);
  const { info, data, status } = useTranslatedInfo(product, getInfo(product.id), lang);
  const [qty, setQty] = useState(1);
  const [activeTab, setActiveTab] = useState<DetailTabId>('detail-story');
  const [selectedThumb, setSelectedThumb] = useState<string | null>(null);
  const [guestBuyPromptOpen, setGuestBuyPromptOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setQty(1);
    setSelectedThumb(null);
    setActiveTab('detail-story');
    setGuestBuyPromptOpen(false);
    rootRef.current?.scrollTo({ top: 0 });
  }, [product.id]);

  useEffect(() => {
    if (!guestBuyPromptOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setGuestBuyPromptOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [guestBuyPromptOpen]);

  const byId = (id?: string) => (id ? products.find((p) => p.id === id) : undefined);
  const isCosmetic =
    info.legalType === 'cosmetic' || info.legalType === 'functionalCosmetic';
  const isPackage = info.legalType === 'package';
  const purchasable = isPurchasable(product);
  const isLoggedIn = Boolean(user);
  const priceInfo = getVisiblePrices(product, memberTier, config.pricingDisplay, isLoggedIn);

  const componentRows = useMemo(() => {
    if (!info.components) return [];
    return info.components.map((c, i) => {
      const p = byId(c.id);
      const cInfo = p ? getInfo(p.id) : undefined;
      return {
        ...c,
        label: p ? displayName(p, lang) : data.componentNames?.[i] ?? c.name,
        product: p,
        legalType: (cInfo?.legalType ?? 'unverified') as LegalType,
        unit: p ? resolveUnitPrice(p, isLoggedIn ? memberTier : 'guest', config.pricingDisplay) : 0,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product.id, products, lang, data, isLoggedIn, memberTier, config.pricingDisplay]);

  const packageSum = componentRows.reduce((acc, r) => acc + r.unit * r.qty, 0);
  const packageHasUnknown = componentRows.some((r) => !r.unit);
  const crossSell = (info.crossSell ?? [])
    .map((id) => byId(id))
    .filter((p): p is Product => !!p && p.id !== product.id);
  const [boundaryTitle, boundaryDesc] = t.boundary[info.legalType];

  const fallbackPriceLabel = isPackage && packageSum > 0
    ? `${formatKRW(packageSum)}${packageHasUnknown ? '+' : ''}`
    : t.card.priceUnknown;

  const addToCart = () => {
    cart.add(product.id, qty);
    onAdded();
  };
  const proceedBuyNow = () => cart.startCheckout([{ id: product.id, qty }], 'direct');
  const buyNow = () => {
    if (!user) {
      setGuestBuyPromptOpen(true);
      return;
    }
    proceedBuyNow();
  };

  const scrollToSection = (sectionId: DetailTabId) => {
    setActiveTab(sectionId);
    const container = rootRef.current;
    const target = container?.querySelector(`#${sectionId}`) as HTMLElement | null;
    if (container && target) {
      const top =
        target.getBoundingClientRect().top -
        container.getBoundingClientRect().top +
        container.scrollTop -
        72;
      container.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    }
  };

  const categoryLabel =
    t.categoryNames[product.category as keyof typeof t.categoryNames] || product.category;
  const specText =
    data.spec ||
    (isPackage ? t.detail.itemsCount(componentRows.length) : t.detail.labelCheck);

  const customThumbs = useMemo(() => {
    const list: string[] = [];
    if (product.imageUrl) list.push(product.imageUrl);
    (catalogItem?.gallery ?? [])
      .filter((u) => !u.includes('detail-0') && !u.includes('detail-v7-') && !u.includes('detail-v8-'))
      .forEach((u) => {
        if (!list.includes(u)) list.push(u);
      });
    return list.slice(0, 6);
  }, [product.imageUrl, catalogItem?.gallery]);

  const navTabs: { id: DetailTabId; label: string }[] = [
    { id: 'detail-story', label: '상세정보' },
    { id: 'detail-points', label: '핵심 포인트' },
    { id: 'detail-formula', label: '원료 · 영양설계' },
    { id: 'detail-spec', label: '상품정보제공고시 · FAQ' },
  ];

  return (
    <div ref={rootRef} className="h-full overflow-y-auto bg-white">
      <div className="max-w-6xl mx-auto px-4 sm:px-8 lg:px-12 pt-6 lg:pt-10 pb-28">
        {/* Back button + translation notice */}
        <div className="space-y-3 mb-8">
          <div className="flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-slate-500 hover:text-slate-900 text-sm font-medium transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              {t.detail.back}
            </button>
          </div>

          {status === 'loading' && (
            <div className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5 animate-pulse">
              {t.detail.translating}
            </div>
          )}
          {status === 'unavailable' && (
            <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-4 py-2.5">
              {t.detail.translationUnavailable}
            </div>
          )}
          {status === 'translated' && (
            <div className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5">
              {t.detail.machineTranslated}
            </div>
          )}
        </div>

        {/* ── TOP CONTIGUOUS PURCHASE MODULE (NAVER BRAND STORE PDP) ── */}
        <section className="flex flex-col lg:flex-row gap-10 lg:gap-14 pb-14">
          {/* Left Product Gallery */}
          <div className="w-full lg:w-[460px] shrink-0">
            <div className="lg:sticky lg:top-6 space-y-3">
              <div className="w-full aspect-square bg-slate-50 border border-slate-200/80 rounded-2xl flex items-center justify-center overflow-hidden">
                {selectedThumb && selectedThumb !== product.imageUrl ? (
                  <img
                    src={selectedThumb}
                    alt={displayName(product, lang)}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain p-8"
                  />
                ) : (
                  <ProductVisual product={product} products={products} size="hero" />
                )}
              </div>

              {customThumbs.length > 1 && (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {customThumbs.map((src, idx) => {
                    const active = (selectedThumb ?? product.imageUrl) === src;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelectedThumb(src)}
                        className={`w-16 h-16 rounded-xl border bg-slate-50 overflow-hidden shrink-0 p-1.5 transition-colors ${
                          active ? 'border-slate-900' : 'border-slate-200 hover:border-slate-400'
                        }`}
                      >
                        <img
                          src={src}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-contain mix-blend-multiply"
                        />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Purchase Details */}
          <div className="flex-1 flex flex-col min-w-0">
            {/* Clean unboxed typographic metadata kicker */}
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500 mb-3">
              <span className="text-brand-dark font-bold">{t.legal[info.legalType]}</span>
              <span aria-hidden="true">·</span>
              <span>{categoryLabel}</span>
              {info.badge && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-slate-900 font-bold">
                    {info.badge.replace('1분 완판', t.card.soldOut1m)}
                  </span>
                </>
              )}
            </div>

            <h1 className="text-3xl lg:text-[38px] font-bold text-slate-900 leading-tight tracking-tight text-balance">
              {displayName(product, lang)}
            </h1>
            {lang === 'ko' && info.englishName && (
              <p className="text-sm text-slate-400 font-medium tracking-wide mt-1.5">
                {info.englishName}
              </p>
            )}
            {lang !== 'ko' && (
              <p className="text-sm text-slate-400 font-medium mt-1.5">{product.name}</p>
            )}

            <p className="text-slate-600 leading-relaxed text-base mt-4">{data.headline}</p>

            {info.concerns && info.concerns.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 mt-4">
                {info.concerns.map((c) => (
                  <span key={c}>#{t.concerns[c]}</span>
                ))}
              </div>
            )}

            <dl className="mt-6 divide-y divide-slate-100 border-y border-slate-200 text-sm">
              {!purchasable ? (
                <div className="flex items-baseline py-4">
                  <dt className="w-28 shrink-0 text-slate-500">
                    {isPackage ? t.detail.packageSumRef : t.detail.priceRef}
                  </dt>
                  <dd className="font-extrabold tabular-nums text-lg text-slate-400">
                    {product.status === 'soldout' ? t.card.soldOut : fallbackPriceLabel}
                  </dd>
                </div>
              ) : (
                <>
                  {priceInfo.showRetail && (
                    <div className="flex items-baseline py-3.5">
                      <dt className="w-28 shrink-0 text-slate-500">판매가</dt>
                      <dd className="flex items-baseline gap-2 flex-wrap tabular-nums">
                        <span
                          className={
                            isMember && priceInfo.showMember
                              ? 'text-base font-semibold text-slate-400 line-through'
                              : 'text-2xl font-extrabold text-slate-900'
                          }
                        >
                          {formatKRW(priceInfo.retailPrice)}
                        </span>
                      </dd>
                    </div>
                  )}
                  {priceInfo.showMember && (
                    <div className="flex items-baseline py-3.5">
                      <dt className="w-28 shrink-0 font-semibold text-brand-dark">{priceInfo.priceLabel}</dt>
                      <dd className="flex items-baseline gap-2 flex-wrap tabular-nums">
                        <span
                          className={
                            isMember
                              ? 'text-2xl font-extrabold text-brand-dark'
                              : 'text-lg font-bold text-brand-dark'
                          }
                        >
                          {formatKRW(priceInfo.memberPrice)}
                        </span>
                        <span className="text-[11px] font-medium text-brand-dark/80">
                          {isMember ? '회원 적용가' : '회원 자격 시 적용'}
                        </span>
                      </dd>
                    </div>
                  )}
                </>
              )}
              <div className="flex py-3.5">
                <dt className="w-28 shrink-0 text-slate-500">{t.detail.spec}</dt>
                <dd className="text-slate-800 leading-snug tabular-nums">{specText}</dd>
              </div>
              <div className="flex py-3.5">
                <dt className="w-28 shrink-0 text-slate-500">배송 안내</dt>
                <dd className="text-slate-700 leading-snug tabular-nums">
                  기본 {formatKRW(config.shipping.fee)} ({formatKRW(config.shipping.freeThreshold)} 이상 무료배송)
                </dd>
              </div>
              {purchasable && (
                <div className="flex items-center py-4">
                  <dt className="w-28 shrink-0 text-slate-500">{t.detail.quantity}</dt>
                  <dd>
                    <QtyStepper value={qty} onChange={setQty} />
                  </dd>
                </div>
              )}
            </dl>

            {purchasable && (
              <div className="flex items-baseline justify-between py-5">
                <span className="text-sm font-medium text-slate-600">
                  {t.detail.total}
                  {isMember && priceInfo.memberPrice > 0 && (
                    <span className="ml-1.5 text-xs text-slate-400">
                      ({priceInfo.priceLabel} 적용)
                    </span>
                  )}
                </span>
                <span className="text-2xl font-extrabold text-brand-dark tabular-nums">
                  {formatKRW(priceInfo.activePrice * qty)}
                </span>
              </div>
            )}

            {purchasable ? (
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={addToCart}
                  className="h-14 rounded-xl border-2 border-slate-900 text-slate-900 font-bold hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  {t.detail.addToCart}
                </button>
                <button
                  type="button"
                  onClick={buyNow}
                  className="h-14 rounded-xl bg-brand text-white font-bold hover:bg-brand-dark transition-colors whitespace-nowrap"
                >
                  {t.detail.buyNow}
                </button>
              </div>
            ) : (
              <div className="mt-6 h-14 rounded-xl bg-slate-100 text-slate-400 font-semibold flex items-center justify-center">
                {product.status === 'soldout' ? t.card.soldOut : t.detail.notForSale}
              </div>
            )}
            <p className="text-[11px] text-slate-400 mt-3">{t.detail.priceNote}</p>
          </div>
        </section>

        {/* ── STICKY NAVER BRAND STORE DETAIL NAVIGATION BAR ── */}
        <div className="sticky top-0 z-20 bg-white/95 backdrop-blur border-y border-slate-200 mb-10 -mx-4 px-4 sm:mx-0 sm:px-0">
          <div className="max-w-[860px] mx-auto flex overflow-x-auto scrollbar-hide">
            {navTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => scrollToSection(tab.id)}
                className={`flex-1 min-w-[130px] h-13 px-4 text-sm font-bold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === tab.id
                    ? 'border-slate-900 text-slate-900'
                    : 'border-transparent text-slate-400 hover:text-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* ── LONG-FORM 860PX VISUAL DETAIL PAGE (NAVER BRAND STORE STYLE) ── */}
        <ProductDetailPoster
          product={product}
          products={products}
          catalogItem={catalogItem}
          info={info}
          data={data}
          componentRows={componentRows}
          packageSum={packageSum}
          packageHasUnknown={packageHasUnknown}
          onSelectProduct={onSelect}
        />

        {/* ── FAQ & OFFICIAL PRODUCT INFORMATION DISCLOSURE TABLE (860PX) ── */}
        <div id="detail-spec" className="max-w-[860px] mx-auto mt-14 space-y-14">
          {/* FAQ Accordion */}
          {data.faq && data.faq.length > 0 && (
            <section>
              <div className="mb-5">
                <div className="text-xs font-bold text-brand tracking-[0.18em]">Q&amp;A · FAQ</div>
                <h2 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">
                  {t.detail.faq}
                </h2>
              </div>
              <div className="divide-y divide-slate-200 border-y border-slate-200">
                {data.faq.map((f, i) => (
                  <details key={i} className="group">
                    <summary className="cursor-pointer list-none py-5 flex justify-between items-center text-[15px] text-slate-900 font-semibold">
                      <span>
                        <span className="text-brand font-extrabold mr-2.5">Q.</span>
                        {f.q}
                      </span>
                      <ChevronDown className="w-4 h-4 text-slate-400 transition-transform group-open:rotate-180 shrink-0 ml-4" />
                    </summary>
                    <p className="pb-5 pl-6 text-sm text-slate-600 leading-relaxed">
                      {f.a}
                    </p>
                  </details>
                ))}
              </div>
            </section>
          )}

          {/* Official Korean E-Commerce Product Disclosure Table (상품정보제공고시) */}
          <section>
            <div className="mb-5">
              <div className="text-xs font-bold text-slate-400 tracking-[0.18em]">
                PRODUCT SPECIFICATION
              </div>
              <h2 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">
                상품정보제공고시 및 필수 안내
              </h2>
            </div>

            <div className="border-t-2 border-slate-900 border-b border-slate-200 divide-y divide-slate-200 text-xs sm:text-sm">
              <SpecRow label="제품명" value={displayName(product, lang)} />
              <SpecRow label="식품의 유형 / 분류" value={`${t.legal[info.legalType]} (${boundaryTitle})`} />
              <SpecRow label={t.detail.spec} value={specText} />
              {data.ingredients.length > 0 && (
                <SpecRow
                  label="주요 원료 및 성분"
                  value={data.ingredients
                    .map((ing) => (ing.amount ? `${ing.name}(${ing.amount})` : ing.name))
                    .join(', ')}
                />
              )}
              {data.usage && (
                <SpecRow
                  label={isCosmetic ? t.detail.usageCosmetic : t.detail.usageIntake}
                  value={data.usage}
                />
              )}
              <SpecRow
                label={isCosmetic ? t.detail.noticeCosmetic : t.detail.noticeIntake}
                value={
                  data.cautions.length > 0
                    ? data.cautions.join(' / ')
                    : boundaryDesc
                }
              />
              <SpecRow label="법적 안내사항" value={boundaryDesc} />
              <SpecRow
                label="배송 · 교환 · 반품 안내"
                value={`기본 배송비 ${formatKRW(config.shipping.fee)} (${formatKRW(
                  config.shipping.freeThreshold,
                )} 이상 무료배송, 제주 추가 ${formatKRW(
                  config.shipping.jejuExtraFee,
                )}) / 수령 후 7일 이내 미개봉 상태 교환·반품 가능`}
              />
              {config.shop.csPhone && (
                <SpecRow
                  label="소비자상담 관련 전화번호"
                  value={`${config.shop.csPhone}${
                    config.shop.csHours ? ` (${config.shop.csHours})` : ''
                  }`}
                />
              )}
            </div>
          </section>

          {/* Cross-Sell Related Products */}
          {crossSell.length > 0 && (
            <section>
              <div className="mb-6">
                <div className="text-xs font-bold text-brand tracking-[0.18em]">PAIR WITH</div>
                <h2 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">
                  {t.detail.pairWith}
                </h2>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
                {crossSell.map((p) => {
                  const ci = getInfo(p.id);
                  const pi = getVisiblePrices(p, memberTier, config.pricingDisplay, isLoggedIn);
                  return (
                    <button
                      type="button"
                      key={p.id}
                      onClick={() => onSelect(p)}
                      className="text-left group"
                    >
                      <div className="aspect-square rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-center overflow-hidden mb-3 group-hover:-translate-y-0.5 transition-transform">
                        <ProductVisual product={p} products={products} />
                      </div>
                      <div className="text-[11px] font-medium text-slate-400">
                        {t.legal[ci.legalType]}
                      </div>
                      <div className="text-sm text-slate-900 font-semibold mt-1 leading-snug group-hover:text-brand-dark transition-colors">
                        {displayName(p, lang)}
                      </div>
                      <div className="text-sm font-bold text-slate-900 tabular-nums mt-1">
                        {p.price > 0 ? (
                          pi.showRetail && pi.showMember ? (
                            isMember ? (
                              <span className="inline-flex items-baseline gap-1.5 flex-wrap">
                                <span className="text-xs text-slate-400 line-through font-normal">
                                  {formatKRW(pi.retailPrice)}
                                </span>
                                <span className="text-brand-dark font-extrabold">
                                  {pi.priceLabel} {formatKRW(pi.memberPrice)}
                                </span>
                              </span>
                            ) : (
                              <span className="inline-flex flex-col leading-tight">
                                <span>{formatKRW(pi.retailPrice)}</span>
                                <span className="text-xs font-bold text-brand-dark">
                                  {pi.priceLabel} {formatKRW(pi.memberPrice)}
                                </span>
                              </span>
                            )
                          ) : pi.showMember ? (
                            <span className="text-brand-dark font-extrabold">
                              {pi.priceLabel} {formatKRW(pi.memberPrice)}
                            </span>
                          ) : (
                            formatKRW(pi.retailPrice)
                          )
                        ) : (
                          <span className="text-slate-400 font-medium">
                            {t.card.priceUnknown}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Mobile sticky bottom purchase bar (<= 15% viewport height) */}
      {purchasable && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 px-3 py-2.5 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={addToCart}
            className="h-11 rounded-xl border-2 border-slate-900 text-sm font-bold text-slate-900 whitespace-nowrap"
          >
            {t.detail.addToCart}
          </button>
          <button
            type="button"
            onClick={buyNow}
            className="h-11 rounded-xl bg-brand text-white text-sm font-bold whitespace-nowrap"
          >
            {t.detail.buyNow}
          </button>
        </div>
      )}

      {/* 비회원 바로구매 확인 모달 */}
      {guestBuyPromptOpen && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/45 backdrop-blur-[1px]"
            onClick={() => setGuestBuyPromptOpen(false)}
          />
          <div className="relative bg-white rounded-2xl w-full max-w-sm shadow-2xl border border-gray-100 overflow-hidden">
            <div className="flex items-center justify-between px-5 h-13 border-b border-gray-100">
              <span className="text-xs font-bold text-gray-500">비회원 구매 확인</span>
              <button
                type="button"
                onClick={() => setGuestBuyPromptOpen(false)}
                aria-label="닫기"
                className="w-8 h-8 rounded-full hover:bg-gray-100 flex items-center justify-center text-gray-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 text-center space-y-4">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-brand-soft text-brand flex items-center justify-center">
                <ShoppingBag className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-base font-extrabold text-gray-900">
                  로그인 없이 바로 구매하시겠습니까?
                </h3>
                <p className="text-xs text-gray-500 leading-relaxed">
                  회원가입 없이 이름·전화번호·정식 주소 입력 후 바로 구매하실 수 있습니다. 로그인하시면 회원가 혜택이 자동 적용됩니다.
                </p>
              </div>
              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setGuestBuyPromptOpen(false);
                    proceedBuyNow();
                  }}
                  className="w-full h-11 rounded-xl bg-brand text-white text-sm font-bold hover:bg-brand-dark transition-colors cursor-pointer"
                >
                  로그인 없이 바로 구매
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setGuestBuyPromptOpen(false);
                    openAuthModal('login');
                  }}
                  className="w-full h-11 rounded-xl border border-gray-300 bg-white text-gray-900 text-sm font-bold hover:bg-gray-50 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  로그인하고 구매하기
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SpecRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-[190px_1fr]">
      <div className="bg-slate-50 px-4 py-3.5 font-semibold text-slate-600">{label}</div>
      <div className="px-4 py-3.5 text-slate-800 leading-relaxed">{value}</div>
    </div>
  );
}
