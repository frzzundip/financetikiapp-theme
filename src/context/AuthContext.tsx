import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  auth,
  BOOTSTRAP_ADMIN_EMAIL,
  createGoogleProvider,
  db,
  googleProvider,
  testConnection,
} from '../lib/firebase';
import { ensureDefaultMenusForAdmin } from '../lib/firestoreService';
import type {
  AppSessionUser,
  LockableMenuRoute,
  UserProfile,
  UserRole,
} from '../types/finance';

const LAST_ACTIVE_KEY = 'tiki_plw_last_active_at';
export const SESSION_IDLE_MS = 6 * 60 * 60 * 1000; // 6 hours
const HEARTBEAT_THROTTLE_MS = 60 * 1000; // 1 minute

const JSON_HEADERS = {
  'Content-Type': 'application/json',
  'X-Requested-With': 'XMLHttpRequest',
};

function formatGoogleAuthError(err: unknown): {
  status: 'blocked' | 'cancelled' | 'error';
  message: string;
} {
  const raw = err instanceof Error ? err.message : '';
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const combined = `${code} ${raw}`.toLowerCase();

  if (combined.includes('popup-blocked')) {
    return {
      status: 'blocked',
      message:
        'Browser memblokir jendela Google otomatis. Klik tombol "Hubungkan Akun Google" di kanan (dan izinkan pop-up) untuk menyelesaikan.',
    };
  }
  if (combined.includes('popup-closed-by-user') || combined.includes('cancelled-popup-request')) {
    return {
      status: 'cancelled',
      message:
        'Koneksi akun Google dibatalkan. Klik tombol di kanan kapan saja untuk mengaktifkan sinkronisasi cloud.',
    };
  }
  if (combined.includes('unauthorized-domain')) {
    const host =
      typeof window !== 'undefined' ? window.location.hostname : 'domain ini';
    return {
      status: 'error',
      message: `Domain "${host}" belum diizinkan di Firebase Authentication (Authorized Domains). Tambahkan domain ini di Firebase Console → Authentication → Settings → Authorized domains.`,
    };
  }
  if (combined.includes('operation-not-allowed')) {
    return {
      status: 'error',
      message:
        'Metode login Google belum diaktifkan di Firebase Console → Authentication → Sign-in method.',
    };
  }
  if (combined.includes('network-request-failed')) {
    return {
      status: 'error',
      message: 'Koneksi jaringan ke Google terputus. Periksa internet Anda lalu coba lagi.',
    };
  }
  return {
    status: 'error',
    message: code
      ? `Gagal menghubungkan akun Google (${code}). Klik tombol di kanan untuk mencoba lagi.`
      : 'Gagal menghubungkan akun Google secara otomatis. Klik tombol di kanan untuk mencoba lagi.',
  };
}

interface GoogleRegisterState {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  idToken: string;
  existingAccount: AppSessionUser | null;
}

interface AuthContextValue {
  // App username/password session
  sessionUser: AppSessionUser | null;
  profile: UserProfile | null;
  role: UserRole;
  isDirektur: boolean;
  isAdmin: boolean;
  canAccessFullMenu: boolean;
  authReady: boolean;
  authLoading: boolean;
  authError: string | null;
  sessionExpiredNotice: string | null;
  pendingCount: number;

  // Underlying Firebase Google session (for Firestore cloud sync & registration)
  firebaseUser: User | null;
  firebaseReady: boolean;
  firebaseLinked: boolean;
  googleAutoLinkStatus: 'idle' | 'linking' | 'linked' | 'blocked' | 'cancelled' | 'error';
  googleAutoLinkMessage: string | null;

