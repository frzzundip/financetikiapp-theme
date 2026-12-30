import { useMemo, useState, type FormEvent } from 'react';
import {
  ShieldCheck,
  Users,
  BarChart3,
  FileSpreadsheet,
  AlertCircle,
  Clock,
  Lock,
  User,
  Eye,
  EyeOff,
  CheckCircle2,
  RefreshCw,
  LogIn,
  UserPlus,
  Loader2,
  Mail,
  KeyRound,
  ArrowLeft,
} from 'lucide-react';
import { TikiLogo } from './TikiLogo';
import { HolidayLoginBadge, HolidayLoginHeroOverlay } from './HolidayDecorations';
import { LoginAnimatedBackdrop } from './LoginAnimatedBackdrop';
import { TikiMascotSvg } from './TikiMascotSvg';
import { MarqueeText } from './MarqueeText';
import { WeatherAmbientOverlay } from './WeatherAmbientOverlay';
import { LiveClockWeatherWidget } from './LiveClockWeatherWidget';
import { useLiveWeatherClock } from '../hooks/useLiveWeatherClock';
import { getActiveHolidayTheme } from '../lib/holidayTheme';
import { getHolidayTitleFontClass, getThemeOrnaments } from '../lib/mascotAssets';
import { useAuth } from '../context/AuthContext';
import type { AppSessionUser } from '../types/finance';

type AuthTab = 'login' | 'register';

