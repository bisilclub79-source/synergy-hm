import { useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw, Search, Send, X } from 'lucide-react';
import { useI18n, formatKRW, Lang } from '../i18n';
import { Product } from '../types';
import { displayName } from '../productNames';
import { useCatalog } from '../store/catalog';
import { useCart, isPurchasable } from '../cart';
import { useAuth } from '../lib/auth';
import { getVisiblePrices } from '../lib/pricing';
import { answerQuestion } from '../lib/assistant';
import { ProductVisual } from './ProductVisual';

interface ProductSearchProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenProduct: (p: Product) => void;
  onAdded: () => void;
  raised?: boolean;
}

type Msg = { role: 'user' | 'assistant'; text: string; productIds?: string[] };

const DEFAULT_SUGGESTIONS: Record<Lang, string[]> = {
  ko: ['피곤할 때 좋은 제품', '프로알지 먹는 방법', '눈 건강 제품 추천', '장 건강에 좋은 제품', '배송비는 얼마인가요?'],
  en: ['Products for fatigue', 'How to take ProArgi', 'Eye health products', 'Gut health products', 'Shipping fee'],
  zh: ['缓解疲劳的产品', 'ProArgi 怎么吃', '眼部健康产品', '肠道健康产品'],
  ja: ['疲れにおすすめの製品', 'ProArgi 飲み方', '目の健康の製品', '腸の健康の製品'],
  es: ['Productos para la fatiga', 'Cómo tomar ProArgi', 'Salud ocular', 'Salud intestinal'],
};

