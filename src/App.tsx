/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { Header } from './components/Header';
import { HeroBanner } from './components/HeroBanner';
import { Sidebar } from './components/Sidebar';
import { ProductCard } from './components/ProductCard';
import { ProductDetail } from './components/ProductDetail';
import { ProductSearch } from './components/ProductSearch';
import { CartDrawer } from './components/CartDrawer';
import { Checkout } from './components/Checkout';
import { OrderLookup } from './components/OrderLookup';
import { FirebaseSyncPanel } from './components/FirebaseSyncPanel';
import { categories } from './data';
import { Product, ConcernTag } from './types';
import { useI18n } from './i18n';
import { useCart } from './cart';
import { useCatalog } from './store/catalog';
import { CONCERN_ORDER } from './catalog';
import { handlePaymentRedirect, PaymentResult } from './lib/payment';

export default function App() {
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [activeProduct, setActiveProduct] = useState<Product | null>(null);
  const [concern, setConcern] = useState<ConcernTag | null>(null);
  const [poppedKey, setPoppedKey] = useState<{ id: string; tick: number } | null>(null);
  const [toast, setToast] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [redirectResult, setRedirectResult] = useState<PaymentResult | null>(null);
  const catalogSectionRef = useRef<HTMLDivElement>(null);
  const { t } = useI18n();
  const cart = useCart();
  const { products, infoMap, config, loading, isEmpty } = useCatalog();

  useEffect(() => {
    handlePaymentRedirect().then(r => r && setRedirectResult(r));
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(false), 2500);
    return () => clearTimeout(id);
  }, [toast]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    products.forEach(p => {
      c[p.category] = (c[p.category] ?? 0) + 1;
    });
    return c;
  }, [products]);

  const filteredProducts = products
    .filter(p => !selectedCategory || p.category === selectedCategory)
    .filter(p => {
      if (!concern) return true;
      const tags = infoMap[p.id]?.concerns ?? [];
      if (concern === 'energy') {
        return tags.includes('energy') || tags.includes('fatigue');
      }
      return tags.includes(concern);
    });

  const handleSelectConcern = (next: ConcernTag | null, keyId: string) => {
    setConcern(next);
    setPoppedKey(prev => ({ id: keyId, tick: (prev?.tick ?? 0) + 1 }));
  };

  const navigate = (cat: string | null) => {
    setSelectedCategory(cat);
    setActiveProduct(null);
    setConcern(null);
  };

  const handleOpenProduct = (product: Product | null) => {
    setActiveProduct(product);
    setConcern(null);
  };

  const scrollToCatalog = () => {
    catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const shop = config.shop;

  return (
    <div className="h-screen bg-white text-gray-900 font-sans flex flex-col overflow-hidden">
      <Header
        selectedCategory={activeProduct ? '__detail' : selectedCategory}
        onNavigate={navigate}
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
            <ProductDetail
              product={activeProduct}
              products={products}
              onBack={() => handleOpenProduct(null)}
              onSelect={handleOpenProduct}
              onAdded={() => setToast(true)}
            />
          ) : (
            <div className="flex-1 overflow-y-auto">
              {!selectedCategory && (
                <HeroBanner
                  products={products}
                  onSelectCategory={navigate}
                  onOpenProduct={p => handleOpenProduct(p)}
                  onScrollToCatalog={scrollToCatalog}
                />
              )}

              <div ref={catalogSectionRef} className="px-4 sm:px-8 lg:px-10 pt-3 pb-6 sm:py-5 lg:py-6">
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
                      {CONCERN_ORDER.map(c => {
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
                    {[{ name: null as string | null }, ...categories].map(c => (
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
                  <FirebaseSyncPanel />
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

              <footer className="border-t border-gray-200 mt-10 px-4 sm:px-8 lg:px-10 py-8 text-xs text-gray-400 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-gray-600 tracking-[0.18em]">
                    SYNERGY <span className="text-brand font-light">HM</span>
                  </div>
                  <a
                    href="/admin"
                    className="text-gray-400 hover:text-gray-700 font-medium underline underline-offset-4"
                  >
                    관리자 페이지
                  </a>
                </div>
                <p>{t.app.footer}</p>
                {(shop.companyName || shop.csPhone || shop.businessNo) && (
                  <div className="pt-2 text-[11px] text-gray-400 flex flex-wrap gap-x-4 gap-y-1">
                    {shop.companyName && (
                      <span>
                        {t.footer.company}: {shop.companyName}
                      </span>
                    )}
                    {shop.ceo && (
                      <span>
                        {t.footer.ceo}: {shop.ceo}
                      </span>
                    )}
                    {shop.businessNo && (
                      <span>
                        {t.footer.businessNo}: {shop.businessNo}
                      </span>
                    )}
                    {shop.mailOrderNo && (
                      <span>
                        {t.footer.mailOrderNo}: {shop.mailOrderNo}
                      </span>
                    )}
                    {shop.healthFoodNo && (
                      <span>
                        {t.footer.healthFoodNo}: {shop.healthFoodNo}
                      </span>
                    )}
                    {shop.address && (
                      <span>
                        {t.footer.address}: {shop.address}
                      </span>
                    )}
                    {shop.csPhone && (
                      <span>
                        {t.footer.cs}: {shop.csPhone} {shop.csHours && `(${shop.csHours})`}
                      </span>
                    )}
                    {shop.privacyOfficer && (
                      <span>
                        {t.footer.privacy}: {shop.privacyOfficer}
                      </span>
                    )}
                  </div>
                )}
              </footer>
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

      <CartDrawer onOpenProfile={() => setProfileOpen(true)} />
      <Checkout externalResult={redirectResult} onCloseResult={() => setRedirectResult(null)} />
      <OrderLookup open={profileOpen} onClose={() => setProfileOpen(false)} />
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
