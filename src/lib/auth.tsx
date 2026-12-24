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
import {
  createUserWithEmailAndPassword,
  isSignInWithEmailLink,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  sendSignInLinkToEmail,
  signInWithEmailAndPassword,
  signInWithEmailLink,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile as updateFirebaseProfile,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  appleProvider,
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './firebase';
import { fetchShopSettings, syncServerPortOnePublicToFirestore, tsToIso } from './firestoreStore';
import { normalizeMembershipTier, sanitizePricingOverride } from './pricing';
import { loadPortOneSdk } from './payment';
import type { ActiveMembershipTier, AuthProviderType, KoreanAppProvider, ShippingAddress, UserProfile } from '../types';

export type AuthModalView = 'login' | 'signup' | 'findId' | 'resetPw';

export interface RegisterMemberParams {
  memberId: string;
  password: string;
  email: string;
  displayName?: string;
  phone?: string;
  shippingAddress?: Partial<ShippingAddress>;
}

export interface FindIdResult {
  found: boolean;
  memberId?: string;
  provider?: AuthProviderType;
}

interface QuickAuthServerClaim {
  syntheticEmail: string;
  derivedPassword: string;
  profile: {
    provider: KoreanAppProvider;
    displayName: string;
    email: string;
    phone: string;
    photoURL: string;
  };
}

interface AuthProvidersStatus {
  portoneIdentity: {
    enabled: boolean;
    storeId: string;
    identityChannelKey: string;
    hasApiSecret: boolean;
  };
  kakaoOAuth: boolean;
  naverOAuth: boolean;
  redirectUri: string;
}

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  isMember: boolean;
  memberTier: ActiveMembershipTier;
  authReady: boolean;
  busy: boolean;
  error: string;
  providerSetupNeeded: 'password' | 'apple' | 'emailLink' | null;
  koreanAuthSetupNeeded: KoreanAppProvider | null;
  authModalOpen: boolean;
  authModalView: AuthModalView;
  openAuthModal: (view?: AuthModalView) => void;
  closeAuthModal: () => void;
  setAuthModalView: (view: AuthModalView) => void;
  checkMemberIdAvailable: (rawId: string) => Promise<{ ok: boolean; normalizedId: string; message: string }>;
  registerWithMemberId: (params: RegisterMemberParams) => Promise<User | null>;
  signInWithIdOrEmail: (identifier: string, password: string) => Promise<User | null>;
  findMemberIdByEmail: (email: string) => Promise<FindIdResult>;
  sendPasswordReset: (identifier: string) => Promise<{ maskedEmail: string }>;
  signInWithKoreanApp: (provider: KoreanAppProvider) => Promise<User | null>;
  signInWithGoogle: () => Promise<User | null>;
  signInWithApple: () => Promise<User | null>;
  sendQuickEmailLink: (email: string) => Promise<void>;
  completeQuickEmailLink: (emailInput: string) => Promise<User | null>;
  pendingEmailLinkPrompt: boolean;
  signOut: () => Promise<void>;
  updateProfile: (patch: {
    displayName?: string;
    phone?: string;
    email?: string;
    shippingAddress?: ShippingAddress;
  }) => Promise<void>;
  syncCart: (cart: { id: string; qty: number }[]) => Promise<void>;
  showTierWelcomePopup: boolean;
  dismissTierWelcomePopup: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

const trim = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const MEMBER_ID_REGEX = /^[a-z0-9_-]{4,24}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EMAIL_LINK_STORAGE_KEY = 'synergy.quickEmailLink';
const TIER_POPUP_STORAGE_PREFIX = 'synergy.tierWelcomeSeen.';
const SYNTHETIC_EMAIL_SUFFIX = '@member.synergyhm.kr';

function hasSeenTierPopupLocal(uid: string): boolean {
  if (typeof window === 'undefined' || !uid) return false;
  try {
    return window.localStorage.getItem(`${TIER_POPUP_STORAGE_PREFIX}${uid}`) === '1';
  } catch {
    return false;
  }
}

function markSeenTierPopupLocal(uid: string): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.setItem(`${TIER_POPUP_STORAGE_PREFIX}${uid}`, '1');
  } catch {
    // Ignore storage quota errors
  }
}

export function isSyntheticAuthEmail(email?: string | null): boolean {
  return Boolean(email && email.toLowerCase().endsWith(SYNTHETIC_EMAIL_SUFFIX));
}

export function getPublicMemberEmail(
  user?: { email?: string | null } | null,
  profile?: { email?: string | null } | null,
): string {
  const fromProfile = (profile?.email || '').trim();
  if (fromProfile && !isSyntheticAuthEmail(fromProfile)) return fromProfile;
  const fromUser = (user?.email || '').trim();
  if (fromUser && !isSyntheticAuthEmail(fromUser)) return fromUser;
  return '';
}

export const KOREAN_PROVIDER_LABEL: Record<KoreanAppProvider, string> = {
  kakao: '카카오톡',
  naver: '네이버',
  toss: '토스(Toss)',
  pass: 'PASS',
};

export function normalizeMemberId(raw: string): string {
  return String(raw || '').trim().toLowerCase();
}

export function validateMemberIdFormat(raw: string): string | null {
  const id = normalizeMemberId(raw);
  if (!id) return '아이디를 입력해 주시기 바랍니다.';
  if (id.length < 4 || id.length > 24) return '아이디는 4~24자로 입력해 주세요.';
  if (!MEMBER_ID_REGEX.test(id)) {
    return '아이디는 영문 소문자, 숫자, 밑줄(_), 하이픈(-)만 사용할 수 있습니다.';
  }
  return null;
}