/** 제품명 실시간 검색 및 규칙 기반 제품 상담 검색창 */
export function ProductSearch({
  open,
  onOpenChange,
  onOpenProduct,
  onAdded,
  raised = false,
}: ProductSearchProps) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const { lang, t } = useI18n();
  const { items, products, infoMap, config } = useCatalog();
  const { user, isMember, memberTier } = useAuth();
  const cart = useCart();

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, thinking]);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => inputRef.current?.focus(), 60);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onOpenChange(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onOpenChange]);

  const suggestions =
    lang === 'ko' && config.assistant.suggestions?.length
      ? config.assistant.suggestions
      : DEFAULT_SUGGESTIONS[lang];
  const greeting =
    lang === 'ko' && config.assistant.greeting ? config.assistant.greeting : t.chat.greeting;

  // Instant product name / keyword matches while typing
  const quickMatches = useMemo(() => {
    const q = input.trim().toLowerCase();
    if (!q) return [];
    const compactQ = q.replace(/\s+/g, '');
    return products
      .filter(p => {
        const info = infoMap[p.id];
        const koName = p.name.toLowerCase();
        const disp = displayName(p, lang).toLowerCase();
        const enName = (info?.englishName ?? '').toLowerCase();
        return (
          koName.includes(q) ||
          koName.replace(/\s+/g, '').includes(compactQ) ||
          disp.includes(q) ||
          enName.includes(q) ||
          (info?.keywords ?? []).some(k => k.toLowerCase().includes(q))
        );
      })
      .slice(0, 5);
  }, [input, products, infoMap, lang]);

  const ask = (text: string) => {
    const qText = text.trim();
    if (!qText || thinking) return;
    setMessages(prev => [...prev, { role: 'user', text: qText }]);
    setInput('');
    setThinking(true);
    setTimeout(() => {
      const reply = answerQuestion(qText, {
        items,
        config,
        lang,
        concernLabels: t.concerns,
        isMember,
        memberTier,
        isLoggedIn: Boolean(user),
      });
      // Fallback to direct name substring matches if rule engine found none
      let matchedIds = reply.productIds;
      let replyText = reply.text;
      if (matchedIds.length === 0) {
        const qLower = qText.toLowerCase();
        const compactQ = qLower.replace(/\s+/g, '');
        const direct = products
          .filter(p => {
            const info = infoMap[p.id];
            return (
              p.name.toLowerCase().includes(qLower) ||
              p.name.toLowerCase().replace(/\s+/g, '').includes(compactQ) ||
              displayName(p, lang).toLowerCase().includes(qLower) ||
              (info?.englishName ?? '').toLowerCase().includes(qLower)
            );
          })
          .slice(0, 4);
        if (direct.length > 0) {
          matchedIds = direct.map(d => d.id);
          replyText = `‘${qText}’ 검색 결과 (${direct.length}개 제품)`;
        }
      }
      setMessages(prev => [
        ...prev,
        { role: 'assistant', text: replyText, productIds: matchedIds },
      ]);
      setThinking(false);
    }, 220);
  };

  const byId = (id: string) => products.find(p => p.id === id);

  return (
    <>
      {/* Floating Product Search button positioned at bottom-right (우측하단) */}
      <button
        type="button"
        onClick={() => onOpenChange(!open)}
        aria-label={t.chat.title}
        className={`fixed ${
          raised ? 'bottom-20 lg:bottom-5' : 'bottom-4 sm:bottom-5'
        } right-4 sm:right-6 w-12 h-12 sm:w-auto sm:h-14 sm:pl-4 sm:pr-5 rounded-full bg-white border border-gray-200 text-gray-900 shadow-[0_8px_30px_rgba(0,0,0,0.12)] flex items-center justify-center gap-2 hover:shadow-[0_8px_30px_rgba(0,0,0,0.18)] transition-all z-40 whitespace-nowrap cursor-pointer`}
      >
        <span className="w-8 h-8 rounded-full bg-brand text-white flex items-center justify-center shrink-0">
          <Search className="w-4 h-4" />
        </span>
        <span className="text-sm font-semibold hidden sm:inline">{t.chat.title}</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 bg-black/30 z-40 sm:hidden"
          onClick={() => onOpenChange(false)}
        />
      )}

      {open && (
        <div className="fixed inset-0 sm:inset-auto sm:bottom-24 sm:right-6 sm:w-[420px] sm:h-[620px] bg-white sm:rounded-2xl border border-gray-200 shadow-2xl flex flex-col z-50 overflow-hidden animate-in fade-in slide-in-from-bottom-4">
          <div className="flex items-center justify-between px-5 h-14 border-b border-gray-200 shrink-0">
            <div className="flex items-center gap-2">
              <Search className="w-4 h-4 text-brand" />
              <span className="text-sm font-bold text-gray-900">{t.chat.title}</span>
            </div>
            <div className="flex items-center gap-1">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMessages([])}
                  className="inline-flex items-center gap-1 px-2.5 h-8 rounded-full text-xs text-gray-500 hover:bg-gray-100"
                >
                  <RotateCcw className="w-3 h-3" />
                  {t.chat.reset}
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="w-8 h-8 rounded-full hover:bg-gray-100 flex items-center justify-center text-gray-500"
                aria-label="close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-gray-50">
            <div className="max-w-[90%] rounded-2xl rounded-bl-sm px-4 py-3 text-sm leading-relaxed bg-white border border-gray-200 text-gray-700">
              {greeting}
            </div>

            {messages.length === 0 && !input.trim() && (
              <div>
                <div className="text-[11px] font-semibold text-gray-400 mb-2">
                  {t.chat.suggestions}
                </div>
                <div className="flex flex-wrap gap-2">
                  {suggestions.map(s => (
                    <button
                      type="button"
                      key={s}
                      onClick={() => ask(s)}
                      className="px-3 py-1.5 rounded-full bg-white border border-gray-200 text-xs text-gray-700 hover:border-brand hover:text-brand-dark transition-colors"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                    msg.role === 'user'
                      ? 'bg-brand text-white rounded-br-sm'
                      : 'bg-white border border-gray-200 text-gray-700 rounded-bl-sm'
                  }`}
                >
                  {msg.text}
                </div>
                {msg.productIds && msg.productIds.length > 0 && (
                  <div className="mt-2 w-full max-w-[94%] flex flex-col gap-2">
                    <div className="text-[11px] text-brand font-bold">{t.chat.recommended}</div>
                    {msg.productIds.map(id => {
                      const p = byId(id);
                      if (!p) return null;
                      const buyable = isPurchasable(p);
                      return (
                        <div
                          key={id}
                          className="flex items-center gap-3 p-2.5 bg-white border border-gray-200 rounded-xl hover:border-brand transition-colors"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              onOpenProduct(p);
                              onOpenChange(false);
                            }}
                            className="flex items-center gap-3 flex-1 min-w-0 text-left"
                          >
                            <div className="w-12 h-12 rounded-lg shrink-0 bg-gray-50 flex items-center justify-center overflow-hidden">
                              <ProductVisual product={p} products={products} size="thumb" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="text-sm text-gray-900 font-semibold truncate">
                                {displayName(p, lang)}
                              </div>
                              <div className="text-xs text-gray-500 mt-0.5 tabular-nums">
                                {(() => {
                                  if (p.status === 'soldout') return t.card.soldOut;
                                  if (p.price <= 0) return t.card.priceUnknown;
                                  const pi = getVisiblePrices(p, memberTier, config.pricingDisplay, Boolean(user));
                                  if (pi.showRetail && pi.showMember) {
                                    return isMember
                                      ? `${pi.priceLabel} ${formatKRW(pi.memberPrice)} (${formatKRW(pi.retailPrice)})`
                                      : `${formatKRW(pi.retailPrice)} · ${pi.priceLabel} ${formatKRW(pi.memberPrice)}`;
                                  }
                                  if (pi.showMember) return `${pi.priceLabel} ${formatKRW(pi.memberPrice)}`;
                                  return formatKRW(pi.retailPrice);
                                })()}
                                <span className="text-gray-300 mx-1.5">·</span>
                                {t.chat.view}
                              </div>
                            </div>
                          </button>
                          {buyable && (
                            <button
                              type="button"
                              onClick={() => {
                                cart.add(p.id, 1);
                                onAdded();
                              }}
                              className="shrink-0 h-8 px-3 rounded-full border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-900 hover:text-white hover:border-gray-900 whitespace-nowrap"
                            >
                              {t.card.addToCart}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}

            {thinking && (
              <div className="bg-white border border-gray-200 rounded-2xl rounded-bl-sm px-4 py-3 text-xs text-gray-500 w-fit">
                제품 정보를 확인하고 있습니다…
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Live instant product matches while typing */}
          {quickMatches.length > 0 && (
            <div className="border-t border-gray-200 bg-white px-3 py-2.5 max-h-52 overflow-y-auto space-y-1.5 shrink-0">
              <div className="text-[11px] font-bold text-gray-400 px-1">
                제품명 바로가기 ({quickMatches.length})
              </div>
              {quickMatches.map(p => {
                const buyable = isPurchasable(p);
                return (
                  <div
                    key={p.id}
                    className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-gray-50 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onOpenProduct(p);
                        onOpenChange(false);
                      }}
                      className="flex items-center gap-2.5 flex-1 min-w-0 text-left"
                    >
                      <div className="w-10 h-10 rounded-lg bg-gray-50 border border-gray-100 flex items-center justify-center overflow-hidden shrink-0">
                        <ProductVisual product={p} products={products} size="thumb" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-bold text-gray-900 truncate">
                          {displayName(p, lang)}
                        </div>
                        <div className="text-[11px] text-gray-500 tabular-nums">
                          {(() => {
                            if (p.status === 'soldout') return t.card.soldOut;
                            if (p.price <= 0) return t.card.priceUnknown;
                            const pi = getVisiblePrices(p, memberTier, config.pricingDisplay, Boolean(user));
                            if (pi.showRetail && pi.showMember) {
                              return isMember
                                ? `${pi.priceLabel} ${formatKRW(pi.memberPrice)}`
                                : `${formatKRW(pi.retailPrice)} · ${pi.priceLabel} ${formatKRW(pi.memberPrice)}`;
                            }
                            if (pi.showMember) return `${pi.priceLabel} ${formatKRW(pi.memberPrice)}`;
                            return formatKRW(pi.retailPrice);
                          })()}
                        </div>
                      </div>
                    </button>
                    {buyable && (
                      <button
                        type="button"
                        onClick={() => {
                          cart.add(p.id, 1);
                          onAdded();
                        }}
                        className="shrink-0 h-7 px-2.5 rounded-full border border-gray-200 text-[11px] font-semibold text-gray-700 hover:bg-gray-900 hover:text-white hover:border-gray-900 whitespace-nowrap"
                      >
                        {t.card.addToCart}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <form
            onSubmit={e => {
              e.preventDefault();
              ask(input);
            }}
            className="p-3 border-t border-gray-200 flex gap-2 shrink-0 bg-white"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder={`${t.app.searchPlaceholder} · ${t.chat.placeholder}`}
              className="flex-1 h-10 px-4 rounded-full bg-gray-100 focus:bg-white focus:ring-2 focus:ring-brand/30 outline-none text-sm text-gray-900 placeholder:text-gray-400 min-w-0 transition"
            />
            <button
              type="submit"
              disabled={!input.trim() || thinking}
              className="w-10 h-10 rounded-full bg-brand text-white flex items-center justify-center disabled:opacity-40 shrink-0 hover:bg-brand-dark transition-colors"
              aria-label="send"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
