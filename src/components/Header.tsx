import { useEffect, useRef, useState, ComponentType, HTMLAttributes } from 'react';
import { ChevronDown, Package, ShieldCheck, ShoppingBag, User } from 'lucide-react';
import KR from 'country-flag-icons/react/3x2/KR';
import US from 'country-flag-icons/react/3x2/US';
import CN from 'country-flag-icons/react/3x2/CN';
import JP from 'country-flag-icons/react/3x2/JP';
import ES from 'country-flag-icons/react/3x2/ES';
import { useI18n, LANGS, Lang } from '../i18n';
import { useCart } from '../cart';
import { useAuth } from '../lib/auth';
import { navigateApp } from '../lib/navigation';

type FlagComponent = ComponentType<HTMLAttributes<HTMLElement> & { title?: string }>;

const FLAG_ICON_BY_LANG: Record<Lang, FlagComponent> = {
  ko: KR as unknown as FlagComponent,
  en: US as unknown as FlagComponent,
  zh: CN as unknown as FlagComponent,
  ja: JP as unknown as FlagComponent,
  es: ES as unknown as FlagComponent,
};

interface HeaderProps {
  selectedCategory: string | null;
  onNavigate: (category: string | null) => void;
  onOpenOrders: () => void;
  onOpenGateway: () => void;
}