export function LoginView() {
  const {
    loginWithCredentials,
    verifyGoogleForRegister,
    checkRegistrationStatus,
    registerWithGoogle,
    requestPasswordResetOtp,
    confirmPasswordResetOtp,
    resetPasswordWithGoogle,
    authLoading,
    authError,
    sessionExpiredNotice,
    clearAuthError,
    clearExpiredNotice,
  } = useAuth();

  const [tab, setTab] = useState<AuthTab>('login');
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotMode, setForgotMode] = useState<'google' | 'otp'>('google');
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [forgotCode, setForgotCode] = useState('');
  const [forgotNewPw, setForgotNewPw] = useState('');
  const [forgotConfirmPw, setForgotConfirmPw] = useState('');
  const [forgotOtpSent, setForgotOtpSent] = useState(false);
  const [forgotBusy, setForgotBusy] = useState(false);
  const [forgotFeedback, setForgotFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  // Login form state
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPw, setShowLoginPw] = useState(false);

  // Registration state (Google verification -> Username & Password -> Pending approval)
  const [verifiedGoogle, setVerifiedGoogle] = useState<{
    uid: string;
    email: string;
    displayName: string;
    photoURL?: string;
    idToken: string;
  } | null>(null);
  const [regDisplayName, setRegDisplayName] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPw, setRegConfirmPw] = useState('');
  const [showRegPw, setShowRegPw] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);
  const [pendingAccount, setPendingAccount] = useState<AppSessionUser | null>(null);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    clearAuthError();
    clearExpiredNotice();
    await loginWithCredentials(loginUsername, loginPassword);
  };

  const handleRequestForgotOtp = async () => {
    setForgotFeedback(null);
    if (!forgotIdentifier.trim()) {
      setForgotFeedback({ tone: 'error', text: 'Masukkan username atau alamat Gmail terdaftar terlebih dahulu.' });
      return;
    }
    setForgotBusy(true);
    const res = await requestPasswordResetOtp(forgotIdentifier.trim());
    setForgotBusy(false);
    if (!res.ok) {
      setForgotFeedback({ tone: 'error', text: res.error || 'Gagal mengirim kode verifikasi ke Gmail.' });
      return;
    }
    setForgotOtpSent(true);
    setForgotFeedback({
      tone: 'success',
      text: res.message || 'Kode verifikasi 6 digit telah dikirim ke Gmail Anda jika terdaftar.',
    });
  };

  const handleConfirmForgotOtp = async (e: FormEvent) => {
    e.preventDefault();
    setForgotFeedback(null);
    if (forgotNewPw.length < 6) {
      setForgotFeedback({ tone: 'error', text: 'Password baru minimal 6 karakter.' });
      return;
    }
    if (forgotNewPw !== forgotConfirmPw) {
      setForgotFeedback({ tone: 'error', text: 'Konfirmasi password baru tidak cocok.' });
      return;
    }
    setForgotBusy(true);
    const res = await confirmPasswordResetOtp(forgotIdentifier.trim(), forgotCode.trim(), forgotNewPw);
    setForgotBusy(false);
    if (!res.ok) {
      setForgotFeedback({ tone: 'error', text: res.error || 'Gagal mereset password.' });
      return;
    }
    if (res.username) setLoginUsername(res.username);
    setForgotFeedback({ tone: 'success', text: res.message || 'Password berhasil direset. Silakan masuk.' });
    setForgotCode('');
    setForgotNewPw('');
    setForgotConfirmPw('');
    setForgotOtpSent(false);
  };

  const handleGoogleForgotReset = async (e: FormEvent) => {
    e.preventDefault();
    setForgotFeedback(null);
    if (forgotNewPw.length < 6) {
      setForgotFeedback({ tone: 'error', text: 'Password baru minimal 6 karakter.' });
      return;
    }
    if (forgotNewPw !== forgotConfirmPw) {
      setForgotFeedback({ tone: 'error', text: 'Konfirmasi password baru tidak cocok.' });
      return;
    }
    setForgotBusy(true);
    const res = await resetPasswordWithGoogle(forgotNewPw);
    setForgotBusy(false);
    if (!res.ok) {
      setForgotFeedback({ tone: 'error', text: res.error || 'Gagal mereset password dengan akun Google.' });
      return;
    }
    if (res.username) setLoginUsername(res.username);
    setForgotFeedback({ tone: 'success', text: res.message || 'Password berhasil direset. Silakan masuk.' });
    setForgotNewPw('');
    setForgotConfirmPw('');
  };

  const handleVerifyGoogle = async () => {
    setRegError(null);
    setStatusMessage(null);
    clearAuthError();
    const res = await verifyGoogleForRegister();
    if (!res.ok || !res.data) return;
    if (res.data.existingAccount) {
      setPendingAccount(res.data.existingAccount);
      setVerifiedGoogle({
        uid: res.data.uid,
        email: res.data.email,
        displayName: res.data.displayName,
        photoURL: res.data.photoURL,
        idToken: res.data.idToken,
      });
      return;
    }
    setPendingAccount(null);
    setVerifiedGoogle({
      uid: res.data.uid,
      email: res.data.email,
      displayName: res.data.displayName,
      photoURL: res.data.photoURL,
      idToken: res.data.idToken,
    });
    setRegDisplayName(res.data.displayName);
    const suggested = res.data.email
      .split('@')[0]
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, '')
      .slice(0, 20);
    if (suggested) {
      setRegUsername(suggested.startsWith('plw.') ? suggested : `plw.${suggested}`);
    }
  };

  const handleRegisterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setRegError(null);
    clearAuthError();
    if (!verifiedGoogle) {
      setRegError('Silakan verifikasi akun Google Anda terlebih dahulu.');
      return;
    }
    const cleanUsername = regUsername.trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,32}$/.test(cleanUsername)) {
      setRegError('Username 3–32 karakter (hanya huruf, angka, titik, garis bawah, atau strip).');
      return;
    }
    if (regPassword.length < 6) {
      setRegError('Password minimal 6 karakter.');
      return;
    }
    if (regPassword !== regConfirmPw) {
      setRegError('Konfirmasi password tidak cocok.');
      return;
    }

    const res = await registerWithGoogle({
      idToken: verifiedGoogle.idToken,
      username: cleanUsername,
      password: regPassword,
      displayName: regDisplayName.trim() || verifiedGoogle.displayName,
    });
    if (res.ok && res.account) {
      setPendingAccount(res.account);
      setRegPassword('');
      setRegConfirmPw('');
      setStatusMessage(
        res.message ||
          'Pendaftaran berhasil dikirim. Status Anda menunggu izin akses dari DIREKTUR TIKI PLW.'
      );
    } else if (res.account) {
      setPendingAccount(res.account);
    }
  };

  const handleCheckApprovalStatus = async () => {
    setCheckingStatus(true);
    setStatusMessage(null);
    try {
      const res = await checkRegistrationStatus(verifiedGoogle?.idToken);
      if (res.ok && res.account) {
        setPendingAccount(res.account);
        if (res.account.status === 'approved') {
          setStatusMessage(
            `Akses telah diizinkan! Silakan masuk melalui tab Masuk menggunakan username "${res.account.username}".`
          );
        } else if (res.account.status === 'pending') {
          setStatusMessage('Status masih menunggu izin akses dari DIREKTUR TIKI PLW.');
        } else if (res.account.status === 'rejected') {
          setStatusMessage('Permintaan akses akun Anda ditolak oleh DIREKTUR TIKI PLW.');
        } else {
          setStatusMessage('Akses akun Anda saat ini dinonaktifkan.');
        }
      } else if (res.error) {
        setRegError(res.error);
      }
    } finally {
      setCheckingStatus(false);
    }
  };

  const switchTab = (next: AuthTab) => {
    setTab(next);
    clearAuthError();
    setRegError(null);
    setStatusMessage(null);
  };

  const holidayTheme = useMemo(() => getActiveHolidayTheme(), []);
  const liveWeather = useLiveWeatherClock();
  const titleFontClass = getHolidayTitleFontClass(holidayTheme);
  const ornaments = getThemeOrnaments(holidayTheme);
  const isHoliday = holidayTheme.isHoliday !== false;

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-12 relative overflow-x-clip">
      {/* Persistent top-right live clock, date & location weather */}
      <div className="fixed top-3 right-3 sm:top-4 sm:right-4 z-40">
        <LiveClockWeatherWidget state={liveWeather} variant="login" />
      </div>

      {/* Left Brand Hero Panel with 15-second looping themed backdrop */}
      <div className="relative hidden lg:flex lg:col-span-7 flex-col justify-between overflow-hidden bg-[#001B54]">
        <LoginAnimatedBackdrop theme={holidayTheme} />
        <WeatherAmbientOverlay
          atmosphere={liveWeather.descriptor.atmosphere}
          hasWeather={Boolean(liveWeather.weather)}
          subtle
        />
        <HolidayLoginHeroOverlay theme={holidayTheme} />

        <div
          className="relative z-10 h-1.5 w-full tiki-gradient-flow"
          style={{ background: holidayTheme.accentGradientStyle }}
        />

        <div className="relative z-10 flex flex-col justify-between flex-1 p-10 xl:p-14">
          <div className="flex items-center justify-between gap-4">
            <TikiLogo variant="dark" size="lg" showSubtitle />
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold tracking-wide shadow-sm ${
                isHoliday ? 'tiki-pop-pulse' : ''
              } ${holidayTheme.badgeClass}`}
            >
              {holidayTheme.badgeText}
            </span>
          </div>

          <div className="max-w-2xl my-auto py-6">
            <div className="flex items-end justify-between gap-6 mb-6">
              <div className="min-w-0 flex-1">
                <p className={`text-xs font-semibold tracking-[0.14em] uppercase mb-3 ${holidayTheme.titleClass}`}>
                  Sistem Keuangan Terpadu · {holidayTheme.sidebarChip}
                </p>
                <h1 className={`font-extrabold text-white tracking-tight uppercase space-y-1.5 ${titleFontClass}`}>
                  <span className="block text-2xl xl:text-[2.1rem] leading-tight drop-shadow-sm">
                    DATABASE &amp; LAPORAN KEUANGAN
                  </span>
                  <span className={`block text-xl xl:text-[1.6rem] leading-tight ${holidayTheme.titleClass}`}>
                    PT TIKI IRHANA BERKAH
                  </span>
                </h1>
              </div>
              {/* Hero 3D Mas TIKI mascot (switches costume per holiday/month!) */}
              <div className="shrink-0 hidden xl:flex items-center justify-center">
                <TikiMascotSvg
                  route="dashboard"
                  theme={holidayTheme}
                  slot="login"
                  size="lg"
                  className="tiki-mascot-bob scale-125 drop-shadow-[0_12px_20px_rgba(0,0,0,0.45)]"
                />
              </div>
            </div>

            <p className="text-sm xl:text-base text-white/90 leading-relaxed mb-8 max-w-xl">
              Catat pemasukan dan pengeluaran harian Agen Utama Kota Palu secara langsung, lalu pantau rekap Sub Agen, Corporate, Utang, bulanan, dan tahunan.
            </p>

            <div className="grid grid-cols-3 gap-6 border-t border-white/20 pt-6">
              <div>
                <div className="flex items-center gap-2 text-white font-semibold text-sm mb-1">
                  <FileSpreadsheet className="w-4 h-4 text-sky-300" />
                  <span>Laporan Harian</span>
                </div>
                <p className="text-xs text-white/80 leading-relaxed">
                  Spreadsheet live update dengan catatan jam sesuai lokasi akun.
                </p>
              </div>
              <div>
                <div className="flex items-center gap-2 text-white font-semibold text-sm mb-1">
                  <BarChart3 className="w-4 h-4 text-amber-300" />
                  <span>Rekap Terpadu</span>
                </div>
                <p className="text-xs text-white/80 leading-relaxed">
                  Rekap Sub Agen, Utang, bulanan, tahunan, dan diagram bulat terpadu.
                </p>
              </div>
              <div>
                <div className="flex items-center gap-2 text-white font-semibold text-sm mb-1">
                  <ShieldCheck className="w-4 h-4 text-emerald-300" />
                  <span>Izin Direktur</span>
                </div>
                <p className="text-xs text-white/80 leading-relaxed">
                  Setiap akun karyawan baru wajib disetujui oleh Direktur TIKI PLW.
                </p>
              </div>
            </div>
          </div>

          {/* National TIKI brand footer strip paired with official ornament stickers */}
          <div className="space-y-2.5 pt-8">
            <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] font-semibold tracking-wide text-white/80">
              <span>#PaketmuDuniaku · TIKI Lebih Mudah Kirim Paket</span>
              <span className="text-white/65">Medan · Jakarta · Surabaya · Bali · Makassar · Palu</span>
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-white/15 pt-3.5">
              <div className="flex items-center gap-3">
                <span className="text-xs text-white/85">© {new Date().getFullYear()} by Fariz Naim · Kota Palu</span>
              </div>
              <div className="flex items-center gap-2.5">
                {ornaments.map((orn) => (
                  <img
                    key={orn.src}
                    src={orn.src}
                    alt={orn.alt}
                    referrerPolicy="no-referrer"
                    className="h-6 w-auto object-contain opacity-90"
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Authentication Panel (themed ambient background + frosted elevated card) */}
      <div
        className="relative col-span-1 lg:col-span-5 flex flex-col justify-center px-5 sm:px-10 lg:px-8 xl:px-12 py-8 overflow-y-auto overflow-x-hidden"
        style={{
          background: `radial-gradient(ellipse 80% 50% at 90% 10%, ${holidayTheme.palette.primary}26 0%, transparent 65%),
                       radial-gradient(ellipse 70% 50% at 10% 95%, ${holidayTheme.palette.secondary}24 0%, transparent 65%),
                       linear-gradient(180deg, ${holidayTheme.palette.light} 0%, #F4F6FA 55%, ${holidayTheme.palette.light} 100%)`,
        }}
      >
        {/* Subtle floating aurora glow behind auth card */}
        <div
          className={`pointer-events-none absolute -top-16 -right-16 w-56 h-56 rounded-full blur-3xl ${
            isHoliday ? 'tiki-aurora-drift opacity-28' : 'opacity-18'
          }`}
          style={{ background: holidayTheme.palette.primary }}
          aria-hidden="true"
        />
        <div
          className={`pointer-events-none absolute -bottom-16 -left-16 w-52 h-52 rounded-full blur-3xl ${
            isHoliday ? 'tiki-aurora-drift-delay opacity-24' : 'opacity-14'
          }`}
          style={{ background: holidayTheme.palette.secondary }}
          aria-hidden="true"
        />

        <div className="relative z-10 w-full max-w-md mx-auto tiki-enter-dashboard">
          <div className="lg:hidden mb-5 flex items-center justify-between">
            <TikiLogo variant="light" size="md" showSubtitle />
          </div>

          <HolidayLoginBadge theme={holidayTheme} mode={tab} />

          {/* Frosted elevated auth card */}
          <div className={`bg-white/92 backdrop-blur-md rounded-2xl border border-slate-200/80 shadow-xl overflow-hidden ${holidayTheme.loginCardBorderClass}`}>
            <div
              className="h-1 w-full tiki-gradient-flow"
              style={{ background: holidayTheme.accentGradientStyle }}
              aria-hidden="true"
            />
            <div className="p-6 sm:p-7">
              <div className="mb-5">
                <div className="hidden lg:block mb-4">
                  <TikiLogo variant="light" size="md" />
                </div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight mb-1">
                  Masuk ke Finance TIKI PLW
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Akses aplikasi hanya terbuka untuk akun resmi menggunakan username dan password yang terdaftar dan diizinkan.
                </p>
              </div>

              {/* Session Expired Banner */}
              {sessionExpiredNotice && (
                <div className="mb-5 flex items-start gap-2.5 p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs">
                  <Clock className="w-4 h-4 mt-0.5 shrink-0 text-amber-600" />
                  <div className="flex-1">
                    <p className="font-semibold leading-snug">{sessionExpiredNotice}</p>
                    <button
                      type="button"
                      onClick={clearExpiredNotice}
                      className="text-[11px] text-amber-700 underline mt-1 cursor-pointer"
                    >
                      Tutup pesan
                    </button>
                  </div>
                </div>
              )}

              {/* Mode Tabs: Login / Daftar */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100/90 border border-slate-200 mb-5">
                <button
                  type="button"
                  onClick={() => switchTab('login')}
                  className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    tab === 'login'
                      ? `${holidayTheme.loginTabActiveClass} shadow-sm`
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Masuk Akun
                </button>
                <button
                  type="button"
                  onClick={() => switchTab('register')}
                  className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    tab === 'register'
                      ? `${holidayTheme.loginTabActiveClass} shadow-sm`
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Daftar Karyawan
                </button>
              </div>

          {/* Error Banner */}
          {(authError || regError) && (
            <div className="mb-5 flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-600" />
              <div className="flex-1">
                <p className="font-medium leading-snug">{regError || authError}</p>
                <button
                  type="button"
                  onClick={() => {
                    clearAuthError();
                    setRegError(null);
                  }}
                  className="text-[11px] text-red-700 underline mt-1 cursor-pointer"
                >
                  Tutup pesan
                </button>
              </div>
            </div>
          )}

          {/* ================= LOGIN TAB ================= */}
          {tab === 'login' && !forgotOpen && (
            <form key="tab-login" onSubmit={handleLoginSubmit} className="space-y-4 tiki-enter-daily">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Username
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    autoComplete="username"
                    value={loginUsername}
                    onChange={(e) => setLoginUsername(e.target.value)}
                    placeholder="Contoh: plw.nama"
                    className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:ring-2 focus:ring-[#0040C0]/15 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotOpen(true);
                      setForgotIdentifier(loginUsername.trim());
                      setForgotFeedback(null);
                      clearAuthError();
                    }}
                    className="text-[11px] font-semibold text-[#0040C0] hover:text-[#002B7F] hover:underline cursor-pointer"
                  >
                    Lupa Password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showLoginPw ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Masukkan password Anda"
                    className="w-full pl-9 pr-10 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:ring-2 focus:ring-[#0040C0]/15 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPw((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label={showLoginPw ? 'Sembunyikan password' : 'Lihat password'}
                  >
                    {showLoginPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={authLoading}
                className={`relative overflow-hidden w-full flex items-center justify-center gap-2 px-5 py-3 rounded-lg disabled:opacity-60 text-white font-bold text-sm transition-all cursor-pointer shadow-md hover:brightness-110 ${holidayTheme.loginTabActiveClass}`}
              >
                <span
                  aria-hidden="true"
                  className="tiki-ad-sheen pointer-events-none absolute inset-y-0 left-0 w-1/3 opacity-25"
                  style={{
                    background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.75), transparent)',
                  }}
                />
                {authLoading ? (
                  <Loader2 className="relative z-10 w-4 h-4 animate-spin" />
                ) : (
                  <LogIn className="relative z-10 w-4 h-4" />
                )}
                <span className="relative z-10">{authLoading ? 'Memverifikasi...' : 'Masuk'}</span>
              </button>

              <p className="text-[11px] text-slate-500 text-center pt-1">
                Sesi login akan berakhir jika web tidak digunakan selama lebih dari 6 jam.
              </p>
            </form>
          )}

          {/* ================= FORGOT PASSWORD FLOW ================= */}
          {tab === 'login' && forgotOpen && (
            <div key="tab-forgot" className="space-y-4 tiki-enter-daily">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4 text-[#0040C0]" />
                  Pemulihan Password
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setForgotOpen(false);
                    setForgotFeedback(null);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Kembali Masuk
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setForgotMode('google');
                    setForgotFeedback(null);
                  }}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    forgotMode === 'google' ? 'bg-[#0040C0] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Akun Google
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setForgotMode('otp');
                    setForgotFeedback(null);
                  }}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    forgotMode === 'otp' ? 'bg-[#0040C0] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Kode OTP Gmail
                </button>
              </div>

              {forgotFeedback && (
                <div
                  className={`flex items-start gap-2 p-3 rounded-lg border text-xs ${
                    forgotFeedback.tone === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-red-50 border-red-200 text-red-800'
                  }`}
                >
                  {forgotFeedback.tone === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  )}
                  <span className="leading-snug">{forgotFeedback.text}</span>
                </div>
              )}

              {forgotMode === 'google' ? (
                <form onSubmit={handleGoogleForgotReset} className="space-y-3">
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Masukkan password baru, lalu verifikasi kepemilikan Gmail yang terhubung ke akun Anda melalui jendela Google.
                  </p>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={forgotNewPw}
                    onChange={(e) => setForgotNewPw(e.target.value)}
                    placeholder="Password baru (min. 6 karakter)"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:ring-2 focus:ring-[#0040C0]/15 focus:outline-none"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={forgotConfirmPw}
                    onChange={(e) => setForgotConfirmPw(e.target.value)}
                    placeholder="Ulangi password baru"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:ring-2 focus:ring-[#0040C0]/15 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={forgotBusy}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0040C0] hover:bg-[#002B7F] disabled:opacity-60 text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    {forgotBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
                    Verifikasi Google & Reset Password
                  </button>
                </form>
              ) : (
                <form onSubmit={handleConfirmForgotOtp} className="space-y-3">
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-slate-700">
                      Username atau Alamat Gmail Terdaftar
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        required
                        value={forgotIdentifier}
                        onChange={(e) => setForgotIdentifier(e.target.value)}
                        placeholder="plw.nama / nama@gmail.com"
                        className="flex-1 min-w-0 px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={forgotBusy}
                        onClick={() => void handleRequestForgotOtp()}
                        className="px-3 py-2 rounded-lg bg-[#002B7F] hover:bg-[#0040C0] disabled:opacity-60 text-white text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {forgotOtpSent ? 'Kirim Ulang' : 'Kirim OTP'}
                      </button>
                    </div>
                  </div>

                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    maxLength={6}
                    value={forgotCode}
                    onChange={(e) => setForgotCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Kode OTP 6 digit dari Gmail"
                    className="w-full px-3.5 py-2.5 text-sm font-mono tracking-[0.2em] rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:outline-none"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={forgotNewPw}
                    onChange={(e) => setForgotNewPw(e.target.value)}
                    placeholder="Password baru (min. 6 karakter)"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:outline-none"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={forgotConfirmPw}
                    onChange={(e) => setForgotConfirmPw(e.target.value)}
                    placeholder="Ulangi password baru"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={forgotBusy}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0040C0] hover:bg-[#002B7F] disabled:opacity-60 text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    {forgotBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                    Konfirmasi & Reset Password
                  </button>
                </form>
              )}
            </div>
          )}

          {/* ================= REGISTER TAB ================= */}
          {tab === 'register' && (
            <div key="tab-register" className="space-y-4 tiki-enter-corporate">
              {pendingAccount ? (
                <div className="p-5 rounded-xl border border-slate-200 bg-slate-50 space-y-4">
                  <div className="flex items-start gap-3">
                    {pendingAccount.status === 'approved' ? (
                      <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                    ) : pendingAccount.status === 'pending' ? (
                      <Clock className="w-6 h-6 text-amber-500 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-6 h-6 text-red-600 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-slate-900">
                        {pendingAccount.status === 'approved'
                          ? 'Akun Sudah Diizinkan'
                          : pendingAccount.status === 'pending'
                            ? 'Menunggu Izin Akses dari DIREKTUR TIKI PLW'
                            : pendingAccount.status === 'rejected'
                              ? 'Pendaftaran Ditolak'
                              : 'Akses Akun Dinonaktifkan'}
                      </h3>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                        {pendingAccount.status === 'approved'
                          ? `Akun karyawan Anda (${pendingAccount.username}) telah disetujui. Silakan login menggunakan username dan password yang Anda buat.`
                          : pendingAccount.status === 'pending'
                            ? `Pendaftaran Anda dengan username "${pendingAccount.username}" telah terkirim ke notifikasi DIREKTUR TIKI PLW. Anda baru dapat login setelah tombol "Izinkan" diklik.`
                            : 'Silakan hubungi DIREKTUR TIKI PLW untuk informasi lebih lanjut.'}
                      </p>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-lg p-3 text-xs space-y-1">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Username</span>
                      <span className="font-mono font-bold text-slate-900">{pendingAccount.username}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Email Google</span>
                      <span className="text-slate-700 min-w-0 flex-1 text-right">
                        <MarqueeText>{pendingAccount.googleEmail || '—'}</MarqueeText>
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Status</span>
                      <span
                        className={`font-semibold ${
                          pendingAccount.status === 'approved'
                            ? 'text-emerald-700'
                            : pendingAccount.status === 'pending'
                              ? 'text-amber-700'
                              : 'text-red-700'
                        }`}
                      >
                        {pendingAccount.status === 'approved'
                          ? 'Diizinkan'
                          : pendingAccount.status === 'pending'
                            ? 'Menunggu Izin DIREKTUR TIKI PLW'
                            : pendingAccount.status === 'rejected'
                              ? 'Ditolak'
                              : 'Dinonaktifkan'}
                      </span>
                    </div>
                  </div>

                  {statusMessage && (
                    <p className="text-xs font-medium text-[#002B7F] bg-blue-50 border border-blue-200 rounded-lg px-3 py-2">
                      {statusMessage}
                    </p>
                  )}

                  <div className="flex flex-wrap gap-2">
                    {pendingAccount.status === 'approved' ? (
                      <button
                        type="button"
                        onClick={() => {
                          setLoginUsername(pendingAccount.username);
                          switchTab('login');
                        }}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#0040C0] hover:bg-[#002B7F] text-white cursor-pointer"
                      >
                        <LogIn className="w-3.5 h-3.5" />
                        Lanjut ke Halaman Masuk
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={checkingStatus}
                        onClick={() => void handleCheckApprovalStatus()}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#0040C0] hover:bg-[#002B7F] text-white disabled:opacity-60 cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${checkingStatus ? 'animate-spin' : ''}`} />
                        Cek Status Izin
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => switchTab('login')}
                      className="px-4 py-2.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Kembali
                    </button>
                  </div>
                </div>
              ) : !verifiedGoogle ? (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 text-xs text-slate-700 space-y-1.5">
                    <p className="font-bold text-[#002B7F]">Langkah 1 dari 2: Verifikasi Akun Google</p>
                    <p className="leading-relaxed">
                      Setiap karyawan wajib mendaftar menggunakan akun Google terlebih dahulu, kemudian membuat username dan password. Setelah mendaftar, akun harus menunggu izin dari <strong>DIREKTUR TIKI PLW</strong> sebelum bisa digunakan untuk login.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleVerifyGoogle()}
                    disabled={authLoading}
                    className="w-full flex items-center justify-center gap-3 px-5 py-3.5 rounded-lg bg-white hover:bg-slate-50 border-2 border-slate-300 hover:border-[#0040C0] disabled:opacity-60 text-slate-800 font-semibold text-sm transition-colors cursor-pointer"
                  >
                    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                      />
                    </svg>
                    <span>{authLoading ? 'Memverifikasi...' : 'Daftar dengan Akun Google'}</span>
                  </button>
                </div>
              ) : (
                <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                  <div className="flex items-center gap-2.5 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">Akun Google Terverifikasi</p>
                      <p className="text-[11px] text-emerald-700">
                        <MarqueeText>{verifiedGoogle.email}</MarqueeText>
                      </p>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nama Lengkap
                    </label>
                    <input
                      type="text"
                      required
                      value={regDisplayName}
                      onChange={(e) => setRegDisplayName(e.target.value)}
                      placeholder="Nama karyawan"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Buat Username
                    </label>
                    <input
                      type="text"
                      required
                      value={regUsername}
                      onChange={(e) => setRegUsername(e.target.value.toLowerCase())}
                      placeholder="Contoh: plw.budi"
                      className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:outline-none"
                    />
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      3–32 karakter (huruf kecil, angka, titik, garis bawah, strip).
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Buat Password
                    </label>
                    <div className="relative">
                      <input
                        type={showRegPw ? 'text' : 'password'}
                        required
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Minimal 6 karakter"
                        className="w-full px-3 pr-10 py-2 text-sm rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPw((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                        aria-label={showRegPw ? 'Sembunyikan password' : 'Lihat password'}
                      >
                        {showRegPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Ulangi Password
                    </label>
                    <input
                      type={showRegPw ? 'text' : 'password'}
                      required
                      value={regConfirmPw}
                      onChange={(e) => setRegConfirmPw(e.target.value)}
                      placeholder="Ulangi password"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={authLoading}
                    className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#0040C0] hover:bg-[#002B7F] disabled:opacity-60 text-white font-semibold text-sm transition-colors cursor-pointer"
                  >
                    {authLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <UserPlus className="w-4 h-4" />
                    )}
                    <span>{authLoading ? 'Mengirim Pendaftaran...' : 'Daftar & Minta Izin Akses'}</span>
                  </button>
                </form>
              )}
            </div>
          )}

              {/* Role Overview Cards */}
              <div className="mt-6 pt-5 border-t border-slate-200/80 space-y-2.5">
                <p className="text-[11px] font-semibold text-slate-500">
                  Pembagian Hak Akses Pengguna
                </p>

                <div className="p-3 rounded-xl bg-slate-50/90 border border-slate-200/80 flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-[#0040C0]/10 text-[#0040C0] flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-slate-900">Direktur &amp; Admin Penuh</h3>
                    <p className="text-[11px] text-slate-600 leading-relaxed mt-0.5">
                      Akses penuh seluruh menu termasuk Dasbor, Rekap Sub Agen, Bulanan, dan Tahunan. Direktur mengelola izin akun karyawan baru.
                    </p>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50/90 border border-slate-200/80 flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-[#DC2626]/10 text-[#DC2626] flex items-center justify-center shrink-0">
                    <Users className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-slate-900">Karyawan Operasional</h3>
                    <p className="text-[11px] text-slate-600 leading-relaxed mt-0.5">
                      Daftar dengan Google lalu menunggu izin Direktur. Akses pada Laporan Keuangan Harian, Utang Harian, dan Pengiriman Corporate.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <p className="mt-5 text-center text-[11px] text-slate-500">
            © {new Date().getFullYear()} by Fariz Naim · PT. TIKI IRHANA BERKAH
          </p>
        </div>
      </div>
    </div>
  );
}
