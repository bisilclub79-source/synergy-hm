import { createContext, useCallback, useContext, useEffect, useMemo, useState, ReactNode } from 'react';
import type { CatalogItem, FullShopSettings, Product, ProductInfo, ShopConfig } from '../types';
import {
  DEFAULT_FULL_SETTINGS,
  subscribePublicProducts,
  subscribeShopSettings,
} from '../lib/firestoreStore';

/** 쇼핑몰 제품·설정 (Firebase Firestore 실시간 직접 연동 — 브라우저 샘플 폴백 없음) */

interface CatalogContextType {
  loading: boolean;
  error: string;
  isEmpty: boolean;
  items: CatalogItem[];
  products: Product[];
  infoMap: Record<string, ProductInfo>;
  getInfo: (id: string) => ProductInfo;
  config: ShopConfig;
  fullSettings: FullShopSettings;
  reload: () => void;
}

export const DEFAULT_SHOP_CONFIG: ShopConfig = {
  shop: DEFAULT_FULL_SETTINGS.shop,
  shipping: {
    fee: DEFAULT_FULL_SETTINGS.shipping.fee,
    freeThreshold: DEFAULT_FULL_SETTINGS.shipping.freeThreshold,
    jejuExtraFee: DEFAULT_FULL_SETTINGS.shipping.jejuExtraFee,
    returnFee: DEFAULT_FULL_SETTINGS.shipping.returnFee,
  },
  assistant: DEFAULT_FULL_SETTINGS.assistant,
  pricingDisplay: DEFAULT_FULL_SETTINGS.pricingDisplay,
  paymentMode: DEFAULT_FULL_SETTINGS.paymentMode,
};

const EMPTY_INFO: ProductInfo = { legalType: 'unverified', headline: '', targets: [], ingredients: [], claims: [] };

const toProduct = (i: CatalogItem): Product => ({
  id: i.id,
  name: i.name,
  price: i.price,
  memberPrice: i.memberPrice,
  exposedMemberPriceType: i.exposedMemberPriceType,
  exposedMemberPrice: i.exposedMemberPrice,
  exposedMemberDiscountRate: i.exposedMemberDiscountRate,
  tierPricing: i.tierPricing,
  retailPrice: i.price,
  category: i.category,
  imageUrl: i.imageUrl,
  status: i.status,
  englishName: i.englishName,
});

const CatalogContext = createContext<CatalogContextType | null>(null);

export function CatalogProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [fullSettings, setFullSettings] = useState<FullShopSettings>(DEFAULT_FULL_SETTINGS);
  const [productsLoaded, setProductsLoaded] = useState(false);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [error, setError] = useState('');
  const [subVersion, setSubVersion] = useState(0);

  const reload = useCallback(() => {
    setProductsLoaded(false);
    setSettingsLoaded(false);
    setError('');
    setSubVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    const unsubProducts = subscribePublicProducts(
      (list) => {
        setItems(list);
        setProductsLoaded(true);
        setError('');
      },
      (err) => {
        console.error('[catalog] Firestore products subscription failed:', err);
        setProductsLoaded(true);
        setError(err.message);
      },
    );

    const unsubSettings = subscribeShopSettings(
      (settings) => {
        setFullSettings(settings);
        setSettingsLoaded(true);
      },
      (err) => {
        console.error('[catalog] Firestore settings subscription failed:', err);
        setSettingsLoaded(true);
      },
    );

    return () => {
      unsubProducts();
      unsubSettings();
    };
  }, [subVersion]);

  const loading = !productsLoaded || !settingsLoaded;
  const isEmpty = !loading && items.length === 0;

  const config = useMemo<ShopConfig>(
    () => ({
      shop: fullSettings.shop,
      shipping: {
        fee: fullSettings.shipping.fee,
        freeThreshold: fullSettings.shipping.freeThreshold,
        jejuExtraFee: fullSettings.shipping.jejuExtraFee,
        returnFee: fullSettings.shipping.returnFee,
      },
      assistant: fullSettings.assistant,
      pricingDisplay: fullSettings.pricingDisplay,
      paymentMode: fullSettings.paymentMode,
      portonePublic: fullSettings.portonePublic,
    }),
    [fullSettings],
  );

  const value = useMemo<CatalogContextType>(() => {
    const infoMap: Record<string, ProductInfo> = {};
    items.forEach((i) => {
      infoMap[i.id] = i;
    });
    return {
      loading,
      error,
      isEmpty,
      items,
      config,
      fullSettings,
      reload,
      infoMap,
      products: items.map(toProduct),
      getInfo: (id: string) => infoMap[id] ?? EMPTY_INFO,
    };
  }, [items, config, fullSettings, isEmpty, loading, error, reload]);

  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>;
}

export function useCatalog() {
  const ctx = useContext(CatalogContext);
  if (!ctx) throw new Error('useCatalog must be used within CatalogProvider');
  return ctx;
}
