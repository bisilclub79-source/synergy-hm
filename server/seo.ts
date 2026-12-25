import type { Express, Request } from 'express';
import fs from 'fs';
import path from 'path';
import type { CatalogItem, FullShopSettings, SeoSettings, ShopConfig } from '../src/types';
import { OFFICIAL_MEMBER_PRICES } from '../src/data';
import { mergeWithMasterInfo } from '../src/catalog';
import {
  clampDiscountRate,
  DEFAULT_PRICING_DISPLAY,
  sanitizeProductTierPricing,
  sanitizeTierRulesMap,
} from '../src/lib/pricing';
import {
  DEFAULT_SEO_SETTINGS,
  extractVerificationToken,
  normalizeSiteUrl,
  sanitizeSeoSettings,
  sanitizeVerificationFilename,
} from '../src/lib/seo';
import { catalogStore } from './catalogStore';
import { getSettings } from './settings';

interface FirestoreAppletConfig {
  projectId?: string;
  apiKey?: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseAppletConfig(): FirestoreAppletConfig {
  try {
    return JSON.parse(
      fs.readFileSync(path.join(process.cwd(), 'firebase-applet-config.json'), 'utf8'),
    );
  } catch {
    return {};
  }
}

const FIREBASE_CFG = loadFirebaseAppletConfig();

/**
 * 검색엔진 크롤러 및 메신저·SNS 미리보기 봇 판별.
 * 실제 사용자 브라우저에는 #root 내부 텍스트형 SEO 스냅샷을 주입하지 않아
 * 초기 로딩 시 텍스트 화면이 잠깐 보였다가 홈으로 넘어가는 플래시 현상을 완전히 제거합니다.
 */
const CRAWLER_UA_REGEX =
  /googlebot|adsbot|inspectiontool|mediapartners-google|apis-google|yeti|naverbot|daumoa|bingbot|slurp|duckduckbot|baiduspider|yandexbot|applebot|facebookexternalhit|facebot|twitterbot|kakaotalk-scrap|slackbot|telegrambot|whatsapp|discordbot|linkedinbot|pinterest|petalbot|embedly|quora link preview|outbrain|vkshare|w3c_validator/i;

export function isSearchOrSocialCrawler(userAgent?: string | string[]): boolean {
  const ua = Array.isArray(userAgent) ? userAgent.join(' ') : String(userAgent || '');
  if (!ua) return false;
  return CRAWLER_UA_REGEX.test(ua);
}

function decodeFsValue(val: any): any {
  if (!val || typeof val !== 'object') return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('nullValue' in val) return null;
  if ('timestampValue' in val) return val.timestampValue;
  if ('arrayValue' in val) {
    const arr = val.arrayValue?.values;
    return Array.isArray(arr) ? arr.map(decodeFsValue) : [];
  }
  if ('mapValue' in val) {
    const fields = val.mapValue?.fields || {};
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFsValue(v);
    }
    return out;
  }
  return undefined;
}

interface CachedSeoData {
  fetchedAt: number;
  seo: SeoSettings;
  shop: ShopConfig['shop'];
  bootstrapSettings: Partial<FullShopSettings>;
}

interface CachedProducts {
  fetchedAt: number;
  items: CatalogItem[];
  fromFirestore: boolean;
}

const SEO_TTL_MS = 60_000;
const PRODUCTS_TTL_MS = 300_000;
const BROWSER_COLD_BUDGET_MS = 180;

let seoCache: CachedSeoData | null = null;
let productsCache: CachedProducts | null = null;
let seoRefreshPromise: Promise<CachedSeoData> | null = null;
let productsRefreshPromise: Promise<CachedProducts> | null = null;

export function invalidateSeoCache() {
  seoCache = null;
  productsCache = null;
  void warmSeoCache();
}

function buildFallbackSeoData(): CachedSeoData {
  const local = getSettings();
  const rawSeo: Partial<SeoSettings> = {
    ...DEFAULT_SEO_SETTINGS,
    siteUrl: normalizeSiteUrl(process.env.SITE_URL || DEFAULT_SEO_SETTINGS.siteUrl),
    googleVerification: extractVerificationToken(
      process.env.GOOGLE_SITE_VERIFICATION || DEFAULT_SEO_SETTINGS.googleVerification,
    ),
    naverVerification: extractVerificationToken(
      process.env.NAVER_SITE_VERIFICATION || DEFAULT_SEO_SETTINGS.naverVerification,
    ),
    googleHtmlFile: sanitizeVerificationFilename(
      process.env.GOOGLE_VERIFY_FILE || DEFAULT_SEO_SETTINGS.googleHtmlFile,
      'google',
    ),
    naverHtmlFile: sanitizeVerificationFilename(
      process.env.NAVER_VERIFY_FILE || DEFAULT_SEO_SETTINGS.naverHtmlFile,
      'naver',
    ),
  };
  const seo = sanitizeSeoSettings(rawSeo);
  return {
    fetchedAt: 0,
    seo,
    shop: local.shop,
    bootstrapSettings: {
      shop: local.shop,
      seo,
    },
  };
}

