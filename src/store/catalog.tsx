import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { mergeWithMasterInfo } from '../catalog';
import { OFFICIAL_MEMBER_PRICES } from '../data';
import type { CatalogItem, FullShopSettings, Product, ProductInfo, ShopConfig } from '../types';
import {
  DEFAULT_FULL_SETTINGS,
  subscribePublicProducts,
  subscribeShopSettings,
} from '../lib/firestoreStore';
import { clampDiscountRate, sanitizeProductTierPricing } from '../lib/pricing';

/** 쇼핑몰 제품·설정 (Firebase Firestore 실시간 직접 연동 + 서버/로컬 스냅샷 즉시 하이드레이션) */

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

interface BootstrapPayload {
  items?: Partial<CatalogItem>[];
  settings?: Partial<FullShopSettings>;
}

declare global {
  interface Window {
    __SYNERGY_BOOTSTRAP__?: BootstrapPayload;
  }
}

const SNAPSHOT_STORAGE_KEY = 'synergy.catalog.snapshot.v1';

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

const EMPTY_INFO: ProductInfo = {
  legalType: 'unverified',
  headline: '',
  targets: [],
  ingredients: [],
  claims: [],
};

function hydrateBootstrapItem(raw: Partial<CatalogItem>): CatalogItem | null {
  const id = String(raw?.id || '').trim();
  const name = String(raw?.name || '').trim();
  if (!id || !name) return null;
  const resolvedMemberPrice =
    raw.memberPrice !== undefined && raw.memberPrice !== null
      ? Number(raw.memberPrice || 0)
      : (OFFICIAL_MEMBER_PRICES[id] ?? 0);

  return mergeWithMasterInfo({
    id,
    name,
    englishName: raw.englishName || undefined,
    price: Number(raw.price || 0),
    memberPrice: resolvedMemberPrice,
    exposedMemberPriceType:
      raw.exposedMemberPriceType === 'rate' || raw.exposedMemberPriceType === 'price'
        ? raw.exposedMemberPriceType
        : 'common',
    exposedMemberPrice: Number(raw.exposedMemberPrice || 0),
    exposedMemberDiscountRate: clampDiscountRate(raw.exposedMemberDiscountRate ?? 0),
    tierPricing: sanitizeProductTierPricing(raw.tierPricing),
    category: raw.category || 'Core Nutrition',
    legalType: raw.legalType || 'unverified',
    status: raw.status || 'active',
    sortOrder: Number(raw.sortOrder || 0),
    imageUrl: raw.imageUrl || '',
    gallery: Array.isArray(raw.gallery) ? raw.gallery : [],
    badge: raw.badge || undefined,
    spec: raw.spec || undefined,
    headline: raw.headline || '',
    targets: Array.isArray(raw.targets) ? raw.targets : [],
    ingredients: Array.isArray(raw.ingredients) ? raw.ingredients : [],
    claims: Array.isArray(raw.claims) ? raw.claims : [],
    features: Array.isArray(raw.features) ? raw.features : [],
    usage: raw.usage || undefined,
    nutrition: Array.isArray(raw.nutrition) ? raw.nutrition : [],
    faq: Array.isArray(raw.faq) ? raw.faq : [],
    cautions: Array.isArray(raw.cautions) ? raw.cautions : [],
    components: Array.isArray(raw.components) ? raw.components : [],
    crossSell: Array.isArray(raw.crossSell) ? raw.crossSell : [],
    concerns: Array.isArray(raw.concerns) ? raw.concerns : [],
    keywords: Array.isArray(raw.keywords) ? raw.keywords : [],
  });
}

function mergeHydratedSettings(raw?: Partial<FullShopSettings> | null): FullShopSettings {
  if (!raw || typeof raw !== 'object') return DEFAULT_FULL_SETTINGS;
  return {
    ...DEFAULT_FULL_SETTINGS,
    ...raw,
    shop: {
      ...DEFAULT_FULL_SETTINGS.shop,
      ...(raw.shop ?? {}),
    },
    shipping: {
      ...DEFAULT_FULL_SETTINGS.shipping,
      ...(raw.shipping ?? {}),
    },
    assistant: {
      ...DEFAULT_FULL_SETTINGS.assistant,
      ...(raw.assistant ?? {}),
    },
    pricingDisplay: raw.pricingDisplay
      ? {
          ...DEFAULT_FULL_SETTINGS.pricingDisplay,
          ...raw.pricingDisplay,
        }
      : DEFAULT_FULL_SETTINGS.pricingDisplay,
    seo: raw.seo
      ? {
          ...DEFAULT_FULL_SETTINGS.seo!,
          ...raw.seo,
        }
      : DEFAULT_FULL_SETTINGS.seo,
  };
}

