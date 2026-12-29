/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { Header } from './components/Header';
import { HeroBanner } from './components/HeroBanner';
import { Sidebar } from './components/Sidebar';
import { ProductCard } from './components/ProductCard';
import { ProductSearch } from './components/ProductSearch';
import { TierWelcomeModal } from './components/TierBenefitsGuide';
import { StoreFooter } from './components/StoreFooter';
import { OrderAuthGatewayModal } from './components/OrderAuthGatewayModal';
import {
  GUIDE_PATH_MAP,
  parseGuideSectionFromPath,
  type GuideSectionId,
} from './components/guidePaths';
import { categories } from './data';
import { Product, ConcernTag } from './types';
import { useI18n } from './i18n';
import { useCart } from './cart';
import { useCatalog } from './store/catalog';
import { CONCERN_ORDER } from './catalog';
import { useAuth } from './lib/auth';
import { handlePaymentRedirect, PaymentResult } from './lib/payment';
import { applyDocumentSeo } from './lib/seo';

const ProductDetail = lazy(() =>
  import('./components/ProductDetail').then((m) => ({ default: m.ProductDetail })),
);
const CartDrawer = lazy(() =>
  import('./components/CartDrawer').then((m) => ({ default: m.CartDrawer })),
);
const Checkout = lazy(() =>
  import('./components/Checkout').then((m) => ({ default: m.Checkout })),
);
const OrderLookup = lazy(() =>
  import('./components/OrderLookup').then((m) => ({ default: m.OrderLookup })),
);
const AuthModal = lazy(() =>
  import('./components/AuthModal').then((m) => ({ default: m.AuthModal })),
);
const FirebaseSyncPanel = lazy(() =>
  import('./components/FirebaseSyncPanel').then((m) => ({ default: m.FirebaseSyncPanel })),
);
const StoreGuidePage = lazy(() =>
  import('./components/StoreGuidePage').then((m) => ({ default: m.StoreGuidePage })),
);

