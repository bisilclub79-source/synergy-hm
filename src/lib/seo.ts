import type { Product, ProductInfo, SeoSettings, ShopConfig } from '../types';

export const DEFAULT_SEO_SETTINGS: SeoSettings = {
  siteUrl: 'https://synergy-hm.com',
  title: '시너지에이치엠(Synergy HM) | 시너지월드와이드 공식 제품 쇼핑몰',
  description:
    '시너지에이치엠(Synergy HM) 공식 제품 쇼핑몰입니다. 프로알지-9 플러스, 에센셜 그린, 코어 뉴트리션, 스킨케어 등 시너지월드와이드 정품을 만나보세요.',
  keywords:
    '시너지에이치엠, Synergy HM, 시너지HM, 시너지월드와이드, 시너지코리아, 프로알지, 프로알지9, 에센셜그린, 건강기능식품, 시너지 쇼핑몰, 하라생활건강',
  ogImage: 'https://synergy-hm.com/og-synergy-hm.png',
  googleVerification: '',
  naverVerification: 'd2b0b3cac1038272414c1d99b9d14339e38ce2e4',
  googleHtmlFile: '',
  naverHtmlFile: 'naveraba2e823252932dce03d0fa7d6569bfb.html',
};

const LEGACY_BROKEN_OG_IMAGE = 'https://usprod.synergyworldwide.com/product/Images/1050/74501_1050.png';

/**
 * 사용자가 전체 <meta name="...-site-verification" content="..." /> 태그를 붙여넣거나
 * 순수 인증 코드만 입력해도 content 값만 깔끔하게 추출합니다.
 */
export function extractVerificationToken(raw: string | undefined | null): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  const metaMatch = trimmed.match(/content\s*=\s*["']([^"']+)["']/i);
  const candidate = (metaMatch ? metaMatch[1] : trimmed).trim();
  return candidate.replace(/[^a-zA-Z0-9_\-.=+/]/g, '').slice(0, 180);
}

/**
 * HTML 소유확인 파일명 정제 (예: google1234abcd.html, naver1234abcd.html)
 */
export function sanitizeVerificationFilename(
  raw: string | undefined | null,
  prefix: 'google' | 'naver',
): string {
  const trimmed = String(raw ?? '').trim().replace(/^\/+/, '');
  if (!trimmed) return '';
  const safe = trimmed.replace(/[^a-zA-Z0-9_.\-]/g, '').slice(0, 110);
  if (!safe.toLowerCase().startsWith(prefix)) return '';
  if (!safe.toLowerCase().endsWith('.html')) return '';
  return safe;
}