function readInitialHydration(): {
  items: CatalogItem[];
  settings: FullShopSettings;
  hasHydratedItems: boolean;
} {
  if (typeof window === 'undefined') {
    return { items: [], settings: DEFAULT_FULL_SETTINGS, hasHydratedItems: false };
  }

  // 1) 서버 인라인 Firestore 부트스트랩 우선 사용 (네트워크 대기 0ms)
  const serverBootstrap = window.__SYNERGY_BOOTSTRAP__;
  if (serverBootstrap && Array.isArray(serverBootstrap.items) && serverBootstrap.items.length > 0) {
    const items = serverBootstrap.items
      .map(hydrateBootstrapItem)
      .filter((x): x is CatalogItem => Boolean(x))
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    if (items.length > 0) {
      return {
        items,
        settings: mergeHydratedSettings(serverBootstrap.settings),
        hasHydratedItems: true,
      };
    }
  }

  // 2) 직전 방문에서 저장된 Firestore 스냅샷 캐시 사용
  try {
    const rawJson = window.localStorage.getItem(SNAPSHOT_STORAGE_KEY);
    if (rawJson) {
      const parsed = JSON.parse(rawJson) as BootstrapPayload;
      if (Array.isArray(parsed?.items) && parsed.items.length > 0) {
        const items = parsed.items
          .map(hydrateBootstrapItem)
          .filter((x): x is CatalogItem => Boolean(x))
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        if (items.length > 0) {
          return {
            items,
            settings: mergeHydratedSettings(parsed.settings),
            hasHydratedItems: true,
          };
        }
      }
    }
  } catch {
    // Ignore storage read errors
  }

  return { items: [], settings: DEFAULT_FULL_SETTINGS, hasHydratedItems: false };
}

function persistSnapshotToStorage(items: CatalogItem[], settings: FullShopSettings) {
  if (typeof window === 'undefined') return;
  window.setTimeout(() => {
    try {
      if (items.length === 0) {
        window.localStorage.removeItem(SNAPSHOT_STORAGE_KEY);
        return;
      }
      const compactItems = items.map((p) => ({
        id: p.id,
        name: p.name,
        ...(p.englishName ? { englishName: p.englishName } : {}),
        price: p.price,
        ...(p.memberPrice ? { memberPrice: p.memberPrice } : {}),
        ...(p.exposedMemberPriceType && p.exposedMemberPriceType !== 'common'
          ? { exposedMemberPriceType: p.exposedMemberPriceType }
          : {}),
        ...(p.exposedMemberPrice ? { exposedMemberPrice: p.exposedMemberPrice } : {}),
        ...(p.exposedMemberDiscountRate
          ? { exposedMemberDiscountRate: p.exposedMemberDiscountRate }
          : {}),
        ...(p.tierPricing ? { tierPricing: p.tierPricing } : {}),
        category: p.category,
        legalType: p.legalType,
        status: p.status,
        sortOrder: p.sortOrder,
        imageUrl: p.imageUrl || '',
        ...(p.gallery && p.gallery.length > 0 ? { gallery: p.gallery } : {}),
        ...(p.badge ? { badge: p.badge } : {}),
        ...(p.spec ? { spec: p.spec } : {}),
        ...(p.headline ? { headline: p.headline } : {}),
        ...(p.concerns && p.concerns.length > 0 ? { concerns: p.concerns } : {}),
        ...(p.keywords && p.keywords.length > 0 ? { keywords: p.keywords } : {}),
      }));
      window.localStorage.setItem(
        SNAPSHOT_STORAGE_KEY,
        JSON.stringify({
          items: compactItems,
          settings: {
            shop: settings.shop,
            shipping: settings.shipping,
            pricingDisplay: settings.pricingDisplay,
            paymentMode: settings.paymentMode,
            portonePublic: settings.portonePublic,
            seo: settings.seo,
          },
        }),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, 0);
}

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
  const initialRef = useRef<ReturnType<typeof readInitialHydration> | null>(null);
  if (!initialRef.current) {
    initialRef.current = readInitialHydration();
  }

  const [items, setItems] = useState<CatalogItem[]>(() => initialRef.current!.items);
  const [fullSettings, setFullSettings] = useState<FullShopSettings>(
    () => initialRef.current!.settings,
  );
  const [productsLoaded, setProductsLoaded] = useState<boolean>(
    () => initialRef.current!.hasHydratedItems,
  );
  const [error, setError] = useState('');
  const [subVersion, setSubVersion] = useState(0);

  const latestItemsRef = useRef<CatalogItem[]>(items);
  const latestSettingsRef = useRef<FullShopSettings>(fullSettings);
  latestItemsRef.current = items;
  latestSettingsRef.current = fullSettings;

  const reload = useCallback(() => {
    setProductsLoaded(false);
    setError('');
    setSubVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    let receivedLiveProducts = false;

    const unsubProducts = subscribePublicProducts(
      (list) => {
        receivedLiveProducts = true;
        setItems(list);
        setProductsLoaded(true);
        setError('');
        persistSnapshotToStorage(list, latestSettingsRef.current);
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
        if (receivedLiveProducts || latestItemsRef.current.length > 0) {
          persistSnapshotToStorage(latestItemsRef.current, settings);
        }
      },
      (err) => {
        console.error('[catalog] Firestore settings subscription failed:', err);
      },
    );

    return () => {
      unsubProducts();
      unsubSettings();
    };
  }, [subVersion]);

  const loading = !productsLoaded;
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
      seo: fullSettings.seo,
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