  // Actions
  loginWithCredentials: (username: string, password: string) => Promise<{ ok: boolean; error?: string; code?: string }>;
  verifyGoogleForRegister: () => Promise<{ ok: boolean; data?: GoogleRegisterState; error?: string }>;
  checkRegistrationStatus: (idToken?: string) => Promise<{ ok: boolean; account: AppSessionUser | null; error?: string }>;
  registerWithGoogle: (params: {
    idToken: string;
    username: string;
    password: string;
    displayName: string;
  }) => Promise<{ ok: boolean; account?: AppSessionUser; message?: string; error?: string }>;
  linkGoogleForSync: (options?: { loginHint?: string; autoAttempt?: boolean }) => Promise<boolean>;
  refreshPendingCount: () => Promise<void>;
  refreshSessionUser: () => Promise<void>;
  canAccessRoute: (route: string) => boolean;
  requestMenuAccess: (
    route: LockableMenuRoute,
    reason?: string
  ) => Promise<{ ok: boolean; error?: string; alreadyAllowed?: boolean }>;
  cancelMenuRequest: (route: LockableMenuRoute) => Promise<{ ok: boolean; error?: string }>;
  syncFirestoreUserActive: (googleUid: string, isActive: boolean) => Promise<void>;
  updateProfileAvatar: (avatarDataUrl: string | null) => Promise<{ ok: boolean; error?: string }>;
  resolveUserAvatar: (query: {
    uid?: string | null;
    username?: string | null;
    name?: string | null;
  }) => { displayName: string; username: string; avatarUrl?: string } | null;
  refreshAvatars: () => Promise<void>;
  updateSessionUserLocal: (user: AppSessionUser) => void;
  updateProfileInfo: (payload: {
    displayName?: string;
    branch?: string;
    department?: string;
    preferences?: AppSessionUser['preferences'];
  }) => Promise<{ ok: boolean; error?: string }>;
  changeUsername: (newUsername: string, currentPassword: string) => Promise<{ ok: boolean; error?: string }>;
  linkGoogleAccountForVerification: () => Promise<{ ok: boolean; error?: string }>;
  sendPasswordChangeOtp: () => Promise<{ ok: boolean; maskedEmail?: string; smtpConfigured?: boolean; error?: string }>;
  changePassword: (params: {
    newPassword: string;
    currentPassword?: string;
    otpCode?: string;
    useGooglePopup?: boolean;
  }) => Promise<{ ok: boolean; message?: string; error?: string }>;
  requestPasswordResetOtp: (identifier: string) => Promise<{ ok: boolean; smtpConfigured?: boolean; message?: string; error?: string }>;
  confirmPasswordResetOtp: (identifier: string, code: string, newPassword: string) => Promise<{ ok: boolean; username?: string; message?: string; error?: string }>;
  resetPasswordWithGoogle: (newPassword: string) => Promise<{ ok: boolean; username?: string; message?: string; error?: string }>;
  signOutUser: (reason?: string) => Promise<void>;
  clearAuthError: () => void;
  clearExpiredNotice: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function toCompatProfile(user: AppSessionUser): UserProfile {
  return {
    uid: user.googleUid || user.id,
    displayName: user.displayName,
    role: user.role === 'direktur' ? 'direktur' : user.role === 'admin' ? 'admin' : 'karyawan',
    branch:
      !user.branch || user.branch.trim().toLowerCase() === 'cabang utama kota palu'
        ? 'Agen Utama Kota Palu'
        : user.branch,
    department: user.department || 'Operasional Cabang',
    avatarUrl: user.avatarUrl || user.googleAvatarUrl,
    isActive: user.status === 'approved',
  };
}

function getStoredLastActive(): number {
  try {
    const raw = window.localStorage.getItem(LAST_ACTIVE_KEY);
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) ? n : 0;
  } catch {
    return 0;
  }
}

function setStoredLastActive(ts: number) {
  try {
    window.localStorage.setItem(LAST_ACTIVE_KEY, String(ts));
  } catch {
    // ignore storage errors
  }
}