async function sha256Hex(value: string): Promise<string> {
  const normalized = value.trim().toLowerCase();
  const bytes = new TextEncoder().encode(normalized);
  const digest = await window.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return email;
  const head = local.slice(0, Math.min(2, local.length));
  return `${head}${'*'.repeat(Math.max(2, local.length - head.length))}@${domain}`;
}

function detectAuthProvider(u: User): AuthProviderType {
  const ids = (u.providerData || []).map((p) => p.providerId);
  if (ids.includes('google.com')) return 'google';
  if (ids.includes('apple.com')) return 'apple';
  if (ids.includes('password')) return 'password';
  return 'emailLink';
}

function isTrustedOAuthOrigin(origin: string): boolean {
  return origin === window.location.origin;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [providerSetupNeeded, setProviderSetupNeeded] = useState<'password' | 'apple' | 'emailLink' | null>(null);
  const [koreanAuthSetupNeeded, setKoreanAuthSetupNeeded] = useState<KoreanAppProvider | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalView, setAuthModalView] = useState<AuthModalView>('login');
  const [pendingEmailLinkPrompt, setPendingEmailLinkPrompt] = useState(false);
  const [showTierWelcomePopup, setShowTierWelcomePopup] = useState(false);

  const portOneSyncedRef = useRef(false);
  const pendingSignupPromiseRef = useRef<Promise<void> | null>(null);
  const oauthPopupRef = useRef<Window | null>(null);
  const oauthPollRef = useRef<number | null>(null);
  const identityRedirectHandledRef = useRef(false);

  const stopOAuthPolling = useCallback(() => {
    if (oauthPollRef.current !== null) {
      window.clearInterval(oauthPollRef.current);
      oauthPollRef.current = null;
    }
  }, []);

  const clearError = useCallback(() => {
    setError('');
    setProviderSetupNeeded(null);
    setKoreanAuthSetupNeeded(null);
  }, []);

  const openAuthModal = useCallback((view: AuthModalView = 'login') => {
    setError('');
    setProviderSetupNeeded(null);
    setKoreanAuthSetupNeeded(null);
    setAuthModalView(view);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setError('');
    setProviderSetupNeeded(null);
    setKoreanAuthSetupNeeded(null);
    setAuthModalOpen(false);
  }, []);

  const ensureEmailLookupDoc = useCallback(
    async (uid: string, email: string, provider: AuthProviderType, memberId?: string) => {
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail) || isSyntheticAuthEmail(cleanEmail)) return;
      try {
        const emailHash = await sha256Hex(cleanEmail);
        const ref = doc(db, 'emailLookups', emailHash);
        const snap = await getDoc(ref);
        if (!snap.exists()) {
          const payload: Record<string, unknown> = {
            emailHash,
            uid,
            provider,
            updatedAt: serverTimestamp(),
          };
          if (memberId && MEMBER_ID_REGEX.test(memberId)) {
            payload.memberId = memberId;
          }
          await setDoc(ref, payload);
        }
      } catch {
        // Non-fatal lookup registration
      }
    },
    [],
  );

  const loadUserAndRole = useCallback(
    async (u: User) => {
      if (pendingSignupPromiseRef.current) {
        await pendingSignupPromiseRef.current.catch(() => undefined);
      }

      const detectedProvider = detectAuthProvider(u);
      const publicAuthEmail = isSyntheticAuthEmail(u.email) ? '' : trim(u.email || '', 200);

      try {
        const userRef = doc(db, 'users', u.uid);
        const snap = await getDoc(userRef);

        if (!snap.exists()) {
          const initialDoc = {
            uid: u.uid,
            authProvider: detectedProvider,
            email: publicAuthEmail,
            displayName: trim(
              u.displayName || (publicAuthEmail ? publicAuthEmail.split('@')[0] : '') || '회원',
              120,
            ),
            photoURL: trim(u.photoURL || '', 1000),
            phone: '',
            membershipStatus: 'basic' as const,
            tierPopupSeen: false,
            cart: [],
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(userRef, initialDoc);
          const now = new Date().toISOString();
          setProfile({
            uid: initialDoc.uid,
            authProvider: detectedProvider,
            email: initialDoc.email,
            displayName: initialDoc.displayName,
            photoURL: initialDoc.photoURL || undefined,
            phone: '',
            membershipStatus: 'basic',
            tierPopupSeen: false,
            cart: [],
            createdAt: now,
            updatedAt: now,
          });
          if (!hasSeenTierPopupLocal(u.uid)) {
            setShowTierWelcomePopup(true);
          }
          if (initialDoc.email) {
            ensureEmailLookupDoc(u.uid, initialDoc.email, detectedProvider).catch(() => undefined);
          }
        } else {
          const d = snap.data();
          const savedMemberId = typeof d.memberId === 'string' && d.memberId ? d.memberId : undefined;
          const savedProvider = (d.authProvider as AuthProviderType | undefined) || detectedProvider;
          const savedEmail =
            typeof d.email === 'string' && !isSyntheticAuthEmail(d.email) ? d.email : publicAuthEmail;
          const seenInDb = Boolean(d.tierPopupSeen);
          const seen = seenInDb || hasSeenTierPopupLocal(u.uid);
          if (seenInDb) {
            markSeenTierPopupLocal(u.uid);
          }
          setProfile({
            uid: String(d.uid || u.uid),
            memberId: savedMemberId,
            authProvider: savedProvider,
            email: savedEmail,
            displayName: String(d.displayName || savedMemberId || u.displayName || '회원'),
            photoURL: d.photoURL || u.photoURL || undefined,
            phone: d.phone || '',
            membershipStatus: normalizeMembershipTier(d.membershipStatus),
            membershipNote: typeof d.membershipNote === 'string' ? d.membershipNote : undefined,
            membershipUpdatedAt: typeof d.membershipUpdatedAt === 'string' ? d.membershipUpdatedAt : undefined,
            pricingOverride: d.pricingOverride ? sanitizePricingOverride(d.pricingOverride) : undefined,
            tierPopupSeen: seen,
            shippingAddress: d.shippingAddress || undefined,
            cart: Array.isArray(d.cart) ? d.cart : [],
            createdAt: tsToIso(d.createdAt),
            updatedAt: tsToIso(d.updatedAt),
          });
          setShowTierWelcomePopup(!seen);
          if (savedEmail) {
            ensureEmailLookupDoc(u.uid, savedEmail, savedProvider, savedMemberId).catch(() => undefined);
          }
        }
      } catch (err) {
        console.error('[auth] profile load error:', err);
        setProfile({
          uid: u.uid,
          authProvider: detectedProvider,
          email: publicAuthEmail,
          displayName: u.displayName || (publicAuthEmail ? publicAuthEmail.split('@')[0] : '') || '회원',
          photoURL: u.photoURL || undefined,
        });
      }

      // Check admin status (strictly requires verified email)
      const isBootstrapped =
        Boolean(u.emailVerified) &&
        (u.email || '').toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

      if (isBootstrapped) {
        setIsAdmin(true);
        if (!portOneSyncedRef.current) {
          portOneSyncedRef.current = true;
          syncServerPortOnePublicToFirestore().catch(() => undefined);
        }
        try {
          const adminRef = doc(db, 'admins', u.uid);
          const adminSnap = await getDoc(adminRef);
          if (!adminSnap.exists()) {
            await setDoc(adminRef, {
              uid: u.uid,
              email: trim(u.email || '', 200),
              displayName: trim(u.displayName || '관리자', 120),
              createdAt: serverTimestamp(),
            });
          }
        } catch {
          // Non-fatal
        }
        return;
      }

      if (u.emailVerified) {
        try {
          const adminSnap = await getDoc(doc(db, 'admins', u.uid));
          const adminOk = adminSnap.exists();
          setIsAdmin(adminOk);
          if (adminOk && !portOneSyncedRef.current) {
            portOneSyncedRef.current = true;
            syncServerPortOnePublicToFirestore().catch(() => undefined);
          }
        } catch {
          setIsAdmin(false);
        }
      } else {
        setIsAdmin(false);
      }
    },
    [ensureEmailLookupDoc],
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        await loadUserAndRole(u);
      } else {
        setProfile(null);
        setIsAdmin(false);
        setShowTierWelcomePopup(false);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [loadUserAndRole]);

  /** 서버에서 검증된 간편인증(PortOne 본인인증 또는 카카오·네이버 OAuth) 자격증명으로 Firebase 로그인/회원가입 완료 */
  const finalizeVerifiedKoreanClaim = useCallback(
    async (claim: QuickAuthServerClaim): Promise<User | null> => {
      let resolvePending: (() => void) | null = null;
      pendingSignupPromiseRef.current = new Promise<void>((res) => {
        resolvePending = res;
      });

      try {
        let authedUser: User;
        try {
          const signInCred = await signInWithEmailAndPassword(
            auth,
            claim.syntheticEmail,
            claim.derivedPassword,
          );
          authedUser = signInCred.user;
        } catch (signInErr: any) {
          const code = signInErr?.code || '';
          if (
            code === 'auth/user-not-found' ||
            code === 'auth/invalid-credential' ||
            code === 'auth/wrong-password'
          ) {
            const createCred = await createUserWithEmailAndPassword(
              auth,
              claim.syntheticEmail,
              claim.derivedPassword,
            );
            authedUser = createCred.user;
          } else {
            throw signInErr;
          }
        }

        const verifiedName = trim(claim.profile.displayName, 120) || '인증회원';
        const verifiedPhone = trim(claim.profile.phone, 30);
        const verifiedEmail = isSyntheticAuthEmail(claim.profile.email)
          ? ''
          : trim(claim.profile.email, 200).toLowerCase();
        const verifiedPhoto = trim(claim.profile.photoURL, 1000);
        const provider = claim.profile.provider;

        await updateFirebaseProfile(authedUser, {
          displayName: verifiedName,
          ...(verifiedPhoto ? { photoURL: verifiedPhoto } : {}),
        }).catch(() => undefined);

        const userRef = doc(db, 'users', authedUser.uid);
        const existingSnap = await getDoc(userRef);
        const now = new Date().toISOString();

        if (!existingSnap.exists()) {
          await setDoc(userRef, {
            uid: authedUser.uid,
            authProvider: provider,
            email: verifiedEmail,
            displayName: verifiedName,
            photoURL: verifiedPhoto,
            phone: verifiedPhone,
            membershipStatus: 'basic',
            tierPopupSeen: false,
            cart: [],
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setProfile({
            uid: authedUser.uid,
            authProvider: provider,
            email: verifiedEmail,
            displayName: verifiedName,
            photoURL: verifiedPhoto || undefined,
            phone: verifiedPhone,
            membershipStatus: 'basic',
            tierPopupSeen: false,
            cart: [],
            createdAt: now,
            updatedAt: now,
          });
          if (!hasSeenTierPopupLocal(authedUser.uid)) {
            setShowTierWelcomePopup(true);
          }
        } else {
          const prev = existingSnap.data();
          const seenInDb = Boolean(prev.tierPopupSeen);
          const seen = seenInDb || hasSeenTierPopupLocal(authedUser.uid);
          if (seenInDb) {
            markSeenTierPopupLocal(authedUser.uid);
          }
          const patch: Record<string, unknown> = {
            authProvider: provider,
            updatedAt: serverTimestamp(),
          };
          if (verifiedName && (!prev.displayName || prev.displayName === '회원')) {
            patch.displayName = verifiedName;
          }
          if (verifiedPhone && !prev.phone) {
            patch.phone = verifiedPhone;
          }
          if (verifiedEmail && !prev.email) {
            patch.email = verifiedEmail;
          }
          if (verifiedPhoto && !prev.photoURL) {
            patch.photoURL = verifiedPhoto;
          }
          await updateDoc(userRef, patch);
          setProfile({
            uid: authedUser.uid,
            memberId: typeof prev.memberId === 'string' && prev.memberId ? prev.memberId : undefined,
            authProvider: provider,
            email: String(patch.email ?? prev.email ?? ''),
            displayName: String(patch.displayName ?? prev.displayName ?? verifiedName),
            photoURL: String(patch.photoURL ?? prev.photoURL ?? '') || undefined,
            phone: String(patch.phone ?? prev.phone ?? ''),
            membershipStatus: normalizeMembershipTier(prev.membershipStatus),
            membershipNote: typeof prev.membershipNote === 'string' ? prev.membershipNote : undefined,
            membershipUpdatedAt: typeof prev.membershipUpdatedAt === 'string' ? prev.membershipUpdatedAt : undefined,
            pricingOverride: prev.pricingOverride ? sanitizePricingOverride(prev.pricingOverride) : undefined,
            tierPopupSeen: seen,
            shippingAddress: prev.shippingAddress || undefined,
            cart: Array.isArray(prev.cart) ? prev.cart : [],
            createdAt: tsToIso(prev.createdAt),
            updatedAt: now,
          });
          setShowTierWelcomePopup(!seen);
        }

        if (verifiedEmail) {
          await ensureEmailLookupDoc(authedUser.uid, verifiedEmail, provider);
        }

        setAuthModalOpen(false);
        return authedUser;
      } catch (err: any) {
        const code = err?.code || '';
        if (code === 'auth/operation-not-allowed') {
          setProviderSetupNeeded('password');
          setError(
            '간편인증 회원 계정 생성을 위해 Firebase 콘솔 → Authentication → Sign-in method 에서 "이메일/비밀번호"를 1회 사용 설정해 주세요.',
          );
        } else {
          setError(err?.message || '간편인증 로그인 처리 중 오류가 발생했습니다.');
        }
        return null;
      } finally {
        resolvePending?.();
        pendingSignupPromiseRef.current = null;
      }
    },
    [ensureEmailLookupDoc],
  );

  const claimPendingOAuthSession = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      const resp = await fetch('/api/auth/oauth-claim', {
        method: 'POST',
        credentials: 'include',
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.syntheticEmail) {
        throw new Error(data?.error || '간편로그인 세션을 확인하지 못했습니다.');
      }
      await finalizeVerifiedKoreanClaim(data as QuickAuthServerClaim);
    } catch (err: any) {
      setError(err?.message || '간편로그인 처리 중 오류가 발생했습니다.');
    } finally {
      setBusy(false);
    }
  }, [finalizeVerifiedKoreanClaim]);

  // Listen for Kakao/Naver OAuth popup postMessage completion
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (!oauthPopupRef.current || event.source !== oauthPopupRef.current) return;

      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopOAuthPolling();
        oauthPopupRef.current = null;
        claimPendingOAuthSession();
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopOAuthPolling();
        oauthPopupRef.current = null;
        setBusy(false);
        setError(event.data.error || '간편인증이 취소되었거나 실패했습니다.');
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopOAuthPolling();
    };
  }, [claimPendingOAuthSession, stopOAuthPolling]);

  // Handle mobile redirect return from PortOne V2 Identity Verification (/?identity_redirect=1)
  useEffect(() => {
    if (typeof window === 'undefined' || identityRedirectHandledRef.current) return;
    const params = new URLSearchParams(window.location.search);
    if (!params.has('identity_redirect')) return;
    identityRedirectHandledRef.current = true;

    const code = params.get('code');
    const message = params.get('message');
    const idvId = params.get('identityVerificationId') || '';
    const rawProvider = (params.get('provider') || 'pass') as KoreanAppProvider;
    const provider: KoreanAppProvider = ['kakao', 'naver', 'toss', 'pass'].includes(rawProvider)
      ? rawProvider
      : 'pass';

    window.history.replaceState(null, '', window.location.pathname);

    if (code || !idvId) {
      setError(message || '간편인증이 취소되었습니다.');
      setAuthModalOpen(true);
      return;
    }

    setBusy(true);
    fetch('/api/identity/complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identityVerificationId: idvId, provider }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error || '본인인증 검증에 실패했습니다.');
        await finalizeVerifiedKoreanClaim(data as QuickAuthServerClaim);
      })
      .catch((err: any) => {
        setError(err?.message || '간편인증 확인 중 오류가 발생했습니다.');
        setAuthModalOpen(true);
      })
      .finally(() => {
        setBusy(false);
      });
  }, [finalizeVerifiedKoreanClaim]);

  // Handle incoming Firebase passwordless Email Magic Link
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!isSignInWithEmailLink(auth, window.location.href)) return;

    const storedEmail = window.localStorage.getItem(EMAIL_LINK_STORAGE_KEY);
    if (!storedEmail) {
      setPendingEmailLinkPrompt(true);
      setAuthModalView('login');
      setAuthModalOpen(true);
      return;
    }

    setBusy(true);
    signInWithEmailLink(auth, storedEmail, window.location.href)
      .then(() => {
        window.localStorage.removeItem(EMAIL_LINK_STORAGE_KEY);
        window.history.replaceState(null, '', window.location.pathname);
        setAuthModalOpen(false);
      })
      .catch((err: any) => {
        setError(err?.message || '이메일 간편로그인 링크가 만료되었거나 유효하지 않습니다.');
        setAuthModalOpen(true);
      })
      .finally(() => {
        setBusy(false);
      });
  }, []);

  /** 한국 기존 앱 간편인증 · 간편로그인 (카카오톡 · 네이버 · 토스 · PASS) */
  const signInWithKoreanApp = useCallback(
    async (provider: KoreanAppProvider): Promise<User | null> => {
      setBusy(true);
      setError('');
      setProviderSetupNeeded(null);
      setKoreanAuthSetupNeeded(null);

      try {
        let status: AuthProvidersStatus | null = null;
        try {
          const resp = await fetch('/api/auth/providers', { credentials: 'include' });
          if (resp.ok) {
            status = (await resp.json()) as AuthProvidersStatus;
          }
        } catch {
          // Ignore network error, check Firestore fallback below
        }

        // 1순위: 카카오 / 네이버 직접 OAuth가 연결되어 있는 경우 공식 OAuth 팝업 실행
        const useDirectOAuth =
          (provider === 'kakao' && status?.kakaoOAuth) ||
          (provider === 'naver' && status?.naverOAuth);

        if (useDirectOAuth) {
          const urlResp = await fetch(`/api/auth/${provider}/url`, { credentials: 'include' });
          const urlData = await urlResp.json().catch(() => ({}));
          if (!urlResp.ok || !urlData?.url) {
            throw new Error(urlData?.error || `${KOREAN_PROVIDER_LABEL[provider]} 인증 주소를 불러오지 못했습니다.`);
          }

          const popup = window.open(urlData.url, 'kr_oauth_popup', 'width=520,height=680');
          if (!popup) {
            setBusy(false);
            setError('브라우저 팝업이 차단되었습니다. 팝업 차단을 해제한 뒤 다시 눌러 주세요.');
            return null;
          }

          oauthPopupRef.current = popup;
          stopOAuthPolling();
          oauthPollRef.current = window.setInterval(async () => {
            if (!popup.closed) return;
            stopOAuthPolling();
            oauthPopupRef.current = null;
            try {
              const stResp = await fetch('/api/auth/status', { credentials: 'include' });
              if (stResp.ok) {
                const st = (await stResp.json()) as { connected: boolean };
                if (st.connected) {
                  await claimPendingOAuthSession();
                  return;
                }
              }
            } catch {
              // Ignore
            }
            setBusy(false);
          }, 500);
          return null;
        }

        // 2순위: PortOne V2 통합 간편인증 / 본인인증 (PASS · 카카오톡 · 네이버 · 토스 앱 인증)
        let storeId = status?.portoneIdentity?.storeId || '';
        let identityChannelKey = status?.portoneIdentity?.identityChannelKey || '';
        if (!storeId || !identityChannelKey) {
          try {
            const shopSettings = await fetchShopSettings();
            storeId = storeId || shopSettings.portonePublic?.storeId || '';
            identityChannelKey =
              identityChannelKey || shopSettings.portonePublic?.identityChannelKey || '';
          } catch {
            // Ignore
          }
        }

        if (storeId && identityChannelKey) {
          await loadPortOneSdk();
          if (!window.PortOne?.requestIdentityVerification) {
            throw new Error('PortOne 본인인증 모듈을 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요.');
          }

          const rand = Math.random().toString(36).slice(2, 10);
          const identityVerificationId = `idv-${Date.now()}-${rand}`;

          const idvResp = await window.PortOne.requestIdentityVerification({
            storeId,
            channelKey: identityChannelKey,
            identityVerificationId,
            customData: JSON.stringify({ provider }),
            redirectUrl: `${window.location.origin}/?identity_redirect=1&provider=${encodeURIComponent(provider)}`,
          });

          if (!idvResp || idvResp.code != null) {
            if (idvResp?.message && !idvResp.message.includes('취소')) {
              setError(idvResp.message);
            }
            setBusy(false);
            return null;
          }

          const verifyResp = await fetch('/api/identity/complete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              identityVerificationId: idvResp.identityVerificationId || identityVerificationId,
              provider,
            }),
          });
          const verifyData = await verifyResp.json().catch(() => ({}));
          if (!verifyResp.ok || !verifyData?.syntheticEmail) {
            throw new Error(verifyData?.error || '간편인증 결과 검증에 실패했습니다.');
          }

          const authedUser = await finalizeVerifiedKoreanClaim(verifyData as QuickAuthServerClaim);
          setBusy(false);
          return authedUser;
        }

        // 아직 간편인증 채널 키나 카카오·네이버 OAuth 키가 등록되지 않은 경우 안내 표시
        setKoreanAuthSetupNeeded(provider);
        setBusy(false);
        return null;
      } catch (err: any) {
        setBusy(false);
        setError(err?.message || `${KOREAN_PROVIDER_LABEL[provider]} 간편인증 중 오류가 발생했습니다.`);
        return null;
      }
    },
    [claimPendingOAuthSession, finalizeVerifiedKoreanClaim, stopOAuthPolling],
  );

  const completeQuickEmailLink = useCallback(async (emailInput: string) => {
    const cleanEmail = emailInput.trim().toLowerCase();
    if (!EMAIL_REGEX.test(cleanEmail)) {
      setError('가입에 사용한 이메일 주소를 정확히 입력해 주세요.');
      return null;
    }
    setBusy(true);
    setError('');
    try {
      const cred = await signInWithEmailLink(auth, cleanEmail, window.location.href);
      window.localStorage.removeItem(EMAIL_LINK_STORAGE_KEY);
      window.history.replaceState(null, '', window.location.pathname);
      setPendingEmailLinkPrompt(false);
      setAuthModalOpen(false);
      return cred.user;
    } catch (err: any) {
      setError(err?.message || '이메일 링크 인증에 실패했습니다. 다시 링크를 요청해 주세요.');
      return null;
    } finally {
      setBusy(false);
    }
  }, []);

  const checkMemberIdAvailable = useCallback(async (rawId: string) => {
    const normalizedId = normalizeMemberId(rawId);
    const formatErr = validateMemberIdFormat(normalizedId);
    if (formatErr) {
      return { ok: false, normalizedId, message: formatErr };
    }
    try {
      const snap = await getDoc(doc(db, 'memberIds', normalizedId));
      if (snap.exists()) {
        return {
          ok: false,
          normalizedId,
          message: '이미 사용 중인 아이디입니다. 다른 아이디를 입력해 주세요.',
        };
      }
      return { ok: true, normalizedId, message: '사용 가능한 아이디입니다.' };
    } catch (err: any) {
      return {
        ok: false,
        normalizedId,
        message: err?.message || '아이디 중복 확인 중 오류가 발생했습니다.',
      };
    }
  }, []);

  const registerWithMemberId = useCallback(async (params: RegisterMemberParams) => {
    const normalizedId = normalizeMemberId(params.memberId);
    const formatErr = validateMemberIdFormat(normalizedId);
    if (formatErr) {
      setError(formatErr);
      return null;
    }
    const cleanEmail = params.email.trim().toLowerCase();
    if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
      setError('올바른 이메일 주소를 입력해 주세요.');
      return null;
    }
    if (!params.password || params.password.length < 6) {
      setError('비밀번호는 6자 이상으로 입력해 주세요.');
      return null;
    }

    setBusy(true);
    setError('');
    setProviderSetupNeeded(null);
    setKoreanAuthSetupNeeded(null);

    let resolvePending: (() => void) | null = null;
    pendingSignupPromiseRef.current = new Promise<void>((res) => {
      resolvePending = res;
    });

    try {
      const idCheck = await getDoc(doc(db, 'memberIds', normalizedId));
      if (idCheck.exists()) {
        setError('이미 사용 중인 아이디입니다. 다른 아이디를 선택해 주세요.');
        return null;
      }

      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, params.password);
      const finalName = trim(params.displayName, 120) || normalizedId;
      const cleanPhone = trim(params.phone, 30);
      const cleanZip = trim(params.shippingAddress?.zip, 20);
      const cleanAddr1 = trim(params.shippingAddress?.address1, 300);
      const cleanAddr2 = trim(params.shippingAddress?.address2, 300);
      const cleanMemo = trim(params.shippingAddress?.memo, 300);
      const hasAddress = Boolean(cleanZip || cleanAddr1 || cleanAddr2 || cleanMemo);

      await updateFirebaseProfile(cred.user, { displayName: finalName }).catch(() => undefined);

      const emailHash = await sha256Hex(cleanEmail);
      const batch = writeBatch(db);

      const userPayload: Record<string, unknown> = {
        uid: cred.user.uid,
        memberId: normalizedId,
        authProvider: 'password',
        email: cleanEmail,
        displayName: finalName,
        photoURL: '',
        phone: cleanPhone,
        membershipStatus: 'basic',
        tierPopupSeen: false,
        cart: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (hasAddress) {
        userPayload.shippingAddress = {
          zip: cleanZip,
          address1: cleanAddr1,
          address2: cleanAddr2,
          memo: cleanMemo,
        };
      }

      batch.set(doc(db, 'users', cred.user.uid), userPayload);
      batch.set(doc(db, 'memberIds', normalizedId), {
        memberId: normalizedId,
        uid: cred.user.uid,
        authEmail: cleanEmail,
        createdAt: serverTimestamp(),
      });
      batch.set(doc(db, 'emailLookups', emailHash), {
        emailHash,
        uid: cred.user.uid,
        memberId: normalizedId,
        provider: 'password',
        updatedAt: serverTimestamp(),
      });

      await batch.commit();

      const now = new Date().toISOString();
      setProfile({
        uid: cred.user.uid,
        memberId: normalizedId,
        authProvider: 'password',
        email: cleanEmail,
        displayName: finalName,
        phone: cleanPhone,
        membershipStatus: 'basic',
        tierPopupSeen: false,
        ...(hasAddress
          ? {
              shippingAddress: {
                zip: cleanZip,
                address1: cleanAddr1,
                address2: cleanAddr2,
                memo: cleanMemo,
              },
            }
          : {}),
        cart: [],
        createdAt: now,
        updatedAt: now,
      });
      if (!hasSeenTierPopupLocal(cred.user.uid)) {
        setShowTierWelcomePopup(true);
      }

      sendEmailVerification(cred.user).catch(() => undefined);
      setAuthModalOpen(false);
      return cred.user;
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/email-already-in-use') {
        setError('이미 가입된 이메일입니다. 아이디 찾기 또는 간편로그인을 이용해 주세요.');
      } else if (code === 'auth/weak-password') {
        setError('비밀번호는 6자 이상으로 안전하게 설정해 주세요.');
      } else if (code === 'auth/invalid-email') {
        setError('유효하지 않은 이메일 형식입니다.');
      } else if (code === 'auth/operation-not-allowed') {
        setProviderSetupNeeded('password');
        setError('Firebase 콘솔에서 "이메일/비밀번호(Email/Password)" 로그인 방식을 사용 설정해 주세요.');
      } else {
        setError(err?.message || '회원가입 중 오류가 발생했습니다.');
      }
      return null;
    } finally {
      resolvePending?.();
      pendingSignupPromiseRef.current = null;
      setBusy(false);
    }
  }, []);

  const signInWithIdOrEmail = useCallback(async (identifier: string, password: string) => {
    const raw = identifier.trim();
    if (!raw) {
      setError('아이디를 입력해 주시기 바랍니다.');
      return null;
    }
    if (!password) {
      setError('비밀번호를 입력해 주시기 바랍니다.');
      return null;
    }

    setBusy(true);
    setError('');
    setProviderSetupNeeded(null);
    setKoreanAuthSetupNeeded(null);

    try {
      let targetEmail = raw.toLowerCase();
      if (!raw.includes('@')) {
        const normalizedId = normalizeMemberId(raw);
        const formatErr = validateMemberIdFormat(normalizedId);
        if (formatErr) {
          setError(formatErr);
          return null;
        }
        const idSnap = await getDoc(doc(db, 'memberIds', normalizedId));
        if (!idSnap.exists()) {
          setError('등록되지 않은 아이디입니다. 아이디를 확인하거나 회원가입을 진행해 주세요.');
          return null;
        }
        targetEmail = String(idSnap.data().authEmail || '').trim().toLowerCase();
      }

      const cred = await signInWithEmailAndPassword(auth, targetEmail, password);
      setAuthModalOpen(false);
      return cred.user;
    } catch (err: any) {
      const code = err?.code || '';
      if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setError('아이디(이메일) 또는 비밀번호가 일치하지 않습니다.');
      } else if (code === 'auth/too-many-requests') {
        setError('로그인 시도가 잠시 제한되었습니다. 비밀번호 찾기를 이용하거나 잠시 후 다시 시도해 주세요.');
      } else if (code === 'auth/operation-not-allowed') {
        setProviderSetupNeeded('password');
        setError('Firebase 콘솔에서 "이메일/비밀번호(Email/Password)" 로그인 방식을 사용 설정해 주세요.');
      } else {
        setError(err?.message || '로그인 중 오류가 발생했습니다.');
      }
      return null;
    } finally {
      setBusy(false);
    }
  }, []);

  const findMemberIdByEmail = useCallback(async (email: string): Promise<FindIdResult> => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
      throw new Error('가입 시 등록한 이메일 주소를 정확히 입력해 주세요.');
    }
    const emailHash = await sha256Hex(cleanEmail);
    const snap = await getDoc(doc(db, 'emailLookups', emailHash));
    if (!snap.exists()) {
      return { found: false };
    }
    const d = snap.data();
    return {
      found: true,
      memberId: typeof d.memberId === 'string' && d.memberId ? d.memberId : undefined,
      provider: (d.provider as AuthProviderType | undefined) || 'password',
    };
  }, []);

  const sendPasswordReset = useCallback(async (identifier: string): Promise<{ maskedEmail: string }> => {
    const raw = identifier.trim();
    if (!raw) {
      throw new Error('아이디 또는 이메일 주소를 입력해 주시기 바랍니다.');
    }

    let targetEmail = raw.toLowerCase();
    if (!raw.includes('@')) {
      const normalizedId = normalizeMemberId(raw);
      const formatErr = validateMemberIdFormat(normalizedId);
      if (formatErr) throw new Error(formatErr);
      const idSnap = await getDoc(doc(db, 'memberIds', normalizedId));
      if (!idSnap.exists()) {
        throw new Error('입력하신 아이디로 등록된 회원을 찾을 수 없습니다.');
      }
      targetEmail = String(idSnap.data().authEmail || '').trim().toLowerCase();
    }

    if (!EMAIL_REGEX.test(targetEmail) || isSyntheticAuthEmail(targetEmail)) {
      throw new Error('간편인증으로 가입된 계정입니다. 간편인증 버튼을 이용해 로그인해 주세요.');
    }

    try {
      await sendPasswordResetEmail(auth, targetEmail);
      return { maskedEmail: maskEmail(targetEmail) };
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/user-not-found') {
        throw new Error('등록되지 않은 이메일입니다.');
      }
      if (code === 'auth/operation-not-allowed') {
        setProviderSetupNeeded('password');
        throw new Error('Firebase 콘솔에서 이메일/비밀번호 인증을 활성화해 주세요.');
      }
      throw new Error(err?.message || '비밀번호 재설정 메일 발송 중 오류가 발생했습니다.');
    }
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setBusy(true);
    setError('');
    setProviderSetupNeeded(null);
    setKoreanAuthSetupNeeded(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      setAuthModalOpen(false);
      return cred.user;
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setError('');
      } else if (code === 'auth/popup-blocked') {
        setError('브라우저에서 팝업이 차단되었습니다. 팝업 차단을 해제한 뒤 다시 시도해 주세요.');
      } else {
        setError(err?.message || 'Google 로그인 중 오류가 발생했습니다.');
      }
      return null;
    } finally {
      setBusy(false);
    }
  }, []);

  const signInWithApple = useCallback(async () => {
    setBusy(true);
    setError('');
    setProviderSetupNeeded(null);
    setKoreanAuthSetupNeeded(null);
    try {
      const cred = await signInWithPopup(auth, appleProvider);
      setAuthModalOpen(false);
      return cred.user;
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setError('');
      } else if (code === 'auth/popup-blocked') {
        setError('브라우저에서 팝업이 차단되었습니다. 팝업 차단을 해제한 뒤 다시 시도해 주세요.');
      } else if (code === 'auth/operation-not-allowed') {
        setProviderSetupNeeded('apple');
        setError('Firebase 콘솔에서 "Apple" 로그인 제공업체를 사용 설정하면 아이폰/Apple ID 간편가입이 활성화됩니다.');
      } else {
        setError(err?.message || 'Apple 로그인 중 오류가 발생했습니다.');
      }
      return null;
    } finally {
      setBusy(false);
    }
  }, []);

  const sendQuickEmailLink = useCallback(async (email: string) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
      throw new Error('올바른 이메일 주소를 입력해 주세요.');
    }
    setBusy(true);
    setError('');
    setProviderSetupNeeded(null);
    try {
      await sendSignInLinkToEmail(auth, cleanEmail, {
        url: window.location.origin,
        handleCodeInApp: true,
      });
      window.localStorage.setItem(EMAIL_LINK_STORAGE_KEY, cleanEmail);
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setProviderSetupNeeded('emailLink');
        throw new Error('Firebase 콘솔에서 "이메일 링크(비밀번호 없는 로그인)" 옵션을 켜면 바로 사용할 수 있습니다.');
      }
      throw new Error(err?.message || '간편로그인 링크 메일 전송에 실패했습니다.');
    } finally {
      setBusy(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    setBusy(true);
    try {
      await firebaseSignOut(auth);
      setProfile(null);
      setIsAdmin(false);
      setShowTierWelcomePopup(false);
    } finally {
      setBusy(false);
    }
  }, []);

  const updateProfile = useCallback(
    async (patch: {
      displayName?: string;
      phone?: string;
      email?: string;
      shippingAddress?: ShippingAddress;
    }) => {
      const uid = auth.currentUser?.uid;
      if (!uid) return;
      const path = `users/${uid}`;
      const body: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (typeof patch.displayName === 'string') body.displayName = trim(patch.displayName, 120);
      if (typeof patch.phone === 'string') body.phone = trim(patch.phone, 30);
      if (typeof patch.email === 'string' && !isSyntheticAuthEmail(patch.email)) {
        body.email = trim(patch.email, 200).toLowerCase();
      }
      if (patch.shippingAddress) {
        body.shippingAddress = {
          zip: trim(patch.shippingAddress.zip, 20),
          address1: trim(patch.shippingAddress.address1, 300),
          address2: trim(patch.shippingAddress.address2, 300),
          memo: trim(patch.shippingAddress.memo, 300),
        };
      }
      try {
        await updateDoc(doc(db, 'users', uid), body);
        setProfile((prev) =>
          prev
            ? {
                ...prev,
                ...(typeof patch.displayName === 'string' ? { displayName: trim(patch.displayName, 120) } : {}),
                ...(typeof patch.phone === 'string' ? { phone: trim(patch.phone, 30) } : {}),
                ...(typeof body.email === 'string' ? { email: body.email } : {}),
                ...(patch.shippingAddress ? { shippingAddress: body.shippingAddress as ShippingAddress } : {}),
                updatedAt: new Date().toISOString(),
              }
            : prev,
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [],
  );

  const syncCart = useCallback(async (cart: { id: string; qty: number }[]) => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    const sanitized = cart
      .filter((c) => c && typeof c.id === 'string' && c.id.length > 0 && Number.isFinite(c.qty) && c.qty >= 1)
      .slice(0, 50)
      .map((c) => ({ id: c.id.slice(0, 128), qty: Math.min(99, Math.max(1, Math.floor(c.qty))) }));
    try {
      await updateDoc(doc(db, 'users', uid), {
        cart: sanitized,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal cart sync error
    }
  }, []);

  const dismissTierWelcomePopup = useCallback(async () => {
    setShowTierWelcomePopup(false);
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    markSeenTierPopupLocal(uid);
    setProfile((prev) => (prev ? { ...prev, tierPopupSeen: true } : prev));
    try {
      await updateDoc(doc(db, 'users', uid), {
        tierPopupSeen: true,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // localStorage already persists dismissal on this browser even if Firestore write fails
    }
  }, []);

  const memberTier: ActiveMembershipTier = user
    ? normalizeMembershipTier(profile?.membershipStatus ?? 'basic')
    : 'guest';
  const isMember = Boolean(user && memberTier !== 'guest');

  const value = useMemo<AuthContextType>(
    () => ({
      user,
      profile,
      isAdmin,
      isMember,
      memberTier,
      authReady,
      busy,
      error,
      providerSetupNeeded,
      koreanAuthSetupNeeded,
      authModalOpen,
      authModalView,
      openAuthModal,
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
      sendQuickEmailLink,
      completeQuickEmailLink,
      pendingEmailLinkPrompt,
      signOut,
      updateProfile,
      syncCart,
      showTierWelcomePopup,
      dismissTierWelcomePopup,
      clearError,
    }),
    [
      user,
      profile,
      isAdmin,
      isMember,
      memberTier,
      authReady,
      busy,
      error,
      providerSetupNeeded,
      koreanAuthSetupNeeded,
      authModalOpen,
      authModalView,
      openAuthModal,
      closeAuthModal,
      checkMemberIdAvailable,
      registerWithMemberId,
      signInWithIdOrEmail,
      findMemberIdByEmail,
      sendPasswordReset,
      signInWithKoreanApp,
      signInWithGoogle,
      signInWithApple,
      sendQuickEmailLink,
      completeQuickEmailLink,
      pendingEmailLinkPrompt,
      signOut,
      updateProfile,
      syncCart,
      showTierWelcomePopup,
      dismissTierWelcomePopup,
      clearError,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
