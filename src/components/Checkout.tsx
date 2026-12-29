import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  LogIn,
  MapPin,
  Package,
  RefreshCw,
  Search,
  ShieldCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { useI18n, formatKRW } from '../i18n';
import { useCart, resolveLines, summarize } from '../cart';
import { useCatalog } from '../store/catalog';
import { getPublicMemberEmail, useAuth } from '../lib/auth';
import { displayName } from '../productNames';
import { ProductVisual } from './ProductVisual';
import { QuickAuthIconRows } from './AuthModal';
import { OfficialAddressModal, type SelectedOfficialAddress } from './OfficialAddressModal';
import {
  formatKoreanPhone,
  isValidKoreanCustomerName,
  isValidKoreanPhone,
  saveRecentGuestOrder,
  verifyOfficialKoreanAddress,
  type OfficialAddressProof,
} from '../lib/koreanAddress';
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
  onOpenOrderLookup?: () => void;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const inputCls =
  'w-full h-11 px-4 rounded-lg border border-gray-300 text-sm text-gray-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 placeholder:text-gray-400 bg-white';

const readonlyInputCls =
  'w-full h-11 px-4 rounded-lg border border-gray-300 text-sm text-gray-900 bg-gray-50 cursor-pointer outline-none hover:border-brand/60 focus:border-brand focus:ring-2 focus:ring-brand/20 placeholder:text-gray-400';

function Field({
  label,
  required,
  hint,
  error,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span className="text-xs font-semibold text-gray-700">
          {label}
          {required ? (
            <span className="text-red-500 ml-0.5">*</span>
          ) : (
            <span className="text-[11px] font-normal text-gray-400 ml-1">(선택)</span>
          )}
        </span>
        {hint && <span className="text-[11px] text-gray-400">{hint}</span>}
      </div>
      {children}
      {error && <p className="text-[11px] text-red-600 font-medium mt-1">{error}</p>}
    </label>
  );
}

function ResultView({
  result,
  onClose,
  onRetry,
  onOpenOrders,
}: {
  result: PaymentResult;
  onClose: () => void;
  onRetry?: () => void;
  onOpenOrders?: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className="p-8 sm:p-10 text-center">
      <div
        className={`w-16 h-16 mx-auto rounded-full flex items-center justify-center ${
          result.ok ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-500'
        }`}
      >
        {result.ok ? <Check className="w-8 h-8" /> : <X className="w-8 h-8" />}
      </div>
      <h2 className="text-xl font-bold text-gray-900 mt-5">
        {result.ok ? t.checkout.successTitle : t.checkout.failTitle}
      </h2>
      {result.ok ? (
        <dl className="mt-6 bg-gray-50 rounded-xl p-5 text-sm space-y-2 text-left">
          <div className="flex justify-between gap-2">
            <dt className="text-gray-500 shrink-0">{t.checkout.orderNo}</dt>
            <dd className="font-mono text-gray-900 break-all text-right">{result.orderId}</dd>
          </div>
          {result.amount > 0 && (
            <div className="flex justify-between">
              <dt className="text-gray-500">{t.checkout.paidAmount}</dt>
              <dd className="font-bold text-gray-900">{formatKRW(result.amount)}</dd>
            </div>
          )}
          <div className="text-xs text-emerald-700 pt-2 leading-relaxed">
            {result.isGuest
              ? '비회원 주문이 정상 접수되었습니다. 주문 시 입력한 이름·휴대폰 번호 또는 위 주문번호로 상단 "주문내역/배송과정"에서 실시간 배송과정을 확인하실 수 있습니다.'
              : '주문 내역이 계정에 안전하게 저장되었습니다. 상단 "주문내역/배송과정"에서 배송 진행 상태를 언제든 확인하실 수 있습니다.'}
          </div>
          {result.mode === 'mock' && (
            <div className="text-xs text-amber-700 pt-1">
              [{t.checkout.testMode}] {t.checkout.testModeDesc}
            </div>
          )}
        </dl>
      ) : (
        <p className="mt-3 text-sm text-gray-500">{'message' in result ? result.message : ''}</p>
      )}
      <div className="flex flex-wrap gap-2.5 justify-center mt-8">
        {!result.ok && onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="px-6 h-12 rounded-xl border border-gray-300 font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
          >
            {t.checkout.retry}
          </button>
        )}
        {result.ok && onOpenOrders && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenOrders();
            }}
            className="px-5 h-12 rounded-xl border border-brand bg-brand-soft text-brand-dark font-bold hover:bg-brand/15 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Package className="w-4 h-4" />
            주문내역/배송과정 확인
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          className="px-8 h-12 rounded-xl bg-gray-900 text-white font-semibold hover:bg-black cursor-pointer"
        >
          {t.checkout.close}
        </button>
      </div>
    </div>
  );
}