export function normalizeSiteUrl(raw: string | undefined | null): string {
  const trimmed = String(raw ?? '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed.slice(0, 280);
  return `https://${trimmed}`.slice(0, 280);
}

export function sanitizeSeoSettings(raw?: Partial<SeoSettings> | null): SeoSettings {
  const rawOg = String(raw?.ogImage ?? '').trim().slice(0, 1000);
  const ogImage = !rawOg || rawOg === LEGACY_BROKEN_OG_IMAGE ? DEFAULT_SEO_SETTINGS.ogImage : rawOg;
  return {
    siteUrl: normalizeSiteUrl(raw?.siteUrl),
    title: String(raw?.title ?? '').trim().slice(0, 120) || DEFAULT_SEO_SETTINGS.title,
    description:
      String(raw?.description ?? '').trim().slice(0, 320) || DEFAULT_SEO_SETTINGS.description,
    keywords: String(raw?.keywords ?? '').trim().slice(0, 500) || DEFAULT_SEO_SETTINGS.keywords,
    ogImage,
    googleVerification: extractVerificationToken(raw?.googleVerification),
    naverVerification: extractVerificationToken(raw?.naverVerification),
    googleHtmlFile: sanitizeVerificationFilename(raw?.googleHtmlFile, 'google'),
    naverHtmlFile: sanitizeVerificationFilename(raw?.naverHtmlFile, 'naver'),
  };
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!content) {
    if (el) el.remove();
    return;
  }
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLink(rel: string, href: string) {
  let el = document.head.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement | null;
  if (!href) {
    if (el) el.remove();
    return;
  }
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

function upsertJsonLd(id: string, data: Record<string, unknown> | Record<string, unknown>[]) {
  let el = document.head.querySelector(`script#${id}[type="application/ld+json"]`) as HTMLScriptElement | null;
  if (!el) {
    el = document.createElement('script');
    el.id = id;
    el.type = 'application/ld+json';
    document.head.appendChild(el);
  }
  el.textContent = JSON.stringify(data);
}

export interface DocumentSeoInput {
  seo?: SeoSettings;
  shop: ShopConfig['shop'];
  pathname: string;
  product?: Product | null;
  productInfo?: ProductInfo | null;
  categoryLabel?: string | null;
  guideTitle?: string | null;
}

/**
 * 클라이언트 라우트(홈 / 상품상세 / 안내페이지) 전환 시 title, meta, OG, canonical, JSON-LD를 즉시 동기화합니다.
 */
export function applyDocumentSeo(input: DocumentSeoInput) {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const seo = sanitizeSeoSettings(input.seo);
  const origin = seo.siteUrl || window.location.origin;
  const cleanPath = input.pathname.startsWith('/') ? input.pathname : `/${input.pathname}`;
  const canonicalUrl = `${origin}${cleanPath === '/' ? '' : cleanPath}` || origin;

  let pageTitle = seo.title;
  let pageDescription = seo.description;
  let pageImage = seo.ogImage;
  let ogType: 'website' | 'product' = 'website';

  if (input.product) {
    const p = input.product;
    pageTitle = `${p.name} | 시너지에이치엠(Synergy HM)`;
    const headline = input.productInfo?.headline?.trim();
    pageDescription = headline
      ? `${p.name} - ${headline} | 시너지에이치엠(Synergy HM) 공식 제품 쇼핑몰`
      : `${p.name} 상세 정보 및 구매 안내 - 시너지에이치엠(Synergy HM) 공식 제품 쇼핑몰`;
    if (p.imageUrl) pageImage = p.imageUrl;
    ogType = 'product';
  } else if (input.guideTitle) {
    pageTitle = `${input.guideTitle} | 시너지에이치엠(Synergy HM)`;
    pageDescription = `시너지에이치엠(Synergy HM) ${input.guideTitle} 페이지입니다. 배송비, 교환·반품, 청약철회 및 법적 고지 정보를 확인하세요.`;
  } else if (input.categoryLabel) {
    pageTitle = `${input.categoryLabel} | 시너지에이치엠(Synergy HM)`;
    pageDescription = `시너지에이치엠(Synergy HM) ${input.categoryLabel} 카테고리 공식 제품을 한눈에 비교하고 구매하세요.`;
  }

  document.title = pageTitle;
  upsertMeta('name', 'description', pageDescription);
  upsertMeta('name', 'keywords', seo.keywords);
  upsertMeta('name', 'robots', 'index, follow, max-image-preview:large, max-snippet:-1');

  if (seo.googleVerification) {
    upsertMeta('name', 'google-site-verification', seo.googleVerification);
  }
  if (seo.naverVerification) {
    upsertMeta('name', 'naver-site-verification', seo.naverVerification);
  }

  upsertLink('canonical', canonicalUrl);

  upsertMeta('property', 'og:type', ogType);
  upsertMeta('property', 'og:locale', 'ko_KR');
  upsertMeta('property', 'og:site_name', '시너지에이치엠 (Synergy HM)');
  upsertMeta('property', 'og:title', pageTitle);
  upsertMeta('property', 'og:description', pageDescription);
  upsertMeta('property', 'og:url', canonicalUrl);
  if (pageImage) upsertMeta('property', 'og:image', pageImage);

  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', pageTitle);
  upsertMeta('name', 'twitter:description', pageDescription);
  if (pageImage) upsertMeta('name', 'twitter:image', pageImage);

  const storeJsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'OnlineStore',
    name: '시너지에이치엠',
    alternateName: ['Synergy HM', '시너지 HM', '시너지에이치엠 쇼핑몰', input.shop.companyName || '하라생활건강'],
    url: origin,
    description: seo.description,
    logo: `${origin}/favicon-192x192.png`,
    image: seo.ogImage,
    telephone: input.shop.csPhone || '0507-1364-8960',
    email: input.shop.csEmail || 'cellclinic1@naver.com',
    address: {
      '@type': 'PostalAddress',
      streetAddress: input.shop.address || '(08242) 서울 구로구 고척로33길 116, 102호',
      addressCountry: 'KR',
    },
  };

  const websiteJsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: '시너지에이치엠',
    alternateName: ['Synergy HM', '시너지 HM'],
    url: origin,
    inLanguage: 'ko-KR',
  };

  const graph: Record<string, unknown>[] = [storeJsonLd, websiteJsonLd];

  if (input.product) {
    const p = input.product;
    graph.push({
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: p.name,
      alternateName: p.englishName || undefined,
      description: pageDescription,
      image: p.imageUrl ? [p.imageUrl] : undefined,
      sku: p.id,
      brand: {
        '@type': 'Brand',
        name: '시너지월드와이드 (Synergy WorldWide)',
      },
      offers: {
        '@type': 'Offer',
        url: canonicalUrl,
        priceCurrency: 'KRW',
        price: Math.max(0, Math.round(p.price || 0)),
        availability:
          p.status === 'soldout'
            ? 'https://schema.org/OutOfStock'
            : 'https://schema.org/InStock',
        seller: {
          '@type': 'Organization',
          name: '시너지에이치엠',
        },
      },
    });
    graph.push({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: '시너지에이치엠 홈', item: `${origin}/` },
        { '@type': 'ListItem', position: 2, name: p.name, item: canonicalUrl },
      ],
    });
    if (input.productInfo?.faq && input.productInfo.faq.length > 0) {
      graph.push({
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: input.productInfo.faq.slice(0, 10).map((f) => ({
          '@type': 'Question',
          name: f.q,
          acceptedAnswer: { '@type': 'Answer', text: f.a },
        })),
      });
    }
  } else if (input.guideTitle) {
    graph.push({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: '시너지에이치엠 홈', item: `${origin}/` },
        { '@type': 'ListItem', position: 2, name: input.guideTitle, item: canonicalUrl },
      ],
    });
  }

  upsertJsonLd('synergy-hm-jsonld', graph);
}
