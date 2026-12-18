import { useEffect, useMemo, useState } from 'react';
import type { Product, ProductInfo } from '../types';
import { Lang, LANGS } from '../i18n';
import { getDefaultCautions } from '../catalog';

/** 상세페이지에서 번역 대상이 되는 텍스트 묶음 */
export interface TranslatableInfo {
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
  componentNames?: string[];
}

export type TranslationStatus = 'original' | 'loading' | 'translated' | 'unavailable';

export const toTranslatable = (info: ProductInfo): TranslatableInfo => ({
  headline: info.headline,
  spec: info.spec,
  targets: info.targets ?? [],
  ingredients: info.ingredients ?? [],
  claims: info.claims ?? [],
  features: info.features,
  usage: info.usage,
  faq: info.faq,
  cautions: [...(info.cautions ?? []), ...getDefaultCautions(info.legalType)],
  nutritionNames: info.nutrition?.map(n => n.name),
  componentNames: info.components?.map(c => c.name),
});

const hash = (s: string) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
};

const memoryCache = new Map<string, TranslatableInfo>();
const inflight = new Map<string, Promise<TranslatableInfo>>();

async function fetchTranslation(key: string, lang: Lang, payload: TranslatableInfo): Promise<TranslatableInfo> {
  if (memoryCache.has(key)) return memoryCache.get(key)!;
  const stored = localStorage.getItem(key);
  if (stored) {
    const parsed = JSON.parse(stored) as TranslatableInfo;
    memoryCache.set(key, parsed);
    return parsed;
  }
  if (inflight.has(key)) return inflight.get(key)!;

  const p = (async () => {
    const res = await fetch('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key, targetLang: LANGS.find(l => l.code === lang)?.aiName ?? 'English', payload }),
    });
    if (!res.ok) throw new Error(`translate failed: ${res.status}`);
    const data = await res.json();
    const result = { ...payload, ...data.payload } as TranslatableInfo;
    memoryCache.set(key, result);
    try { localStorage.setItem(key, JSON.stringify(result)); } catch { /* quota */ }
    return result;
  })();
  inflight.set(key, p);
  try { return await p; } finally { inflight.delete(key); }
}

/** 한국어 원문 상세 데이터를 현재 언어로 번역 (Gemini, 캐시 사용). 실패 시 원문 반환 */
export function useTranslatedInfo(product: Product, info: ProductInfo, lang: Lang) {
  const original = useMemo(() => toTranslatable(info), [info]);
  const key = useMemo(
    () => `synergy.tr.v1.${lang}.${product.id}.${hash(JSON.stringify(original))}`,
    [lang, product.id, original],
  );
  const [state, setState] = useState<{ data: TranslatableInfo; status: TranslationStatus }>({ data: original, status: 'original' });

  useEffect(() => {
    if (lang === 'ko') { setState({ data: original, status: 'original' }); return; }
    let cancelled = false;
    const cached = memoryCache.get(key);
    if (cached) { setState({ data: cached, status: 'translated' }); return; }
    setState({ data: original, status: 'loading' });
    fetchTranslation(key, lang, original)
      .then(data => { if (!cancelled) setState({ data, status: 'translated' }); })
      .catch(() => { if (!cancelled) setState({ data: original, status: 'unavailable' }); });
    return () => { cancelled = true; };
  }, [key, lang, original]);

  return { info, ...state };
}
