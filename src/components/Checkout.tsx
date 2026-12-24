import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp, LogIn, UserPlus, X } from 'lucide-react';
import { useI18n, formatKRW } from '../i18n';
import { useCart, resolveLines, summarize } from '../cart';
import { useCatalog } from '../store/catalog';
import { getPublicMemberEmail, useAuth } from '../lib/auth';
import { displayName } from '../productNames';
import { ProductVisual } from './ProductVisual';
import { QuickAuthIconRows } from './AuthModal';
import {
  EASY_PAY_PROVIDERS,
  EasyPayProvider,
  PAY_METHODS,
  PayMethod,
  PaymentConfig,
  PaymentResult,
  getPaymentConfig,
  processPayment,
} from '../lib/payment';
import { resolveEffectiveMemberRule } from '../lib/pricing';

interface CheckoutProps {
  /** 리다이렉트 결제 복귀 등 외부에서 전달된 결과 */
  externalResult?: PaymentResult | null;
  onCloseResult?: () => void;
}

const inputCls = 'w-full h-11 px-4 rounded-lg border border-gray-300 text-sm text-gray-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 placeholder:text-gray-400';

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-semibold text-gray-600 mb-1.5">{label}{required && <span className="text-red-500 ml-0.5">*</span>}</span>
      {children}
    </label>
  );
}

function ResultView({ result, onClose, onRetry }: { result: PaymentResult; onClose: () => void; onRetry?: () => void }) {
  const { t } = useI18n();
  return (
    <div className="p-8 sm:p-10 text-center">
      <div className={`w-16 h-16 mx-auto rounded-full flex items-center justify-center ${result.ok ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-500'}`}>
        {result.ok ? <Check className="w-8 h-8" /> : <X className="w-8 h-8" />}
      </div>
      <h2 className="text-xl font-bold text-gray-900 mt-5">{result.ok ? t.checkout.successTitle : t.checkout.failTitle}</h2>
      {result.ok ? (
        <dl className="mt-6 bg-gray-50 rounded-xl p-5 text-sm space-y-2 text-left">
          <div className="flex justify-between gap-2"><dt className="text-gray-500 shrink-0">{t.checkout.orderNo}</dt><dd className="font-mono text-gray-900 break-all text-right">{result.orderId}</dd></div>
          {result.amount > 0 && (
            <div className="flex justify-between"><dt className="text-gray-500">{t.checkout.paidAmount}</dt><dd className="font-bold text-gray-900">{formatKRW(result.amount)}</dd></div>
          )}
          <div className="text-xs text-emerald-700 pt-2 leading-relaxed">
            {result.isGuest
              ? '비회원 주문이 정상 접수되었습니다. 위 주문번호와 주문 시 입력한 휴대폰 번호로 상단 "내정보 / 주문조회"에서 언제든 조회하실 수 있습니다.'
              : '주문 내역이 계정에 안전하게 저장되었습니다. 상단 "내정보 / 주문조회"에서 언제든 확인하실 수 있습니다.'}
          </div>
          {result.mode === 'mock' && <div className="text-xs text-amber-700 pt-1">[{t.checkout.testMode}] {t.checkout.testModeDesc}</div>}
        </dl>
      ) : (
        <p className="mt-3 text-sm text-gray-500">{'message' in result ? result.message : ''}</p>
      )}
      <div className="flex gap-3 justify-center mt-8">
        {!result.ok && onRetry && <button onClick={onRetry} className="px-6 h-12 rounded-xl border border-gray-300 font-semibold text-gray-700">{t.checkout.retry}</button>}
        <button onClick={onClose} className="px-8 h-12 rounded-xl bg-gray-900 text-white font-semibold">{t.checkout.close}</button>
      </div>
    </div>
  );
}

type PayOption = PayMethod | 'TOSS' | 'PAYCO';

