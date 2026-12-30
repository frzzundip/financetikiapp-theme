import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  Menu,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Bell,
  Lock,
  Clock,
  Send,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginView } from './components/LoginView';
import { Sidebar, type ActiveRoute } from './components/Sidebar';
import { DashboardView } from './components/DashboardView';
import { DailyReportView } from './components/DailyReportView';
import { CorporateView } from './components/CorporateView';
import { CodView } from './components/CodView';
import { SubAgenView } from './components/SubAgenView';
import { KeuanganKhususView } from './components/KeuanganKhususView';
import { UtangView } from './components/UtangView';
import { MonthlyReportView } from './components/MonthlyReportView';
import { AnnualReportView } from './components/AnnualReportView';
import { SettingsView } from './components/SettingsView';
import { GuideView } from './components/GuideView';
import { TrashView } from './components/TrashView';
import { AccountApprovalsModal } from './components/AccountApprovalsModal';
import { ProfilePhotoModal } from './components/ProfilePhotoModal';
import { HolidayBannerStrip } from './components/HolidayDecorations';
import { ThemeAmbientBackdrop, ThemeBottomShowcase } from './components/ThemeShellDecorations';
import { LiveClockWeatherWidget } from './components/LiveClockWeatherWidget';
import { TikiLogo } from './components/TikiLogo';
import { TikiMascotSvg } from './components/TikiMascotSvg';
import { MarqueeText } from './components/MarqueeText';
import { WelcomeSplashOverlay } from './components/WelcomeSplashOverlay';
import { useLiveWeatherClock } from './hooks/useLiveWeatherClock';
import { getActiveHolidayTheme, getRouteMotionClass } from './lib/holidayTheme';
import { setReportDownloaderName } from './lib/reportCanvasTheme';
import { db } from './lib/firebase';
import { getTodayISO } from './lib/formatters';
import { sortTransactionsDesc } from './lib/firestoreService';
import {
  addCustomCategoryServer,
  addDebtPaymentServer,
  addCustomSubAgenServer,
  connectLiveFinanceStream,
  createCorporateCompanyServer,
  createDebtServer,
  createTransactionServer,
  deleteCorporateCompanyServer,
  deleteDebtPaymentServer,
  deleteDebtServer,
  deleteCustomSubAgenServer,
  deleteTransactionServer,
  fetchServerSnapshot,
  saveDailyNoteServer,
  updateCorporateCompanyServer,
  updateDebtStatusServer,
  updateTransactionServer,
  updateTransactionStatusServer,
} from './lib/serverSync';
import {
  DAILY_MENU_ID,
  LOCKABLE_MENU_ITEMS,
  isMonthlyDirectorTransaction,
  type CorporateCompany,
  type DailyNote,
  type DebtRecord,
  type FinanceMenu,
  type FinancialTransaction,
  type LockableMenuRoute,
  type PaymentMethod,
  type TransactionStatus,
} from './types/finance';

function buildYearOptions(selectedYear: number): number[] {
  const currentYear = new Date().getFullYear();
  const minYear = Math.min(2000, selectedYear);
  const maxYear = Math.max(currentYear + 50, selectedYear + 10);
  const years: number[] = [];
  for (let y = minYear; y <= maxYear; y += 1) {
    years.push(y);
  }
  return years;
}

const LOCKABLE_ROUTE_META = new Map<LockableMenuRoute, { label: string; description: string }>([
  [
    'dashboard',
    {
      label: 'Dasbor Keuangan',
      description: 'Ringkasan KPI, grafik pemasukan & pengeluaran, dan ikhtisar saldo kas cabang.',
    },
  ],
  [
    'sub_agen',
    {
      label: 'Rekap Sub Agen',
      description: 'Rincian pengeluaran dan diagram distribusi untuk seluruh kota sub agen.',
    },
  ],
  [
    'khusus',
    {
      label: 'Keuangan Khusus',
      description: 'Input dan rekap pemasukan/pengeluaran khusus manajemen cabang.',
    },
  ],
  [
    'monthly',
    {
      label: 'Rekapitulasi Bulanan',
      description: 'Rekap gabungan arus kas harian dan keuangan khusus per bulan.',
    },
  ],
  [
    'annual',
    {
      label: 'Rekapitulasi Tahunan',
      description: 'Laporan komprehensif dan perbandingan arus kas per tahun.',
    },
  ],
]);