async function fetchShopDocFromFirestoreRest(): Promise<Record<string, any> | null> {
  const { projectId, apiKey, firestoreDatabaseId } = FIREBASE_CFG;
  if (!projectId || !apiKey) return null;
  const dbId = firestoreDatabaseId || '(default)';
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(dbId)}/documents/settings/shop?key=${encodeURIComponent(apiKey)}`;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const json: any = await res.json();
    const fields = json?.fields;
    if (!fields) return null;
    return decodeFsValue({ mapValue: { fields } }) as Record<string, any>;
  } catch {
    return null;
  }
}

async function refreshSeoDataInternal(): Promise<CachedSeoData> {
  if (seoRefreshPromise) return seoRefreshPromise;
  seoRefreshPromise = (async () => {
    try {
      const local = getSettings();
      const remote = await fetchShopDocFromFirestoreRest();
      const mergedShop: ShopConfig['shop'] = {
        ...local.shop,
        ...(remote?.shop ?? {}),
      };

      const rawSeo: Partial<SeoSettings> = {
        ...DEFAULT_SEO_SETTINGS,
        ...(remote?.seo ?? {}),
      };

      if (!rawSeo.siteUrl) {
        rawSeo.siteUrl = normalizeSiteUrl(process.env.SITE_URL || DEFAULT_SEO_SETTINGS.siteUrl);
      }
      if (!rawSeo.googleVerification) {
        rawSeo.googleVerification = extractVerificationToken(
          process.env.GOOGLE_SITE_VERIFICATION || DEFAULT_SEO_SETTINGS.googleVerification,
        );
      }
      if (!rawSeo.naverVerification) {
        rawSeo.naverVerification = extractVerificationToken(
          process.env.NAVER_SITE_VERIFICATION || DEFAULT_SEO_SETTINGS.naverVerification,
        );
      }
      if (!rawSeo.googleHtmlFile) {
        rawSeo.googleHtmlFile = sanitizeVerificationFilename(
          process.env.GOOGLE_VERIFY_FILE || DEFAULT_SEO_SETTINGS.googleHtmlFile,
          'google',
        );
      }
      if (!rawSeo.naverHtmlFile) {
        rawSeo.naverHtmlFile = sanitizeVerificationFilename(
          process.env.NAVER_VERIFY_FILE || DEFAULT_SEO_SETTINGS.naverHtmlFile,
          'naver',
        );
      }

      const seo = sanitizeSeoSettings(rawSeo);
      const remotePricing = remote?.pricingDisplay;
      const pricingDisplay = remotePricing
        ? {
            guestView:
              remotePricing.guestView === 'both' ? ('both' as const) : ('retail_only' as const),
            memberView:
              remotePricing.memberView === 'member_only'
                ? ('member_only' as const)
                : ('both' as const),
            tierRules: sanitizeTierRulesMap(remotePricing.tierRules),
            memberPricingType:
              remotePricing.memberPricingType === 'eagles'
                ? ('eagles' as const)
                : ('discount_rate' as const),
            memberDiscountRate: clampDiscountRate(remotePricing.memberDiscountRate ?? 5),
          }
        : DEFAULT_PRICING_DISPLAY;

      const { sweetTrackerApiKey: _omitSecret, ...publicLocalShipping } = local.shipping;
      const bootstrapSettings: Partial<FullShopSettings> = {
        shop: mergedShop,
        ...(remote?.shipping
          ? { shipping: { ...publicLocalShipping, ...remote.shipping } }
          : { shipping: publicLocalShipping }),
        ...(remote?.assistant ? { assistant: { ...local.assistant, ...remote.assistant } } : {}),
        pricingDisplay,
        seo,
        paymentMode: remote?.paymentMode === 'portone' ? 'portone' : 'mock',
        ...(remote?.portonePublic ? { portonePublic: remote.portonePublic } : {}),
      };

      const next: CachedSeoData = {
        fetchedAt: Date.now(),
        seo,
        shop: mergedShop,
        bootstrapSettings,
      };
      seoCache = next;
      return next;
    } finally {
      seoRefreshPromise = null;
    }
  })();
  return seoRefreshPromise;
}

export async function getLiveSeoData(options?: { nonBlocking?: boolean }): Promise<{
  seo: SeoSettings;
  shop: ShopConfig['shop'];
  bootstrapSettings: Partial<FullShopSettings>;
}> {
  const now = Date.now();
  if (seoCache) {
    if (now - seoCache.fetchedAt >= SEO_TTL_MS) {
      void refreshSeoDataInternal();
    }
    if (options?.nonBlocking || now - seoCache.fetchedAt < SEO_TTL_MS) {
      return seoCache;
    }
  }

  const refresh = refreshSeoDataInternal();
  if (!options?.nonBlocking) {
    return refresh;
  }

  const raced = await Promise.race([
    refresh,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), BROWSER_COLD_BUDGET_MS)),
  ]);
  return raced ?? seoCache ?? buildFallbackSeoData();
}

async function refreshProductsInternal(): Promise<CachedProducts> {
  if (productsRefreshPromise) return productsRefreshPromise;
  productsRefreshPromise = (async () => {
    try {
      const { projectId, apiKey, firestoreDatabaseId } = FIREBASE_CFG;
      if (projectId && apiKey) {
        const dbId = firestoreDatabaseId || '(default)';
        const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(dbId)}/documents:runQuery?key=${encodeURIComponent(apiKey)}`;
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 4000);
          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              structuredQuery: {
                from: [{ collectionId: 'products' }],
                where: {
                  fieldFilter: {
                    field: { fieldPath: 'status' },
                    op: 'IN',
                    value: {
                      arrayValue: {
                        values: [{ stringValue: 'active' }, { stringValue: 'soldout' }],
                      },
                    },
                  },
                },
                limit: 250,
              },
            }),
            signal: controller.signal,
          });
          clearTimeout(timer);
          if (res.ok) {
            const rows: any[] = await res.json();
            const items: CatalogItem[] = [];
            for (const row of rows) {
              const fields = row?.document?.fields;
              if (!fields) continue;
              const docName = String(row.document.name || '');
              const docId = docName.split('/').pop() || '';
              const decoded = decodeFsValue({ mapValue: { fields } }) as Record<string, any>;
              if (!decoded?.name) continue;
              const id = String(decoded.id || docId);
              const resolvedMemberPrice =
                decoded.memberPrice !== undefined && decoded.memberPrice !== null
                  ? Number(decoded.memberPrice || 0)
                  : (OFFICIAL_MEMBER_PRICES[id] ?? 0);
              items.push(
                mergeWithMasterInfo({
                  id,
                  name: String(decoded.name || ''),
                  englishName: decoded.englishName || undefined,
                  price: Number(decoded.price || 0),
                  memberPrice: resolvedMemberPrice,
                  exposedMemberPriceType:
                    decoded.exposedMemberPriceType === 'rate' ||
                    decoded.exposedMemberPriceType === 'price'
                      ? decoded.exposedMemberPriceType
                      : 'common',
                  exposedMemberPrice: Number(decoded.exposedMemberPrice || 0),
                  exposedMemberDiscountRate: clampDiscountRate(
                    decoded.exposedMemberDiscountRate ?? 0,
                  ),
                  tierPricing: sanitizeProductTierPricing(decoded.tierPricing),
                  category: decoded.category || 'Core Nutrition',
                  legalType: decoded.legalType || 'unverified',
                  status: decoded.status || 'active',
                  sortOrder: Number(decoded.sortOrder || 0),
                  imageUrl: String(decoded.imageUrl || ''),
                  gallery: Array.isArray(decoded.gallery) ? decoded.gallery : [],
                  badge: decoded.badge || undefined,
                  spec: decoded.spec || undefined,
                  headline: String(decoded.headline || ''),
                  targets: Array.isArray(decoded.targets) ? decoded.targets : [],
                  ingredients: Array.isArray(decoded.ingredients) ? decoded.ingredients : [],
                  claims: Array.isArray(decoded.claims) ? decoded.claims : [],
                  features: Array.isArray(decoded.features) ? decoded.features : [],
                  usage: decoded.usage || undefined,
                  nutrition: Array.isArray(decoded.nutrition) ? decoded.nutrition : [],
                  faq: Array.isArray(decoded.faq) ? decoded.faq : [],
                  cautions: Array.isArray(decoded.cautions) ? decoded.cautions : [],
                  components: Array.isArray(decoded.components) ? decoded.components : [],
                  crossSell: Array.isArray(decoded.crossSell) ? decoded.crossSell : [],
                  concerns: Array.isArray(decoded.concerns) ? decoded.concerns : [],
                  keywords: Array.isArray(decoded.keywords) ? decoded.keywords : [],
                  updatedAt: decoded.updatedAt ? String(decoded.updatedAt) : undefined,
                }),
              );
            }
            items.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
            const next: CachedProducts = {
              fetchedAt: Date.now(),
              items,
              fromFirestore: true,
            };
            productsCache = next;
            return next;
          }
        } catch {
          // Fallback to local catalogStore below for SEO crawlers only
        }
      }

      try {
        const localItems = await catalogStore.listPublic();
        const next: CachedProducts = {
          fetchedAt: Date.now(),
          items: localItems,
          fromFirestore: false,
        };
        productsCache = next;
        return next;
      } catch {
        return { fetchedAt: Date.now(), items: [], fromFirestore: false };
      }
    } finally {
      productsRefreshPromise = null;
    }
  })();
  return productsRefreshPromise;
}