function parseProductIdFromLocation(): string | null {
  if (typeof window === 'undefined') return null;
  const pathMatch = window.location.pathname.match(/^\/product\/([^/?#]+)/);
  if (pathMatch) return decodeURIComponent(pathMatch[1]);
  const q = new URLSearchParams(window.location.search).get('product');
  return q ? q.trim() : null;
}

export default function App() {
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [activeProduct, setActiveProduct] = useState<Product | null>(null);
  const [concern, setConcern] = useState<ConcernTag | null>(null);
  const [poppedKey, setPoppedKey] = useState<{ id: string; tick: number } | null>(null);
  const [toast, setToast] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [gatewayOpen, setGatewayOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [redirectResult, setRedirectResult] = useState<PaymentResult | null>(null);
  const [guideSection, setGuideSection] = useState<GuideSectionId | null>(() =>
    parseGuideSectionFromPath(window.location.pathname),
  );
  const [pendingProductId, setPendingProductId] = useState<string | null>(() =>
    parseProductIdFromLocation(),
  );
  const redirectHandledRef = useRef(false);
  const catalogSectionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onPop = () => {
      setGuideSection(parseGuideSectionFromPath(window.location.pathname));
      const pid = parseProductIdFromLocation();
      setPendingProductId(pid);
      if (!pid) setActiveProduct(null);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // 홈 화면이 먼저 렌더링된 뒤 유휴 시간에 상세페이지·장바구니 청크를 백그라운드 예열
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void import('./components/ProductDetail');
      void import('./components/CartDrawer');
    }, 1400);
    return () => window.clearTimeout(timer);
  }, []);

  const openGuidePage = (section: GuideSectionId) => {
    const nextPath = GUIDE_PATH_MAP[section];
    if (window.location.pathname !== nextPath) {
      window.history.pushState({ guide: section }, '', nextPath);
    }
    setGuideSection(section);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const closeGuidePage = () => {
    if (window.location.pathname.startsWith('/guide/')) {
      window.history.pushState({}, '', '/');
    }
    setGuideSection(null);
  };
  const { t } = useI18n();
  const cart = useCart();
  const { authReady, user, authModalOpen, pendingEmailLinkPrompt, openAuthModal } = useAuth();
  const userUid = user?.uid ?? '';
  const cartRef = useRef(cart);
  cartRef.current = cart;
  const { products, infoMap, config, loading, isEmpty } = useCatalog();

  useEffect(() => {
    if (!authReady || redirectHandledRef.current) return;
    if (!new URLSearchParams(window.location.search).has('payment_redirect')) return;
    redirectHandledRef.current = true;

    handlePaymentRedirect(Boolean(userUid)).then((r) => {
      if (!r) return;
      if (r.ok) {
        try {
          if (sessionStorage.getItem('synergy_checkout_source') === 'cart') {
            cartRef.current.clear();
          }
          sessionStorage.removeItem('synergy_checkout_source');
        } catch {
          // Ignore storage errors
        }
      }
      setRedirectResult(r);
    });
  }, [authReady, userUid]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(false), 2500);
    return () => clearTimeout(id);
  }, [toast]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    products.forEach((p) => {
      c[p.category] = (c[p.category] ?? 0) + 1;
    });
    return c;
  }, [products]);

  const filteredProducts = products
    .filter((p) => !selectedCategory || p.category === selectedCategory)
    .filter((p) => {
      if (!concern) return true;
      const tags = infoMap[p.id]?.concerns ?? [];
      if (concern === 'energy') {
        return tags.includes('energy') || tags.includes('fatigue');
      }
      return tags.includes(concern);
    });

  const handleSelectConcern = (next: ConcernTag | null, keyId: string) => {
    setConcern(next);
    setPoppedKey((prev) => ({ id: keyId, tick: (prev?.tick ?? 0) + 1 }));
  };

  useEffect(() => {
    if (!pendingProductId || products.length === 0) return;
    const found = products.find((p) => p.id === pendingProductId);
    if (found) {
      setActiveProduct(found);
      setGuideSection(null);
    }
    setPendingProductId(null);
  }, [pendingProductId, products]);

  const navigate = (cat: string | null) => {
    setSelectedCategory(cat);
    setActiveProduct(null);
    setConcern(null);
    if (
      window.location.pathname.startsWith('/product/') ||
      window.location.pathname.startsWith('/guide/')
    ) {
      window.history.pushState({}, '', '/');
    }
  };

  const handleOpenProduct = (product: Product | null) => {
    setActiveProduct(product);
    setConcern(null);
    const nextPath = product ? `/product/${encodeURIComponent(product.id)}` : '/';
    if (window.location.pathname !== nextPath) {
      window.history.pushState(product ? { productId: product.id } : {}, '', nextPath);
    }
  };

  const scrollToCatalog = () => {
    catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const shop = config.shop;
  const activeProductId = activeProduct?.id ?? '';
  const activeProductName = activeProduct?.name ?? '';
  const activeProductInfo = activeProductId ? infoMap[activeProductId] ?? null : null;
  const activeCategoryLabel = selectedCategory
    ? t.categoryNames[selectedCategory as keyof typeof t.categoryNames] || selectedCategory
    : null;
  const activeGuideTitle =
    guideSection === 'shipping'
      ? '배송·물류·교환·환불 안내'
      : guideSection === 'legal'
        ? '제품·거래 법적 고지'
        : null;

  useEffect(() => {
    const pathname = guideSection
      ? GUIDE_PATH_MAP[guideSection]
      : activeProductId
        ? `/product/${encodeURIComponent(activeProductId)}`
        : '/';
    applyDocumentSeo({
      seo: config.seo,
      shop,
      pathname,
      product: activeProduct,
      productInfo: activeProductInfo,
      categoryLabel: activeCategoryLabel,
      guideTitle: activeGuideTitle,
    });
  }, [
    config.seo?.siteUrl,
    config.seo?.title,
    config.seo?.description,
    config.seo?.keywords,
    config.seo?.ogImage,
    config.seo?.googleVerification,
    config.seo?.naverVerification,
    shop.companyName,
    shop.csPhone,
    shop.csEmail,
    shop.address,
    guideSection,
    activeProductId,
    activeProductName,
    activeCategoryLabel,
    activeGuideTitle,
  ]);

  if (guideSection) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-white" />}>
        <StoreGuidePage
          section={guideSection}
          shop={shop}
          shipping={config.shipping}
          onSelectSection={openGuidePage}
          onBack={closeGuidePage}
        />
      </Suspense>
    );
  }

  return (
    <div className="h-screen bg-white text-gray-900 font-sans flex flex-col overflow-hidden">
      <Header
        selectedCategory={activeProduct ? '__detail' : selectedCategory}
        onNavigate={navigate}
        onOpenOrders={() => setProfileOpen(true)}
        onOpenGateway={() => setGatewayOpen(true)}
      />

      <main className="flex-1 flex overflow-hidden w-full relative">
        <Sidebar
          selectedCategory={selectedCategory}
          onSelectCategory={navigate}
          counts={counts}
          total={products.length}
        />

        <section className="flex-1 overflow-hidden relative flex flex-col bg-white">
          {activeProduct ? (
            <Suspense fallback={<div className="flex-1 bg-white" />}>
              <ProductDetail
                product={activeProduct}
                products={products}
                onBack={() => handleOpenProduct(null)}
                onSelect={handleOpenProduct}
                onAdded={() => setToast(true)}
              />
            </Suspense>
          ) : (
            <div className="flex-1 overflow-y-auto">
              {!selectedCategory && (
                <HeroBanner
                  products={products}
                  onSelectCategory={navigate}
                  onOpenProduct={(p) => handleOpenProduct(p)}
                  onScrollToCatalog={scrollToCatalog}
                />
              )}

              <div
                ref={catalogSectionRef}
                className="px-4 sm:px-8 lg:px-10 pt-3 pb-6 sm:py-5 lg:py-6"
              >
                <div className="mb-3 pb-2.5 border-b border-gray-200">
                  <div className="flex items-center justify-between gap-3">
                    <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-gray-900 tracking-tight shrink-0">
                      {selectedCategory
                        ? t.categoryNames[selectedCategory as keyof typeof t.categoryNames] ||
                          selectedCategory
                        : t.app.concernTitle}
                    </h1>
                    <button
                      type="button"
                      onClick={() => setSearchOpen(true)}
                      className="flex items-center gap-2 h-10 px-3.5 sm:px-4 w-44 sm:w-64 rounded-full bg-gray-100 hover:bg-gray-200/70 text-left transition-colors cursor-pointer shrink-0"
                    >
                      <Search className="w-4 h-4 text-gray-400 shrink-0" />
                      <span className="flex-1 min-w-0 truncate text-sm text-gray-400">
                        {t.app.searchPlaceholder}
                      </span>
                    </button>
                  </div>
                  <div className="mt-2">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <button
                        type="button"
                        onClick={() => handleSelectConcern(null, 'all')}
                        className={`inline-block origin-center py-0.5 text-sm sm:text-[15px] leading-snug transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
                          concern === null
                            ? 'font-extrabold text-gray-950'
                            : 'font-medium text-gray-400 hover:text-gray-800'
                        }`}
                      >
                        <span
                          key={poppedKey?.id === 'all' ? `all-${poppedKey.tick}` : 'all'}
                          className={`inline-block origin-center ${
                            poppedKey?.id === 'all' ? 'animate-concern-pop' : ''
                          }`}
                        >
                          {t.app.all}
                        </span>
                      </button>
                      {CONCERN_ORDER.map((c) => {
                        const active = concern === c;
                        const isPopping = poppedKey?.id === c;
                        return (
                          <button
                            type="button"
                            key={c}
                            onClick={() => handleSelectConcern(active ? null : c, c)}
                            className={`inline-block origin-center py-0.5 text-sm sm:text-[15px] leading-snug transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
                              active
                                ? 'font-extrabold text-gray-950'
                                : 'font-medium text-gray-400 hover:text-gray-800'
                            }`}
                          >
                            <span
                              key={isPopping ? `${c}-${poppedKey.tick}` : c}
                              className={`inline-block origin-center ${
                                isPopping ? 'animate-concern-pop' : ''
                              }`}
                            >
                              #{t.concerns[c]}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Mobile category navigation (directly above product cards) */}
                <div className="md:hidden -mx-4 px-4 sm:-mx-8 sm:px-8 mb-3 overflow-x-auto scrollbar-hide">
                  <div className="flex gap-2">
                    {[{ name: null as string | null }, ...categories].map((c) => (
                      <button
                        type="button"
                        key={c.name ?? 'all'}
                        onClick={() => navigate(c.name)}
                        className={`whitespace-nowrap px-4 py-2 rounded-full text-xs font-semibold transition-colors ${
                          selectedCategory === c.name
                            ? 'bg-gray-900 text-white'
                            : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {c.name
                          ? t.categoryNames[c.name as keyof typeof t.categoryNames] || c.name
                          : t.categoryNames['All Products']}
                      </button>
                    ))}
                  </div>
                </div>

                {loading ? (
                  <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5">
                    {Array.from({ length: 8 }).map((_, i) => (
                      <div
                        key={i}
                        className="rounded-xl sm:rounded-2xl border border-gray-200 overflow-hidden animate-pulse"
                      >
                        <div className="aspect-[10/7] sm:aspect-square bg-gray-100" />
                        <div className="p-2.5 sm:p-4 space-y-2">
                          <div className="h-3 bg-gray-100 rounded w-1/3" />
                          <div className="h-4 bg-gray-100 rounded w-3/4" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : isEmpty ? (
                  <Suspense fallback={null}>
                    <FirebaseSyncPanel />
                  </Suspense>
                ) : filteredProducts.length === 0 ? (
                  <div className="py-24 text-center text-gray-400 text-sm">{t.app.noResults}</div>
                ) : (
                  <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5">
                    {filteredProducts.map((product, index) => (
                      <ProductCard
                        key={product.id}
                        product={product}
                        products={products}
                        onClick={handleOpenProduct}
                        onAdded={() => setToast(true)}
                        priority={index < 8}
                      />
                    ))}
                  </div>
                )}
              </div>

              <StoreFooter
                shop={shop}
                shipping={config.shipping}
                footerNote={t.app.footer}
                onOpenGuide={openGuidePage}
              />
            </div>
          )}
        </section>
      </main>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[70] bg-gray-900 text-white text-sm rounded-full pl-5 pr-2 py-2 flex items-center gap-3 shadow-xl animate-in fade-in slide-in-from-bottom-2">
          {t.cart.added}
          <button
            type="button"
            onClick={() => {
              setToast(false);
              cart.open();
            }}
            className="px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-semibold"
          >
            {t.cart.viewCart}
          </button>
        </div>
      )}

      {cart.isOpen && (
        <Suspense fallback={null}>
          <CartDrawer onOpenProfile={() => setProfileOpen(true)} />
        </Suspense>
      )}
      {(Boolean(cart.checkoutLines) || Boolean(redirectResult)) && (
        <Suspense fallback={null}>
          <Checkout
            externalResult={redirectResult}
            onCloseResult={() => setRedirectResult(null)}
            onOpenOrderLookup={() => setProfileOpen(true)}
          />
        </Suspense>
      )}
      {profileOpen && (
        <Suspense fallback={null}>
          <OrderLookup open={profileOpen} onClose={() => setProfileOpen(false)} />
        </Suspense>
      )}
      <OrderAuthGatewayModal
        open={gatewayOpen}
        onClose={() => setGatewayOpen(false)}
        onSelectOrders={() => {
          setGatewayOpen(false);
          setProfileOpen(true);
        }}
        onSelectLogin={() => {
          setGatewayOpen(false);
          openAuthModal('login');
        }}
      />
      {(authModalOpen || pendingEmailLinkPrompt) && (
        <Suspense fallback={null}>
          <AuthModal onOpenOrderLookup={() => setProfileOpen(true)} />
        </Suspense>
      )}
      <TierWelcomeModal />
      <ProductSearch
        open={searchOpen}
        onOpenChange={setSearchOpen}
        onOpenProduct={handleOpenProduct}
        onAdded={() => setToast(true)}
        raised={Boolean(activeProduct)}
      />
    </div>
  );
}
