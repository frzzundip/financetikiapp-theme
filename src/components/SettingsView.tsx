import { useEffect, useState } from 'react';
import {
  User,
  Shield,
  SlidersHorizontal,
  Info,
  Camera,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Mail,
  KeyRound,
  LogOut,
  Bell,
  Clock,
  CloudSun,
  CalendarDays,
  Lock,
  Eye,
  EyeOff,
  Check,
  Building2,
  Download,
  Upload,
  Database,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { InitialsAvatar } from './UserAvatarChip';
import { MarqueeText } from './MarqueeText';
import { getActiveHolidayTheme } from '../lib/holidayTheme';
import type { LiveWeatherState } from '../hooks/useLiveWeatherClock';
import type { PaymentMethod } from '../types/finance';
import {
  exportFullBackupServer,
  restoreFullBackupServer,
  type FullBackupPayload,
} from '../lib/serverSync';

type SettingsTab = 'profil' | 'keamanan' | 'preferensi' | 'akses';

const PAYMENT_METHODS: PaymentMethod[] = [
  'Tunai / Kas',
  'Transfer Bank',
  'QRIS',
  'Giro / Cek',
  'Tempo Korporat',
];

interface SettingsViewProps {
  liveWeather: LiveWeatherState;
  onEditAvatar: () => void;
  onOpenApprovals?: () => void;
  onOpenGuide: () => void;
  onToast: (message: string, tone?: 'success' | 'error') => void;
}

export function SettingsView({
  liveWeather,
  onEditAvatar,
  onOpenApprovals,
  onOpenGuide,
  onToast,
}: SettingsViewProps) {
  const {
    sessionUser,
    role,
    isDirektur,
    isAdmin,
    pendingCount,
    updateProfileInfo,
    changeUsername,
    linkGoogleAccountForVerification,
    sendPasswordChangeOtp,
    changePassword,
    signOutUser,
  } = useAuth();

  const holidayTheme = getActiveHolidayTheme();
  const [activeTab, setActiveTab] = useState<SettingsTab>('profil');
  const [smtpConfigured, setSmtpConfigured] = useState<boolean | null>(null);
  const [sessionIdleHours, setSessionIdleHours] = useState(6);
  const [exportingBackup, setExportingBackup] = useState(false);
  const [restoringBackup, setRestoringBackup] = useState(false);

  // Profile form state
  const [displayName, setDisplayName] = useState(sessionUser?.displayName || '');
  const [branch, setBranch] = useState(sessionUser?.branch || 'Agen Utama Kota Palu');
  const [department, setDepartment] = useState(sessionUser?.department || 'Operasional Cabang');
  const [savingProfile, setSavingProfile] = useState(false);

  // Username form state
  const [newUsername, setNewUsername] = useState(sessionUser?.username || '');
  const [usernamePassword, setUsernamePassword] = useState('');
  const [savingUsername, setSavingUsername] = useState(false);

  // Password form state
  const [pwMethod, setPwMethod] = useState<'current' | 'otp' | 'google'>('current');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSentTo, setOtpSentTo] = useState<string | null>(null);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [savingPw, setSavingPw] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [linkingGoogle, setLinkingGoogle] = useState(false);

  // Preferences state
  const [defaultPaymentMethod, setDefaultPaymentMethod] = useState<PaymentMethod>(
    sessionUser?.preferences?.defaultPaymentMethod || 'Tunai / Kas'
  );
  const [autoSyncCorporateNotes, setAutoSyncCorporateNotes] = useState<boolean>(
    sessionUser?.preferences?.autoSyncCorporateNotes ?? true
  );
  const [weatherThemeEnabled, setWeatherThemeEnabled] = useState<boolean>(
    sessionUser?.preferences?.weatherThemeEnabled ?? true
  );
  const [savingPrefs, setSavingPrefs] = useState(false);

  // Inline feedback banner
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!sessionUser) return;
    setDisplayName(sessionUser.displayName || '');
    setBranch(sessionUser.branch || 'Agen Utama Kota Palu');
    setDepartment(sessionUser.department || 'Operasional Cabang');
    setNewUsername(sessionUser.username || '');
    setDefaultPaymentMethod(sessionUser.preferences?.defaultPaymentMethod || 'Tunai / Kas');
    setAutoSyncCorporateNotes(sessionUser.preferences?.autoSyncCorporateNotes ?? true);
    setWeatherThemeEnabled(sessionUser.preferences?.weatherThemeEnabled ?? true);
  }, [sessionUser]);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/capabilities', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { smtpConfigured?: boolean; sessionIdleHours?: number } | null) => {
        if (!active || !d) return;
        setSmtpConfigured(Boolean(d.smtpConfigured));
        if (typeof d.sessionIdleHours === 'number') setSessionIdleHours(d.sessionIdleHours);
      })
      .catch(() => {
        if (active) setSmtpConfigured(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (!sessionUser) return null;

  const avatarSrc = (sessionUser.avatarUrl || sessionUser.googleAvatarUrl || '').trim();
  const roleLabel =
    role === 'direktur'
      ? 'Direktur TIKI PLW'
      : role === 'admin'
        ? 'Admin Akses Penuh'
        : 'Karyawan Operasional';

  const tabs: Array<{ id: SettingsTab; label: string; icon: typeof User }> = [
    { id: 'profil', label: 'Profil', icon: User },
    { id: 'keamanan', label: 'Akun & Keamanan', icon: Shield },
    { id: 'preferensi', label: 'Preferensi', icon: SlidersHorizontal },
    { id: 'akses', label: 'Info & Akses', icon: Info },
  ];

  const notify = (text: string, tone: 'success' | 'error' = 'success') => {
    setFeedback({ tone, text });
    onToast(text, tone);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSavingProfile(true);
    const res = await updateProfileInfo({
      displayName: displayName.trim(),
      branch: branch.trim(),
      department: department.trim(),
    });
    setSavingProfile(false);
    if (!res.ok) {
      notify(res.error || 'Gagal menyimpan profil.', 'error');
      return;
    }
    notify('Profil akun berhasil diperbarui.');
  };

  const handleLinkGoogle = async () => {
    setFeedback(null);
    setLinkingGoogle(true);
    const res = await linkGoogleAccountForVerification();
    setLinkingGoogle(false);
    if (!res.ok) {
      notify(res.error || 'Gagal menghubungkan akun Gmail.', 'error');
      return;
    }
    notify('Akun Gmail berhasil terhubung untuk verifikasi keamanan.');
  };

  const handleChangeUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSavingUsername(true);
    const res = await changeUsername(newUsername.trim(), usernamePassword);
    setSavingUsername(false);
    if (!res.ok) {
      notify(res.error || 'Gagal mengganti username.', 'error');
      return;
    }
    setUsernamePassword('');
    notify('Username berhasil diperbarui.');
  };

  const handleSendOtp = async () => {
    setFeedback(null);
    setSendingOtp(true);
    const res = await sendPasswordChangeOtp();
    setSendingOtp(false);
    if (!res.ok) {
      if (res.smtpConfigured === false) setSmtpConfigured(false);
      notify(res.error || 'Gagal mengirim kode OTP ke Gmail.', 'error');
      return;
    }
    setOtpSentTo(res.maskedEmail || sessionUser.googleEmail || 'Gmail terdaftar');
    notify(`Kode verifikasi 6 digit telah dikirim ke ${res.maskedEmail || 'Gmail Anda'}.`);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (newPassword.length < 6) {
      notify('Password baru minimal 6 karakter.', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      notify('Konfirmasi password baru tidak cocok.', 'error');
      return;
    }
    setSavingPw(true);
    const res =
      pwMethod === 'google'
        ? await changePassword({ newPassword, useGooglePopup: true })
        : pwMethod === 'otp'
          ? await changePassword({ newPassword, otpCode: otpCode.trim() })
          : await changePassword({ newPassword, currentPassword });
    setSavingPw(false);
    if (!res.ok) {
      notify(res.error || 'Gagal mengganti password.', 'error');
      return;
    }
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setOtpCode('');
    setOtpSentTo(null);
    notify(res.message || 'Password berhasil diperbarui.');
  };

  const handleSavePrefs = async () => {
    setFeedback(null);
    setSavingPrefs(true);
    const res = await updateProfileInfo({
      preferences: {
        defaultPaymentMethod,
        autoSyncCorporateNotes,
        weatherThemeEnabled,
      },
    });
    setSavingPrefs(false);
    if (!res.ok) {
      notify(res.error || 'Gagal menyimpan preferensi.', 'error');
      return;
    }
    notify('Preferensi aplikasi berhasil disimpan.');
  };

  return (
    <div className="space-y-5 max-w-5xl">
      {/* Header Summary Strip */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
        <div className="flex items-center gap-4 min-w-0">
          <div className="relative shrink-0">
            {avatarSrc ? (
              <img
                src={avatarSrc}
                alt={sessionUser.displayName}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-2xl object-cover border border-slate-200"
              />
            ) : (
              <InitialsAvatar
                name={sessionUser.displayName}
                seed={sessionUser.username}
                className="w-16 h-16 rounded-2xl text-lg border border-slate-200"
              />
            )}
            <button
              type="button"
              onClick={onEditAvatar}
              className="absolute -bottom-1 -right-1 w-7 h-7 rounded-lg bg-[#0040C0] hover:bg-[#002B7F] text-white flex items-center justify-center shadow-sm cursor-pointer transition-colors"
              title="Ubah foto profil"
              aria-label="Ubah foto profil"
            >
              <Camera className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold text-slate-900">
              <MarqueeText>{sessionUser.displayName}</MarqueeText>
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              <MarqueeText>@{sessionUser.username} · {roleLabel} · {sessionUser.branch}</MarqueeText>
            </p>
            <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-1.5 min-w-0">
              <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <MarqueeText className="flex-1">
                {sessionUser.googleEmail
                  ? `${sessionUser.googleEmail} (Terhubung)`
                  : 'Belum ada Gmail terhubung untuk verifikasi'}
              </MarqueeText>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenGuide}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#002B7F] hover:bg-[#0040C0] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Info className="w-3.5 h-3.5" />
          Panduan Penggunaan
        </button>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-slate-200">
        {tabs.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setActiveTab(id);
                setFeedback(null);
              }}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'border-[#0040C0] text-[#0040C0]'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Inline Feedback */}
      {feedback && (
        <div
          className={`flex items-start gap-2.5 px-4 py-3 rounded-xl border text-xs font-medium ${
            feedback.tone === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {feedback.tone === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          )}
          <span className="flex-1">{feedback.text}</span>
        </div>
      )}

      {/* TAB: PROFIL */}
      {activeTab === 'profil' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <form
            onSubmit={handleSaveProfile}
            className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs"
          >
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">Informasi Profil Pengguna</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Nama ini ditampilkan pada riwayat input laporan, catatan harian, dan audit aktivitas cabang.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nama Lengkap / Tampilan
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:ring-2 focus:ring-[#0040C0]/15 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Cabang
                </label>
                <input
                  type="text"
                  minLength={2}
                  maxLength={80}
                  value={branch}
                  onChange={(e) => setBranch(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:ring-2 focus:ring-[#0040C0]/15 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Divisi / Departemen
                </label>
                <input
                  type="text"
                  minLength={2}
                  maxLength={80}
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:ring-2 focus:ring-[#0040C0]/15 focus:outline-none"
                />
              </div>
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={onEditAvatar}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer transition-colors"
              >
                <Camera className="w-3.5 h-3.5" />
                Kelola Foto Profil
              </button>

              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0040C0] hover:bg-[#002B7F] disabled:opacity-60 text-white text-xs font-bold cursor-pointer transition-colors"
              >
                {savingProfile ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                Simpan Profil
              </button>
            </div>
          </form>

          {/* Linked Gmail Verification Card */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">Verifikasi Gmail</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Digunakan untuk verifikasi ganti password dan pemulihan saat lupa password.
              </p>
            </div>

            {sessionUser.googleEmail ? (
              <div className="space-y-3">
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-1">
                  <div className="flex items-center gap-1.5 font-bold">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    Gmail Terhubung
                  </div>
                  <p className="break-all font-medium">{sessionUser.googleEmail}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleLinkGoogle()}
                  disabled={linkingGoogle}
                  className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer transition-colors"
                >
                  {linkingGoogle ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
                  Ganti / Hubungkan Ulang Gmail
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
                  Belum ada alamat Gmail terhubung pada akun ini. Hubungkan Gmail Anda agar dapat memverifikasi ganti password maupun mereset password jika lupa.
                </div>
                <button
                  type="button"
                  onClick={() => void handleLinkGoogle()}
                  disabled={linkingGoogle}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0040C0] hover:bg-[#002B7F] disabled:opacity-60 text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  {linkingGoogle ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
                  Hubungkan Akun Gmail
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: AKUN & KEAMANAN */}
      {activeTab === 'keamanan' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Change Username */}
          <form
            onSubmit={handleChangeUsername}
            className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs"
          >
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">Ganti Nama Pengguna (Username)</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Username digunakan untuk masuk ke aplikasi. Wajib unik dan hanya huruf, angka, titik, garis bawah, atau strip.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Username Baru
              </label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={32}
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder="Contoh: plw.nama"
                className="w-full px-3.5 py-2.5 text-sm font-mono rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:ring-2 focus:ring-[#0040C0]/15 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Konfirmasi Password Saat Ini
              </label>
              <input
                type="password"
                required
                value={usernamePassword}
                onChange={(e) => setUsernamePassword(e.target.value)}
                placeholder="Masukkan password saat ini"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:ring-2 focus:ring-[#0040C0]/15 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={savingUsername}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0040C0] hover:bg-[#002B7F] disabled:opacity-60 text-white text-xs font-bold cursor-pointer transition-colors"
            >
              {savingUsername ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <User className="w-3.5 h-3.5" />}
              Perbarui Username
            </button>
          </form>

          {/* Change Password */}
          <form
            onSubmit={handleChangePassword}
            className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs"
          >
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">Ganti Password</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Pilih metode verifikasi: password lama, kode OTP ke Gmail, atau verifikasi langsung via Akun Google.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200">
              {[
                { id: 'current' as const, label: 'Password Lama' },
                { id: 'otp' as const, label: 'Kode Gmail' },
                { id: 'google' as const, label: 'Akun Google' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPwMethod(m.id)}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    pwMethod === m.id
                      ? 'bg-[#0040C0] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {pwMethod === 'current' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Password Saat Ini
                </label>
                <input
                  type={showPw ? 'text' : 'password'}
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Masukkan password saat ini"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:ring-2 focus:ring-[#0040C0]/15 focus:outline-none"
                />
              </div>
            )}

            {pwMethod === 'otp' && (
              <div className="space-y-3">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-700 space-y-2">
                  <p>
                    {sessionUser.googleEmail
                      ? `Kode verifikasi 6 digit akan dikirim ke ${sessionUser.googleEmail}.`
                      : 'Hubungkan Gmail di tab Profil terlebih dahulu agar kode verifikasi dapat dikirim.'}
                  </p>
                  {smtpConfigured === false && (
                    <p className="text-amber-800 font-medium">
                      Catatan: Pengiriman email OTP (SMTP) belum dikonfigurasi pada server. Anda dapat menggunakan tab &ldquo;Akun Google&rdquo; untuk verifikasi instan.
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={sendingOtp || !sessionUser.googleEmail}
                    onClick={() => void handleSendOtp()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#002B7F] hover:bg-[#0040C0] disabled:opacity-50 text-white text-[11px] font-semibold cursor-pointer"
                  >
                    {sendingOtp ? <Loader2 className="w-3 h-3 animate-spin" /> : <Mail className="w-3 h-3" />}
                    {otpSentTo ? 'Kirim Ulang Kode OTP' : 'Kirim Kode OTP ke Gmail'}
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Kode OTP (6 Digit)
                  </label>
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Contoh: 123456"
                    className="w-full px-3.5 py-2.5 text-sm font-mono tracking-[0.25em] rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:ring-2 focus:ring-[#0040C0]/15 focus:outline-none"
                  />
                </div>
              </div>
            )}

            {pwMethod === 'google' && (
              <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 text-xs text-blue-950 leading-relaxed">
                Saat Anda menekan tombol simpan di bawah, jendela verifikasi Google akan terbuka untuk memastikan kepemilikan Gmail{' '}
                <strong>{sessionUser.googleEmail || '(hubungkan Gmail terlebih dahulu)'}</strong>.
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Password Baru
                </label>
                <div className="relative">
                  <input
                    type={showPw ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="w-full pl-3.5 pr-9 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:ring-2 focus:ring-[#0040C0]/15 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label="Tampilkan atau sembunyikan password"
                  >
                    {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Ulangi Password Baru
                </label>
                <input
                  type={showPw ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Konfirmasi password"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:ring-2 focus:ring-[#0040C0]/15 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingPw || (pwMethod === 'google' && !sessionUser.googleEmail)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0040C0] hover:bg-[#002B7F] disabled:opacity-60 text-white text-xs font-bold cursor-pointer transition-colors"
            >
              {savingPw ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
              {pwMethod === 'google' ? 'Verifikasi Google & Ganti Password' : 'Simpan Password Baru'}
            </button>
          </form>

          {/* Session Card */}
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-100 text-[#002B7F] flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Keamanan Sesi Aktif</h3>
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                  Untuk melindungi data keuangan PT. TIKI IRHANA BERKAH, sesi login akan berakhir apabila aplikasi tidak digunakan lebih dari{' '}
                  <strong>{sessionIdleHours} jam</strong>. Mengganti password akan mengeluarkan perangkat lain.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar dari Akun
            </button>
          </div>
        </div>
      )}

      {/* TAB: PREFERENSI */}
      {activeTab === 'preferensi' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5 shadow-xs">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">Preferensi Kerja Harian</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Sesuaikan perilaku default akun Anda pada aplikasi.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Metode Pembayaran Default
              </label>
              <select
                value={defaultPaymentMethod}
                onChange={(e) => setDefaultPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full sm:max-w-xs px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:ring-2 focus:ring-[#0040C0]/15 focus:outline-none"
              >
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-3 pt-1">
              <label className="flex items-start justify-between gap-4 p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
                <div>
                  <p className="text-xs font-bold text-slate-900">
                    Sinkronisasi Corporate ke Catatan Harian
                  </p>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Setiap kiriman dari menu Pengiriman Corporate terkunci di Catatan / Notes Harian dalam format Pengiriman Corporate Perusahaan ... Resi ... sebesar Rp ... dan kiriman COD dalam format Pengiriman COD Tujuan ... Resi ... sebesar Rp ...
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={autoSyncCorporateNotes}
                  onChange={(e) => setAutoSyncCorporateNotes(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#0040C0] shrink-0"
                />
              </label>

              <label className="flex items-start justify-between gap-4 p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
                <div>
                  <p className="text-xs font-bold text-slate-900">
                    Tema Dinamis Mengikuti Cuaca & Hari Besar
                  </p>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Menyesuaikan nuansa visual aplikasi berdasarkan cuaca lokasi akun dan momentum hari besar nasional/keagamaan.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={weatherThemeEnabled}
                  onChange={(e) => setWeatherThemeEnabled(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#0040C0] shrink-0"
                />
              </label>
            </div>

            <button
              type="button"
              disabled={savingPrefs}
              onClick={() => void handleSavePrefs()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0040C0] hover:bg-[#002B7F] disabled:opacity-60 text-white text-xs font-bold cursor-pointer transition-colors"
            >
              {savingPrefs ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              Simpan Preferensi
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs">
            <h3 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
              Konteks Tema & Lokasi Saat Ini
            </h3>
            <div className="space-y-3 text-xs text-slate-700">
              <div className="flex items-start gap-2.5">
                <CalendarDays className="w-4 h-4 text-[#0040C0] shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-slate-900">Tema Hari Besar Aktif</p>
                  <p className="text-slate-600">{holidayTheme.title}</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <CloudSun className="w-4 h-4 text-[#0040C0] shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-slate-900">Cuaca & Lokasi Live</p>
                  <p className="text-slate-600">
                    {liveWeather.location.city}
                    {liveWeather.location.region ? `, ${liveWeather.location.region}` : ''}
                    {liveWeather.weather
                      ? ` · ${liveWeather.weather.tempC}°C (${liveWeather.descriptor.label})`
                      : ''}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Building2 className="w-4 h-4 text-[#0040C0] shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-slate-900">Unit Kerja</p>
                  <p className="text-slate-600">PT. TIKI IRHANA BERKAH · {sessionUser.branch}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: INFO & AKSES */}
      {activeTab === 'akses' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Hak Akses Akun Anda</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Peran saat ini: <strong className="text-slate-800">{roleLabel}</strong> · Status akun aktif.
              </p>
            </div>
            {(isDirektur || isAdmin) && onOpenApprovals && (
              <button
                type="button"
                onClick={onOpenApprovals}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#002B7F] hover:bg-[#0040C0] text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                <Bell className="w-3.5 h-3.5 text-amber-300" />
                <span>Kelola Izin Akun & Menu</span>
                {pendingCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#DC2626] text-[10px] tabular-nums">
                    {pendingCount}
                  </span>
                )}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            {[
              { key: 'daily', label: 'Laporan Harian', always: true },
              { key: 'corporate', label: 'Pengiriman Corporate', always: true },
              { key: 'cod', label: 'Pengiriman COD', always: true },
              { key: 'utang', label: 'Utang', always: true },
              { key: 'dashboard', label: 'Dasbor Keuangan', always: isDirektur || isAdmin },
              { key: 'sub_agen', label: 'Rekap Sub Agen', always: isDirektur || isAdmin },
              { key: 'khusus', label: 'Keuangan Khusus', always: isDirektur || isAdmin },
              { key: 'monthly', label: 'Rekap Bulanan', always: isDirektur || isAdmin },
              { key: 'annual', label: 'Rekap Tahunan', always: isDirektur || isAdmin },
            ].map((item) => {
              const allowed =
                item.always ||
                Boolean(
                  Array.isArray(sessionUser.allowedMenus) &&
                    sessionUser.allowedMenus.includes(item.key as never)
                );
              return (
                <div
                  key={item.key}
                  className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                    allowed
                      ? 'bg-emerald-50/60 border-emerald-200 text-emerald-950'
                      : 'bg-slate-50 border-slate-200 text-slate-500'
                  }`}
                >
                  <MarqueeText className="font-semibold flex-1">{item.label}</MarqueeText>
                  {allowed ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  )}
                </div>
              );
            })}
          </div>

          {(isDirektur || isAdmin) && (
            <div className="pt-5 border-t border-slate-100 space-y-3">
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-[#0040C0] shrink-0">
                  <Database className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">Cadangan & Pulihkan Data</h4>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    Simpan salinan lengkap akun, transaksi, corporate, catatan harian, utang, dan riwayat hapus dalam satu berkas JSON sebelum pembaruan/publikasi ulang aplikasi.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={exportingBackup || restoringBackup}
                  onClick={async () => {
                    setExportingBackup(true);
                    try {
                      const data = await exportFullBackupServer();
                      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
                      const blob = new Blob([JSON.stringify(data, null, 2)], {
                        type: 'application/json',
                      });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `TIKI_PALU_BACKUP_${stamp}.json`;
                      document.body.appendChild(a);
                      a.click();
                      document.body.removeChild(a);
                      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
                      onToast('Cadangan data berhasil diunduh.', 'success');
                    } catch (err) {
                      onToast(
                        err instanceof Error ? err.message : 'Gagal mengunduh cadangan data.',
                        'error'
                      );
                    } finally {
                      setExportingBackup(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0040C0] hover:bg-[#002B7F] disabled:opacity-60 text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  {exportingBackup ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  Unduh Cadangan (.json)
                </button>

                <label
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold cursor-pointer transition-colors ${
                    restoringBackup || exportingBackup ? 'opacity-60 pointer-events-none' : ''
                  }`}
                >
                  {restoringBackup ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>Pulihkan dari Cadangan</span>
                  <input
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      setRestoringBackup(true);
                      try {
                        const rawText = await file.text();
                        const parsed = JSON.parse(rawText) as FullBackupPayload;
                        const res = await restoreFullBackupServer(parsed);
                        onToast(
                          `Cadangan dipulihkan: ${res.restoredAccounts} akun, ${res.restoredTransactions} transaksi, ${res.restoredDebts} utang. Memuat ulang halaman...`,
                          'success'
                        );
                        window.setTimeout(() => window.location.reload(), 1200);
                      } catch (err) {
                        onToast(
                          err instanceof Error
                            ? err.message
                            : 'Berkas cadangan tidak valid atau gagal dipulihkan.',
                          'error'
                        );
                      } finally {
                        setRestoringBackup(false);
                      }
                    }}
                  />
                </label>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