export async function fetchPublicProductsForSeo(options?: {
  nonBlocking?: boolean;
}): Promise<CatalogItem[]> {
  const now = Date.now();
  if (productsCache) {
    if (now - productsCache.fetchedAt >= PRODUCTS_TTL_MS) {
      void refreshProductsInternal();
    }
    if (options?.nonBlocking || now - productsCache.fetchedAt < PRODUCTS_TTL_MS) {
      return productsCache.items;
    }
  }

  const refresh = refreshProductsInternal();
  if (!options?.nonBlocking) {
    return (await refresh).items;
  }

  const raced = await Promise.race([
    refresh,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), BROWSER_COLD_BUDGET_MS)),
  ]);
  return raced?.items ?? productsCache?.items ?? [];
}

/** 서버 시작 직후 백그라운드에서 Firestore 제품·설정 캐시를 예열하여 첫 방문자 TTFB를 최소화 */
export async function warmSeoCache(): Promise<void> {
  await Promise.allSettled([refreshSeoDataInternal(), refreshProductsInternal()]);
}

export function resolveRequestOrigin(req: Request, configuredSiteUrl?: string): string {
  const configured = normalizeSiteUrl(configuredSiteUrl);
  if (configured) return configured;
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
    .split(',')[0]
    .trim();
  const host = String(req.headers['x-forwarded-host'] || req.get('host') || 'localhost:3000')
    .split(',')[0]
    .trim();
  return `${proto}://${host}`;
}