export function Checkout({ externalResult, onCloseResult }: CheckoutProps) {
  const { t, lang } = useI18n();
  const cart = useCart();
  const { products, config: shopConfig } = useCatalog();
  const {
    user,
    profile,
    isMember,
    memberTier,
    openAuthModal,
    signInWithKoreanApp,
    signInWithGoogle,
    signInWithApple,
    updateProfile,
    busy: authBusy,
    error: authError,
  } = useAuth();

  const [config, setConfig] = useState<PaymentConfig | null>(null);
  const [form, setForm] = useState({ name: '', phone: '', email: '', zip: '', address1: '', address2: '', memo: '' });
  const [saveShipping, setSaveShipping] = useState(true);
  const [showQuickAuth, setShowQuickAuth] = useState(false);
  const [payOption, setPayOption] = useState<PayOption>('CARD');
  const [easyPayProvider, setEasyPayProvider] = useState<EasyPayProvider>('KAKAOPAY');
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PaymentResult | null>(null);

  const open = !!cart.checkoutLines;
  const pricingRule = resolveEffectiveMemberRule(user ? memberTier : 'guest', shopConfig.pricingDisplay);
  const resolved = useMemo(
    () => resolveLines(cart.checkoutLines ?? [], products, user ? memberTier : 'guest', shopConfig.pricingDisplay),
    [cart.checkoutLines, products, user, memberTier, shopConfig.pricingDisplay],
  );
  const sum = summarize(resolved, shopConfig.shipping, form.zip);

  const fallbackStoreId = shopConfig.portonePublic?.storeId || '';
  const fallbackChannelKey = shopConfig.portonePublic?.channelKey || '';
  const fallbackTossKey = shopConfig.portonePublic?.tossChannelKey || '';
  const fallbackPaycoKey = shopConfig.portonePublic?.paycoChannelKey || '';

  useEffect(() => {
    if (open) {
      const pub =
        fallbackStoreId && fallbackChannelKey
          ? {
              storeId: fallbackStoreId,
              channelKey: fallbackChannelKey,
              ...(fallbackTossKey ? { tossChannelKey: fallbackTossKey } : {}),
              ...(fallbackPaycoKey ? { paycoChannelKey: fallbackPaycoKey } : {}),
            }
          : undefined;
      getPaymentConfig(pub).then(setConfig);
      setResult(null);
      setError('');
    }
  }, [open, fallbackStoreId, fallbackChannelKey, fallbackTossKey, fallbackPaycoKey]);

  // Auto-fill form from Firebase user profile when opening Checkout or signing in
  useEffect(() => {
    if (!open || !user) return;
    const publicEmail = getPublicMemberEmail(user, profile);
    setForm((prev) => ({
      name: prev.name || profile?.displayName || user.displayName || '',
      email: prev.email || publicEmail,
      phone: prev.phone || profile?.phone || '',
      zip: prev.zip || profile?.shippingAddress?.zip || '',
      address1: prev.address1 || profile?.shippingAddress?.address1 || '',
      address2: prev.address2 || profile?.shippingAddress?.address2 || '',
      memo: prev.memo || profile?.shippingAddress?.memo || '',
    }));
  }, [open, user, profile]);

  if (externalResult) {
    return (
      <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
        <div className="absolute inset-0 bg-black/40" />
        <div className="relative bg-white rounded-2xl w-full max-w-md shadow-2xl">
          <ResultView result={externalResult} onClose={() => onCloseResult?.()} />
        </div>
      </div>
    );
  }
  if (!open) return null;

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm(f => ({ ...f, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.phone.trim() || !form.email.trim() || !form.zip.trim() || !form.address1.trim() || !agree) {
      setError(t.checkout.required);
      return;
    }
    setError('');
    setBusy(true);

    if (user && saveShipping) {
      await updateProfile({
        displayName: form.name,
        phone: form.phone,
        shippingAddress: {
          zip: form.zip,
          address1: form.address1,
          address2: form.address2,
          memo: form.memo,
        },
      }).catch(() => undefined);
    }

    const mappedPayMethod: PayMethod =
      payOption === 'TOSS' || payOption === 'PAYCO' ? 'EASY_PAY' : payOption;
    const channelKeyOverride =
      payOption === 'TOSS'
        ? config?.tossChannelKey
        : payOption === 'PAYCO'
          ? config?.paycoChannelKey
          : undefined;

    const res = await processPayment({
      userId: user?.uid ?? null,
      resolved,
      subtotal: sum.subtotal,
      shippingFee: sum.shipping,
      totalAmount: sum.total,
      customer: { name: form.name, phone: form.phone, email: form.email },
      shipping: { zip: form.zip, address1: form.address1, address2: form.address2, memo: form.memo },
      payMethod: mappedPayMethod,
      easyPayProvider: mappedPayMethod === 'EASY_PAY' && !channelKeyOverride ? easyPayProvider : undefined,
      channelKeyOverride,
      fallbackPublic: shopConfig.portonePublic,
      checkoutSource: cart.checkoutSource,
      lang,
    });
    setBusy(false);
    setResult(res);
    if (res.ok && cart.checkoutSource === 'cart') cart.clear();
  };

  const close = () => { if (!busy) cart.endCheckout(); };

  return (
    <div className="fixed inset-0 z-[60] flex items-stretch sm:items-center justify-center sm:p-6">
      <div className="absolute inset-0 bg-black/40" onClick={close} />
      <div className="relative bg-white w-full sm:max-w-4xl sm:rounded-2xl shadow-2xl flex flex-col max-h-full overflow-hidden">
        <div className="flex items-center justify-between px-6 h-16 border-b border-gray-200 shrink-0">
          <div className="flex items-center gap-2.5">
            <h2 className="text-lg font-bold text-gray-900">{t.checkout.title}</h2>
            {!user && (
              <span className="px-2 py-0.5 rounded-md bg-gray-100 text-gray-600 text-[11px] font-semibold">
                비회원 주문 가능
              </span>
            )}
          </div>
          <button onClick={close} className="w-9 h-9 rounded-full hover:bg-gray-100 flex items-center justify-center text-gray-500" aria-label="close">
            <X className="w-5 h-5" />
          </button>
        </div>

        {result ? (
          <ResultView result={result} onClose={() => cart.endCheckout()} onRetry={() => setResult(null)} />
        ) : (
          <form onSubmit={submit} className="flex-1 overflow-y-auto grid md:grid-cols-[1fr_340px]">
            <div className="p-6 space-y-7">
              {!user ? (
                <div className="bg-brand-soft/50 border border-brand/20 rounded-2xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-gray-900">비회원 바로 주문 · 또는 회원 로그인</div>
                      <p className="text-xs text-gray-600 mt-0.5">
                        로그인 없이 아래 주문자·배송지 입력 후 바로 결제할 수 있습니다. 회원가입 즉시 회원(베이직) 혜택이 적용됩니다.
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openAuthModal('login')}
                        disabled={authBusy}
                        className="h-8 px-3 rounded-lg bg-brand text-white text-xs font-bold hover:bg-brand-dark inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                      >
                        <LogIn className="w-3.5 h-3.5" />
                        로그인
                      </button>
                      <button
                        type="button"
                        onClick={() => openAuthModal('signup')}
                        disabled={authBusy}
                        className="h-8 px-3 rounded-lg border border-brand/40 bg-white text-brand-dark text-xs font-bold hover:bg-brand-soft inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        회원가입
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowQuickAuth((v) => !v)}
                        className="h-8 px-2.5 rounded-lg border border-gray-200 bg-white text-gray-600 text-xs font-semibold hover:bg-gray-50 inline-flex items-center gap-1 cursor-pointer"
                      >
                        간편로그인
                        {showQuickAuth ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                  {authError && <p className="text-xs text-red-600">{authError}</p>}
                  {showQuickAuth && (
                    <div className="pt-2 border-t border-brand/15 bg-white/85 rounded-xl p-3">
                      <QuickAuthIconRows
                        busy={authBusy}
                        compact
                        onSelectKorean={(p) => signInWithKoreanApp(p)}
                        onSelectGoogle={() => signInWithGoogle()}
                        onSelectApple={() => signInWithApple()}
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl px-4 py-3 flex items-center justify-between gap-2 text-xs text-emerald-900">
                  <span className="truncate">
                    <b>{profile?.displayName || user.displayName || profile?.memberId || '회원'}</b>
                    {profile?.memberId ? ` (@${profile.memberId})` : ''}
                    {getPublicMemberEmail(user, profile) ? ` · ${getPublicMemberEmail(user, profile)}` : ''}
                  </span>
                  <span className={`font-bold shrink-0 ${isMember ? 'text-brand-dark' : 'text-gray-700'}`}>
                    {pricingRule.appliedLabel}
                  </span>
                </div>
              )}

              {config?.mode === 'mock' && (
                <div className="text-xs bg-amber-50 border border-amber-200 text-amber-800 rounded-lg px-4 py-3">
                  <b>{t.checkout.testMode}</b> · {t.checkout.testModeDesc}
                </div>
              )}

              <section className="space-y-4">
                <h3 className="text-sm font-bold text-gray-900">{t.checkout.orderer}</h3>
                <div className="grid sm:grid-cols-2 gap-4">
                  <Field label={t.checkout.name} required><input className={inputCls} value={form.name} onChange={set('name')} autoComplete="name" placeholder="홍길동" /></Field>
                  <Field label={t.checkout.phone} required><input className={inputCls} value={form.phone} onChange={set('phone')} inputMode="tel" autoComplete="tel" placeholder="010-0000-0000" /></Field>
                </div>
                <Field label={t.checkout.email} required><input className={inputCls} type="email" value={form.email} onChange={set('email')} autoComplete="email" placeholder="example@email.com" /></Field>
              </section>

              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-gray-900">{t.checkout.shippingInfo}</h3>
                  {user && (
                    <label className="flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer">
                      <input type="checkbox" checked={saveShipping} onChange={e => setSaveShipping(e.target.checked)} className="accent-brand" />
                      기본 배송지로 저장
                    </label>
                  )}
                </div>
                <div className="grid grid-cols-[140px_1fr] gap-4">
                  <Field label={t.checkout.zip} required><input className={inputCls} value={form.zip} onChange={set('zip')} inputMode="numeric" autoComplete="postal-code" placeholder="08242" /></Field>
                  <Field label={t.checkout.address1} required><input className={inputCls} value={form.address1} onChange={set('address1')} autoComplete="address-line1" placeholder="도로명 또는 지번 주소" /></Field>
                </div>
                <Field label={t.checkout.address2}><input className={inputCls} value={form.address2} onChange={set('address2')} autoComplete="address-line2" placeholder="동·호수 등 상세 주소" /></Field>
                <Field label={t.checkout.memo}><input className={inputCls} value={form.memo} onChange={set('memo')} placeholder="문 앞에 놓아주세요" /></Field>
              </section>

              <section className="space-y-3">
                <h3 className="text-sm font-bold text-gray-900">{t.checkout.payMethod}</h3>
                <div className="grid grid-cols-2 gap-2">
                  {PAY_METHODS.map(m => (
                    <button
                      type="button"
                      key={m}
                      onClick={() => setPayOption(m)}
                      className={`h-12 rounded-lg border text-sm font-semibold transition-colors cursor-pointer ${payOption === m ? 'border-brand bg-brand-soft text-brand-dark' : 'border-gray-300 text-gray-600 hover:bg-gray-50'}`}
                    >
                      {t.checkout.methods[m]}
                    </button>
                  ))}
                  {config?.tossChannelKey && (
                    <button
                      type="button"
                      onClick={() => setPayOption('TOSS')}
                      className={`h-12 rounded-lg border text-sm font-semibold transition-colors cursor-pointer ${payOption === 'TOSS' ? 'border-brand bg-brand-soft text-brand-dark' : 'border-gray-300 text-gray-600 hover:bg-gray-50'}`}
                    >
                      토스페이먼츠
                    </button>
                  )}
                </div>

                {payOption === 'EASY_PAY' && (
                  <div className="rounded-xl bg-gray-50 border border-gray-200 p-3 space-y-2">
                    <div className="text-xs font-semibold text-gray-600">간편결제 수단 선택 (KG이니시스)</div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {EASY_PAY_PROVIDERS.map((p) => (
                        <button
                          key={p.value}
                          type="button"
                          onClick={() => setEasyPayProvider(p.value)}
                          className={`h-9 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                            easyPayProvider === p.value
                              ? 'border-brand bg-brand text-white'
                              : 'border-gray-200 bg-white text-gray-700 hover:border-brand/50'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            </div>

            <aside className="bg-gray-50 border-t md:border-t-0 md:border-l border-gray-200 p-6 flex flex-col">
              <h3 className="text-sm font-bold text-gray-900 mb-4">{t.checkout.summary}</h3>
              <ul className="space-y-3 mb-5 max-h-64 overflow-y-auto">
                {resolved.map(l => (
                  <li key={l.id} className="flex gap-3 items-center">
                    <div className="w-12 h-12 rounded-lg bg-white border border-gray-200 flex items-center justify-center overflow-hidden shrink-0">
                      <ProductVisual product={l.product} products={products} size="thumb" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-gray-900 line-clamp-2">{displayName(l.product, lang)}</p>
                      <p className="text-[11px] text-gray-400 tabular-nums">
                        {Boolean(user) && isMember && l.unitPrice < l.product.price && (
                          <span className="line-through mr-1">{formatKRW(l.product.price)}</span>
                        )}
                        <span className={Boolean(user) && isMember && l.unitPrice < l.product.price ? 'text-brand-dark font-semibold' : ''}>
                          {formatKRW(l.unitPrice)}
                        </span>{' '}
                        × {l.qty}
                      </p>
                    </div>
                    <span className="text-xs font-bold text-gray-900 tabular-nums">{formatKRW(l.lineTotal)}</span>
                  </li>
                ))}
              </ul>
              <div className="space-y-2 text-sm border-t border-gray-200 pt-4">
                <div className="flex justify-between text-xs text-gray-500">
                  <span>적용 가격 자격</span>
                  <span className={Boolean(user) && isMember ? 'font-bold text-brand-dark' : 'font-medium text-gray-700'}>
                    {user ? pricingRule.appliedLabel : '비회원 (일반가)'}
                  </span>
                </div>
                <div className="flex justify-between text-gray-600"><span>{t.cart.subtotal}</span><span>{formatKRW(sum.subtotal)}</span></div>
                <div className="flex justify-between text-gray-600"><span>{t.cart.shipping}</span><span>{sum.shipping === 0 ? t.cart.free : formatKRW(sum.shipping)}</span></div>
                <div className="flex justify-between font-bold text-gray-900 pt-2"><span>{t.cart.total}</span><span className="text-xl text-brand-dark">{formatKRW(sum.total)}</span></div>
              </div>

              <label className="flex gap-2 items-start mt-5 text-xs text-gray-600 cursor-pointer">
                <input type="checkbox" checked={agree} onChange={e => setAgree(e.target.checked)} className="mt-0.5 accent-brand" />
                {t.checkout.agree}
              </label>
              {error && <p className="text-xs text-red-500 mt-3">{error}</p>}

              <button
                type="submit"
                disabled={busy || resolved.length === 0}
                className="mt-5 w-full h-14 rounded-xl bg-brand text-white font-bold hover:bg-brand-dark disabled:opacity-50 transition-colors cursor-pointer"
              >
                {busy ? t.checkout.processing : t.checkout.pay(formatKRW(sum.total))}
              </button>
              <p className="text-[10px] text-gray-400 mt-3 text-center">Powered by KG Inicis · PortOne V2</p>
            </aside>
          </form>
        )}
      </div>
    </div>
  );
}