function LockedMenuRequestCard({
  route,
  onBackToDaily,
  onToast,
}: {
  route: LockableMenuRoute;
  onBackToDaily: () => void;
  onToast: (message: string, tone?: 'success' | 'error') => void;
}) {
  const {
    sessionUser,
    requestMenuAccess,
    cancelMenuRequest,
    refreshSessionUser,
  } = useAuth();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const meta = LOCKABLE_ROUTE_META.get(route) || {
    label: LOCKABLE_MENU_ITEMS.find((i) => i.route === route)?.label || route,
    description: 'Menu ini memerlukan izin akses tambahan dari Direktur atau Admin.',
  };

  const existingReq = (sessionUser?.menuRequests || []).find((r) => r.route === route);
  const isPending = existingReq?.status === 'pending';
  const isRejected = existingReq?.status === 'rejected';

  const handleSubmit = async () => {
    setBusy(true);
    try {
      const res = await requestMenuAccess(route, reason);
      if (!res.ok) {
        onToast(res.error || 'Gagal mengajukan akses menu.', 'error');
        return;
      }
      if (res.alreadyAllowed) {
        onToast(`Menu "${meta.label}" sudah terbuka untuk akun Anda.`);
        return;
      }
      setReason('');
      onToast(
        `Pengajuan akses "${meta.label}" telah dikirim ke Direktur TIKI PLW & Admin (plw.naim).`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async () => {
    setBusy(true);
    try {
      const res = await cancelMenuRequest(route);
      if (!res.ok) {
        onToast(res.error || 'Gagal membatalkan pengajuan.', 'error');
        return;
      }
      onToast(`Pengajuan akses "${meta.label}" dibatalkan.`);
    } finally {
      setBusy(false);
    }
  };

  const handleCheckStatus = async () => {
    setBusy(true);
    try {
      await refreshSessionUser();
      onToast('Status izin akses akun telah diperbarui.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto mt-10 bg-white border border-slate-200 rounded-2xl p-7 shadow-sm">
      <div className="flex flex-col items-center text-center">
        <div
          className={`w-12 h-12 rounded-full flex items-center justify-center mb-4 ${
            isPending
              ? 'bg-amber-100 text-amber-700'
              : isRejected
                ? 'bg-red-100 text-red-700'
                : 'bg-slate-100 text-slate-600'
          }`}
        >
          {isPending ? (
            <Clock className="w-6 h-6" />
          ) : isRejected ? (
            <XCircle className="w-6 h-6" />
          ) : (
            <Lock className="w-6 h-6" />
          )}
        </div>
        <h2 className="text-lg font-bold text-slate-900">
          {meta.label} — Menu Terkunci
        </h2>
        <p className="text-sm text-slate-600 mt-1.5">{meta.description}</p>
      </div>

      <div className="mt-6 space-y-4">
        {isPending ? (
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900 space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold">
              <Clock className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Menunggu Izin dari DIREKTUR TIKI PLW / Admin (plw.naim)</span>
            </div>
            {existingReq?.reason && (
              <p className="text-amber-800">
                Alasan pengajuan: &ldquo;{existingReq.reason}&rdquo;
              </p>
            )}
            <p className="text-amber-700/90">
              Menu ini akan terbuka begitu pengajuan Anda disetujui.
            </p>
            <div className="pt-2 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCheckStatus()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0040C0] hover:bg-[#002B7F] text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                Periksa Status
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCancel()}
                className="px-3.5 py-2 rounded-lg border border-amber-300 bg-white hover:bg-amber-100 text-amber-900 font-semibold cursor-pointer disabled:opacity-50"
              >
                Batalkan Pengajuan
              </button>
            </div>
          </div>
        ) : (
          <>
            {isRejected && (
              <div className="rounded-xl bg-red-50 border border-red-200 p-3.5 text-xs text-red-800 flex items-center gap-2">
                <XCircle className="w-4 h-4 shrink-0 text-red-600" />
                <span>
                  Pengajuan sebelumnya ditolak oleh {existingReq?.decidedBy || 'Direktur/Admin'}. Anda dapat mengajukan ulang bila diperlukan.
                </span>
              </div>
            )}

            <div className="space-y-2">
              <label
                htmlFor={`reason-${route}`}
                className="block text-xs font-semibold text-slate-700"
              >
                Alasan / Kebutuhan Akses (opsional)
              </label>
              <textarea
                id={`reason-${route}`}
                rows={3}
                maxLength={200}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Contoh: Diperlukan untuk pengecekan rekap bulanan cabang..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0040C0]/30 focus:border-[#0040C0] resize-none"
              />
              <p className="text-[11px] text-slate-400 text-right tabular-nums">
                {reason.length}/200
              </p>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSubmit()}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#0040C0] hover:bg-[#002B7F] text-white cursor-pointer disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              {busy ? 'Mengirim Pengajuan...' : `Ajukan Akses ${meta.label}`}
            </button>
          </>
        )}

        <div className="pt-2 border-t border-slate-100 text-center">
          <button
            type="button"
            onClick={onBackToDaily}
            className="text-xs font-semibold text-[#0040C0] hover:underline cursor-pointer"
          >
            ← Kembali ke Laporan Keuangan Harian
          </button>
        </div>
      </div>
    </div>
  );
}

function WorkspaceShell() {
  const {
    sessionUser,
    firebaseUser,
    firebaseLinked,
    profile,
    role,
    isAdmin,
    isDirektur,
    canAccessFullMenu,
    canAccessRoute,
    authReady,
    pendingCount,
    refreshPendingCount,
    refreshSessionUser,
    refreshAvatars,
    signOutUser,
  } = useAuth();

  const initialToday = getTodayISO();
  const initialYear = Number(initialToday.slice(0, 4)) || new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState<number>(initialYear);
  const [selectedMonth, setSelectedMonth] = useState<number>(
    Number(initialToday.slice(5, 7)) || 1
  );
  const [selectedDate, setSelectedDate] = useState<string>(initialToday);
  const [activeRoute, setActiveRoute] = useState<ActiveRoute>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [approvalsOpen, setApprovalsOpen] = useState(false);
  const [profilePhotoOpen, setProfilePhotoOpen] = useState(false);
  const [liveAccountsTick, setLiveAccountsTick] = useState(0);
  const [liveTrashTick, setLiveTrashTick] = useState(0);
  const liveWeather = useLiveWeatherClock();

  const [dailyMenu, setDailyMenu] = useState<FinanceMenu | null>(null);
  const [transactions, setTransactions] = useState<FinancialTransaction[]>([]);
  const [corporateCompanies, setCorporateCompanies] = useState<CorporateCompany[]>([]);
  const [serverDailyNotes, setServerDailyNotes] = useState<Record<string, DailyNote>>({});
  const [customDailyCategories, setCustomDailyCategories] = useState<string[]>([]);
  const [customKhususCategories, setCustomKhususCategories] = useState<string[]>([]);
  const [customSubAgens, setCustomSubAgens] = useState<string[]>([]);
  const [debts, setDebts] = useState<DebtRecord[]>([]);
  const [txLoading, setTxLoading] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null);
  const prevPendingRef = useRef(0);
  const initializedUserRef = useRef<string | null>(null);
  const selectedYearRef = useRef<number>(selectedYear);
  selectedYearRef.current = selectedYear;
  const sessionUserIdRef = useRef<string | null>(sessionUser?.id || null);
  sessionUserIdRef.current = sessionUser?.id || null;
  const isManagerRef = useRef<boolean>(isDirektur || isAdmin);
  isManagerRef.current = isDirektur || isAdmin;

  const showToast = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    setToast({ message, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4000);
  }, []);

  // Set default landing route ONCE per signed-in user (so karyawan can still click locked menus to request access)
  useEffect(() => {
    if (!sessionUser) {
      initializedUserRef.current = null;
      return;
    }
    if (initializedUserRef.current !== sessionUser.id) {
      initializedUserRef.current = sessionUser.id;
      if (canAccessRoute('dashboard')) {
        setActiveRoute('dashboard');
      } else {
        setActiveRoute('daily');
      }
    }
  }, [sessionUser, canAccessRoute]);

  // Notify plw.direktur & plw.naim when new pending account registrations OR menu requests arrive
  useEffect(() => {
    if ((isDirektur || isAdmin) && pendingCount > prevPendingRef.current) {
      showToast(
        `${pendingCount} permintaan akses akun/menu menunggu persetujuan DIREKTUR / ADMIN.`,
        'success'
      );
    }
    prevPendingRef.current = pendingCount;
  }, [isDirektur, isAdmin, pendingCount, showToast]);

  const yearOptions = useMemo(() => buildYearOptions(selectedYear), [selectedYear]);
  const dailyOnlyTransactions = useMemo(
    () => transactions.filter((tx) => !isMonthlyDirectorTransaction(tx)),
    [transactions]
  );

  const pendingMenuRoutes = useMemo(() => {
    const set = new Set<string>();
    for (const r of sessionUser?.menuRequests || []) {
      if (r.status === 'pending') set.add(r.route);
    }
    return set;
  }, [sessionUser?.menuRequests]);

  const effectiveUid = firebaseUser?.uid || sessionUser?.id || '';
  const effectiveName = sessionUser?.displayName || profile?.displayName || 'Pegawai TIKI';

  // Idempotent state updaters shared between local HTTP responses and real-time SSE broadcasts
  const upsertTxInState = useCallback((tx: FinancialTransaction) => {
    if (tx.year !== selectedYearRef.current) return;
    setTransactions((prev) => {
      const idx = prev.findIndex((item) => item.id === tx.id);
      const next = idx >= 0 ? prev.map((item, i) => (i === idx ? tx : item)) : [tx, ...prev];
      return sortTransactionsDesc(next);
    });
  }, []);

  const removeTxInState = useCallback((txId: string) => {
    setTransactions((prev) => prev.filter((item) => item.id !== txId));
  }, []);

  const upsertCompanyInState = useCallback((company: CorporateCompany) => {
    setCorporateCompanies((prev) => {
      const idx = prev.findIndex((item) => item.id === company.id);
      const next = idx >= 0 ? prev.map((item, i) => (i === idx ? company : item)) : [...prev, company];
      return next.sort((a, b) => a.name.localeCompare(b.name, 'id'));
    });
  }, []);

  const removeCompanyInState = useCallback((companyId: string) => {
    setCorporateCompanies((prev) => prev.filter((item) => item.id !== companyId));
  }, []);

  const upsertDebtInState = useCallback((debt: DebtRecord) => {
    setDebts((prev) => {
      const idx = prev.findIndex((item) => item.id === debt.id);
      const next = idx >= 0 ? prev.map((item, i) => (i === idx ? debt : item)) : [debt, ...prev];
      return next.sort((a, b) => b.borrowDate.localeCompare(a.borrowDate) || b.createdAtMs - a.createdAtMs);
    });
  }, []);

  const removeDebtInState = useCallback((debtId: string) => {
    setDebts((prev) => prev.filter((item) => item.id !== debtId));
  }, []);

  // Unified authoritative snapshot loader for ALL registered accounts (zero split-brain)
  const loadServerData = useCallback(
    async (silent = false) => {
      if (!sessionUser) return;
      if (!silent) setTxLoading(true);
      try {
        const snap = await fetchServerSnapshot(selectedYear);
        setTransactions(sortTransactionsDesc(snap.transactions));
        setCorporateCompanies(
          [...snap.corporateCompanies].sort((a, b) => a.name.localeCompare(b.name, 'id'))
        );
        setServerDailyNotes(snap.dailyNotes || {});
        setCustomDailyCategories(snap.customDailyCategories || []);
        setCustomKhususCategories(snap.customKhususCategories || []);
        setCustomSubAgens(snap.customSubAgens || []);
        setDebts(snap.debts || []);
        setSyncError(null);
      } catch (err) {
        if (!silent) {
          setSyncError(
            err instanceof Error ? err.message : 'Gagal memuat data dari server.'
          );
        }
      } finally {
        if (!silent) setTxLoading(false);
      }
    },
    [sessionUser, selectedYear]
  );

  // Optional read-only listener for legacy Firestore menu metadata (categories) if linked
  useEffect(() => {
    if (!authReady || !sessionUser || !firebaseLinked) {
      setDailyMenu(null);
      return;
    }
    const q = query(
      collection(db, 'menus'),
      where('id', '==', DAILY_MENU_ID),
      limit(1)
    );

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        if (!snap.empty) {
          setDailyMenu(snap.docs[0].data() as FinanceMenu);
        } else {
          setDailyMenu(null);
        }
      },
      () => {
        setDailyMenu(null);
      }
    );
    return unsubscribe;
  }, [authReady, sessionUser?.id, firebaseLinked]);

  // Load initial snapshot whenever user or selectedYear changes
  useEffect(() => {
    if (!authReady || !sessionUser) {
      setTransactions([]);
      setCorporateCompanies([]);
      setServerDailyNotes({});
      setCustomDailyCategories([]);
      setCustomKhususCategories([]);
      setCustomSubAgens([]);
      setDebts([]);
      setTxLoading(false);
      return;
    }
    void loadServerData(false);
  }, [authReady, sessionUser?.id, selectedYear, loadServerData]);

  // Live Finance real-time SSE stream: pushes every change across ALL registered accounts instantly
  useEffect(() => {
    if (!authReady || !sessionUser) return;

    const disconnect = connectLiveFinanceStream({
      onReady: ({ isReconnect }) => {
        setSyncError(null);
        if (isReconnect) {
          void loadServerData(true);
        }
      },
      onTxUpsert: (tx) => {
        upsertTxInState(tx);
      },
      onTxDelete: ({ id }) => {
        removeTxInState(id);
      },
      onCompanyUpsert: (company) => {
        upsertCompanyInState(company);
      },
      onCompanyDelete: ({ id }) => {
        removeCompanyInState(id);
      },
      onNoteUpdate: (note) => {
        setServerDailyNotes((prev) => ({ ...prev, [note.date]: note }));
      },
      onCategoriesUpdate: ({ scope, categories }) => {
        if (scope === 'khusus') setCustomKhususCategories(categories);
        else setCustomDailyCategories(categories);
      },
      onSubAgensUpdate: ({ subAgens }) => {
        setCustomSubAgens(subAgens);
      },
      onDebtUpsert: (debt) => {
        upsertDebtInState(debt);
      },
      onDebtDelete: ({ id }) => {
        removeDebtInState(id);
      },
      onTrashUpdate: () => {
        setLiveTrashTick((n) => n + 1);
      },
      onAvatarUpdate: () => {
        void refreshAvatars();
      },
      onAccountsUpdate: (evt) => {
        if (isManagerRef.current) {
          void refreshPendingCount();
          setLiveAccountsTick((n) => n + 1);
        }
        if (evt.targetAccountId && evt.targetAccountId === sessionUserIdRef.current) {
          void refreshSessionUser();
          if (evt.kind === 'menu') {
            void loadServerData(true);
          }
        }
      },
      onDataRestored: () => {
        void refreshSessionUser();
        void refreshAvatars();
        void loadServerData(true);
        setLiveTrashTick((n) => n + 1);
        if (isManagerRef.current) {
          void refreshPendingCount();
          setLiveAccountsTick((n) => n + 1);
        }
      },
      onSessionRevoked: () => {
        void refreshSessionUser();
      },
    });

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void loadServerData(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [
    authReady,
    sessionUser?.id,
    loadServerData,
    upsertTxInState,
    removeTxInState,
    upsertCompanyInState,
    removeCompanyInState,
    upsertDebtInState,
    removeDebtInState,
    refreshAvatars,
    refreshPendingCount,
    refreshSessionUser,
  ]);

  if (!authReady) {
    const splashTheme = getActiveHolidayTheme();
    return (
      <div
        className={`min-h-screen flex items-center justify-center p-6 tiki-gradient-flow ${splashTheme.sidebarBgClass}`}
      >
        <div className="flex flex-col items-center gap-4 text-center">
          <TikiLogo variant="dark" size="lg" />
          <TikiMascotSvg
            route="dashboard"
            theme={splashTheme}
            slot="footer"
            size="lg"
            className="tiki-mascot-bob"
          />
          <div className="w-44 h-1.5 rounded-full bg-white/15 overflow-hidden">
            <div
              className="tiki-ad-drive-fast h-full w-20 rounded-full"
              style={{ background: splashTheme.accentGradientStyle }}
            />
          </div>
          <p className={`text-xs font-semibold tracking-wide ${splashTheme.subtitleClass}`}>
            Memuat Finance TIKI PLW · {splashTheme.badgeText}
          </p>
        </div>
      </div>
    );
  }

  if (!sessionUser || !profile) {
    return <LoginView />;
  }

  const handleSelectYear = (y: number) => {
    if (!Number.isFinite(y) || y < 2000 || y > 2100) return;
    setSelectedYear(y);
    setSelectedDate(`${y}${selectedDate.slice(4)}`);
  };

  const handleChangeDate = (isoDate: string) => {
    setSelectedDate(isoDate);
    const y = Number(isoDate.slice(0, 4));
    const m = Number(isoDate.slice(5, 7));
    if (Number.isFinite(y) && y >= 2000 && y <= 2100 && y !== selectedYear) {
      setSelectedYear(y);
    }
    if (m >= 1 && m <= 12) {
      setSelectedMonth(m);
    }
  };

  const handleDeleteTransaction = async (tx: FinancialTransaction) => {
    try {
      await deleteTransactionServer(tx.id);
      removeTxInState(tx.id);
      showToast('Baris laporan berhasil dihapus.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus baris laporan.', 'error');
      throw err;
    }
  };

  const handleUpdateTxStatus = async (
    txId: string,
    status: TransactionStatus,
    paymentMethod?: PaymentMethod
  ) => {
    try {
      const updated = await updateTransactionStatusServer(txId, status, paymentMethod);
      upsertTxInState(updated);
      showToast(
        status === 'terverifikasi'
          ? 'Transaksi telah diverifikasi & dikunci.'
          : 'Status verifikasi dibuka kembali.'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui status.', 'error');
      throw err;
    }
  };

  const handleSaveDailyNoteServer = async (dateISO: string, content: string): Promise<DailyNote> => {
    const saved = await saveDailyNoteServer(dateISO, content);
    setServerDailyNotes((prev) => ({ ...prev, [dateISO]: saved }));
    return saved;
  };

  const routeAllowed = canAccessRoute(activeRoute);

  const pageTitle =
    activeRoute === 'dashboard'
      ? `Dasbor Keuangan ${selectedYear}`
      : activeRoute === 'daily'
        ? 'Laporan Keuangan Harian'
        : activeRoute === 'corporate'
          ? `Pengiriman Corporate ${selectedYear}`
          : activeRoute === 'cod'
            ? `Pengiriman COD ${selectedYear}`
            : activeRoute === 'sub_agen'
            ? `Rekap Sub Agen ${selectedYear}`
            : activeRoute === 'khusus'
              ? 'Keuangan Khusus'
              : activeRoute === 'monthly'
                ? 'Rekapitulasi Bulanan'
                : activeRoute === 'settings'
                  ? 'Pengaturan Akun & Preferensi'
                  : activeRoute === 'guide'
                    ? 'Panduan Penggunaan'
                    : activeRoute === 'trash'
                      ? 'Riwayat Hapus'
                      : `Rekapitulasi Tahunan ${selectedYear}`;

  const roleHeaderLabel =
    role === 'direktur' ? 'Direktur TIKI PLW' : role === 'admin' ? 'Admin Penuh' : 'Karyawan';

  const holidayTheme = getActiveHolidayTheme();
  setReportDownloaderName(effectiveName);

  return (
    <div className="min-h-screen flex bg-[#F4F6FA] text-slate-900">
      <Sidebar
        activeRoute={activeRoute}
        onNavigate={setActiveRoute}
        canAccessRoute={canAccessRoute}
        pendingMenuRoutes={pendingMenuRoutes}
        profile={profile}
        username={sessionUser.username}
        role={role}
        isAdmin={isAdmin}
        isDirektur={isDirektur}
        canAccessFullMenu={canAccessFullMenu}
        pendingCount={pendingCount}
        onOpenApprovals={() => setApprovalsOpen(true)}
        onEditAvatar={() => setProfilePhotoOpen(true)}
        onSignOut={() => void signOutUser()}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="relative flex-1 min-w-0 flex flex-col overflow-x-clip">
        {/* Full-viewport themed ambient canvas (holiday + live weather atmosphere) */}
        <ThemeAmbientBackdrop
          theme={holidayTheme}
          route={activeRoute}
          weatherAtmosphere={
            sessionUser.preferences?.weatherThemeEnabled === false
              ? 'sunny'
              : liveWeather.descriptor.atmosphere
          }
          hasWeather={
            sessionUser.preferences?.weatherThemeEnabled === false
              ? false
              : Boolean(liveWeather.weather)
          }
        />

        {/* Top Header Bar (sticky — clock, date & weather stay visible while scrolling) */}
        <header
          className="sticky top-0 z-30 backdrop-blur-md border-b px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4 no-print"
          style={{
            background: `linear-gradient(0deg, ${liveWeather.descriptor.headerOverlay}, ${liveWeather.descriptor.headerOverlay}), linear-gradient(90deg, rgba(255,255,255,0.92) 0%, ${holidayTheme.palette.light}e8 100%)`,
            borderColor: `${holidayTheme.palette.primary}40`,
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500 hidden sm:block">
                Agen Utama Kota Palu / {roleHeaderLabel} (@{sessionUser.username})
              </div>
              <h1 className="text-base sm:text-lg font-bold text-slate-900 min-w-0 max-w-[42vw] sm:max-w-[320px] md:max-w-[420px]">
                <MarqueeText>{pageTitle}</MarqueeText>
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Notification Bell for plw.direktur & plw.naim */}
            {(isDirektur || isAdmin) && (
              <button
                type="button"
                onClick={() => setApprovalsOpen(true)}
                className="relative p-2 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                title="Notifikasi izin akun & pengajuan akses menu"
                aria-label="Buka notifikasi izin akun dan menu"
              >
                <Bell className="w-4 h-4" />
                {pendingCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#DC2626] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {pendingCount}
                  </span>
                )}
              </button>
            )}

            {/* Unlimited Year Selector (2024 and beyond) */}
            {activeRoute !== 'daily' && activeRoute !== 'settings' && activeRoute !== 'guide' && activeRoute !== 'trash' && (
              <div className="flex items-center rounded-lg border border-slate-300 bg-white overflow-hidden">
                <button
                  type="button"
                  onClick={() => handleSelectYear(selectedYear - 1)}
                  disabled={selectedYear <= 2000}
                  className="p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                  aria-label="Tahun sebelumnya"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <div className="flex items-center gap-1 px-1">
                  <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0 hidden sm:block" />
                  <select
                    value={selectedYear}
                    onChange={(e) => handleSelectYear(Number(e.target.value))}
                    aria-label="Pilih tahun laporan"
                    className="text-xs font-semibold text-slate-800 bg-transparent focus:outline-none cursor-pointer tabular-nums py-1.5"
                  >
                    {yearOptions.map((y) => (
                      <option key={y} value={y}>
                        Tahun {y}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => handleSelectYear(selectedYear + 1)}
                  disabled={selectedYear >= 2100}
                  className="p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                  aria-label="Tahun berikutnya"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {activeRoute !== 'daily' && activeRoute !== 'settings' && activeRoute !== 'guide' && activeRoute !== 'trash' && (
              <button
                type="button"
                onClick={() => setActiveRoute('daily')}
                className="hidden md:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#0040C0] hover:bg-[#002B7F] text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Input Laporan Harian</span>
              </button>
            )}

            {/* Always-visible top-right live clock, date & location weather */}
            <LiveClockWeatherWidget state={liveWeather} variant="header" />
          </div>
        </header>

        {/* Flowing holiday/monthly commercial accent ribbon */}
        <div
          className="relative z-20 h-1.5 w-full tiki-gradient-flow no-print"
          style={{ background: holidayTheme.accentGradientStyle }}
          aria-hidden="true"
        />

        {syncError && (
          <div className="relative z-20 bg-red-50 border-b border-red-200 px-4 sm:px-6 lg:px-8 py-2.5 flex items-center gap-2 text-xs text-red-800 no-print">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            <span>{syncError}</span>
          </div>
        )}

        {/* Main Content Viewport */}
        <main className="relative z-10 flex-1 px-3 sm:px-4 lg:px-5 py-5 max-w-[1600px] w-full mx-auto">
          <HolidayBannerStrip
            theme={holidayTheme}
            route={activeRoute}
            weatherOverlay={liveWeather.descriptor.bannerOverlay}
          />
          <div key={activeRoute} className={getRouteMotionClass(activeRoute)}>
          {!routeAllowed &&
          activeRoute !== 'daily' &&
          activeRoute !== 'corporate' &&
          activeRoute !== 'cod' &&
          activeRoute !== 'utang' &&
          activeRoute !== 'settings' &&
          activeRoute !== 'guide' &&
          activeRoute !== 'trash' ? (
            <LockedMenuRequestCard
              route={activeRoute as LockableMenuRoute}
              onBackToDaily={() => setActiveRoute('daily')}
              onToast={showToast}
            />
          ) : (
            <>
              {activeRoute === 'dashboard' && canAccessRoute('dashboard') && (
                <DashboardView
                  selectedYear={selectedYear}
                  transactions={transactions}
                  debts={debts}
                  canAccessKhusus={canAccessRoute('khusus')}
                  loading={txLoading}
                  onOpenDailyReport={() => setActiveRoute('daily')}
                  onOpenUtang={() => setActiveRoute('utang')}
                  onOpenMonth={(month) => {
                    setSelectedMonth(month);
                    setActiveRoute('monthly');
                  }}
                />
              )}

              {activeRoute === 'daily' && (
                <DailyReportView
                  selectedDate={selectedDate}
                  onChangeDate={handleChangeDate}
                  dailyMenu={dailyMenu}
                  transactions={dailyOnlyTransactions}
                  currentUserId={effectiveUid}
                  currentUserName={effectiveName}
                  defaultBranch={profile.branch}
                  isAdmin={isAdmin}
                  firebaseLinked={false}
                  serverDailyNote={serverDailyNotes[selectedDate] || null}
                  onSaveDailyNoteServer={handleSaveDailyNoteServer}
                  onCreateRow={async (payload, customId) => {
                    const created = await createTransactionServer(payload, customId);
                    upsertTxInState(created);
                    showToast('Baris harian tersimpan & langsung tersinkron live ke semua akun.');
                  }}
                  onUpdateRow={async (txId, payload) => {
                    const updated = await updateTransactionServer(txId, payload);
                    upsertTxInState(updated);
                  }}
                  onDeleteRow={handleDeleteTransaction}
                  onUpdateStatus={handleUpdateTxStatus}
                  onOpenCorporate={() => setActiveRoute('corporate')}
                  onOpenCod={() => setActiveRoute('cod')}
                  onOpenUtang={() => setActiveRoute('utang')}
                  customCategories={customDailyCategories}
                  onAddCustomCategory={async (name) => {
                    const updated = await addCustomCategoryServer('daily', name);
                    setCustomDailyCategories(updated);
                    showToast(`Kategori "${name}" tersimpan & tersinkron ke semua akun.`);
                  }}
                  debts={debts}
                  onCreateDebt={async (payload) => {
                    const res = await createDebtServer(payload);
                    upsertDebtInState(res.debt);
                    upsertTxInState(res.transaction);
                    showToast(`Pinjaman dari ${res.debt.lenderName} tercatat & saldo bertambah.`);
                  }}
                />
              )}

              {activeRoute === 'corporate' && (
                <CorporateView
                  selectedYear={selectedYear}
                  selectedMonth={selectedMonth}
                  selectedDate={selectedDate}
                  onChangeDate={handleChangeDate}
                  onOpenDailyReport={() => setActiveRoute('daily')}
                  transactions={dailyOnlyTransactions}
                  companies={corporateCompanies}
                  currentUserId={effectiveUid}
                  defaultBranch={profile.branch}
                  isAdmin={isAdmin}
                  onCreateCompany={async (payload) => {
                    const created = await createCorporateCompanyServer(payload);
                    upsertCompanyInState(created);
                    showToast(`Perusahaan "${created.name}" berhasil didaftarkan.`);
                    return created;
                  }}
                  onUpdateCompany={async (companyId, payload) => {
                    const updated = await updateCorporateCompanyServer(companyId, payload);
                    upsertCompanyInState(updated);
                    showToast('Data perusahaan berhasil diperbarui.');
                  }}
                  onDeleteCompany={async (companyId) => {
                    await deleteCorporateCompanyServer(companyId);
                    removeCompanyInState(companyId);
                    showToast('Perusahaan berhasil dihapus.');
                  }}
                  onCreateRow={async (payload, customId) => {
                    const created = await createTransactionServer(payload, customId);
                    upsertTxInState(created);
                    showToast('Pengiriman corporate berhasil disimpan & tersinkron live ke semua akun.');
                  }}
                  onUpdateRow={async (txId, payload) => {
                    const updated = await updateTransactionServer(txId, payload);
                    upsertTxInState(updated);
                  }}
                  onDeleteRow={handleDeleteTransaction}
                  onUpdateStatus={handleUpdateTxStatus}
                />
              )}

              {activeRoute === 'cod' && (
                <CodView
                  selectedYear={selectedYear}
                  selectedMonth={selectedMonth}
                  selectedDate={selectedDate}
                  onChangeDate={handleChangeDate}
                  onOpenDailyReport={() => setActiveRoute('daily')}
                  transactions={dailyOnlyTransactions}
                  currentUserId={effectiveUid}
                  defaultBranch={profile.branch}
                  isAdmin={isAdmin}
                  onCreateRow={async (payload, customId) => {
                    const created = await createTransactionServer(payload, customId);
                    upsertTxInState(created);
                    showToast('Pengiriman COD berhasil disimpan & tersinkron live ke semua akun.');
                  }}
                  onUpdateRow={async (txId, payload) => {
                    const updated = await updateTransactionServer(txId, payload);
                    upsertTxInState(updated);
                  }}
                  onDeleteRow={handleDeleteTransaction}
                  onUpdateStatus={handleUpdateTxStatus}
                />
              )}

              {activeRoute === 'sub_agen' && canAccessRoute('sub_agen') && (
                <SubAgenView
                  selectedYear={selectedYear}
                  selectedMonth={selectedMonth}
                  transactions={transactions}
                  customSubAgens={customSubAgens}
                  onAddSubAgen={async (name) => {
                    const updated = await addCustomSubAgenServer(name);
                    setCustomSubAgens(updated);
                    showToast(`Sub Agen "${name}" ditambahkan & tersinkron ke semua akun.`);
                  }}
                  onDeleteSubAgen={
                    isDirektur || isAdmin
                      ? async (name) => {
                          const updated = await deleteCustomSubAgenServer(name);
                          setCustomSubAgens(updated);
                          showToast(`Sub Agen "${name}" dihapus.`);
                        }
                      : undefined
                  }
                  onOpenDate={(isoDate) => {
                    handleChangeDate(isoDate);
                    setActiveRoute('daily');
                  }}
                />
              )}

              {activeRoute === 'khusus' && canAccessRoute('khusus') && (
                <KeuanganKhususView
                  selectedDate={selectedDate}
                  selectedYear={selectedYear}
                  selectedMonth={selectedMonth}
                  onChangeDate={handleChangeDate}
                  transactions={transactions}
                  canManage={canAccessRoute('khusus')}
                  defaultBranch={profile.branch}
                  customCategories={customKhususCategories}
                  onAddCustomCategory={async (name) => {
                    const updated = await addCustomCategoryServer('khusus', name);
                    setCustomKhususCategories(updated);
                    showToast(`Kategori khusus "${name}" tersimpan & tersinkron live.`);
                  }}
                  debts={debts}
                  onOpenUtang={() => setActiveRoute('utang')}
                  onCreateDebt={async (payload) => {
                    const res = await createDebtServer(payload);
                    upsertDebtInState(res.debt);
                    upsertTxInState(res.transaction);
                    showToast(`Pinjaman khusus dari ${res.debt.lenderName} tercatat & saldo bertambah.`);
                  }}
                  onCreateRow={async (payload, customId) => {
                    const created = await createTransactionServer(payload, customId);
                    upsertTxInState(created);
                    showToast('Data keuangan khusus tersimpan & tersinkron live ke semua akun yang berizin.');
                  }}
                  onUpdateRow={async (txId, payload) => {
                    const updated = await updateTransactionServer(txId, payload);
                    upsertTxInState(updated);
                  }}
                  onDeleteRow={handleDeleteTransaction}
                />
              )}

              {activeRoute === 'utang' && (
                <UtangView
                  debts={debts}
                  canAccessKhusus={canAccessRoute('khusus')}
                  isManager={isDirektur || isAdmin}
                  currentUserId={effectiveUid}
                  onAddDebtPayment={async (debtId, payload) => {
                    const res = await addDebtPaymentServer(debtId, payload);
                    upsertDebtInState(res.debt);
                    upsertTxInState(res.createdTx);
                    showToast(
                      res.debt.status === 'sudah_terbayar'
                        ? `Utang ke ${res.debt.lenderName} lunas & saldo terpotong.`
                        : `Cicilan utang ke ${res.debt.lenderName} tercatat & sisa utang berkurang.`
                    );
                  }}
                  onDeleteDebtPayment={async (debtId, paymentId) => {
                    const res = await deleteDebtPaymentServer(debtId, paymentId);
                    upsertDebtInState(res.debt);
                    if (res.deletedTxId) removeTxInState(res.deletedTxId);
                    showToast('Riwayat cicilan dibatalkan & sisa utang dikembalikan.');
                  }}
                  onUpdateDebtStatus={async (debtId, status, paidDate) => {
                    const res = await updateDebtStatusServer(debtId, status, paidDate);
                    upsertDebtInState(res.debt);
                    if (res.createdTx) upsertTxInState(res.createdTx);
                    if (res.deletedTxIds) {
                      for (const tid of res.deletedTxIds) removeTxInState(tid);
                    } else if (res.deletedTxId) {
                      removeTxInState(res.deletedTxId);
                    }
                    showToast(
                      status === 'sudah_terbayar'
                        ? 'Utang ditandai lunas & saldo berkurang.'
                        : 'Status utang dikembalikan ke Belum Terbayar.'
                    );
                  }}
                  onDeleteDebt={async (debtId) => {
                    const deletedTxIds = await deleteDebtServer(debtId);
                    removeDebtInState(debtId);
                    for (const tid of deletedTxIds) removeTxInState(tid);
                    showToast('Catatan utang beserta transaksi terkait berhasil dihapus.');
                  }}
                  onNavigateKhusus={() => setActiveRoute('khusus')}
                />
              )}

              {activeRoute === 'monthly' && canAccessRoute('monthly') && (
                <MonthlyReportView
                  selectedYear={selectedYear}
                  selectedMonth={selectedMonth}
                  onChangeMonth={setSelectedMonth}
                  transactions={transactions}
                  debts={debts}
                  canAccessKhusus={canAccessRoute('khusus')}
                  onOpenUtang={() => setActiveRoute('utang')}
                  onOpenDate={(isoDate, onlyKhusus) => {
                    handleChangeDate(isoDate);
                    setActiveRoute(onlyKhusus ? 'khusus' : 'daily');
                  }}
                />
              )}

              {activeRoute === 'annual' && canAccessRoute('annual') && (
                <AnnualReportView
                  selectedYear={selectedYear}
                  transactions={transactions}
                  debts={debts}
                  canAccessKhusus={canAccessRoute('khusus')}
                  onOpenUtang={() => setActiveRoute('utang')}
                  onOpenMonth={(month) => {
                    setSelectedMonth(month);
                    setActiveRoute('monthly');
                  }}
                />
              )}

              {activeRoute === 'settings' && (
                <SettingsView
                  liveWeather={liveWeather}
                  onEditAvatar={() => setProfilePhotoOpen(true)}
                  onOpenApprovals={isDirektur || isAdmin ? () => setApprovalsOpen(true) : undefined}
                  onOpenGuide={() => setActiveRoute('guide')}
                  onToast={showToast}
                />
              )}

              {activeRoute === 'guide' && (
                <GuideView
                  onNavigate={setActiveRoute}
                  canAccessRoute={canAccessRoute}
                />
              )}

              {activeRoute === 'trash' && (
                <TrashView
                  isAdmin={isDirektur || isAdmin}
                  refreshSignal={liveTrashTick}
                  onRestored={(item) => {
                    void loadServerData(true);
                    showToast(`"${item.title}" dipulihkan kembali ke ${item.sourceLabel}.`);
                  }}
                />
              )}
            </>
          )}
          </div>
        </main>

        <ThemeBottomShowcase
          theme={holidayTheme}
          route={activeRoute}
          weatherOverlay={liveWeather.descriptor.bannerOverlay}
          weatherLabel={
            liveWeather.weather
              ? `${liveWeather.location.city} ${liveWeather.weather.tempC}°C · ${liveWeather.descriptor.label}`
              : undefined
          }
        />
      </div>

      {/* Director & Admin Approval & Notifications Modal */}
      {(isDirektur || isAdmin) && (
        <AccountApprovalsModal
          open={approvalsOpen}
          onClose={() => setApprovalsOpen(false)}
          liveRefreshKey={liveAccountsTick}
        />
      )}

      {/* Edit Profile Photo Modal (Available for ALL accounts) */}
      <ProfilePhotoModal
        open={profilePhotoOpen}
        onClose={() => setProfilePhotoOpen(false)}
        onSaved={(msg) => showToast(msg)}
      />

      {/* Non-intrusive Toast Feedback */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 no-print tiki-enter-dashboard">
          <div
            className={`overflow-hidden rounded-xl shadow-xl border text-sm font-medium max-w-sm ${
              toast.tone === 'success'
                ? 'bg-slate-900/95 text-white border-white/15 backdrop-blur-sm'
                : 'bg-red-700 text-white border-red-800'
            }`}
          >
            {toast.tone === 'success' && (
              <div className="h-1 w-full" style={{ background: holidayTheme.accentGradientStyle }} />
            )}
            <div className="flex items-center gap-2.5 px-4 py-3">
              {toast.tone === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-200 shrink-0" />
              )}
              <span>{toast.message}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [showWelcome, setShowWelcome] = useState(true);
  const welcomeTheme = useMemo(() => getActiveHolidayTheme(), []);

  return (
    <ErrorBoundary>
      <AuthProvider>
        <WorkspaceShell />
        {showWelcome && (
          <WelcomeSplashOverlay
            theme={welcomeTheme}
            onComplete={() => setShowWelcome(false)}
          />
        )}
      </AuthProvider>
    </ErrorBoundary>
  );
}
