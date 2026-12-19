import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './firebase';
import { syncServerPortOnePublicToFirestore, tsToIso } from './firestoreStore';
import type { ShippingAddress, UserProfile } from '../types';

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  authReady: boolean;
  busy: boolean;
  error: string;
  signInWithGoogle: () => Promise<User | null>;
  signOut: () => Promise<void>;
  updateProfile: (patch: {
    displayName?: string;
    phone?: string;
    shippingAddress?: ShippingAddress;
  }) => Promise<void>;
  syncCart: (cart: { id: string; qty: number }[]) => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

const trim = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const portOneSyncedRef = useRef(false);

  const loadUserAndRole = useCallback(async (u: User) => {
    const userPath = `users/${u.uid}`;
    try {
      const userRef = doc(db, 'users', u.uid);
      const snap = await getDoc(userRef);

      if (!snap.exists()) {
        const initialDoc = {
          uid: u.uid,
          email: trim(u.email || '', 200),
          displayName: trim(u.displayName || u.email?.split('@')[0] || '회원', 120),
          photoURL: trim(u.photoURL || '', 1000),
          phone: '',
          cart: [],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(userRef, initialDoc);
        const now = new Date().toISOString();
        setProfile({
          uid: initialDoc.uid,
          email: initialDoc.email,
          displayName: initialDoc.displayName,
          photoURL: initialDoc.photoURL || undefined,
          phone: '',
          cart: [],
          createdAt: now,
          updatedAt: now,
        });
      } else {
        const d = snap.data();
        setProfile({
          uid: String(d.uid || u.uid),
          email: String(d.email || u.email || ''),
          displayName: String(d.displayName || u.displayName || '회원'),
          photoURL: d.photoURL || u.photoURL || undefined,
          phone: d.phone || '',
          shippingAddress: d.shippingAddress || undefined,
          cart: Array.isArray(d.cart) ? d.cart : [],
          createdAt: tsToIso(d.createdAt),
          updatedAt: tsToIso(d.updatedAt),
        });
      }
    } catch (err) {
      console.error('[auth] profile load error:', err);
      // Fallback in-memory profile if Firestore error occurs
      setProfile({
        uid: u.uid,
        email: u.email || '',
        displayName: u.displayName || '회원',
        photoURL: u.photoURL || undefined,
      });
    }

    // Check admin status
    const isBootstrapped =
      Boolean(u.emailVerified) &&
      (u.email || '').toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

    if (isBootstrapped) {
      setIsAdmin(true);
      if (!portOneSyncedRef.current) {
        portOneSyncedRef.current = true;
        syncServerPortOnePublicToFirestore().catch(() => undefined);
      }
      // Ensure admins/{uid} doc exists for registry visibility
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
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        await loadUserAndRole(u);
      } else {
        setProfile(null);
        setIsAdmin(false);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [loadUserAndRole]);

  const signInWithGoogle = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      const cred = await signInWithPopup(auth, googleProvider);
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

  const signOut = useCallback(async () => {
    setBusy(true);
    try {
      await firebaseSignOut(auth);
      setProfile(null);
      setIsAdmin(false);
    } finally {
      setBusy(false);
    }
  }, []);

  const updateProfile = useCallback(
    async (patch: { displayName?: string; phone?: string; shippingAddress?: ShippingAddress }) => {
      const uid = auth.currentUser?.uid;
      if (!uid) return;
      const path = `users/${uid}`;
      const body: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (typeof patch.displayName === 'string') body.displayName = trim(patch.displayName, 120);
      if (typeof patch.phone === 'string') body.phone = trim(patch.phone, 30);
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

  const value = useMemo<AuthContextType>(
    () => ({
      user,
      profile,
      isAdmin,
      authReady,
      busy,
      error,
      signInWithGoogle,
      signOut,
      updateProfile,
      syncCart,
      clearError: () => setError(''),
    }),
    [user, profile, isAdmin, authReady, busy, error, signInWithGoogle, signOut, updateProfile, syncCart],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