type PayOption = PayMethod | 'TOSS' | 'PAYCO';
type AddressVerifyStatus = 'idle' | 'verifying' | 'verified' | 'failed';

export function Checkout({ externalResult, onCloseResult, onOpenOrderLookup }: CheckoutProps) {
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
  const [form, setForm] = useState({
    name: '',
    phone: '',
    email: '',
    zip: '',
    address1: '',
    address2: '',
    memo: '',
  });
  const [noDetailAddress, setNoDetailAddress] = useState(false);
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [addressStatus, setAddressStatus] = useState<AddressVerifyStatus>('idle');
  const [addressReason, setAddressReason] = useState('');
  const [addressRegion, setAddressRegion] = useState('');
  const [addressProof, setAddressProof] = useState<OfficialAddressProof | null>(null);
  const [addressVerifiedToken, setAddressVerifiedToken] = useState<string | undefined>(undefined);

  const [saveShipping, setSaveShipping] = useState(true);
  const [showQuickAuth, setShowQuickAuth] = useState(false);
  const [payOption, setPayOption] = useState<PayOption>('CARD');
  const [easyPayProvider, setEasyPayProvider] = useState<EasyPayProvider>('KAKAOPAY');
  const [agree, setAgree] = useState(false);
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PaymentResult | null>(null);

  const open = !!cart.checkoutLines;
  const pricingRule = resolveEffectiveMemberRule(
    user ? memberTier : 'guest',
    shopConfig.pricingDisplay,
  );
  const resolved = useMemo(
    () =>
      resolveLines(
        cart.checkoutLines ?? [],
        products,
        user ? memberTier : 'guest',
        shopConfig.pricingDisplay,
      ),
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
      setTouched(false);
    }
  }, [open, fallbackStoreId, fallbackChannelKey, fallbackTossKey, fallbackPaycoKey]);

  const runAddressVerification = async (
    zipVal: string,
    addr1Val: string,
    proof?: OfficialAddressProof | null,
  ) => {
    setAddressStatus('verifying');
    setAddressReason('');
    const verified = await verifyOfficialKoreanAddress({
      zip: zipVal,
      address1: addr1Val,
      proof: proof ?? null,
    });
    if (verified.verified) {
      setAddressStatus('verified');
      setAddressRegion(verified.regionName || '');
      setAddressProof(proof ?? null);
      setAddressVerifiedToken(verified.verifiedToken);
      setAddressReason('');
      setForm((prev) => ({
        ...prev,
        zip: verified.normalizedZip,
        address1: verified.normalizedAddress1,
      }));
      return true;
    }
    setAddressStatus('failed');
    setAddressRegion('');
    setAddressProof(null);
    setAddressVerifiedToken(undefined);
    setAddressReason(
      verified.reason ||
        '정식 대한민국 주소로 확인되지 않았습니다. "정식 주소 검색" 버튼으로 정확한 주소를 선택해 주세요.',
    );
    return false;
  };

  // 회원 로그인 상태에서 결제창 진입 시 저장된 프로필/기본배송지 자동 채우기 + 정식 주소 자동 검증
  const profileZip = profile?.shippingAddress?.zip || '';
  const profileAddr1 = profile?.shippingAddress?.address1 || '';
  useEffect(() => {
    if (!open || !user) return;
    const publicEmail = getPublicMemberEmail(user, profile);
    setForm((prev) => ({
      name: prev.name || profile?.displayName || user.displayName || '',
      email: prev.email || publicEmail,
      phone: prev.phone || formatKoreanPhone(profile?.phone || ''),
      zip: prev.zip || profileZip,
      address1: prev.address1 || profileAddr1,
      address2: prev.address2 || profile?.shippingAddress?.address2 || '',
      memo: prev.memo || profile?.shippingAddress?.memo || '',
    }));
  }, [open, user, profile, profileZip, profileAddr1]);

  useEffect(() => {
    if (!open || !user || !profileZip || !profileAddr1) return;
    if (addressStatus !== 'idle') return;
    void runAddressVerification(profileZip, profileAddr1, null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, user, profileZip, profileAddr1]);

  if (externalResult) {
    return (
      <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
        <div className="absolute inset-0 bg-black/40" />
        <div className="relative bg-white rounded-2xl w-full max-w-md shadow-2xl">
          <ResultView
            result={externalResult}
            onClose={() => onCloseResult?.()}
            onOpenOrders={onOpenOrderLookup}
          />
        </div>
      </div>
    );
  }
  if (!open) return null;

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm((f) => ({ ...f, phone: formatKoreanPhone(e.target.value) }));
  };

  const handleOfficialAddressSelect = async (selected: SelectedOfficialAddress) => {
    setError('');
    setForm((f) => ({
      ...f,
      zip: selected.zip,
      address1: selected.address1,
    }));
    await runAddressVerification(selected.zip, selected.address1, selected.proof);
  };

  const nameValid = isValidKoreanCustomerName(form.name);
  const phoneValid = isValidKoreanPhone(form.phone);
  const emailTrimmed = form.email.trim();
  const emailValid = !emailTrimmed || EMAIL_RE.test(emailTrimmed);
  const addressVerified = addressStatus === 'verified' && Boolean(form.zip && form.address1);
  const detailValid = noDetailAddress || form.address2.trim().length >= 1;

  const canProceedCheckout =
    nameValid && phoneValid && emailValid && addressVerified && detailValid && agree && !busy && resolved.length > 0;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);

    if (!nameValid) {
      setError('주문자 이름을 정확히 입력해 주세요. (한글 또는 영문 2자 이상)');
      return;
    }
    if (!phoneValid) {
      setError('올바른 대한민국 휴대폰 또는 전화번호를 입력해 주세요. (예: 010-1234-5678)');
      return;
    }
    if (!emailValid) {
      setError('이메일 형식이 올바르지 않습니다.');
      return;
    }
    if (addressStatus === 'verifying') {
      setError('정식 주소 검증이 진행 중입니다. 잠시만 기다려 주세요.');
      return;
    }
    if (!addressVerified) {
      setError('대한민국 정식 주소 검색 및 인증이 완료되어야 결제를 진행할 수 있습니다.');
      return;
    }
    if (!detailValid) {
      setError('동·호수 등 상세 주소를 입력하거나 "상세주소 없음"을 선택해 주세요.');
      return;
    }
    if (!agree) {
      setError('주문 내용 확인 및 결제 진행에 동의해 주세요.');
      return;
    }

    setError('');
    setBusy(true);

    const finalAddress2 = noDetailAddress ? '' : form.address2.trim();

    if (user && saveShipping) {
      await updateProfile({
        displayName: form.name.trim(),
        phone: form.phone.trim(),
        shippingAddress: {
          zip: form.zip.trim(),
          address1: form.address1.trim(),
          address2: finalAddress2,
          memo: form.memo.trim(),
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

    const firstProductName = resolved[0]?.product.name || '주문 상품';
    const summaryOrderName =
      resolved.length > 1 ? `${firstProductName} 외 ${resolved.length - 1}건` : firstProductName;

    const res = await processPayment({
      userId: user?.uid ?? null,
      resolved,
      subtotal: sum.subtotal,
      shippingFee: sum.shipping,
      totalAmount: sum.total,
      customer: {
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: emailTrimmed,
      },
      shipping: {
        zip: form.zip.trim(),
        address1: form.address1.trim(),
        address2: finalAddress2,
        memo: form.memo.trim(),
      },
      payMethod: mappedPayMethod,
      easyPayProvider:
        mappedPayMethod === 'EASY_PAY' && !channelKeyOverride ? easyPayProvider : undefined,
      channelKeyOverride,
      fallbackPublic: shopConfig.portonePublic,
      checkoutSource: cart.checkoutSource,
      addressProof,
      addressVerifiedToken,
      lang,
    });
    setBusy(false);
    setResult(res);
    if (res.ok) {
      if (res.isGuest) {
        saveRecentGuestOrder({
          orderId: res.orderId,
          name: form.name.trim(),
          phone: form.phone.trim(),
          orderName: summaryOrderName,
          createdAt: new Date().toISOString(),
        });
      }
      if (cart.checkoutSource === 'cart') cart.clear();
    }
  };

  const close = () => {
    if (!busy) cart.endCheckout();
  };

  return (
    <>
      <div className="fixed inset-0 z-[60] flex items-stretch sm:items-center justify-center sm:p-6">
        <div className="absolute inset-0 bg-black/40" onClick={close} />
        <div className="relative bg-white w-full sm:max-w-4xl sm:rounded-2xl shadow-2xl flex flex-col max-h-full overflow-hidden">
          <div className="flex items-center justify-between px-6 h-16 border-b border-gray-200 shrink-0">
            <div className="flex items-center gap-2.5">
              <h2 className="text-lg font-bold text-gray-900">{t.checkout.title}</h2>
              {!user && (
                <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">
                  회원가입 없이 바로 주문 가능
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={close}
              className="w-9 h-9 rounded-full hover:bg-gray-100 flex items-center justify-center text-gray-500 cursor-pointer"
              aria-label="close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {result ? (
            <ResultView
              result={result}
              onClose={() => cart.endCheckout()}
              onRetry={() => setResult(null)}
              onOpenOrders={onOpenOrderLookup}
            />
          ) : (
            <form onSubmit={submit} className="flex-1 overflow-y-auto grid md:grid-cols-[1fr_340px]">
              <div className="p-6 space-y-7">
                {!user ? (
                  <div className="bg-brand-soft/50 border border-brand/20 rounded-2xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-gray-900">
                          비회원 바로 주문 · 또는 회원 로그인
                        </div>
                        <p className="text-xs text-gray-600 mt-0.5 leading-relaxed">
                          회원가입 없이도 <b>이름 · 휴대폰 번호 · 정식 주소 인증</b>만 완료하면 즉시 구매할 수 있습니다.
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
                          {showQuickAuth ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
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
                      {getPublicMemberEmail(user, profile)
                        ? ` · ${getPublicMemberEmail(user, profile)}`
                        : ''}
                    </span>
                    <span
                      className={`font-bold shrink-0 ${
                        isMember ? 'text-brand-dark' : 'text-gray-700'
                      }`}
                    >
                      {pricingRule.appliedLabel}
                    </span>
                  </div>
                )}

                {config?.mode === 'mock' && (
                  <div className="text-xs bg-amber-50 border border-amber-200 text-amber-800 rounded-lg px-4 py-3">
                    <b>{t.checkout.testMode}</b> · {t.checkout.testModeDesc}
                  </div>
                )}

                {/* 1. 주문자 필수 정보 */}
                <section className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-gray-900">{t.checkout.orderer}</h3>
                    <span className="text-[11px] font-semibold text-brand-dark">
                      비회원 주문 조회 시 이름·전화번호가 사용됩니다
                    </span>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <Field
                      label={t.checkout.name}
                      required
                      error={
                        touched && !nameValid
                          ? '한글 또는 영문 2자 이상 실명을 입력해 주세요.'
                          : undefined
                      }
                    >
                      <input
                        className={inputCls}
                        value={form.name}
                        onChange={set('name')}
                        autoComplete="name"
                        placeholder="홍길동"
                        required
                      />
                    </Field>
                    <Field
                      label={t.checkout.phone}
                      required
                      error={
                        touched && !phoneValid
                          ? '올바른 휴대폰/전화번호를 입력해 주세요. (예: 010-1234-5678)'
                          : undefined
                      }
                    >
                      <input
                        className={inputCls}
                        value={form.phone}
                        onChange={handlePhoneChange}
                        inputMode="tel"
                        autoComplete="tel"
                        placeholder="010-0000-0000"
                        required
                      />
                    </Field>
                  </div>
                  <Field
                    label={t.checkout.email}
                    hint="영수증·안내 메일 수신 시 입력"
                    error={touched && !emailValid ? '이메일 형식이 올바르지 않습니다.' : undefined}
                  >
                    <input
                      className={inputCls}
                      type="email"
                      value={form.email}
                      onChange={set('email')}
                      autoComplete="email"
                      placeholder="example@email.com (선택 입력)"
                    />
                  </Field>
                </section>

                {/* 2. 배송지 및 정식 주소 검증 (필수) */}
                <section className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-gray-900">{t.checkout.shippingInfo}</h3>
                      {addressStatus === 'verified' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          정식 주소 인증 완료{addressRegion ? ` · ${addressRegion}` : ''}
                        </span>
                      )}
                      {addressStatus === 'verifying' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-700 text-[11px] font-bold">
                          <RefreshCw className="w-3 h-3 animate-spin" />
                          정식 주소 확인 중…
                        </span>
                      )}
                    </div>
                    {user && (
                      <label className="flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={saveShipping}
                          onChange={(e) => setSaveShipping(e.target.checked)}
                          className="accent-brand"
                        />
                        기본 배송지로 저장
                      </label>
                    )}
                  </div>

                  {/* 정식 주소 검색 바 */}
                  <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs text-gray-700 font-semibold">
                        <MapPin className="w-3.5 h-3.5 text-brand shrink-0" />
                        <span>오배송 방지를 위해 정식 주소 검색으로 확인된 주소만 주문 가능합니다.</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAddressModalOpen(true)}
                        className="h-9 px-3.5 rounded-lg bg-gray-900 hover:bg-black text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <Search className="w-3.5 h-3.5" />
                        {form.address1 ? '정식 주소 다시 검색' : '정식 주소 검색'}
                      </button>
                    </div>

                    <div className="grid grid-cols-[120px_1fr] gap-3">
                      <Field label={t.checkout.zip} required>
                        <input
                          className={readonlyInputCls}
                          value={form.zip}
                          readOnly
                          onClick={() => setAddressModalOpen(true)}
                          placeholder="우편번호"
                        />
                      </Field>
                      <Field label={t.checkout.address1} required>
                        <input
                          className={readonlyInputCls}
                          value={form.address1}
                          readOnly
                          onClick={() => setAddressModalOpen(true)}
                          placeholder="위 '정식 주소 검색' 버튼을 눌러 주소를 선택하세요"
                        />
                      </Field>
                    </div>

                    {addressStatus === 'failed' && addressReason && (
                      <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-500" />
                        <span>{addressReason}</span>
                      </div>
                    )}
                    {addressStatus === 'idle' && touched && (
                      <div className="flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                        <span>&ldquo;정식 주소 검색&rdquo; 버튼을 눌러 대한민국 정식 주소를 선택해 주세요.</span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-gray-700">
                        {t.checkout.address2}
                        {!noDetailAddress && <span className="text-red-500 ml-0.5">*</span>}
                      </span>
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-gray-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={noDetailAddress}
                          onChange={(e) => {
                            setNoDetailAddress(e.target.checked);
                            if (e.target.checked) setForm((f) => ({ ...f, address2: '' }));
                          }}
                          className="accent-brand"
                        />
                        상세주소 없음 (단독주택 등)
                      </label>
                    </div>
                    <input
                      className={`${inputCls} ${noDetailAddress ? 'bg-gray-100 text-gray-400' : ''}`}
                      value={form.address2}
                      onChange={set('address2')}
                      disabled={noDetailAddress}
                      autoComplete="address-line2"
                      placeholder={
                        noDetailAddress
                          ? '상세주소 없음으로 선택되었습니다'
                          : '동·호수·층수 등 상세 주소를 입력해 주세요'
                      }
                    />
                    {touched && !detailValid && (
                      <p className="text-[11px] text-red-600 font-medium">
                        상세 주소를 입력하거나 &ldquo;상세주소 없음&rdquo;을 체크해 주세요.
                      </p>
                    )}
                  </div>

                  <Field label={t.checkout.memo}>
                    <input
                      className={inputCls}
                      value={form.memo}
                      onChange={set('memo')}
                      placeholder="문 앞에 놓아주세요"
                    />
                  </Field>
                </section>

                {/* 3. 결제 수단 */}
                <section className="space-y-3">
                  <h3 className="text-sm font-bold text-gray-900">{t.checkout.payMethod}</h3>
                  <div className="grid grid-cols-2 gap-2">
                    {PAY_METHODS.map((m) => (
                      <button
                        type="button"
                        key={m}
                        onClick={() => setPayOption(m)}
                        className={`h-12 rounded-lg border text-sm font-semibold transition-colors cursor-pointer ${
                          payOption === m
                            ? 'border-brand bg-brand-soft text-brand-dark'
                            : 'border-gray-300 text-gray-600 hover:bg-gray-50'
                        }`}
                      >
                        {t.checkout.methods[m]}
                      </button>
                    ))}
                    {config?.tossChannelKey && (
                      <button
                        type="button"
                        onClick={() => setPayOption('TOSS')}
                        className={`h-12 rounded-lg border text-sm font-semibold transition-colors cursor-pointer ${
                          payOption === 'TOSS'
                            ? 'border-brand bg-brand-soft text-brand-dark'
                            : 'border-gray-300 text-gray-600 hover:bg-gray-50'
                        }`}
                      >
                        토스페이먼츠
                      </button>
                    )}
                  </div>

                  {payOption === 'EASY_PAY' && (
                    <div className="rounded-xl bg-gray-50 border border-gray-200 p-3 space-y-2">
                      <div className="text-xs font-semibold text-gray-600">
                        간편결제 수단 선택 (KG이니시스)
                      </div>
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
                  {resolved.map((l) => (
                    <li key={l.id} className="flex gap-3 items-center">
                      <div className="w-12 h-12 rounded-lg bg-white border border-gray-200 flex items-center justify-center overflow-hidden shrink-0">
                        <ProductVisual product={l.product} products={products} size="thumb" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-gray-900 line-clamp-2">
                          {displayName(l.product, lang)}
                        </p>
                        <p className="text-[11px] text-gray-400 tabular-nums">
                          {Boolean(user) && isMember && l.unitPrice < l.product.price && (
                            <span className="line-through mr-1">{formatKRW(l.product.price)}</span>
                          )}
                          <span
                            className={
                              Boolean(user) && isMember && l.unitPrice < l.product.price
                                ? 'text-brand-dark font-semibold'
                                : ''
                            }
                          >
                            {formatKRW(l.unitPrice)}
                          </span>{' '}
                          × {l.qty}
                        </p>
                      </div>
                      <span className="text-xs font-bold text-gray-900 tabular-nums">
                        {formatKRW(l.lineTotal)}
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="space-y-2 text-sm border-t border-gray-200 pt-4">
                  <div className="flex justify-between text-xs text-gray-500">
                    <span>적용 가격 자격</span>
                    <span
                      className={
                        Boolean(user) && isMember
                          ? 'font-bold text-brand-dark'
                          : 'font-medium text-gray-700'
                      }
                    >
                      {user ? pricingRule.appliedLabel : '비회원 (일반가)'}
                    </span>
                  </div>
                  <div className="flex justify-between text-gray-600">
                    <span>{t.cart.subtotal}</span>
                    <span>{formatKRW(sum.subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-gray-600">
                    <span>{t.cart.shipping}</span>
                    <span>{sum.shipping === 0 ? t.cart.free : formatKRW(sum.shipping)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-gray-900 pt-2">
                    <span>{t.cart.total}</span>
                    <span className="text-xl text-brand-dark">{formatKRW(sum.total)}</span>
                  </div>
                </div>

                {/* 필수 입력 완료 상태 체크리스트 */}
                <div className="mt-4 rounded-xl border border-gray-200 bg-white p-3 space-y-1.5 text-[11px]">
                  <div className="font-bold text-gray-700 mb-1">주문 진행 필수 확인</div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-600">주문자 이름</span>
                    <span className={nameValid ? 'text-emerald-600 font-bold' : 'text-gray-400'}>
                      {nameValid ? '확인 완료' : '미입력'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-600">휴대폰 / 전화번호</span>
                    <span className={phoneValid ? 'text-emerald-600 font-bold' : 'text-gray-400'}>
                      {phoneValid ? '확인 완료' : '미입력'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-600">정식 주소 인증</span>
                    <span
                      className={
                        addressVerified
                          ? 'text-emerald-600 font-bold'
                          : addressStatus === 'failed'
                            ? 'text-red-600 font-bold'
                            : 'text-amber-600 font-semibold'
                      }
                    >
                      {addressVerified
                        ? '정식 주소 인증 완료'
                        : addressStatus === 'verifying'
                          ? '확인 중…'
                          : '검색 인증 필요'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-600">상세 주소</span>
                    <span className={detailValid ? 'text-emerald-600 font-bold' : 'text-gray-400'}>
                      {detailValid ? '확인 완료' : '미입력'}
                    </span>
                  </div>
                </div>

                <label className="flex gap-2 items-start mt-4 text-xs text-gray-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={agree}
                    onChange={(e) => setAgree(e.target.checked)}
                    className="mt-0.5 accent-brand"
                  />
                  {t.checkout.agree}
                </label>
                {error && (
                  <p className="text-xs text-red-600 font-medium mt-3 leading-relaxed">{error}</p>
                )}

                <button
                  type="submit"
                  disabled={busy || resolved.length === 0}
                  className={`mt-4 w-full h-14 rounded-xl font-bold transition-colors cursor-pointer ${
                    canProceedCheckout
                      ? 'bg-brand text-white hover:bg-brand-dark'
                      : 'bg-gray-300 text-gray-600 hover:bg-gray-400/80'
                  } disabled:opacity-50`}
                >
                  {busy ? t.checkout.processing : t.checkout.pay(formatKRW(sum.total))}
                </button>
                <p className="text-[10px] text-gray-400 mt-3 text-center">
                  Powered by KG Inicis · PortOne V2
                </p>
              </aside>
            </form>
          )}
        </div>
      </div>

      <OfficialAddressModal
        open={addressModalOpen}
        onClose={() => setAddressModalOpen(false)}
        onSelect={handleOfficialAddressSelect}
      />
    </>
  );
}
