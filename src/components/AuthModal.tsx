import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  Mail,
  MapPin,
  Package,
  Search,
  Sparkles,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { FcGoogle } from 'react-icons/fc';
import { FaApple } from 'react-icons/fa';
import { RiKakaoTalkFill } from 'react-icons/ri';
import { SiNaver } from 'react-icons/si';
import {
  KOREAN_PROVIDER_LABEL,
  normalizeMemberId,
  useAuth,
  validateMemberIdFormat,
  type AuthModalView,
  type FindIdResult,
} from '../lib/auth';
import { FIREBASE_CONFIG_SUMMARY } from '../lib/firebase';
import type { KoreanAppProvider } from '../types';

const SAVED_LOGIN_ID_KEY = 'synergy_saved_member_id';

const inputCls =
  'w-full h-11 px-3.5 rounded-xl border border-gray-300 text-sm text-gray-900 bg-white outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 placeholder:text-gray-400 transition-shadow';

const PROVIDER_LABELS: Record<string, string> = {
  kakao: '카카오톡 간편인증',
  naver: '네이버 간편인증',
  toss: '토스(Toss) 간편인증',
  pass: 'PASS 통신사 간편인증',
  google: 'Google',
  apple: 'Apple (아이폰)',
  emailLink: '이메일 간편링크',
  password: '일반 아이디',
};

export function QuickAuthIconRows({
  busy,
  compact = false,
  onSelectKorean,
  onSelectGoogle,
  onSelectApple,
}: {
  busy: boolean;
  compact?: boolean;
  onSelectKorean: (provider: KoreanAppProvider) => void;
  onSelectGoogle: () => void;
  onSelectApple: () => void;
}) {
  const circleCls = compact
    ? 'w-11 h-11 rounded-full flex items-center justify-center shadow-sm transition-transform active:scale-95 disabled:opacity-50 cursor-pointer'
    : 'w-12 h-12 rounded-full flex items-center justify-center shadow-sm transition-transform hover:scale-105 active:scale-95 disabled:opacity-50 cursor-pointer';

  return (
    <div className="space-y-3">
      <div className="text-xs font-semibold text-gray-500 text-center">
        간편인증 · SNS 간편 로그인
      </div>
      <div className="grid grid-cols-5 gap-2 max-w-[340px] mx-auto">
        <button
          type="button"
          onClick={() => onSelectKorean('kakao')}
          disabled={busy}
          aria-label="카카오톡 간편인증"
          className="group flex flex-col items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <span className={`${circleCls} bg-[#FEE500] group-hover:bg-[#F6DC00] text-[#191919]`}>
            <RiKakaoTalkFill className="w-6 h-6 text-[#191919]" />
          </span>
          <span className="text-[11px] font-semibold text-gray-600 group-hover:text-gray-900 whitespace-nowrap">
            카카오톡
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelectKorean('naver')}
          disabled={busy}
          aria-label="네이버 간편인증"
          className="group flex flex-col items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <span className={`${circleCls} bg-[#03C75A] group-hover:bg-[#02B351] text-white`}>
            <SiNaver className="w-4 h-4 text-white" />
          </span>
          <span className="text-[11px] font-semibold text-gray-600 group-hover:text-gray-900 whitespace-nowrap">
            네이버
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelectKorean('toss')}
          disabled={busy}
          aria-label="토스 간편인증"
          className="group flex flex-col items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <span className={`${circleCls} bg-[#0064FF] group-hover:bg-[#0056DC] text-white`}>
            <span className="text-[11px] font-black tracking-tight leading-none">toss</span>
          </span>
          <span className="text-[11px] font-semibold text-gray-600 group-hover:text-gray-900 whitespace-nowrap">
            토스
          </span>
        </button>

        <button
          type="button"
          onClick={onSelectGoogle}
          disabled={busy}
          aria-label="Google 간편 로그인"
          className="group flex flex-col items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <span
            className={`${circleCls} bg-white border border-gray-200 group-hover:border-gray-300 group-hover:bg-gray-50`}
          >
            <FcGoogle className="w-6 h-6" />
          </span>
          <span className="text-[11px] font-semibold text-gray-600 group-hover:text-gray-900 whitespace-nowrap">
            구글
          </span>
        </button>

        <button
          type="button"
          onClick={onSelectApple}
          disabled={busy}
          aria-label="Apple(아이폰) 간편 로그인"
          className="group flex flex-col items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <span className={`${circleCls} bg-black group-hover:bg-neutral-900 text-white`}>
            <FaApple className="w-6 h-6 -mt-0.5 text-white" />
          </span>
          <span className="text-[11px] font-semibold text-gray-600 group-hover:text-gray-900 whitespace-nowrap">
            아이폰
          </span>
        </button>
      </div>
    </div>
  );
}