function clearStoredLastActive() {
  try {
    window.localStorage.removeItem(LAST_ACTIVE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [sessionUser, setSessionUser] = useState<AppSessionUser | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [firebaseReady, setFirebaseReady] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState<string | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [googleAutoLinkStatus, setGoogleAutoLinkStatus] = useState<
    'idle' | 'linking' | 'linked' | 'blocked' | 'cancelled' | 'error'
  >('idle');
  const [googleAutoLinkMessage, setGoogleAutoLinkMessage] = useState<string | null>(null);
  const [avatarEntries, setAvatarEntries] = useState<
    Array<{
      id: string;
      googleUid?: string;
      username: string;
      displayName: string;
      avatarUrl?: string;
    }>
  >([]);

  const lastHeartbeatRef = useRef(0);
  const linkingInFlightRef = useRef(false);
  const sessionUserRef = useRef<AppSessionUser | null>(null);
  sessionUserRef.current = sessionUser;

  // Ensure Firestore user doc exists when a verified Google user is signed in
  const provisionFirebaseProfile = useCallback(async (user: User) => {
    if (!user.emailVerified) return;
    const isBootstrap =
      (user.email || '').toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();

    try {
      if (isBootstrap) {
        const adminRef = doc(db, 'admins', user.uid);
        const adminSnap = await getDoc(adminRef);
        if (!adminSnap.exists()) {
          await setDoc(adminRef, {
            uid: user.uid,
            grantedBy: user.uid,
            createdAt: serverTimestamp(),
          });
        }
        await ensureDefaultMenusForAdmin(user.uid);
      }

      const userRef = doc(db, 'users', user.uid);
      const userSnap = await getDoc(userRef);
      if (!userSnap.exists()) {
        const newProfile: Record<string, unknown> = {
          uid: user.uid,
          displayName: (user.displayName || user.email?.split('@')[0] || 'Pegawai TIKI').slice(0, 100),
          role: isBootstrap ? 'admin' : 'karyawan',
          branch: 'Agen Utama Kota Palu',
          department: isBootstrap ? 'Keuangan & Akuntansi' : 'Operasional Cabang',
          isActive: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (user.photoURL && user.photoURL.length <= 500) {
          newProfile.avatarUrl = user.photoURL;
        }
        await setDoc(userRef, newProfile);
      }

      const privRef = doc(db, 'users', user.uid, 'private', 'info');
      const privSnap = await getDoc(privRef);
      if (!privSnap.exists() && user.email) {
        await setDoc(privRef, {
          uid: user.uid,
          email: user.email.slice(0, 160),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Non-fatal; rules may restrict non-admin reads during bootstrap
    }
  }, []);

  const signOutUser = useCallback(async (reason?: string) => {
    setAuthError(null);
    clearStoredLastActive();
    setSessionUser(null);
    setPendingCount(0);
    setAvatarEntries([]);
    if (reason) {
      setSessionExpiredNotice(reason);
    }
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: JSON_HEADERS,
        credentials: 'include',
      });
    } catch {
      // ignore network error on logout
    }
  }, []);

  // Listen to Firebase Auth state for Firestore sync
  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setFirebaseReady(true);
      if (user && user.emailVerified) {
        setGoogleAutoLinkStatus('linked');
        setGoogleAutoLinkMessage(null);
        void provisionFirebaseProfile(user);
      } else {
        setGoogleAutoLinkStatus((prev) => (prev === 'linked' ? 'idle' : prev));
      }
    });
    return () => unsub();
  }, [provisionFirebaseProfile]);

  // Initial server session check (enforces 6-hour post-exit timeout)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const storedLast = getStoredLastActive();
        const localExpired = storedLast > 0 && Date.now() - storedLast > SESSION_IDLE_MS;

        const resp = await fetch('/api/auth/session', {
          method: 'GET',
          credentials: 'include',
        });
        const data = (await resp.json()) as {
          authenticated?: boolean;
          expired?: boolean;
          user?: AppSessionUser | null;
          lastActiveAt?: number;
          pendingCount?: number;
        };

        if (cancelled) return;

        if (data.authenticated && data.user) {
          if (localExpired) {
            await signOutUser(
              'Sesi Anda telah berakhir karena keluar lebih dari 6 jam. Silakan login kembali.'
            );
          } else {
            setSessionUser(data.user);
            setPendingCount(data.pendingCount || 0);
            setStoredLastActive(Date.now());
            lastHeartbeatRef.current = Date.now();
          }
        } else if (data.expired || localExpired) {
          clearStoredLastActive();
          setSessionExpiredNotice(
            'Sesi Anda telah berakhir karena keluar lebih dari 6 jam. Silakan login kembali.'
          );
          setSessionUser(null);
        } else {
          setSessionUser(null);
        }
      } catch {
        if (!cancelled) {
          setSessionUser(null);
        }
      } finally {
        if (!cancelled) {
          setAuthReady(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [signOutUser]);

  // 6-hour idle / away timer + activity heartbeat
  const sessionUserId = sessionUser?.id || '';
  useEffect(() => {
    if (!sessionUserId) return;

    const sendHeartbeat = async () => {
      const now = Date.now();
      if (now - lastHeartbeatRef.current < HEARTBEAT_THROTTLE_MS) return;
      lastHeartbeatRef.current = now;
      setStoredLastActive(now);
      try {
        const resp = await fetch('/api/auth/heartbeat', {
          method: 'POST',
          headers: JSON_HEADERS,
          credentials: 'include',
        });
        if (resp.status === 401) {
          await signOutUser(
            'Sesi Anda telah berakhir karena keluar lebih dari 6 jam. Silakan login kembali.'
          );
          return;
        }
        const data = (await resp.json()) as {
          pendingCount?: number;
          user?: AppSessionUser;
        };
        if (data.user) {
          setSessionUser((prev) => {
            if (!prev) return data.user || null;
            if (prev.updatedAt === data.user!.updatedAt && prev.status === data.user!.status) {
              return prev;
            }
            return data.user!;
          });
        }
        const roleNow = data.user?.role || sessionUserRef.current?.role;
        if (
          typeof data.pendingCount === 'number' &&
          (roleNow === 'direktur' || roleNow === 'admin')
        ) {
          setPendingCount(data.pendingCount);
        }
      } catch {
        // Ignore transient network errors
      }
    };

    const checkTimeoutAndTouch = () => {
      const last = getStoredLastActive();
      if (last > 0 && Date.now() - last > SESSION_IDLE_MS) {
        void signOutUser(
          'Sesi Anda telah berakhir karena keluar lebih dari 6 jam. Silakan login kembali.'
        );
        return;
      }
      void sendHeartbeat();
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        setStoredLastActive(Date.now());
      } else {
        checkTimeoutAndTouch();
      }
    };

    const onPageHide = () => {
      setStoredLastActive(Date.now());
    };

    window.addEventListener('pointerdown', checkTimeoutAndTouch, { passive: true });
    window.addEventListener('keydown', checkTimeoutAndTouch, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);

    const interval = window.setInterval(() => {
      const last = getStoredLastActive();
      if (last > 0 && Date.now() - last > SESSION_IDLE_MS) {
        void signOutUser(
          'Sesi Anda telah berakhir karena keluar lebih dari 6 jam. Silakan login kembali.'
        );
      }
    }, 30_000);

    return () => {
      window.removeEventListener('pointerdown', checkTimeoutAndTouch);
      window.removeEventListener('keydown', checkTimeoutAndTouch);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      window.clearInterval(interval);
    };
  }, [sessionUserId, signOutUser]);

  // Periodic notification check for plw.direktur & plw.naim (pending new registrations)
  const refreshPendingCount = useCallback(async () => {
    const roleNow = sessionUserRef.current?.role;
    if (roleNow !== 'direktur' && roleNow !== 'admin') return;
    try {
      const resp = await fetch('/api/accounts', {
        method: 'GET',
        credentials: 'include',
      });
      if (!resp.ok) return;
      const data = (await resp.json()) as { pendingCount?: number };
      if (typeof data.pendingCount === 'number') {
        setPendingCount(data.pendingCount);
      }
    } catch {
      // ignore transient error
    }
  }, []);

  useEffect(() => {
    if (sessionUser?.role !== 'direktur' && sessionUser?.role !== 'admin') return;
    void refreshPendingCount();
    const timer = window.setInterval(() => {
      void refreshPendingCount();
    }, 20_000);
    return () => window.clearInterval(timer);
  }, [sessionUser?.role, refreshPendingCount]);

  // Refresh current logged-in session user (picks up newly approved menus live)
  const refreshSessionUser = useCallback(async () => {
    try {
      const resp = await fetch('/api/auth/session', {
        method: 'GET',
        credentials: 'include',
      });
      if (!resp.ok) return;
      const data = (await resp.json()) as {
        authenticated?: boolean;
        expired?: boolean;
        user?: AppSessionUser | null;
        pendingCount?: number;
      };
      if (data.expired) {
        await signOutUser(
          'Sesi Anda telah berakhir karena keluar lebih dari 6 jam. Silakan login kembali.'
        );
        return;
      }
      if (data.authenticated && data.user) {
        setSessionUser((prev) => {
          if (!prev) return data.user || null;
          if (prev.updatedAt === data.user!.updatedAt && prev.status === data.user!.status) {
            return prev;
          }
          return data.user!;
        });
        if (
          typeof data.pendingCount === 'number' &&
          (data.user.role === 'direktur' || data.user.role === 'admin')
        ) {
          setPendingCount(data.pendingCount);
        }
      }
    } catch {
      // ignore transient network error
    }
  }, [signOutUser]);

  useEffect(() => {
    if (!sessionUser || sessionUser.role !== 'karyawan') return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshSessionUser();
      }
    }, 20_000);
    const onFocus = () => void refreshSessionUser();
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [sessionUser?.id, sessionUser?.role, refreshSessionUser]);

  const loginWithCredentials = async (username: string, password: string) => {
    setAuthError(null);
    setSessionExpiredNotice(null);
    setAuthLoading(true);
    try {
      const resp = await fetch('/api/auth/login', {
        method: 'POST',
        headers: JSON_HEADERS,
        credentials: 'include',
        body: JSON.stringify({ username, password }),
      });
      const data = (await resp.json()) as {
        authenticated?: boolean;
        user?: AppSessionUser;
        pendingCount?: number;
        error?: string;
        code?: string;
      };
      if (!resp.ok || !data.authenticated || !data.user) {
        const msg = data.error || 'Gagal login. Periksa username dan password Anda.';
        setAuthError(msg);
        return { ok: false, error: msg, code: data.code };
      }
      const now = Date.now();
      setStoredLastActive(now);
      lastHeartbeatRef.current = now;
      setSessionUser(data.user);
      setPendingCount(data.pendingCount || 0);

      // Server sync activates automatically after login; Google Cloud Firestore link stays optional via the banner button
      if (auth.currentUser?.emailVerified) {
        setGoogleAutoLinkStatus('linked');
        setGoogleAutoLinkMessage(null);
      } else {
        setGoogleAutoLinkStatus('idle');
        setGoogleAutoLinkMessage(null);
      }

      return { ok: true };
    } catch {
      const msg = 'Tidak dapat terhubung ke server login. Silakan coba lagi.';
      setAuthError(msg);
      return { ok: false, error: msg };
    } finally {
      setAuthLoading(false);
    }
  };

  const verifyGoogleForRegister = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const user = result.user;
      if (!user.emailVerified || !user.email) {
        await signOut(auth);
        const msg = 'Email akun Google Anda belum terverifikasi.';
        setAuthError(msg);
        return { ok: false, error: msg };
      }
      const idToken = await user.getIdToken(true);
      await provisionFirebaseProfile(user);

      // Check if this Google account was already registered
      const statusResp = await fetch('/api/accounts/status', {
        method: 'POST',
        headers: JSON_HEADERS,
        credentials: 'include',
        body: JSON.stringify({ idToken }),
      });
      const statusData = (await statusResp.json()) as {
        registered?: boolean;
        account?: AppSessionUser | null;
      };

      return {
        ok: true,
        data: {
          uid: user.uid,
          email: user.email,
          displayName: user.displayName || user.email.split('@')[0] || 'Karyawan TIKI',
          photoURL: user.photoURL || undefined,
          idToken,
          existingAccount: statusData.account || null,
        },
      };
    } catch (err) {
      const parsed = formatGoogleAuthError(err);
      setAuthError(parsed.message);
      return { ok: false, error: parsed.message };
    } finally {
      setAuthLoading(false);
    }
  };

  const checkRegistrationStatus = async (overrideIdToken?: string) => {
    try {
      const token = overrideIdToken || (auth.currentUser ? await auth.currentUser.getIdToken(true) : '');
      if (!token) {
        return { ok: false, account: null, error: 'Silakan verifikasi akun Google terlebih dahulu.' };
      }
      const resp = await fetch('/api/accounts/status', {
        method: 'POST',
        headers: JSON_HEADERS,
        credentials: 'include',
        body: JSON.stringify({ idToken: token }),
      });
      const data = (await resp.json()) as {
        account?: AppSessionUser | null;
        error?: string;
      };
      if (!resp.ok) {
        return { ok: false, account: null, error: data.error || 'Gagal memeriksa status akun.' };
      }
      return { ok: true, account: data.account || null };
    } catch {
      return { ok: false, account: null, error: 'Gagal memeriksa status persetujuan.' };
    }
  };

  const registerWithGoogle = async (params: {
    idToken: string;
    username: string;
    password: string;
    displayName: string;
  }) => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      const resp = await fetch('/api/accounts/register', {
        method: 'POST',
        headers: JSON_HEADERS,
        credentials: 'include',
        body: JSON.stringify(params),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        account?: AppSessionUser;
        message?: string;
        error?: string;
      };
      if (!resp.ok) {
        const msg = data.error || 'Pendaftaran gagal. Silakan periksa kembali data Anda.';
        setAuthError(msg);
        return { ok: false, account: data.account, error: msg };
      }
      return {
        ok: true,
        account: data.account,
        message:
          data.message ||
          'Pendaftaran berhasil dikirim. Status menunggu izin akses dari DIREKTUR TIKI PLW.',
      };
    } catch {
      const msg = 'Tidak dapat terhubung ke server pendaftaran.';
      setAuthError(msg);
      return { ok: false, error: msg };
    } finally {
      setAuthLoading(false);
    }
  };

  const linkGoogleForSync = useCallback(
    async (options?: { loginHint?: string; autoAttempt?: boolean }): Promise<boolean> => {
      if (linkingInFlightRef.current) return false;
      linkingInFlightRef.current = true;
      setAuthError(null);
      setGoogleAutoLinkStatus('linking');
      setGoogleAutoLinkMessage(
        options?.autoAttempt
          ? 'Menghubungkan akun Google secara otomatis untuk sinkronisasi cloud...'
          : 'Menghubungkan akun Google...'
      );
      try {
        const provider = createGoogleProvider({
          loginHint: options?.loginHint,
          forceSelectAccount: !options?.autoAttempt,
        });
        const result = await signInWithPopup(auth, provider);
        if (result.user.emailVerified) {
          await provisionFirebaseProfile(result.user);
          setGoogleAutoLinkStatus('linked');
          setGoogleAutoLinkMessage(null);
          return true;
        }
        setGoogleAutoLinkStatus('error');
        setGoogleAutoLinkMessage('Email akun Google belum terverifikasi.');
        return false;
      } catch (err) {
        const parsed = formatGoogleAuthError(err);
        setGoogleAutoLinkStatus(parsed.status);
        setGoogleAutoLinkMessage(parsed.message);
        return false;
      } finally {
        linkingInFlightRef.current = false;
      }
    },
    [provisionFirebaseProfile]
  );

  const syncFirestoreUserActive = async (googleUid: string, isActive: boolean) => {
    if (!auth.currentUser || !googleUid) return;
    try {
      await updateDoc(doc(db, 'users', googleUid), {
        isActive,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal if current Google account isn't Firestore admin
    }
  };

  const refreshAvatars = useCallback(async () => {
    if (!sessionUserRef.current) return;
    try {
      const resp = await fetch('/api/accounts/avatars', {
        credentials: 'include',
      });
      if (!resp.ok) return;
      const data = (await resp.json()) as {
        ok?: boolean;
        avatars?: Array<{
          id: string;
          googleUid?: string;
          username: string;
          displayName: string;
          avatarUrl?: string;
        }>;
      };
      if (data.ok && Array.isArray(data.avatars)) {
        setAvatarEntries(data.avatars);
      }
    } catch {
      // Non-fatal
    }
  }, []);

  useEffect(() => {
    if (!sessionUserId) return;
    void refreshAvatars();
    const timer = window.setInterval(() => {
      void refreshAvatars();
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [sessionUserId, refreshAvatars]);

  const resolveUserAvatar = useCallback(
    (query: { uid?: string | null; username?: string | null; name?: string | null }) => {
      const uid = (query.uid || '').trim();
      const uname = (query.username || '').trim().toLowerCase();
      const dname = (query.name || '').trim().toLowerCase();

      if (uid) {
        const byUid = avatarEntries.find((a) => a.id === uid || a.googleUid === uid);
        if (byUid) return byUid;
      }
      if (uname) {
        const byUname = avatarEntries.find((a) => a.username.toLowerCase() === uname);
        if (byUname) return byUname;
      }
      if (dname) {
        const byName = avatarEntries.find((a) => a.displayName.trim().toLowerCase() === dname);
        if (byName) return byName;
      }
      return null;
    },
    [avatarEntries]
  );

  const updateProfileAvatar = async (
    avatarDataUrl: string | null
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const resp = await fetch('/api/auth/avatar', {
        method: 'POST',
        headers: JSON_HEADERS,
        credentials: 'include',
        body: JSON.stringify({ avatarDataUrl: avatarDataUrl ?? '' }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        user?: AppSessionUser;
        error?: string;
      };
      if (!resp.ok || !data.user) {
        return { ok: false, error: data.error || 'Gagal menyimpan foto profil.' };
      }
      setSessionUser(data.user);
      void refreshAvatars();
      return { ok: true };
    } catch {
      return { ok: false, error: 'Tidak dapat terhubung ke server untuk menyimpan foto.' };
    }
  };

  const requestMenuAccess = async (
    route: LockableMenuRoute,
    reason?: string
  ): Promise<{ ok: boolean; error?: string; alreadyAllowed?: boolean }> => {
    try {
      const resp = await fetch('/api/menu-requests', {
        method: 'POST',
        headers: JSON_HEADERS,
        credentials: 'include',
        body: JSON.stringify({ route, reason: (reason || '').trim() }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        alreadyAllowed?: boolean;
        user?: AppSessionUser;
        error?: string;
      };
      if (!resp.ok) {
        return { ok: false, error: data.error || 'Gagal mengajukan akses menu.' };
      }
      if (data.user) {
        setSessionUser(data.user);
      }
      return { ok: true, alreadyAllowed: data.alreadyAllowed };
    } catch {
      return { ok: false, error: 'Tidak dapat terhubung ke server.' };
    }
  };

  const cancelMenuRequest = async (
    route: LockableMenuRoute
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const resp = await fetch(`/api/menu-requests/${encodeURIComponent(route)}/cancel`, {
        method: 'POST',
        headers: JSON_HEADERS,
        credentials: 'include',
        body: JSON.stringify({}),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        user?: AppSessionUser;
        error?: string;
      };
      if (!resp.ok) {
        return { ok: false, error: data.error || 'Gagal membatalkan pengajuan.' };
      }
      if (data.user) {
        setSessionUser(data.user);
      }
      return { ok: true };
    } catch {
      return { ok: false, error: 'Tidak dapat terhubung ke server.' };
    }
  };

  const role: UserRole = sessionUser?.role || 'karyawan';
  const isDirektur = role === 'direktur';
  const isAdmin = role === 'direktur' || role === 'admin';
  const canAccessFullMenu = isDirektur || isAdmin;
  const profile = sessionUser ? toCompatProfile(sessionUser) : null;
  const firebaseLinked = Boolean(firebaseUser && firebaseUser.emailVerified);

  const canAccessRoute = useCallback(
    (route: string): boolean => {
      if (!sessionUser) return false;
      if (sessionUser.role === 'direktur' || sessionUser.role === 'admin') return true;
      if (
        route === 'daily' ||
        route === 'corporate' ||
        route === 'utang' ||
        route === 'settings' ||
        route === 'guide'
      ) {
        return true;
      }
      return Boolean(
        Array.isArray(sessionUser.allowedMenus) &&
          sessionUser.allowedMenus.includes(route as LockableMenuRoute)
      );
    },
    [sessionUser]
  );

  const updateProfileInfo = async (payload: {
    displayName?: string;
    branch?: string;
    department?: string;
    preferences?: AppSessionUser['preferences'];
  }): Promise<{ ok: boolean; error?: string }> => {
    try {
      const resp = await fetch('/api/auth/profile', {
        method: 'PATCH',
        headers: JSON_HEADERS,
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const data = (await resp.json()) as { ok?: boolean; user?: AppSessionUser; error?: string };
      if (!resp.ok || !data.user) {
        return { ok: false, error: data.error || 'Gagal menyimpan perubahan profil.' };
      }
      setSessionUser(data.user);
      void refreshAvatars();
      return { ok: true };
    } catch {
      return { ok: false, error: 'Tidak dapat terhubung ke server.' };
    }
  };

  const changeUsername = async (
    newUsername: string,
    currentPassword: string
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const resp = await fetch('/api/auth/username', {
        method: 'POST',
        headers: JSON_HEADERS,
        credentials: 'include',
        body: JSON.stringify({ newUsername, currentPassword }),
      });
      const data = (await resp.json()) as { ok?: boolean; user?: AppSessionUser; error?: string };
      if (!resp.ok || !data.user) {
        return { ok: false, error: data.error || 'Gagal mengubah username.' };
      }
      setSessionUser(data.user);
      void refreshAvatars();
      return { ok: true };
    } catch {
      return { ok: false, error: 'Tidak dapat terhubung ke server.' };
    }
  };

  const linkGoogleAccountForVerification = async (): Promise<{ ok: boolean; error?: string }> => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const idToken = await cred.user.getIdToken(true);
      const resp = await fetch('/api/auth/email/link-google', {
        method: 'POST',
        headers: JSON_HEADERS,
        credentials: 'include',
        body: JSON.stringify({ idToken }),
      });
      const data = (await resp.json()) as { ok?: boolean; user?: AppSessionUser; error?: string };
      if (!resp.ok || !data.user) {
        return { ok: false, error: data.error || 'Gagal menghubungkan akun Gmail.' };
      }
      setSessionUser(data.user);
      void refreshAvatars();
      return { ok: true };
    } catch (err) {
      const f = formatGoogleAuthError(err);
      return { ok: false, error: f.message };
    }
  };

  const sendPasswordChangeOtp = async (): Promise<{
    ok: boolean;
    maskedEmail?: string;
    smtpConfigured?: boolean;
    error?: string;
  }> => {
    try {
      const resp = await fetch('/api/auth/email/send-verification', {
        method: 'POST',
        headers: JSON_HEADERS,
        credentials: 'include',
        body: JSON.stringify({}),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        maskedEmail?: string;
        smtpConfigured?: boolean;
        error?: string;
      };
      if (!resp.ok) {
        return {
          ok: false,
          smtpConfigured: data.smtpConfigured,
          error: data.error || 'Gagal mengirim kode verifikasi ke Gmail.',
        };
      }
      return { ok: true, maskedEmail: data.maskedEmail, smtpConfigured: true };
    } catch {
      return { ok: false, error: 'Tidak dapat terhubung ke server.' };
    }
  };

  const changePassword = async (params: {
    newPassword: string;
    currentPassword?: string;
    otpCode?: string;
    useGooglePopup?: boolean;
  }): Promise<{ ok: boolean; message?: string; error?: string }> => {
    try {
      let googleIdToken: string | undefined;
      if (params.useGooglePopup) {
        const provider = sessionUser?.googleEmail
          ? createGoogleProvider({ loginHint: sessionUser.googleEmail })
          : googleProvider;
        const cred = await signInWithPopup(auth, provider);
        googleIdToken = await cred.user.getIdToken(true);
      }
      const resp = await fetch('/api/auth/password/change', {
        method: 'POST',
        headers: JSON_HEADERS,
        credentials: 'include',
        body: JSON.stringify({
          newPassword: params.newPassword,
          currentPassword: params.currentPassword,
          otpCode: params.otpCode,
          googleIdToken,
        }),
      });
      const data = (await resp.json()) as { ok?: boolean; message?: string; error?: string };
      if (!resp.ok) {
        return { ok: false, error: data.error || 'Gagal mengganti password.' };
      }
      return { ok: true, message: data.message || 'Password berhasil diperbarui.' };
    } catch (err) {
      if (params.useGooglePopup) {
        return { ok: false, error: formatGoogleAuthError(err).message };
      }
      return { ok: false, error: 'Tidak dapat terhubung ke server.' };
    }
  };

  const requestPasswordResetOtp = async (identifier: string) => {
    try {
      const resp = await fetch('/api/auth/forgot-password/request', {
        method: 'POST',
        headers: JSON_HEADERS,
        credentials: 'include',
        body: JSON.stringify({ identifier }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        smtpConfigured?: boolean;
        message?: string;
        error?: string;
      };
      if (!resp.ok) {
        return { ok: false, smtpConfigured: data.smtpConfigured, error: data.error || 'Gagal mengirim kode reset.' };
      }
      return { ok: true, smtpConfigured: data.smtpConfigured, message: data.message };
    } catch {
      return { ok: false, error: 'Tidak dapat terhubung ke server.' };
    }
  };

  const confirmPasswordResetOtp = async (identifier: string, code: string, newPassword: string) => {
    try {
      const resp = await fetch('/api/auth/forgot-password/confirm', {
        method: 'POST',
        headers: JSON_HEADERS,
        credentials: 'include',
        body: JSON.stringify({ identifier, code, newPassword }),
      });
      const data = (await resp.json()) as { ok?: boolean; username?: string; message?: string; error?: string };
      if (!resp.ok) {
        return { ok: false, error: data.error || 'Gagal mereset password.' };
      }
      return { ok: true, username: data.username, message: data.message };
    } catch {
      return { ok: false, error: 'Tidak dapat terhubung ke server.' };
    }
  };

  const resetPasswordWithGoogle = async (newPassword: string) => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const idToken = await cred.user.getIdToken(true);
      const resp = await fetch('/api/auth/forgot-password/google-reset', {
        method: 'POST',
        headers: JSON_HEADERS,
        credentials: 'include',
        body: JSON.stringify({ idToken, newPassword }),
      });
      const data = (await resp.json()) as { ok?: boolean; username?: string; message?: string; error?: string };
      if (!resp.ok) {
        return { ok: false, error: data.error || 'Gagal mereset password dengan akun Google.' };
      }
      return { ok: true, username: data.username, message: data.message };
    } catch (err) {
      return { ok: false, error: formatGoogleAuthError(err).message };
    }
  };

  return (
    <AuthContext.Provider
      value={{
        sessionUser,
        profile,
        role,
        isDirektur,
        isAdmin,
        canAccessFullMenu,
        authReady,
        authLoading,
        authError,
        sessionExpiredNotice,
        pendingCount,
        firebaseUser,
        firebaseReady,
        firebaseLinked,
        googleAutoLinkStatus,
        googleAutoLinkMessage,
        loginWithCredentials,
        verifyGoogleForRegister,
        checkRegistrationStatus,
        registerWithGoogle,
        linkGoogleForSync,
        refreshPendingCount,
        refreshSessionUser,
        canAccessRoute,
        requestMenuAccess,
        cancelMenuRequest,
        syncFirestoreUserActive,
        updateProfileAvatar,
        resolveUserAvatar,
        refreshAvatars,
        updateSessionUserLocal: (u) => setSessionUser(u),
        updateProfileInfo,
        changeUsername,
        linkGoogleAccountForVerification,
        sendPasswordChangeOtp,
        changePassword,
        requestPasswordResetOtp,
        confirmPasswordResetOtp,
        resetPasswordWithGoogle,
        signOutUser,
        clearAuthError: () => setAuthError(null),
        clearExpiredNotice: () => setSessionExpiredNotice(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
