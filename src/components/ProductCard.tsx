import { Plus } from 'lucide-react';
import { Product } from '../types';
import { useI18n, formatKRW } from '../i18n';
import { LEGAL_COLOR } from '../catalog';
import { useCatalog } from '../store/catalog';
import { displayName } from '../productNames';
import { useCart, isPurchasable } from '../cart';
import { useAuth } from '../lib/auth';
import { getVisiblePrices } from '../lib/pricing';
import { ProductVisual } from './ProductVisual';

interface ProductCardProps {
  product: Product;
  products: Product[];
  onClick: (product: Product) => void;
  onAdded?: () => void;
  priority?: boolean;
}

export function ProductCard({ product, products, onClick, onAdded, priority = false }: ProductCardProps) {
  const { t, lang } = useI18n();
  const cart = useCart();
  const { isMember } = useAuth();
  const { getInfo, config } = useCatalog();
  const info = getInfo(product.id);
  const purchasable = isPurchasable(product);
  const soldOut = product.status === 'soldout';
  const priceInfo = getVisiblePrices(product, isMember, config.pricingDisplay);

  return (
    <div
      onClick={() => onClick(product)}
      className={`group flex flex-col h-full bg-white rounded-xl sm:rounded-2xl border border-gray-200 hover:border-gray-300 hover:shadow-[0_8px_30px_rgba(0,0,0,0.06)] transition-all cursor-pointer overflow-hidden ${priority ? '' : '[content-visibility:auto] [contain-intrinsic-size:260px]'}`}
    >
      <div className="relative w-full aspect-[16/9] sm:aspect-square bg-gray-50 flex items-center justify-center overflow-hidden">
        <div className="w-full h-full transition-transform duration-500 group-hover:scale-[1.04] flex items-center justify-center">
          <ProductVisual product={product} products={products} priority={priority} />
        </div>
        <div className="absolute top-1.5 left-1.5 sm:top-3 sm:left-3 flex flex-col items-start gap-0.5 sm:gap-1">
          <span className={`px-1.5 sm:px-2 py-0.5 text-[8.5px] sm:text-[10px] font-semibold rounded-full border ${LEGAL_COLOR[info.legalType]}`}>
            {t.legal[info.legalType]}
          </span>
          {info.badge && (
            <span className="px-1.5 sm:px-2 py-0.5 text-[8.5px] sm:text-[10px] font-bold rounded-full bg-brand text-white">{info.badge.replace('1분 완판', t.card.soldOut1m)}</span>
          )}
        </div>
      </div>

      <div className="flex flex-col flex-grow p-2 sm:p-4">
        <div className="text-[10px] sm:text-[11px] text-gray-400 font-medium mb-0.5 sm:mb-1 truncate">
          {t.categoryNames[product.category as keyof typeof t.categoryNames] || product.category}
        </div>
        <h3 className="text-[12.5px] sm:text-[15px] font-semibold text-gray-900 leading-tight sm:leading-snug line-clamp-2 group-hover:text-brand-dark transition-colors">
          {displayName(product, lang)}
        </h3>

        <div className="mt-auto pt-1.5 sm:pt-4 flex items-end justify-between gap-1.5 sm:gap-2">
          <div className="min-w-0 tabular-nums">
            {soldOut ? (
              <span className="text-[11px] sm:text-sm font-medium text-gray-400">{t.card.soldOut}</span>
            ) : !purchasable ? (
              <span className="text-[11px] sm:text-sm font-medium text-gray-400">{t.card.priceUnknown}</span>
            ) : priceInfo.showRetail && priceInfo.showMember ? (
              isMember ? (
                <div className="flex flex-col leading-tight">
                  <span className="text-[10px] sm:text-xs text-gray-400 line-through">
                    일반가 {formatKRW(priceInfo.retailPrice)}
                  </span>
                  <span className="text-[12.5px] sm:text-base font-extrabold text-brand-dark flex items-center gap-1 flex-wrap">
                    <span className="text-[9.5px] sm:text-[11px] font-bold">회원가</span>
                    <span>{formatKRW(priceInfo.memberPrice)}</span>
                  </span>
                </div>
              ) : (
                <div className="flex flex-col leading-tight">
                  <span className="text-[12px] sm:text-[15px] font-bold text-gray-900">
                    <span className="text-[9.5px] sm:text-[11px] font-medium text-gray-500 mr-1">일반가</span>
                    {formatKRW(priceInfo.retailPrice)}
                  </span>
                  <span className="text-[10.5px] sm:text-xs font-bold text-brand-dark">
                    <span className="mr-1">회원가</span>
                    {formatKRW(priceInfo.memberPrice)}
                  </span>
                </div>
              )
            ) : priceInfo.showMember ? (
              <div className="flex flex-col leading-tight">
                <span className="text-[9.5px] sm:text-[10.5px] font-bold text-brand-dark">회원가</span>
                <span className="text-[12.5px] sm:text-base font-extrabold text-brand-dark">
                  {formatKRW(priceInfo.memberPrice)}
                </span>
              </div>
            ) : (
              <div className="text-[12.5px] sm:text-base font-bold text-gray-900">
                {formatKRW(priceInfo.retailPrice)}
              </div>
            )}
          </div>
          {purchasable && (
            <button
              type="button"
              onClick={e => { e.stopPropagation(); cart.add(product.id, 1); onAdded?.(); }}
              aria-label={t.detail.addToCart}
              className="shrink-0 h-6 sm:h-9 px-2 sm:px-3 rounded-full border border-gray-200 text-gray-700 text-[10.5px] sm:text-xs font-semibold flex items-center gap-0.5 sm:gap-1 hover:bg-gray-900 hover:text-white hover:border-gray-900 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3 h-3 sm:w-4 sm:h-4" />
              {t.card.addToCart}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