function escapeHtml(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeXml(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeJsonForScript(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function formatIsoDate(raw?: string): string {
  if (!raw) return new Date().toISOString().slice(0, 10);
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  return d.toISOString().slice(0, 10);
}

const CATEGORY_KO: Record<string, string> = {
  'Core Nutrition': '코어 뉴트리션',
  Fitness: '피트니스',
  'Skincare & Beauty': '스킨케어 & 뷰티',
  'Weight Management': '체중관리',
  Microbiome: '마이크로바이옴',
  "L'amara": '라마라',
  Package: '패키지',
  Accessories: '액세서리',
};

function fmtKrw(n: number): string {
  return `₩${Math.max(0, Math.round(n || 0)).toLocaleString('ko-KR')}`;
}

/**
 * 첫 화면(홈 카드 목록·배너·필터) 즉시 렌더링을 위한 경량 부트스트랩 데이터 직렬화.
 * 번들에 내장된 PRODUCT_CONTENT와 클라이언트에서 자동 병합되므로 전송 용량을 최소화합니다.
 */
function buildClientBootstrapPayload(
  items: CatalogItem[],
  settings: Partial<FullShopSettings>,
) {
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

  return {
    items: compactItems,
    settings,
  };
}

/**
 * 네이버 Yeti · 구글봇 등 검색/소셜 크롤러 전용 초기 HTML 본문(SSR 스냅샷).
 * 일반 사용자 브라우저에는 주입하지 않아 초기 텍스트 화면 노출(플래시)이 발생하지 않습니다.
 */
function renderSeoBodyHtml(params: {
  pathname: string;
  origin: string;
  seo: SeoSettings;
  shop: ShopConfig['shop'];
  products: CatalogItem[];
  matchedProduct?: CatalogItem;
  isAdminRoute: boolean;
}): string {
  const { pathname, seo, shop, products, matchedProduct, isAdminRoute } = params;
  if (isAdminRoute) return '';

  const companyName = shop.companyName || '하라생활건강';
  const ceo = shop.ceo || '이건엽';
  const businessNo = shop.businessNo || '359-79-00460';
  const address = shop.address || '(08242) 서울 구로구 고척로33길 116, 102호';
  const csPhone = shop.csPhone || '0507-1364-8960';
  const csEmail = shop.csEmail || 'cellclinic1@naver.com';
  const csHours = shop.csHours || '평일 10:00~17:00 (점심 12:00~13:00)';

  const headerHtml = `<header style="border-bottom:1px solid #e5e7eb;padding:16px 24px;display:flex;align-items:center;justify-content:space-between;background:#fff"><a href="/" style="font-weight:800;letter-spacing:0.18em;color:#111827;text-decoration:none;font-size:18px">SYNERGY <span style="color:#0091d5;font-weight:400">HM</span></a><nav style="display:flex;gap:16px;font-size:13px"><a href="/" style="color:#374151;text-decoration:none">전체 제품</a><a href="/guide/shipping" style="color:#374151;text-decoration:none">배송·물류·교환·환불</a><a href="/guide/legal" style="color:#374151;text-decoration:none">제품·거래 법적</a></nav></header>`;

  const footerHtml = `<footer style="border-top:1px solid #e5e7eb;margin-top:48px;padding:24px;background:#f9fafb;font-size:12px;color:#4b5563;line-height:1.7"><div><strong>시너지에이치엠 (SYNERGY HM)</strong> · 운영사 ${escapeHtml(companyName)} · 대표자 ${escapeHtml(ceo)} · 사업자등록번호 ${escapeHtml(businessNo)}</div><div>사업장 주소: ${escapeHtml(address)} · 고객센터: ${escapeHtml(csPhone)} (${escapeHtml(csHours)}) · 이메일: ${escapeHtml(csEmail)}</div></footer>`;

  if (matchedProduct) {
    const p = matchedProduct;
    const catKo = CATEGORY_KO[p.category] || p.category;
    const targetsHtml =
      p.targets.length > 0
        ? `<section style="margin-top:24px"><h2 style="font-size:18px;font-weight:700;margin-bottom:8px">추천 대상</h2><ul>${p.targets.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul></section>`
        : '';
    const claimsList = [...(p.claims ?? []), ...(p.features ?? [])].slice(0, 12);
    const claimsHtml =
      claimsList.length > 0
        ? `<section style="margin-top:24px"><h2 style="font-size:18px;font-weight:700;margin-bottom:8px">주요 기능성 · 특징</h2><ul>${claimsList.map((c) => `<li>${escapeHtml(c)}</li>`).join('')}</ul></section>`
        : '';
    const ingredientsHtml =
      p.ingredients.length > 0
        ? `<section style="margin-top:24px"><h2 style="font-size:18px;font-weight:700;margin-bottom:8px">핵심 원료</h2><ul>${p.ingredients.slice(0, 20).map((ing) => `<li>${escapeHtml(ing.name)}${ing.amount ? ` (${escapeHtml(ing.amount)})` : ''}${ing.note ? ` — ${escapeHtml(ing.note)}` : ''}</li>`).join('')}</ul></section>`
        : '';
    const usageHtml = p.usage
      ? `<section style="margin-top:24px"><h2 style="font-size:18px;font-weight:700;margin-bottom:8px">섭취 · 사용 방법</h2><p>${escapeHtml(p.usage)}</p></section>`
      : '';
    const faqHtml =
      p.faq && p.faq.length > 0
        ? `<section style="margin-top:24px"><h2 style="font-size:18px;font-weight:700;margin-bottom:8px">자주 묻는 질문 (FAQ)</h2>${p.faq.slice(0, 10).map((f) => `<div style="margin-bottom:12px"><h3>${escapeHtml(f.q)}</h3><p>${escapeHtml(f.a)}</p></div>`).join('')}</section>`
        : '';
    const related = products
      .filter((item) => item.status !== 'hidden' && item.id !== p.id && item.category === p.category)
      .slice(0, 6);
    const relatedHtml =
      related.length > 0
        ? `<section style="margin-top:32px"><h2 style="font-size:18px;font-weight:700;margin-bottom:10px">같은 카테고리 추천 제품</h2><ul>${related.map((r) => `<li><a href="/product/${encodeURIComponent(r.id)}">${escapeHtml(r.name)} (${fmtKrw(r.price)})</a></li>`).join('')}</ul></section>`
        : '';

    return `<div style="font-family:sans-serif;color:#111827;background:#fff;line-height:1.65">${headerHtml}<main style="max-width:860px;margin:32px auto;padding:0 24px"><nav aria-label="breadcrumb" style="font-size:12px;color:#6b7280;margin-bottom:12px"><a href="/">시너지에이치엠 홈</a> &gt; ${escapeHtml(catKo)} &gt; ${escapeHtml(p.name)}</nav><article><p style="font-size:13px;color:#0071a8;font-weight:700">${escapeHtml(catKo)}</p><h1 style="font-size:28px;font-weight:800;margin:6px 0">${escapeHtml(p.name)}</h1>${p.englishName ? `<p style="font-size:14px;color:#6b7280">${escapeHtml(p.englishName)}</p>` : ''}<p style="font-size:20px;font-weight:800;margin:12px 0">${fmtKrw(p.price)}</p>${p.spec ? `<p style="font-size:13px;color:#4b5563">규격: ${escapeHtml(p.spec)}</p>` : ''}${p.headline ? `<p style="font-size:15px;color:#1f2937;margin-top:12px">${escapeHtml(p.headline)}</p>` : ''}${targetsHtml}${claimsHtml}${ingredientsHtml}${usageHtml}${faqHtml}</article>${relatedHtml}</main>${footerHtml}</div>`;
  }

  if (pathname === '/guide/shipping' || pathname === '/guide/returns') {
    return `<div style="font-family:sans-serif;color:#111827;background:#fff;line-height:1.7">${headerHtml}<main style="max-width:860px;margin:32px auto;padding:0 24px"><h1 style="font-size:26px;font-weight:800">시너지에이치엠 배송·물류·교환·환불 안내</h1><p>결제 완료 후 영업일 기준 1~3일 이내 순차 출고되며 CJ대한통운 등 지정 택배사로 배송됩니다. 상품 수령일로부터 7일 이내 청약철회가 가능합니다.</p><p>고객센터: ${escapeHtml(csPhone)} (${escapeHtml(csHours)}) · 이메일: ${escapeHtml(csEmail)}</p></main>${footerHtml}</div>`;
  }

  if (pathname === '/guide/legal') {
    return `<div style="font-family:sans-serif;color:#111827;background:#fff;line-height:1.7">${headerHtml}<main style="max-width:860px;margin:32px auto;padding:0 24px"><h1 style="font-size:26px;font-weight:800">시너지에이치엠 제품·거래 법적 고지</h1><p>건강기능식품은 질병의 예방 및 치료를 위한 의약품이 아니며, 시너지에이치엠(운영사 ${escapeHtml(companyName)})은 시너지월드와이드코리아(주) 정품 기준 정보를 제공합니다.</p></main>${footerHtml}</div>`;
  }

  const visibleProducts = products.filter((p) => p.status !== 'hidden');
  const productLinksHtml = visibleProducts
    .slice(0, 120)
    .map((p) => {
      const catKo = CATEGORY_KO[p.category] || p.category;
      const summary = p.headline ? ` — ${escapeHtml(p.headline.slice(0, 110))}` : '';
      return `<li style="margin-bottom:8px"><a href="/product/${encodeURIComponent(p.id)}" style="color:#0071a8;font-weight:600;text-decoration:none">${escapeHtml(p.name)}</a> <span style="color:#6b7280;font-size:12px">[${escapeHtml(catKo)} · ${fmtKrw(p.price)}]</span>${summary}</li>`;
    })
    .join('');

  return `<div style="font-family:sans-serif;color:#111827;background:#fff;line-height:1.65">${headerHtml}<main style="max-width:960px;margin:32px auto;padding:0 24px"><h1 style="font-size:28px;font-weight:800;margin-bottom:10px">시너지에이치엠 (Synergy HM) — 시너지월드와이드 공식 제품 쇼핑몰</h1><p style="font-size:15px;color:#374151;margin-bottom:24px">${escapeHtml(seo.description)}</p><section><h2 style="font-size:20px;font-weight:700;margin-bottom:12px">시너지에이치엠 전체 공식 제품 (${visibleProducts.length}종)</h2><ul style="padding-left:20px">${productLinksHtml}</ul></section></main>${footerHtml}</div>`;
}

/**
 * HTML 요청 시 메타 태그(구글/네이버 소유확인 포함), OG, Canonical, JSON-LD를 주입합니다.
 * - 검색/소셜 크롤러: #root 내부에 정적 SEO HTML 본문을 제공
 * - 일반 브라우저: #root는 비워두어 플래시 없이 즉시 홈 화면을 렌더링하고,
 *   메모리에 예열된 Firestore 카탈로그 부트스트랩 데이터를 인라인 주입하여 로딩 대기 시간을 최소화합니다.
 */
export async function renderSeoHtml(templateHtml: string, req: Request): Promise<string> {
  const isCrawler = isSearchOrSocialCrawler(req.headers['user-agent']);
  const nonBlocking = !isCrawler;
  const pathname = req.path || '/';
  const isAdminRoute = pathname.startsWith('/admin');

  const [{ seo, shop, bootstrapSettings }, products] = await Promise.all([
    getLiveSeoData({ nonBlocking }),
    isAdminRoute ? Promise.resolve([] as CatalogItem[]) : fetchPublicProductsForSeo({ nonBlocking }),
  ]);

  const origin = resolveRequestOrigin(req, seo.siteUrl);

  let pageTitle = seo.title;
  let pageDescription = seo.description;
  let pageImage = seo.ogImage;
  let ogType = 'website';
  let canonicalPath = pathname === '/' ? '' : pathname.replace(/\/+$/, '');
  let matchedProduct: CatalogItem | undefined;
  let guideTitle: string | null = null;

  if (isAdminRoute) {
    pageTitle = 'Synergy 관리자 · Firebase';
    pageDescription = '시너지에이치엠 관리자 페이지';
  } else if (pathname === '/guide/shipping' || pathname === '/guide/returns') {
    guideTitle = '배송·물류·교환·환불 안내';
    pageTitle = `${guideTitle} | 시너지에이치엠(Synergy HM)`;
    pageDescription =
      '시너지에이치엠(Synergy HM) 배송비, 출고 일정, 교환·반품 및 청약철회 안내 페이지입니다.';
    canonicalPath = '/guide/shipping';
  } else if (pathname === '/guide/legal') {
    guideTitle = '제품·거래 법적 고지';
    pageTitle = `${guideTitle} | 시너지에이치엠(Synergy HM)`;
    pageDescription =
      '시너지에이치엠(Synergy HM) 건강기능식품·일반식품·화장품 관련 제품 및 거래 법적 고지 안내입니다.';
    canonicalPath = '/guide/legal';
  } else {
    const productMatch = pathname.match(/^\/product\/([^/?#]+)/);
    const productId = productMatch
      ? decodeURIComponent(productMatch[1])
      : typeof req.query.product === 'string'
        ? req.query.product.trim()
        : '';

    if (productId) {
      matchedProduct = products.find((p) => p.id === productId);
      if (matchedProduct) {
        pageTitle = `${matchedProduct.name} | 시너지에이치엠(Synergy HM)`;
        pageDescription = matchedProduct.headline
          ? `${matchedProduct.name} - ${matchedProduct.headline} | 시너지에이치엠(Synergy HM)`
          : `${matchedProduct.name} 상세 정보 및 구매 안내 - 시너지에이치엠(Synergy HM) 공식 제품 쇼핑몰`;
        if (matchedProduct.imageUrl) pageImage = matchedProduct.imageUrl;
        ogType = 'product';
        canonicalPath = `/product/${encodeURIComponent(matchedProduct.id)}`;
      }
    }
  }

  const canonicalUrl = `${origin}${canonicalPath}` || origin;
  const robotsContent = isAdminRoute
    ? 'noindex, nofollow'
    : 'index, follow, max-image-preview:large, max-snippet:-1';

  const jsonLdGraph: Record<string, unknown>[] = [
    {
      '@context': 'https://schema.org',
      '@type': 'OnlineStore',
      name: '시너지에이치엠',
      alternateName: [
        'Synergy HM',
        '시너지 HM',
        '시너지에이치엠 쇼핑몰',
        shop.companyName || '하라생활건강',
      ],
      url: origin,
      description: seo.description,
      logo: `${origin}/favicon-192x192.png`,
      image: seo.ogImage,
      telephone: shop.csPhone || '0507-1364-8960',
      email: shop.csEmail || 'cellclinic1@naver.com',
      address: {
        '@type': 'PostalAddress',
        streetAddress: shop.address || '(08242) 서울 구로구 고척로33길 116, 102호',
        addressCountry: 'KR',
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: '시너지에이치엠',
      alternateName: ['Synergy HM', '시너지 HM'],
      url: origin,
      inLanguage: 'ko-KR',
    },
  ];

  if (matchedProduct) {
    jsonLdGraph.push({
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: matchedProduct.name,
      alternateName: matchedProduct.englishName || undefined,
      description: pageDescription,
      image: matchedProduct.imageUrl ? [matchedProduct.imageUrl] : undefined,
      sku: matchedProduct.id,
      brand: {
        '@type': 'Brand',
        name: '시너지월드와이드 (Synergy WorldWide)',
      },
      offers: {
        '@type': 'Offer',
        url: canonicalUrl,
        priceCurrency: 'KRW',
        price: Math.max(0, Math.round(matchedProduct.price || 0)),
        availability:
          matchedProduct.status === 'soldout'
            ? 'https://schema.org/OutOfStock'
            : 'https://schema.org/InStock',
        seller: {
          '@type': 'Organization',
          name: '시너지에이치엠',
        },
      },
    });
    jsonLdGraph.push({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: '시너지에이치엠 홈', item: `${origin}/` },
        { '@type': 'ListItem', position: 2, name: matchedProduct.name, item: canonicalUrl },
      ],
    });
    if (matchedProduct.faq && matchedProduct.faq.length > 0) {
      jsonLdGraph.push({
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: matchedProduct.faq.slice(0, 10).map((f) => ({
          '@type': 'Question',
          name: f.q,
          acceptedAnswer: { '@type': 'Answer', text: f.a },
        })),
      });
    }
  } else if (guideTitle) {
    jsonLdGraph.push({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: '시너지에이치엠 홈', item: `${origin}/` },
        { '@type': 'ListItem', position: 2, name: guideTitle, item: canonicalUrl },
      ],
    });
  } else if (!isAdminRoute && products.length > 0) {
    jsonLdGraph.push({
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: '시너지에이치엠 공식 제품 목록',
      itemListElement: products
        .filter((p) => p.status !== 'hidden')
        .slice(0, 30)
        .map((p, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: p.name,
          url: `${origin}/product/${encodeURIComponent(p.id)}`,
        })),
    });
  }

  const canInjectFirestoreBootstrap =
    !isCrawler &&
    !isAdminRoute &&
    Boolean(productsCache?.fromFirestore) &&
    products.length > 0;

  const bootstrapScript = canInjectFirestoreBootstrap
    ? `<script id="synergy-bootstrap">window.__SYNERGY_BOOTSTRAP__=${escapeJsonForScript(
        buildClientBootstrapPayload(products, bootstrapSettings),
      )};</script>`
    : '';

  const isBrandOgBanner = pageImage.endsWith('/og-synergy-hm.png');
  const headLines = [
    `<title>${escapeHtml(pageTitle)}</title>`,
    `<meta name="description" content="${escapeHtml(pageDescription)}" />`,
    `<meta name="keywords" content="${escapeHtml(seo.keywords)}" />`,
    `<meta name="robots" content="${robotsContent}" />`,
    `<meta name="author" content="${escapeHtml(`시너지에이치엠 (${shop.companyName || '하라생활건강'})`)}" />`,
    `<meta name="format-detection" content="telephone=no" />`,
    !isAdminRoute ? `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />` : '',
    `<link rel="alternate" type="application/rss+xml" title="${escapeHtml('시너지에이치엠(Synergy HM) RSS')}" href="${escapeHtml(`${origin}/rss.xml`)}" />`,
    seo.googleVerification
      ? `<meta name="google-site-verification" content="${escapeHtml(seo.googleVerification)}" />`
      : '',
    seo.naverVerification
      ? `<meta name="naver-site-verification" content="${escapeHtml(seo.naverVerification)}" />`
      : '',
    `<meta property="og:type" content="${ogType}" />`,
    `<meta property="og:locale" content="ko_KR" />`,
    `<meta property="og:site_name" content="시너지에이치엠 (Synergy HM)" />`,
    `<meta property="og:title" content="${escapeHtml(pageTitle)}" />`,
    `<meta property="og:description" content="${escapeHtml(pageDescription)}" />`,
    `<meta property="og:url" content="${escapeHtml(canonicalUrl)}" />`,
    pageImage ? `<meta property="og:image" content="${escapeHtml(pageImage)}" />` : '',
    isBrandOgBanner ? `<meta property="og:image:width" content="1200" />` : '',
    isBrandOgBanner ? `<meta property="og:image:height" content="630" />` : '',
    pageImage ? `<meta property="og:image:alt" content="${escapeHtml(pageTitle)}" />` : '',
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtml(pageTitle)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(pageDescription)}" />`,
    pageImage ? `<meta name="twitter:image" content="${escapeHtml(pageImage)}" />` : '',
    !isAdminRoute
      ? `<script id="synergy-hm-jsonld" type="application/ld+json">${escapeJsonForScript(jsonLdGraph)}</script>`
      : '',
    bootstrapScript,
  ].filter(Boolean);

  const injectedHead = `<!--SEO_HEAD_START-->\n    ${headLines.join('\n    ')}\n    <!--SEO_HEAD_END-->`;
  const headMarkerRegex = /<!--SEO_HEAD_START-->[\s\S]*?<!--SEO_HEAD_END-->/;
  let output = headMarkerRegex.test(templateHtml)
    ? templateHtml.replace(headMarkerRegex, () => injectedHead)
    : templateHtml.replace('</head>', `    ${headLines.join('\n    ')}\n  </head>`);

  const ssrBody = isCrawler
    ? renderSeoBodyHtml({
        pathname,
        origin,
        seo,
        shop,
        products,
        matchedProduct,
        isAdminRoute,
      })
    : '';

  const bodyMarkerRegex = /<!--SEO_BODY_START-->[\s\S]*?<!--SEO_BODY_END-->/;
  if (bodyMarkerRegex.test(output)) {
    output = output.replace(
      bodyMarkerRegex,
      () => `<!--SEO_BODY_START-->${ssrBody}<!--SEO_BODY_END-->`,
    );
  }

  return output;
}

const STATIC_ASSET_EXT_REGEX =
  /\.(?:js|mjs|css|map|png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|eot|json|txt|xml)$/i;

export function registerSeoRoutes(app: Express) {
  // 0. www ↔ apex(비-www) 중복 인덱싱 방지를 위한 301 영구 리다이렉트 (정적 에셋 요청은 0ms 즉시 통과)
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (
      req.path.startsWith('/api/') ||
      req.path.startsWith('/assets/') ||
      req.path.startsWith('/src/') ||
      req.path.startsWith('/@') ||
      req.path.startsWith('/node_modules/') ||
      STATIC_ASSET_EXT_REGEX.test(req.path)
    ) {
      return next();
    }

    const configuredSiteUrl =
      seoCache?.seo.siteUrl || process.env.SITE_URL || DEFAULT_SEO_SETTINGS.siteUrl;
    const canonicalOrigin = normalizeSiteUrl(configuredSiteUrl);
    if (!canonicalOrigin) return next();

    try {
      const targetUrl = new URL(canonicalOrigin);
      const targetHost = targetUrl.hostname.toLowerCase();
      const rawHost = String(req.headers['x-forwarded-host'] || req.get('host') || '')
        .split(',')[0]
        .trim()
        .replace(/:\d+$/, '')
        .toLowerCase();
      if (!rawHost || rawHost === targetHost) return next();
      const counterpart = targetHost.startsWith('www.')
        ? targetHost.slice(4)
        : `www.${targetHost}`;
      if (rawHost === counterpart) {
        return res.redirect(301, `${canonicalOrigin}${req.originalUrl}`);
      }
    } catch {
      // Ignore malformed configured siteUrl
    }
    return next();
  });

  // 1. robots.txt — 구글(Googlebot) · 네이버(Yeti) · 전체 크롤러 허용 + 사이트맵 위치 지정
  app.get('/robots.txt', async (req, res) => {
    const { seo } = await getLiveSeoData();
    const origin = resolveRequestOrigin(req, seo.siteUrl);
    const body = [
      'User-agent: *',
      'Allow: /',
      'Disallow: /admin',
      'Disallow: /admin/',
      'Disallow: /api/',
      '',
      'User-agent: Yeti',
      'Allow: /',
      'Disallow: /admin',
      'Disallow: /admin/',
      'Disallow: /api/',
      '',
      'User-agent: Googlebot',
      'Allow: /',
      'Disallow: /admin',
      'Disallow: /admin/',
      'Disallow: /api/',
      '',
      `Sitemap: ${origin}/sitemap.xml`,
      '',
    ].join('\n');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(body);
  });

  // 2. sitemap.xml — 메인, 법적/배송 안내, 전체 공개 상품 URL 자동 생성
  app.get('/sitemap.xml', async (req, res) => {
    const { seo } = await getLiveSeoData();
    const origin = resolveRequestOrigin(req, seo.siteUrl);
    const products = await fetchPublicProductsForSeo();
    const today = new Date().toISOString().slice(0, 10);

    const urls: { loc: string; lastmod: string; changefreq: string; priority: string }[] = [
      { loc: `${origin}/`, lastmod: today, changefreq: 'daily', priority: '1.0' },
      { loc: `${origin}/guide/shipping`, lastmod: today, changefreq: 'monthly', priority: '0.6' },
      { loc: `${origin}/guide/legal`, lastmod: today, changefreq: 'monthly', priority: '0.6' },
    ];

    for (const p of products) {
      if (p.status === 'hidden' || !p.id) continue;
      urls.push({
        loc: `${origin}/product/${encodeURIComponent(p.id)}`,
        lastmod: formatIsoDate(p.updatedAt),
        changefreq: 'weekly',
        priority: '0.8',
      });
    }

    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...urls.map(
        (u) =>
          `  <url>\n    <loc>${escapeXml(u.loc)}</loc>\n    <lastmod>${escapeXml(u.lastmod)}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`,
      ),
      '</urlset>',
    ].join('\n');

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(xml);
  });

  // 3. rss.xml — 네이버 서치어드바이저 RSS 제출용 피드
  app.get('/rss.xml', async (req, res) => {
    const { seo } = await getLiveSeoData();
    const origin = resolveRequestOrigin(req, seo.siteUrl);
    const products = await fetchPublicProductsForSeo();
    const nowRfc = new Date().toUTCString();

    const itemsXml = products
      .filter((p) => p.status !== 'hidden' && p.id)
      .slice(0, 100)
      .map((p) => {
        const link = `${origin}/product/${encodeURIComponent(p.id)}`;
        const desc = p.headline
          ? `${p.name} - ${p.headline}`
          : `${p.name} | 시너지에이치엠(Synergy HM) 공식 제품`;
        const pubDate =
          p.updatedAt && !Number.isNaN(new Date(p.updatedAt).getTime())
            ? new Date(p.updatedAt).toUTCString()
            : nowRfc;
        return [
          '    <item>',
          `      <title>${escapeXml(`${p.name} - 시너지에이치엠`)}</title>`,
          `      <link>${escapeXml(link)}</link>`,
          `      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
          `      <description>${escapeXml(desc)}</description>`,
          `      <pubDate>${escapeXml(pubDate)}</pubDate>`,
          '    </item>',
        ].join('\n');
      });

    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<rss version="2.0">',
      '  <channel>',
      `    <title>${escapeXml(seo.title)}</title>`,
      `    <link>${escapeXml(`${origin}/`)}</link>`,
      `    <description>${escapeXml(seo.description)}</description>`,
      '    <language>ko</language>',
      `    <lastBuildDate>${escapeXml(nowRfc)}</lastBuildDate>`,
      ...itemsXml,
      '  </channel>',
      '</rss>',
    ].join('\n');

    res.setHeader('Content-Type', 'application/rss+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(xml);
  });

  // 4. 동적 HTML 소유확인 파일 서빙 (구글 google*.html / 네이버 naver*.html)
  app.get(
    /^\/(google[a-zA-Z0-9_.\-]{4,100}\.html|naver[a-zA-Z0-9_.\-]{4,100}\.html)$/,
    async (req, res, next) => {
      const filename = req.path.replace(/^\/+/, '');
      const { seo } = await getLiveSeoData();
      if (seo.googleHtmlFile && filename === seo.googleHtmlFile) {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        return res.send(`google-site-verification: ${filename}`);
      }
      if (seo.naverHtmlFile && filename === seo.naverHtmlFile) {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        return res.send(`naver-site-verification: ${filename}`);
      }
      return next();
    },
  );

  // 5. 관리자 저장 시 서버 SEO 캐시 즉시 갱신
  app.post('/api/seo/refresh', (_req, res) => {
    invalidateSeoCache();
    res.json({ ok: true });
  });

  // 6. SEO 적용 현황 점검 API (공개 읽기 전용)
  app.get('/api/seo/status', async (req, res) => {
    const { seo } = await getLiveSeoData();
    const origin = resolveRequestOrigin(req, seo.siteUrl);
    const products = await fetchPublicProductsForSeo();
    res.json({
      origin,
      configuredSiteUrl: seo.siteUrl,
      title: seo.title,
      googleMetaConfigured: Boolean(seo.googleVerification),
      naverMetaConfigured: Boolean(seo.naverVerification),
      googleHtmlFile: seo.googleHtmlFile || '',
      naverHtmlFile: seo.naverHtmlFile || '',
      indexedProductCount: products.filter((p) => p.status !== 'hidden').length,
      endpoints: {
        robots: `${origin}/robots.txt`,
        sitemap: `${origin}/sitemap.xml`,
        rss: `${origin}/rss.xml`,
      },
    });
  });
}