function LanguageSelect() {
  const { lang, setLang } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = LANGS.find(l => l.code === lang)!;
  const CurrentFlag = FLAG_ICON_BY_LANG[current.code];

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={current.label}
        className="flex items-center justify-center sm:justify-start gap-0 sm:gap-2 h-9 w-9 sm:h-10 sm:w-auto px-0 sm:px-3 rounded-full border border-gray-200 text-sm font-medium text-gray-700 hover:border-gray-300 hover:bg-gray-50 transition-colors whitespace-nowrap cursor-pointer"
      >
        <span className="inline-flex w-[20px] h-[14px] sm:w-[22px] sm:h-[15px] rounded-[2px] overflow-hidden ring-1 ring-black/15 shrink-0">
          <CurrentFlag className="w-full h-full block" />
        </span>
        <span className="hidden md:inline">{current.label}</span>
        <ChevronDown className={`hidden md:block w-3.5 h-3.5 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ul role="listbox" className="absolute right-0 mt-2 w-40 bg-white border border-gray-200 rounded-xl shadow-lg py-1 z-50">
          {LANGS.map(l => {
            const ItemFlag = FLAG_ICON_BY_LANG[l.code];
            return (
              <li key={l.code}>
                <button
                  type="button"
                  role="option"
                  aria-selected={l.code === lang}
                  onClick={() => {
                    setLang(l.code);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 text-sm hover:bg-gray-50 cursor-pointer ${
                    l.code === lang ? 'text-brand font-semibold' : 'text-gray-700'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <span className="inline-flex w-[20px] h-[14px] rounded-[2px] overflow-hidden ring-1 ring-black/15 shrink-0">
                      <ItemFlag className="w-full h-full block" />
                    </span>
                    <span>{l.label}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function TopActionButtons({
  onOpenOrders,
  onOpenGateway,
}: {
  onOpenOrders: () => void;
  onOpenGateway: () => void;
}) {
  const { t, lang } = useI18n();
  const cart = useCart();
  const { user, profile, authReady } = useAuth();
  const isKo = lang === 'ko';

  const mergedGatewayButton = (
    <button
      type="button"
      onClick={onOpenGateway}
      className="inline-flex items-center gap-1.5 h-9 sm:h-10 px-3.5 sm:px-4 rounded-full bg-gray-900 hover:bg-black text-[11px] sm:text-xs font-bold text-white transition-colors whitespace-nowrap cursor-pointer shrink-0"
    >
      <Package className="w-3.5 h-3.5 text-sky-300 shrink-0" />
      <span>{isKo ? '주문/배송/로그인' : 'Orders · Sign in'}</span>
    </button>
  );

  if (!authReady || !user) {
    return (
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {cart.count > 0 && (
          <button
            type="button"
            onClick={cart.open}
            title={t.header.cart}
            aria-label={`${t.header.cart} (${cart.count})`}
            className="relative h-9 w-9 sm:h-10 sm:w-10 flex items-center justify-center rounded-full border border-gray-200 bg-white text-gray-800 hover:bg-gray-50 transition-colors shrink-0 cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4 shrink-0" />
            <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-brand text-white text-[10px] font-bold flex items-center justify-center tabular-nums ring-2 ring-white">
              {cart.count}
            </span>
          </button>
        )}

        {mergedGatewayButton}
      </div>
    );
  }

  const name =
    profile?.displayName || user.displayName || (isKo ? '회원' : 'Account');

  return (
    <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
      <button
        type="button"
        onClick={onOpenOrders}
        className="inline-flex items-center gap-1.5 h-9 sm:h-10 px-3 sm:px-3.5 rounded-full border border-gray-300 bg-white hover:bg-gray-50 hover:border-brand/60 text-[11px] sm:text-xs font-bold text-gray-800 transition-colors whitespace-nowrap cursor-pointer shrink-0"
      >
        <Package className="w-3.5 h-3.5 text-brand shrink-0" />
        <span>{isKo ? '주문내역/배송과정' : 'Orders & Tracking'}</span>
      </button>

      <button
        type="button"
        onClick={cart.open}
        title={`${name} · ${isKo ? '내 정보 · 장바구니 · 주문조회' : t.header.cart}`}
        aria-label={`${name} · ${t.header.cart} (${cart.count})`}
        className="relative h-9 w-9 sm:h-10 sm:w-10 flex items-center justify-center rounded-full bg-gray-900 text-white hover:bg-black transition-colors shrink-0 cursor-pointer"
      >
        <User className="w-[17px] h-[17px] sm:w-[18px] sm:h-[18px] shrink-0" />

        {cart.count === 0 ? (
          <span
            aria-hidden="true"
            className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white"
          />
        ) : (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-brand text-white text-[10px] font-bold flex items-center justify-center tabular-nums ring-2 ring-white">
            {cart.count}
          </span>
        )}
      </button>
    </div>
  );
}

export function Header({
  selectedCategory,
  onNavigate,
  onOpenOrders,
  onOpenGateway,
}: HeaderProps) {
  const { t } = useI18n();
  const { isAdmin } = useAuth();

  const nav: { label: string; value: string | null }[] = [
    { label: t.header.allProducts, value: null },
    { label: t.header.packages, value: 'Package' },
    { label: t.header.lamara, value: "L'amara" },
  ];

  return (
    <header className="shrink-0 bg-white/95 backdrop-blur border-b border-gray-200 z-30">
      <div className="flex items-center justify-between gap-2 sm:gap-3 px-3 sm:px-8 h-16 sm:h-[72px]">
        <div className="flex items-center gap-6 min-w-0">
          <button
            type="button"
            onClick={() => onNavigate(null)}
            className="text-base sm:text-xl font-extrabold tracking-[0.14em] sm:tracking-[0.18em] text-gray-900 whitespace-nowrap cursor-pointer"
          >
            SYNERGY <span className="text-brand font-light">HM</span>
          </button>
          <nav className="hidden lg:flex gap-5 text-sm font-semibold text-gray-500">
            {nav.map(n => (
              <button
                type="button"
                key={n.label}
                onClick={() => onNavigate(n.value)}
                className={`py-1 border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
                  selectedCategory === n.value
                    ? 'text-gray-900 border-brand'
                    : 'border-transparent hover:text-gray-900'
                }`}
              >
                {n.label}
              </button>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <LanguageSelect />

          {isAdmin && (
            <a
              href="/admin"
              onClick={(e) => {
                e.preventDefault();
                navigateApp('/admin');
              }}
              className="hidden md:flex items-center gap-1.5 h-10 px-3.5 rounded-full border border-brand/30 bg-brand-soft/60 text-sm font-semibold text-brand-dark hover:bg-brand-soft transition-colors whitespace-nowrap"
            >
              <ShieldCheck className="w-4 h-4 text-brand" />
              관리자
            </a>
          )}

          {/* Merged 주문/배송/로그인 gateway button (or signed-in orders + account/cart) */}
          <TopActionButtons onOpenOrders={onOpenOrders} onOpenGateway={onOpenGateway} />
        </div>
      </div>
    </header>
  );
}
