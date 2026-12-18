import { useEffect, useRef, useState } from 'react';
import { Product } from '../types';
import { useCatalog } from '../store/catalog';
import { useI18n } from '../i18n';
import { displayName } from '../productNames';

interface ProductVisualProps {
  product: Product;
  products: Product[];
  size?: 'card' | 'hero' | 'thumb';
  priority?: boolean;
}

const placeholderText: Record<string, string> = {
  ko: '공식 이미지 준비 중', en: 'Image coming soon', zh: '图片准备中', ja: '画像準備中', es: 'Imagen próximamente',
};

/** 제품 이미지 / 패키지 구성품 콜라주 / 이미지 미확보 플레이스홀더 */
export function ProductVisual({ product, products, size = 'card', priority = false }: ProductVisualProps) {
  const { lang } = useI18n();
  const info = useCatalog().infoMap[product.id];
  const pad = size === 'hero' ? 'p-10' : size === 'thumb' ? 'p-1' : 'p-1.5 sm:p-5';
  const eager = priority || size === 'hero';
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [product.imageUrl]);

  if (product.imageUrl) {
    return (
      <img
        ref={imgRef}
        src={product.imageUrl}
        alt={displayName(product, lang)}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        fetchPriority={eager ? 'high' : 'auto'}
        onLoad={() => setLoaded(true)}
        onError={() => setLoaded(true)}
        className={`w-full h-full object-contain mix-blend-multiply transition-opacity duration-200 ${loaded ? 'opacity-100' : 'opacity-0'} ${pad}`}
        referrerPolicy="no-referrer"
      />
    );
  }

  if (info?.components?.length) {
    const imgs = Array.from(
      new Set(info.components.map(c => products.find(p => p.id === c.id)?.imageUrl).filter((u): u is string => !!u)),
    ).slice(0, 4);
    return (
      <div className={`w-full h-full grid ${imgs.length > 2 ? 'grid-cols-2 grid-rows-2' : 'grid-cols-2'} gap-1 ${size === 'hero' ? 'p-10' : 'p-3'}`}>
        {imgs.map(src => (
          <img
            key={src}
            src={src}
            alt=""
            loading={eager ? 'eager' : 'lazy'}
            decoding="async"
            className="w-full h-full object-contain mix-blend-multiply"
            referrerPolicy="no-referrer"
          />
        ))}
      </div>
    );
  }

  if (size === 'thumb') return <span className="text-[9px] text-gray-400">IMG</span>;

  return (
    <div className="flex flex-col items-center justify-center text-center px-4 gap-2">
      <span className={`font-extrabold text-gray-300 leading-tight tracking-tight ${size === 'hero' ? 'text-3xl' : 'text-lg'}`}>
        {displayName(product, lang)}
      </span>
      <span className="text-[10px] font-semibold uppercase tracking-widest text-gray-400">{placeholderText[lang]}</span>
    </div>
  );
}