export function AuthModal({ onOpenOrderLookup }: { onOpenOrderLookup?: () => void } = {}) {
  const {
    user,
    busy,
    error,
    providerSetupNeeded,
    koreanAuthSetupNeeded,
    authModalOpen,
    authModalView,
    closeAuthModal,
    setAuthModalView,
    checkMemberIdAvailable,
    registerWithMemberId,
    signInWithIdOrEmail,
    findMemberIdByEmail,
    sendPasswordReset,
    signInWithKoreanApp,
    signInWithGoogle,
    signInWithApple,
    completeQuickEmailLink,
    pendingEmailLinkPrompt,
    clearError,
  } = useAuth();

  // Login form state
  const [loginId, setLoginId] = useState(() => {
    try {
      return window.localStorage.getItem(SAVED_LOGIN_ID_KEY) || '';
    } catch {
      return '';
    }
  });
  const [saveLoginId, setSaveLoginId] = useState(() => {
    try {
      return Boolean(window.localStorage.getItem(SAVED_LOGIN_ID_KEY));
    } catch {
      return false;
    }
  });
  const [loginPw, setLoginPw] = useState('');
  const [showLoginPw, setShowLoginPw] = useState(false);

  // Sign-up form state (Required: memberId, password, email | Optional: name, phone, address)
  const [memberId, setMemberId] = useState('');
  const [checkedId, setCheckedId] = useState<string | null>(null);
  const [idCheckMsg, setIdCheckMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [checkingId, setCheckingId] = useState(false);

  const [signupPw, setSignupPw] = useState('');
  const [signupPwConfirm, setSignupPwConfirm] = useState('');
  const [showSignupPw, setShowSignupPw] = useState(false);
  const [signupEmail, setSignupEmail] = useState('');

  // Optional fields
  const [signupName, setSignupName] = useState('');
  const [signupPhone, setSignupPhone] = useState('');
  const [signupZip, setSignupZip] = useState('');
  const [signupAddr1, setSignupAddr1] = useState('');
  const [signupAddr2, setSignupAddr2] = useState('');
  const [localFormErr, setLocalFormErr] = useState('');

  // Find ID state
  const [findEmail, setFindEmail] = useState('');
  const [findingId, setFindingId] = useState(false);
  const [findResult, setFindResult] = useState<FindIdResult | null>(null);
  const [findErr, setFindErr] = useState('');

  // Reset Password state
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetSentEmail, setResetSentEmail] = useState('');
  const [resetErr, setResetErr] = useState('');

  // Confirm email for incoming magic link if opened on different browser
  const [confirmLinkEmail, setConfirmLinkEmail] = useState('');

  useEffect(() => {
    if (authModalOpen && user && !pendingEmailLinkPrompt) {
      closeAuthModal();
    }
  }, [authModalOpen, user, pendingEmailLinkPrompt, closeAuthModal]);

  useEffect(() => {
    if (!authModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAuthModal();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [authModalOpen, closeAuthModal]);

  if (!authModalOpen) return null;

  const switchView = (next: AuthModalView) => {
    clearError();
    setLocalFormErr('');
    setFindErr('');
    setResetErr('');
    setAuthModalView(next);
  };

  const handleCheckId = async () => {
    setLocalFormErr('');
    clearError();
    const clean = normalizeMemberId(memberId);
    setMemberId(clean);
    const formatErr = validateMemberIdFormat(clean);
    if (formatErr) {
      setCheckedId(null);
      setIdCheckMsg({ ok: false, text: formatErr });
      return;
    }
    setCheckingId(true);
    try {
      const res = await checkMemberIdAvailable(clean);
      setCheckedId(res.ok ? res.normalizedId : null);
      setIdCheckMsg({ ok: res.ok, text: res.message });
    } finally {
      setCheckingId(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalFormErr('');
    try {
      if (saveLoginId && loginId.trim()) {
        window.localStorage.setItem(SAVED_LOGIN_ID_KEY, loginId.trim());
      } else {
        window.localStorage.removeItem(SAVED_LOGIN_ID_KEY);
      }
    } catch {
      // ignore storage errors
    }
    await signInWithIdOrEmail(loginId, loginPw);
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalFormErr('');
    clearError();

    const cleanId = normalizeMemberId(memberId);
    if (!cleanId) {
      setLocalFormErr('아이디를 입력해 주시기 바랍니다.');
      return;
    }
    const formatErr = validateMemberIdFormat(cleanId);
    if (formatErr) {
      setLocalFormErr(formatErr);
      return;
    }
    if (checkedId !== cleanId) {
      setLocalFormErr('아이디 입력란 옆의 "ID 중복확인" 버튼을 먼저 눌러주시기 바랍니다.');
      return;
    }
    if (!signupPw || signupPw.length < 6) {
      setLocalFormErr('비밀번호는 6자 이상으로 입력해 주세요.');
      return;
    }
    if (signupPw !== signupPwConfirm) {
      setLocalFormErr('비밀번호와 비밀번호 확인이 일치하지 않습니다.');
      return;
    }
    if (!signupEmail.trim()) {
      setLocalFormErr('이메일은 필수 입력 항목입니다. (아이디·비밀번호 찾기에 사용)');
      return;
    }

    await registerWithMemberId({
      memberId: cleanId,
      password: signupPw,
      email: signupEmail,
      displayName: signupName,
      phone: signupPhone,
      shippingAddress: {
        zip: signupZip,
        address1: signupAddr1,
        address2: signupAddr2,
        memo: '',
      },
    });
  };

  const handleFindIdSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFindErr('');
    setFindResult(null);
    setFindingId(true);
    try {
      const res = await findMemberIdByEmail(findEmail);
      setFindResult(res);
    } catch (err: any) {
      setFindErr(err?.message || '아이디 조회 중 오류가 발생했습니다.');
    } finally {
      setFindingId(false);
    }
  };

  const handleResetPwSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetErr('');
    setResetSentEmail('');
    setResetBusy(true);
    try {
      const res = await sendPasswordReset(resetIdentifier);
      setResetSentEmail(res.maskedEmail);
    } catch (err: any) {
      setResetErr(err?.message || '비밀번호 재설정 메일 발송에 실패했습니다.');
    } finally {
      setResetBusy(false);
    }
  };

  const tabs: { id: AuthModalView; label: string }[] = [
    { id: 'login', label: '로그인' },
    { id: 'signup', label: '회원가입' },
    { id: 'findId', label: '아이디 찾기' },
    { id: 'resetPw', label: '비밀번호 찾기' },
  ];

  const activeErr = localFormErr || error;

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center p-3 sm:p-5">
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
        onClick={closeAuthModal}
      />

      <div className="relative bg-white rounded-2xl w-full max-w-lg max-h-[92vh] flex flex-col shadow-2xl overflow-hidden border border-gray-100">
        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 h-15 border-b border-gray-200 shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-extrabold tracking-[0.16em] text-gray-900">
              SYNERGY <span className="text-brand font-light">MEMBER</span>
            </span>
          </div>
          <button
            type="button"
            onClick={closeAuthModal}
            className="w-8 h-8 rounded-full hover:bg-gray-100 flex items-center justify-center text-gray-500 cursor-pointer"
            aria-label="닫기"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-4 border-b border-gray-200 bg-gray-50/70 shrink-0">
          {tabs.map((tabItem) => {
            const active = authModalView === tabItem.id;
            return (
              <button
                key={tabItem.id}
                type="button"
                onClick={() => switchView(tabItem.id)}
                className={`h-11 text-xs sm:text-sm font-bold border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-brand text-brand-dark bg-white'
                    : 'border-transparent text-gray-500 hover:text-gray-800'
                }`}
              >
                {tabItem.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {pendingEmailLinkPrompt && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                completeQuickEmailLink(confirmLinkEmail);
              }}
              className="rounded-2xl border border-brand/30 bg-brand-soft/60 p-4 space-y-3"
            >
              <div className="text-xs font-bold text-gray-900">
                이메일 간편로그인 확인
              </div>
              <p className="text-xs text-gray-600 leading-relaxed">
                보안을 위해 링크를 요청하셨던 이메일 주소를 한 번 더 입력해 주세요.
              </p>
              <div className="flex gap-2">
                <input
                  type="email"
                  required
                  className={inputCls}
                  value={confirmLinkEmail}
                  onChange={(e) => setConfirmLinkEmail(e.target.value)}
                  placeholder="example@email.com"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="shrink-0 h-11 px-4 rounded-xl bg-brand text-white text-xs font-bold hover:bg-brand-dark disabled:opacity-50"
                >
                  확인
                </button>
              </div>
            </form>
          )}

          {activeErr && (
            <div className="flex items-start gap-2.5 rounded-xl bg-red-50 border border-red-200 px-3.5 py-3 text-xs text-red-700 leading-relaxed">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-500" />
              <span>{activeErr}</span>
            </div>
          )}

          {koreanAuthSetupNeeded && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-950 space-y-2 leading-relaxed">
              <div className="font-bold">
                {KOREAN_PROVIDER_LABEL[koreanAuthSetupNeeded]} 간편인증 채널 연결 안내 (관리자 1회 설정)
              </div>
              <p>
                포트원 콘솔(<b>admin.portone.io</b>) → <b>결제 연동 → 연동 관리 → + 채널 추가(V2)</b>에서{' '}
                <b>통합인증(KG이니시스 통합인증 / 다날 본인인증)</b> 채널 키 1개만 발급받아{' '}
                <b>관리자(/admin) → 세팅 → 결제 · 간편인증</b>에 입력하면{' '}
                <b>PASS · 카카오톡 · 네이버 · 토스</b> 앱 간편인증이 한 번에 모두 활성화됩니다.
              </p>
              {(koreanAuthSetupNeeded === 'kakao' || koreanAuthSetupNeeded === 'naver') && (
                <p className="text-[11px] text-amber-800">
                  또는 {KOREAN_PROVIDER_LABEL[koreanAuthSetupNeeded]} 개발자센터에서 직접 OAuth 키를 발급받아 관리자 페이지에 등록하실 수도 있습니다.
                </p>
              )}
            </div>
          )}

          {providerSetupNeeded && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900 space-y-2 leading-relaxed">
              <div className="font-bold">
                관리자 안내 · Firebase 로그인 제공업체 1회 활성화 필요
              </div>
              <p>
                Firebase 콘솔 → Authentication → Sign-in method 에서{' '}
                <b>
                  {providerSetupNeeded === 'apple'
                    ? 'Apple'
                    : providerSetupNeeded === 'emailLink'
                      ? '이메일 링크(비밀번호 없는 로그인)'
                      : '이메일/비밀번호(Email/Password)'}
                </b>
                을(를) 사용 설정하면 즉시 작동합니다.
              </p>
              <a
                href={`https://console.firebase.google.com/project/${FIREBASE_CONFIG_SUMMARY.projectId}/authentication/providers`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-gray-900 text-white font-bold hover:bg-black"
              >
                Firebase 인증 설정 열기
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}

          {/* ── 1. LOGIN VIEW ── */}
          {authModalView === 'login' && (
            <div className="space-y-5">
              <form onSubmit={handleLoginSubmit} className="space-y-3.5">
                <label className="block">
                  <span className="block text-xs font-bold text-gray-700 mb-1.5">
                    아이디 또는 이메일
                  </span>
                  <input
                    className={inputCls}
                    value={loginId}
                    onChange={(e) => setLoginId(e.target.value)}
                    placeholder="아이디를 입력해 주시기 바랍니다"
                    autoComplete="username"
                  />
                </label>

                <label className="block">
                  <span className="block text-xs font-bold text-gray-700 mb-1.5">
                    비밀번호
                  </span>
                  <div className="relative">
                    <input
                      type={showLoginPw ? 'text' : 'password'}
                      className={`${inputCls} pr-10`}
                      value={loginPw}
                      onChange={(e) => setLoginPw(e.target.value)}
                      placeholder="비밀번호 입력"
                      autoComplete="current-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPw((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
                      aria-label="비밀번호 표시 전환"
                    >
                      {showLoginPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </label>

                <div className="flex items-center justify-between gap-2 pt-0.5 text-xs text-gray-500">
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={saveLoginId}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setSaveLoginId(checked);
                        if (!checked) {
                          try {
                            window.localStorage.removeItem(SAVED_LOGIN_ID_KEY);
                          } catch {
                            // ignore
                          }
                        }
                      }}
                      className="w-4 h-4 rounded border-gray-300 accent-brand cursor-pointer"
                    />
                    <span className="text-gray-600">아이디 저장</span>
                  </label>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => switchView('signup')}
                      className="font-bold text-gray-800 hover:text-brand-dark hover:underline cursor-pointer"
                    >
                      회원가입
                    </button>
                    <span className="text-gray-300">|</span>
                    <button
                      type="button"
                      onClick={() => switchView('findId')}
                      className="hover:text-gray-900 hover:underline cursor-pointer"
                    >
                      아이디 찾기
                    </button>
                    <span className="text-gray-300">|</span>
                    <button
                      type="button"
                      onClick={() => switchView('resetPw')}
                      className="hover:text-gray-900 hover:underline cursor-pointer"
                    >
                      비밀번호 찾기
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full h-12 rounded-xl bg-brand text-white text-sm font-bold hover:bg-brand-dark disabled:opacity-50 flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  {busy ? '인증 처리 중…' : '로그인'}
                </button>
              </form>

              {/* Single-Row Icon Quick Auth */}
              <div className="pt-3 border-t border-gray-100">
                <QuickAuthIconRows
                  busy={busy}
                  onSelectKorean={(p) => signInWithKoreanApp(p)}
                  onSelectGoogle={() => signInWithGoogle()}
                  onSelectApple={() => signInWithApple()}
                />
              </div>

              {onOpenOrderLookup && (
                <div className="pt-3 border-t border-gray-100 flex items-center justify-between gap-2 text-xs">
                  <span className="text-gray-500">회원가입 없이 비회원으로 구매하셨나요?</span>
                  <button
                    type="button"
                    onClick={() => {
                      closeAuthModal();
                      onOpenOrderLookup();
                    }}
                    className="inline-flex items-center gap-1 font-bold text-brand-dark hover:underline whitespace-nowrap cursor-pointer"
                  >
                    <Package className="w-3.5 h-3.5" />
                    주문내역/배송과정 조회
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ── 2. SIGN-UP VIEW ── */}
          {authModalView === 'signup' && (
            <div className="space-y-5">
              {/* Single-Row Quick Sign-Up Strip */}
              <div className="rounded-2xl bg-gray-50/80 border border-gray-200 p-4 space-y-3">
                <div className="text-xs font-bold text-gray-900 flex items-center justify-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-brand" />
                  <span>3초 간편가입 · 가입 즉시 회원(베이직) 혜택 자동 적용</span>
                </div>

                <QuickAuthIconRows
                  busy={busy}
                  compact
                  onSelectKorean={(p) => signInWithKoreanApp(p)}
                  onSelectGoogle={() => signInWithGoogle()}
                  onSelectApple={() => signInWithApple()}
                />
              </div>

              <div className="relative flex items-center justify-center">
                <div className="border-t border-gray-200 w-full" />
                <span className="bg-white px-3 text-[11px] font-semibold text-gray-400 whitespace-nowrap">
                  또는 일반 아이디 직접 가입
                </span>
                <div className="border-t border-gray-200 w-full" />
              </div>

              <form onSubmit={handleSignupSubmit} className="space-y-4">
                {/* Required Section */}
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-gray-900">
                      필수 입력 정보
                    </span>
                    <span className="text-[11px] text-red-500 font-semibold">
                      * 아이디 · 비밀번호 · 이메일 필수
                    </span>
                  </div>

                  {/* Member ID + Duplicate Check */}
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                      아이디 (ID)<span className="text-red-500 ml-0.5">*</span>
                    </label>
                    <div className="flex gap-2">
                      <input
                        className={`${inputCls} font-mono`}
                        value={memberId}
                        onChange={(e) => {
                          const next = e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '');
                          setMemberId(next);
                          if (checkedId !== next) {
                            setCheckedId(null);
                            setIdCheckMsg(null);
                          }
                        }}
                        maxLength={24}
                        placeholder="영문 소문자·숫자 4~24자"
                        autoComplete="username"
                      />
                      <button
                        type="button"
                        onClick={handleCheckId}
                        disabled={checkingId || busy}
                        className={`shrink-0 h-11 px-4 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                          checkedId && checkedId === normalizeMemberId(memberId)
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                            : 'border-gray-900 bg-gray-900 text-white hover:bg-black'
                        }`}
                      >
                        {checkingId
                          ? '확인 중…'
                          : checkedId && checkedId === normalizeMemberId(memberId)
                            ? '확인완료'
                            : 'ID 중복확인'}
                      </button>
                    </div>
                    {idCheckMsg ? (
                      <p
                        className={`text-[11px] mt-1.5 font-semibold ${
                          idCheckMsg.ok ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        {idCheckMsg.ok ? `✓ ${idCheckMsg.text}` : idCheckMsg.text}
                      </p>
                    ) : (
                      <p className="text-[11px] text-gray-400 mt-1">
                        아이디 입력 후 우측 <b>ID 중복확인</b>을 눌러주시기 바랍니다.
                      </p>
                    )}
                  </div>

                  {/* Password & Confirm */}
                  <div className="grid sm:grid-cols-2 gap-3">
                    <label className="block">
                      <span className="block text-xs font-semibold text-gray-700 mb-1.5">
                        비밀번호<span className="text-red-500 ml-0.5">*</span>
                      </span>
                      <div className="relative">
                        <input
                          type={showSignupPw ? 'text' : 'password'}
                          className={`${inputCls} pr-9`}
                          value={signupPw}
                          onChange={(e) => setSignupPw(e.target.value)}
                          placeholder="6자 이상 입력"
                          autoComplete="new-password"
                        />
                        <button
                          type="button"
                          onClick={() => setShowSignupPw((v) => !v)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
                          aria-label="비밀번호 표시 전환"
                        >
                          {showSignupPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </label>

                    <label className="block">
                      <span className="block text-xs font-semibold text-gray-700 mb-1.5">
                        비밀번호 확인<span className="text-red-500 ml-0.5">*</span>
                      </span>
                      <input
                        type={showSignupPw ? 'text' : 'password'}
                        className={inputCls}
                        value={signupPwConfirm}
                        onChange={(e) => setSignupPwConfirm(e.target.value)}
                        placeholder="비밀번호 재입력"
                        autoComplete="new-password"
                      />
                    </label>
                  </div>

                  {/* Email (Required) */}
                  <label className="block">
                    <span className="block text-xs font-semibold text-gray-700 mb-1.5">
                      이메일<span className="text-red-500 ml-0.5">*</span>
                    </span>
                    <input
                      type="email"
                      className={inputCls}
                      value={signupEmail}
                      onChange={(e) => setSignupEmail(e.target.value)}
                      placeholder="example@email.com (아이디·비밀번호 찾기에 사용)"
                      autoComplete="email"
                    />
                  </label>
                </div>

                {/* Optional Section: Name, Phone, Home Address */}
                <div className="rounded-2xl border border-gray-200 bg-gray-50/60 p-4 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-brand" />
                      선택 입력 정보 (이름 · 연락처 · 집주소)
                    </span>
                    <span className="text-[11px] text-gray-400">생략 가능</span>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3">
                    <label className="block">
                      <span className="block text-xs font-medium text-gray-600 mb-1">
                        이름 <span className="text-gray-400">(선택)</span>
                      </span>
                      <input
                        className={inputCls}
                        value={signupName}
                        onChange={(e) => setSignupName(e.target.value)}
                        placeholder="홍길동"
                        autoComplete="name"
                      />
                    </label>

                    <label className="block">
                      <span className="block text-xs font-medium text-gray-600 mb-1">
                        연락처 <span className="text-gray-400">(선택)</span>
                      </span>
                      <input
                        className={inputCls}
                        value={signupPhone}
                        onChange={(e) => setSignupPhone(e.target.value)}
                        placeholder="010-0000-0000"
                        inputMode="tel"
                        autoComplete="tel"
                      />
                    </label>
                  </div>

                  <div className="space-y-2.5">
                    <span className="block text-xs font-medium text-gray-600">
                      집주소 <span className="text-gray-400">(선택 · 입력 시 주문 배송지에 자동 반영)</span>
                    </span>
                    <div className="grid grid-cols-[120px_1fr] gap-2.5">
                      <input
                        className={inputCls}
                        value={signupZip}
                        onChange={(e) => setSignupZip(e.target.value)}
                        placeholder="우편번호"
                        inputMode="numeric"
                        autoComplete="postal-code"
                      />
                      <input
                        className={inputCls}
                        value={signupAddr1}
                        onChange={(e) => setSignupAddr1(e.target.value)}
                        placeholder="기본 주소 (도로명/지번)"
                        autoComplete="address-line1"
                      />
                    </div>
                    <input
                      className={inputCls}
                      value={signupAddr2}
                      onChange={(e) => setSignupAddr2(e.target.value)}
                      placeholder="상세 주소 (동·호수 등)"
                      autoComplete="address-line2"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full h-12 rounded-xl bg-brand text-white text-sm font-bold hover:bg-brand-dark disabled:opacity-50 flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  {busy ? '가입 처리 중…' : '회원가입 완료'}
                </button>
              </form>
            </div>
          )}

          {/* ── 3. FIND ID VIEW ── */}
          {authModalView === 'findId' && (
            <div className="space-y-4">
              <div className="space-y-1">
                <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                  <User className="w-4 h-4 text-brand" />
                  아이디 찾기
                </h3>
                <p className="text-xs text-gray-500 leading-relaxed">
                  회원가입 시 등록한 이메일 주소를 입력하시면 가입된 아이디 또는 간편인증 방식을 확인해 드립니다.
                </p>
              </div>

              <form onSubmit={handleFindIdSubmit} className="space-y-3">
                <label className="block">
                  <span className="block text-xs font-bold text-gray-700 mb-1.5">
                    가입 이메일 주소
                  </span>
                  <input
                    type="email"
                    required
                    className={inputCls}
                    value={findEmail}
                    onChange={(e) => setFindEmail(e.target.value)}
                    placeholder="example@email.com"
                    autoComplete="email"
                  />
                </label>

                <button
                  type="submit"
                  disabled={findingId}
                  className="w-full h-12 rounded-xl bg-gray-900 text-white text-sm font-bold hover:bg-black disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                  {findingId ? '조회 중…' : '아이디 찾기'}
                </button>
              </form>

              {findErr && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">
                  {findErr}
                </div>
              )}

              {findResult && (
                <div className="rounded-2xl border border-gray-200 bg-gray-50 p-5 space-y-4">
                  {!findResult.found ? (
                    <div className="space-y-3 text-center">
                      <p className="text-sm font-bold text-gray-800">
                        입력하신 이메일로 가입된 내역이 없습니다.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSignupEmail(findEmail.trim());
                          switchView('signup');
                        }}
                        className="h-10 px-5 rounded-xl bg-brand text-white text-xs font-bold hover:bg-brand-dark cursor-pointer"
                      >
                        이 이메일로 회원가입하기
                      </button>
                    </div>
                  ) : findResult.memberId ? (
                    <div className="space-y-3 text-center">
                      <div className="w-10 h-10 mx-auto rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
                        <Check className="w-5 h-5" />
                      </div>
                      <div className="text-xs text-gray-500">회원님의 가입 아이디</div>
                      <div className="text-xl font-extrabold font-mono text-gray-900 bg-white border border-gray-200 rounded-xl py-3 px-4">
                        {findResult.memberId}
                      </div>
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setLoginId(findResult.memberId || '');
                            switchView('login');
                          }}
                          className="h-10 rounded-xl bg-brand text-white text-xs font-bold hover:bg-brand-dark cursor-pointer"
                        >
                          이 아이디로 로그인
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResetIdentifier(findResult.memberId || '');
                            switchView('resetPw');
                          }}
                          className="h-10 rounded-xl border border-gray-300 bg-white text-gray-800 text-xs font-bold hover:bg-gray-50 cursor-pointer"
                        >
                          비밀번호 찾기
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3 text-center">
                      <p className="text-sm font-bold text-gray-900">
                        {PROVIDER_LABELS[findResult.provider || 'kakao']} 가입 계정입니다.
                      </p>
                      <p className="text-xs text-gray-600 leading-relaxed">
                        별도 아이디 없이 로그인 화면의 <b>{PROVIDER_LABELS[findResult.provider || 'kakao']}</b> 버튼으로 바로 이용하실 수 있습니다.
                      </p>
                      <button
                        type="button"
                        onClick={() => switchView('login')}
                        className="h-10 px-5 rounded-xl bg-gray-900 text-white text-xs font-bold hover:bg-black cursor-pointer"
                      >
                        간편인증 로그인 하러 가기
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ── 4. RESET PASSWORD VIEW ── */}
          {authModalView === 'resetPw' && (
            <div className="space-y-4">
              <div className="space-y-1">
                <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-brand" />
                  비밀번호 찾기 (재설정)
                </h3>
                <p className="text-xs text-gray-500 leading-relaxed">
                  가입하신 <b>아이디</b> 또는 <b>이메일 주소</b>를 입력하시면 등록된 이메일로 새 비밀번호 설정 링크를 보내드립니다.
                </p>
              </div>

              <form onSubmit={handleResetPwSubmit} className="space-y-3">
                <label className="block">
                  <span className="block text-xs font-bold text-gray-700 mb-1.5">
                    아이디 또는 이메일
                  </span>
                  <input
                    required
                    className={inputCls}
                    value={resetIdentifier}
                    onChange={(e) => setResetIdentifier(e.target.value)}
                    placeholder="아이디 또는 이메일 입력"
                    autoComplete="username"
                  />
                </label>

                <button
                  type="submit"
                  disabled={resetBusy}
                  className="w-full h-12 rounded-xl bg-gray-900 text-white text-sm font-bold hover:bg-black disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Mail className="w-4 h-4" />
                  {resetBusy ? '발송 중…' : '비밀번호 재설정 메일 받기'}
                </button>
              </form>

              {resetErr && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">
                  {resetErr}
                </div>
              )}

              {resetSentEmail && (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-5 text-center space-y-3">
                  <div className="w-10 h-10 mx-auto rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
                    <Check className="w-5 h-5" />
                  </div>
                  <div className="text-sm font-bold text-emerald-950">
                    비밀번호 재설정 메일을 발송했습니다
                  </div>
                  <p className="text-xs text-emerald-800 leading-relaxed">
                    등록된 이메일(<b>{resetSentEmail}</b>)의 받은편지함 또는 스팸함을 확인하여 새 비밀번호를 설정해 주세요.
                  </p>
                  <button
                    type="button"
                    onClick={() => switchView('login')}
                    className="h-10 px-5 rounded-xl bg-gray-900 text-white text-xs font-bold hover:bg-black cursor-pointer"
                  >
                    로그인 화면으로 이동
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
