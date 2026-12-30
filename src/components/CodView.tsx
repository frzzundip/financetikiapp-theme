import { Fragment, useMemo, useState, type KeyboardEvent } from 'react';
import {
  Truck,
  Plus,
  Download,
  Printer,
  Search,
  CheckCircle2,
  Clock,
  Trash2,
  Lock,
  Loader2,
  Check,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  CalendarRange,
  ListOrdered,
  FileSpreadsheet,
  PackageCheck,
  X,
} from 'lucide-react';
import { KpiCard } from './KpiCard';
import { AppModal } from './AppModal';
import { RupiahCell } from './RupiahCell';
import { MarqueeText } from './MarqueeText';
import {
  DAILY_MENU_ID,
  DEFAULT_BRANCH,
  MONTH_NAMES_ID,
  type FinancialTransaction,
  type PaymentMethod,
  type TransactionStatus,
} from '../types/finance';
import {
  formatDateID,
  formatDateTimeWithTzID,
  formatRestoredBadgeID,
  formatRupiah,
  getTodayISO,
} from '../lib/formatters';
import { isCodTransaction } from '../lib/tikikuBreakdown';
import { downloadCodReportAsJpg } from '../lib/summaryReportJpg';
import type { TransactionInputPayload } from '../lib/firestoreService';

interface CodViewProps {
  selectedYear: number;
  selectedMonth: number;
  selectedDate: string;
  onChangeDate: (isoDate: string) => void;
  onOpenDailyReport: () => void;
  transactions: FinancialTransaction[];
  currentUserId: string;
  defaultBranch: string;
  isAdmin: boolean;
  onCreateRow: (payload: TransactionInputPayload, customId?: string) => Promise<void>;
  onUpdateRow: (txId: string, payload: TransactionInputPayload) => Promise<void>;
  onDeleteRow: (tx: FinancialTransaction) => Promise<void>;
  onUpdateStatus: (
    txId: string,
    status: TransactionStatus,
    paymentMethod?: PaymentMethod
  ) => Promise<void>;
}

type ViewMode = 'daily' | 'monthly' | 'all';
type StatusFilter = 'all' | 'unpaid' | 'paid';

const COD_SETTLE_METHODS: PaymentMethod[] = ['Tunai / Kas', 'Transfer Bank', 'QRIS'];

interface CodDraft {
  date: string;
  destination: string;
  resi: string;
  codFee: string;
  notes: string;
}

function shiftDateISO(iso: string, deltaDays: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + deltaDays);
  const ny = dt.getFullYear();
  const nm = String(dt.getMonth() + 1).padStart(2, '0');
  const nd = String(dt.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

function parseDigits(str: string): number {
  const cleaned = str.replace(/[^\d]/g, '');
  return cleaned ? Number(cleaned) : 0;
}

function formatInputDigits(str: string): string {
  const num = parseDigits(str);
  return num > 0 ? num.toLocaleString('id-ID') : '';
}

function formatSlashShort(iso: string): string {
  if (!iso || iso.length < 10) return iso;
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

function getCodDestinationLabel(tx: FinancialTransaction): string {
  return (tx.destination || tx.recipient || tx.description || '').trim();
}

function toDraft(tx: FinancialTransaction): CodDraft {
  return {
    date: tx.date,
    destination: getCodDestinationLabel(tx),
    resi: tx.resi || tx.referenceNo || '',
    codFee: tx.amount > 0 ? String(Math.round(tx.amount)) : '',
    notes: tx.notes || '',
  };
}

export function CodView({
  selectedYear,
  selectedMonth,
  selectedDate,
  onChangeDate,
  onOpenDailyReport,
  transactions,
  currentUserId,
  defaultBranch,
  isAdmin,
  onCreateRow,
  onUpdateRow,
  onDeleteRow,
  onUpdateStatus,
}: CodViewProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('daily');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [monthFilter, setMonthFilter] = useState<number>(selectedMonth);
  const [searchQuery, setSearchQuery] = useState('');

  // Inline drafts & status
  const [drafts, setDrafts] = useState<Record<string, CodDraft>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [exportingJpg, setExportingJpg] = useState(false);

  // Settle modal (pick how COD cash was received when package arrived)
  const [settleTx, setSettleTx] = useState<FinancialTransaction | null>(null);
  const [settleMethod, setSettleMethod] = useState<PaymentMethod>('Tunai / Kas');
  const [settling, setSettling] = useState(false);

  // Delete modal
  const [confirmDeleteTx, setConfirmDeleteTx] = useState<FinancialTransaction | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Add new COD row (simplified: Tujuan, No. Resi, Biaya COD, Catatan opsional)
  const [newDestination, setNewDestination] = useState('');
  const [newResi, setNewResi] = useState('');
  const [newCodFee, setNewCodFee] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [addingNew, setAddingNew] = useState(false);

  const showNotice = (msg: string) => {
    setNoticeMsg(msg);
    window.setTimeout(() => {
      setNoticeMsg((cur) => (cur === msg ? null : cur));
    }, 3000);
  };

  // All COD shipment rows for selectedYear (exclude pinned summary placeholder if ever created)
  const yearCodTxs = useMemo(() => {
    return transactions
      .filter((tx) => {
        if (tx.year !== selectedYear) return false;
        const idLower = (tx.id || '').toLowerCase();
        if (idLower.startsWith('daily_pin_') && idLower.endsWith('_pengiriman_cod')) return false;
        return isCodTransaction(tx);
      })
      .sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
  }, [transactions, selectedYear]);

  const dailyTxs = useMemo(
    () => yearCodTxs.filter((tx) => tx.date === selectedDate),
    [yearCodTxs, selectedDate]
  );

  const filteredRows = useMemo(() => {
    let base = yearCodTxs;
    if (viewMode === 'daily') {
      base = dailyTxs;
    } else if (viewMode === 'monthly' && monthFilter > 0) {
      base = yearCodTxs.filter((tx) => tx.month === monthFilter);
    }
    if (statusFilter === 'unpaid') {
      base = base.filter((tx) => tx.status !== 'terverifikasi');
    } else if (statusFilter === 'paid') {
      base = base.filter((tx) => tx.status === 'terverifikasi');
    }
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      base = base.filter((tx) =>
        [tx.destination, tx.recipient, tx.description, tx.resi, tx.referenceNo, tx.notes, tx.paymentMethod]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q)
      );
    }
    return base;
  }, [yearCodTxs, dailyTxs, viewMode, monthFilter, statusFilter, searchQuery]);

  const dailyTotals = useMemo(() => {
    let total = 0;
    let paid = 0;
    let unpaid = 0;
    for (const tx of dailyTxs) {
      total += tx.amount;
      if (tx.status === 'terverifikasi') paid += tx.amount;
      else unpaid += tx.amount;
    }
    return { total, paid, unpaid, count: dailyTxs.length };
  }, [dailyTxs]);

  const yearSummary = useMemo(() => {
    let total = 0;
    let paid = 0;
    let unpaid = 0;
    let tunaiPaid = 0;
    let nonTunaiPaid = 0;
    let latestTx: FinancialTransaction | null = null;
    let latestMs = 0;
    for (const tx of yearCodTxs) {
      total += tx.amount;
      if (tx.status === 'terverifikasi') {
        paid += tx.amount;
        if (tx.paymentMethod === 'Transfer Bank' || tx.paymentMethod === 'QRIS' || tx.paymentMethod === 'Giro / Cek') {
          nonTunaiPaid += tx.amount;
        } else {
          tunaiPaid += tx.amount;
        }
      } else {
        unpaid += tx.amount;
      }
      const ms = tx.updatedAt?.toMillis?.() ?? tx.createdAt?.toMillis?.() ?? 0;
      if (ms >= latestMs) {
        latestMs = ms;
        latestTx = tx;
      }
    }
    return {
      total,
      paid,
      unpaid,
      tunaiPaid,
      nonTunaiPaid,
      count: yearCodTxs.length,
      latestTx,
    };
  }, [yearCodTxs]);

  const handleAddCod = async () => {
    const cleanDest = newDestination.trim().toUpperCase();
    const codFee = parseDigits(newCodFee);

    if (!cleanDest) {
      setErrorMsg('Isi Kota / Tujuan pengiriman COD terlebih dahulu.');
      return;
    }
    if (codFee <= 0) {
      setErrorMsg('Isi nominal Biaya COD lebih dari 0.');
      return;
    }

    setAddingNew(true);
    setErrorMsg(null);
    try {
      const cleanResi = newResi.trim();
      await onCreateRow({
        menuId: DAILY_MENU_ID,
        type: 'pemasukan',
        date: selectedDate,
        referenceNo: cleanResi,
        category: 'Pengiriman COD',
        description: cleanDest,
        amount: codFee,
        branch: defaultBranch || DEFAULT_BRANCH,
        paymentMethod: 'COD (Bayar di Tujuan)',
        status: 'pending',
        notes: newNotes.trim(),
        resi: cleanResi,
        recipient: cleanDest,
        destination: cleanDest,
        serviceType: 'REG',
        weightKg: 1,
        pcs: 1,
        grossCost: 0,
        surcharge: 0,
        insurance: codFee,
      });
      setNewDestination('');
      setNewResi('');
      setNewCodFee('');
      setNewNotes('');
      showNotice('Pengiriman COD disimpan sebagai Piutang (tidak masuk saldo sampai Lunas).');
    } catch {
      setErrorMsg('Gagal menyimpan pengiriman COD. Periksa koneksi Anda.');
    } finally {
      setAddingNew(false);
    }
  };

  const updateDraft = (txId: string, patch: Partial<CodDraft>) => {
    setDrafts((prev) => {
      const base = prev[txId];
      if (!base) return prev;
      return { ...prev, [txId]: { ...base, ...patch } };
    });
  };

  const commitRow = async (tx: FinancialTransaction, override?: Partial<CodDraft>) => {
    const canEdit = isAdmin || tx.status !== 'terverifikasi';
    if (!canEdit) return;
    const base = drafts[tx.id] || toDraft(tx);
    const d = override ? { ...base, ...override } : base;

    const cleanDest = d.destination.trim().toUpperCase();
    const codFee = parseDigits(d.codFee);
    if (!cleanDest || codFee <= 0) return;

    const cleanResi = d.resi.trim();
    const cleanNotes = d.notes.trim();

    const unchanged =
      d.date === tx.date &&
      cleanDest === getCodDestinationLabel(tx).toUpperCase() &&
      codFee === Math.round(tx.amount) &&
      cleanResi === (tx.resi || tx.referenceNo || '') &&
      cleanNotes === (tx.notes || '').trim();

    if (unchanged) return;

    setSavingId(tx.id);
    setErrorMsg(null);
    try {
      await onUpdateRow(tx.id, {
        menuId: tx.menuId || DAILY_MENU_ID,
        type: 'pemasukan',
        date: d.date,
        referenceNo: cleanResi,
        category: 'Pengiriman COD',
        description: cleanDest,
        amount: codFee,
        branch: tx.branch || defaultBranch || DEFAULT_BRANCH,
        paymentMethod: tx.paymentMethod || 'COD (Bayar di Tujuan)',
        status: tx.status,
        notes: cleanNotes,
        resi: cleanResi,
        recipient: cleanDest,
        destination: cleanDest,
        serviceType: tx.serviceType || 'REG',
        weightKg: tx.weightKg ?? 1,
        pcs: tx.pcs ?? 1,
        grossCost: 0,
        surcharge: 0,
        insurance: codFee,
      });
      setSavedId(tx.id);
      window.setTimeout(() => {
        setSavedId((prev) => (prev === tx.id ? null : prev));
      }, 1500);
    } catch {
      setErrorMsg('Gagal memperbarui pengiriman COD.');
    } finally {
      setSavingId(null);
    }
  };

  const handleConfirmSettle = async () => {
    if (!settleTx || !isAdmin) return;
    setSettling(true);
    setErrorMsg(null);
    try {
      await onUpdateStatus(settleTx.id, 'terverifikasi', settleMethod);
      showNotice(
        `COD Tujuan ${getCodDestinationLabel(settleTx)} ditandai Lunas (${settleMethod}).`
      );
      setSettleTx(null);
    } catch {
      setErrorMsg('Gagal mengubah status pembayaran COD.');
    } finally {
      setSettling(false);
    }
  };

  const handleReopenUnpaid = async (tx: FinancialTransaction) => {
    if (!isAdmin) return;
    setSavingId(tx.id);
    setErrorMsg(null);
    try {
      await onUpdateStatus(tx.id, 'pending', 'COD (Bayar di Tujuan)');
      showNotice(`Status Tujuan ${getCodDestinationLabel(tx)} dikembalikan ke Piutang (Menunggu).`);
    } catch {
      setErrorMsg('Gagal mengubah status pembayaran COD.');
    } finally {
      setSavingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteTx) return;
    setDeletingId(confirmDeleteTx.id);
    setErrorMsg(null);
    try {
      await onDeleteRow(confirmDeleteTx);
      setConfirmDeleteTx(null);
      showNotice('Pengiriman COD dipindahkan ke Riwayat Hapus.');
    } catch {
      setErrorMsg('Gagal menghapus pengiriman COD.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleExportJPG = async () => {
    setExportingJpg(true);
    setErrorMsg(null);
    try {
      const targetRows = filteredRows;
      const filterLabel =
        viewMode === 'daily'
          ? `Harian (${formatDateID(selectedDate)})`
          : viewMode === 'monthly' && monthFilter > 0
            ? `${MONTH_NAMES_ID[monthFilter - 1]} ${selectedYear}`
            : `Semua Bulan ${selectedYear}`;
      await downloadCodReportAsJpg({
        year: selectedYear,
        themeDateISO: viewMode === 'daily' ? selectedDate : undefined,
        filterLabel,
        rows: targetRows.map((tx, idx) => ({
          no: idx + 1,
          dateLabel: formatDateID(tx.date),
          recipient: getCodDestinationLabel(tx) || '-',
          resi: tx.resi || tx.referenceNo || '',
          destination: getCodDestinationLabel(tx),
          ongkir: 0,
          codGoods: 0,
          totalAmount: tx.amount,
          isPaid: tx.status === 'terverifikasi',
          paymentMethod: tx.paymentMethod || 'COD (Bayar di Tujuan)',
          notes: tx.notes || '',
          updatedLabel: formatDateTimeWithTzID(
            tx.updatedAt || tx.createdAt,
            tx.updatedTzId,
            tx.updatedTz
          ),
          restoredLabel: tx.restoredAtMs ? formatRestoredBadgeID(tx) || undefined : undefined,
        })),
        totalAmount: targetRows.reduce((s, r) => s + r.amount, 0),
        paidAmount: targetRows
          .filter((r) => r.status === 'terverifikasi')
          .reduce((s, r) => s + r.amount, 0),
        unpaidAmount: targetRows
          .filter((r) => r.status !== 'terverifikasi')
          .reduce((s, r) => s + r.amount, 0),
        latestUpdateLabel: yearSummary.latestTx
          ? formatDateTimeWithTzID(
              yearSummary.latestTx.updatedAt || yearSummary.latestTx.createdAt,
              yearSummary.latestTx.updatedTzId,
              yearSummary.latestTx.updatedTz
            )
          : '',
        latestUpdatedBy: yearSummary.latestTx
          ? yearSummary.latestTx.updatedByName || yearSummary.latestTx.createdByName
          : '',
      });
    } catch {
      setErrorMsg('Gagal mengunduh laporan COD dalam format JPG.');
    } finally {
      setExportingJpg(false);
    }
  };

  const onEnterKey = (e: KeyboardEvent<HTMLInputElement>, fn: () => void) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.currentTarget.blur();
      fn();
    }
  };

  const filteredTotal = filteredRows.reduce((s, r) => s + r.amount, 0);
  const filteredPaid = filteredRows
    .filter((r) => r.status === 'terverifikasi')
    .reduce((s, r) => s + r.amount, 0);
  const filteredUnpaid = filteredTotal - filteredPaid;

  const renderStatusBadge = (tx: FinancialTransaction) => {
    const isPaid = tx.status === 'terverifikasi';
    if (!isAdmin) {
      return (
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold whitespace-nowrap ${
            isPaid ? 'bg-emerald-100 text-emerald-800' : 'bg-teal-100 text-teal-800'
          }`}
        >
          {isPaid ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
          {isPaid ? 'Lunas' : 'Piutang'}
        </span>
      );
    }
    return isPaid ? (
      <button
        type="button"
        onClick={() => void handleReopenUnpaid(tx)}
        disabled={savingId === tx.id}
        title="Klik untuk kembalikan ke Piutang (Menunggu)"
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold whitespace-nowrap bg-emerald-100 text-emerald-800 hover:bg-emerald-200 cursor-pointer disabled:opacity-50"
      >
        <CheckCircle2 className="w-3 h-3" />
        Lunas
      </button>
    ) : (
      <button
        type="button"
        onClick={() => {
          setSettleMethod('Tunai / Kas');
          setSettleTx(tx);
        }}
        disabled={savingId === tx.id}
        title="Paket sudah dibayar? Klik untuk tandai Lunas & masuk saldo"
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold whitespace-nowrap bg-teal-100 text-teal-800 hover:bg-teal-200 cursor-pointer disabled:opacity-50"
      >
        <Clock className="w-3 h-3" />
        Piutang
      </button>
    );
  };

  return (
    <Fragment>
      <div className="space-y-4">
        {/* Header Control Bar */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-teal-700 inline-flex items-center gap-1">
                <Truck className="w-3.5 h-3.5" />
                Pengiriman COD (Bayar di Tujuan)
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-slate-700">{DEFAULT_BRANCH}</span>
            </div>
            <div className="space-y-0.5">
              <h2 className="text-xl font-bold text-slate-900 leading-tight">
                Pengiriman COD
              </h2>
              <p className="text-xs font-semibold text-teal-700">
                {viewMode === 'daily' ? formatDateID(selectedDate) : `Tahun ${selectedYear}`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
            {/* Date Picker */}
            <div className="inline-flex items-center rounded-lg border border-slate-300 bg-white overflow-hidden">
              <button
                type="button"
                onClick={() => onChangeDate(shiftDateISO(selectedDate, -1))}
                className="p-2 text-slate-600 hover:bg-slate-100 cursor-pointer"
                aria-label="Hari sebelumnya"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <input
                type="date"
                min="1990-01-01"
                max={getTodayISO()}
                value={selectedDate}
                onChange={(e) => {
                  if (e.target.value && e.target.value <= getTodayISO()) onChangeDate(e.target.value);
                }}
                aria-label="Pilih tanggal pengiriman COD"
                className="px-2 py-1.5 text-xs font-semibold text-slate-800 bg-transparent focus:outline-none cursor-pointer"
              />
              <button
                type="button"
                disabled={selectedDate >= getTodayISO()}
                onClick={() => {
                  const next = shiftDateISO(selectedDate, 1);
                  if (next <= getTodayISO()) onChangeDate(next);
                }}
                className="p-2 text-slate-600 hover:bg-slate-100 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                aria-label="Hari berikutnya"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => onChangeDate(getTodayISO())}
              className="px-2.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Hari Ini
            </button>
            <button
              type="button"
              onClick={onOpenDailyReport}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#0040C0]" />
              Laporan Harian
            </button>
            <button
              type="button"
              disabled={exportingJpg}
              onClick={() => void handleExportJPG()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {exportingJpg ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              Unduh JPG
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak
            </button>
          </div>
        </div>

        {/* Feedback banners */}
        {errorMsg && (
          <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700 no-print">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className="flex-1">{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="text-red-500 hover:text-red-800 font-bold cursor-pointer"
            >
              ×
            </button>
          </div>
        )}
        {noticeMsg && (
          <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 no-print">
            <PackageCheck className="w-4 h-4 shrink-0" />
            <span>{noticeMsg}</span>
          </div>
        )}

        {/* 3 Compact KPI Cards */}
        {viewMode === 'daily' ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <KpiCard
              tone="teal"
              label="Piutang COD (Hari Ini)"
              value={formatRupiah(dailyTotals.unpaid)}
              sub={`${dailyTotals.count} paket · terpisah dari saldo`}
            />
            <KpiCard
              tone="red"
              label="Total Biaya COD (Hari Ini)"
              value={formatRupiah(dailyTotals.total)}
              sub="Belum masuk saldo sebelum dibayar"
            />
            <KpiCard
              tone="navy"
              label={`Piutang COD Tahun ${selectedYear}`}
              value={formatRupiah(yearSummary.unpaid)}
              sub={`${yearSummary.count} paket belum lunas`}
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <KpiCard
              tone="teal"
              label="Total Biaya COD"
              value={formatRupiah(filteredTotal)}
              sub={`${filteredRows.length} paket pada filter aktif`}
            />
            <KpiCard
              tone="red"
              label="Piutang COD (Belum Lunas)"
              value={formatRupiah(filteredUnpaid)}
              sub="Terpisah dari saldo"
            />
            <KpiCard
              tone="indigo"
              label={`Cashflow COD ${selectedYear}`}
              value={formatRupiah(yearSummary.paid)}
              sub={`Tunai: ${formatRupiah(yearSummary.tunaiPaid)} · Non-Tunai: ${formatRupiah(yearSummary.nonTunaiPaid)}`}
            />
          </div>
        )}

        {/* View Mode & Filter Toolbar */}
        <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 no-print">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'daily', label: 'Per Hari', icon: CalendarDays },
                { id: 'monthly', label: 'Per Bulan', icon: CalendarRange },
                { id: 'all', label: 'Semua Bulan', icon: ListOrdered },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setViewMode(id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  viewMode === id
                    ? 'bg-teal-700 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}

            {viewMode === 'monthly' && (
              <select
                value={monthFilter}
                onChange={(e) => setMonthFilter(Number(e.target.value))}
                aria-label="Filter bulan COD"
                className="ml-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
              >
                {MONTH_NAMES_ID.map((mName, idx) => (
                  <option key={mName} value={idx + 1}>
                    {mName} {selectedYear}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              aria-label="Filter status COD"
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <option value="all">Semua Status</option>
              <option value="unpaid">Piutang (Menunggu Sampai)</option>
              <option value="paid">Sudah Dibayar (Lunas)</option>
            </select>

            <div className="relative flex-1 sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari tujuan, resi, catatan..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 text-xs focus:outline-none focus:border-teal-600"
              />
            </div>
          </div>
        </div>

        {/* Simplified COD Table (only Tujuan, No. Resi, Tgl, Biaya COD, Metode Terima, Status, Aksi) */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-xs border-collapse">
              <thead>
                <tr className="bg-[#002B7F] text-white font-semibold">
                  <th className="text-center px-2 py-2.5 w-10 border-r border-white/15">No</th>
                  <th className="text-left px-3 py-2.5 border-r border-white/15">Tujuan</th>
                  <th className="text-left px-2.5 py-2.5 w-36 border-r border-white/15">No. Resi</th>
                  <th className="text-center px-2 py-2.5 w-24 border-r border-white/15">Tgl</th>
                  <th className="text-right px-3 py-2.5 w-36 border-r border-white/15">Biaya COD</th>
                  <th className="text-left px-2.5 py-2.5 w-36 border-r border-white/15">Metode Terima</th>
                  <th className="text-center px-2 py-2.5 w-24 border-r border-white/15">Status</th>
                  <th className="text-center px-2 py-2.5 w-16 no-print">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                      Belum ada data pengiriman COD pada periode ini.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((tx, idx) => {
                    const d = drafts[tx.id] || toDraft(tx);
                    const isPaid = tx.status === 'terverifikasi';
                    const canEdit = isAdmin || !isPaid;
                    const canDelete = isAdmin || (!isPaid && tx.createdBy === currentUserId);
                    const rowTotal = parseDigits(d.codFee);

                    return (
                      <tr
                        key={tx.id}
                        className={
                          isPaid ? 'bg-emerald-50/30 hover:bg-emerald-50/50' : 'hover:bg-teal-50/30'
                        }
                      >
                        <td className="px-2 py-2 text-center font-mono text-[11px] text-slate-500 border-r border-slate-100">
                          {idx + 1}
                        </td>
                        <td className="px-2 py-1.5 border-r border-slate-100">
                          {canEdit ? (
                            <input
                              type="text"
                              value={d.destination}
                              onChange={(e) => updateDraft(tx.id, { destination: e.target.value })}
                              onBlur={() => void commitRow(tx)}
                              onKeyDown={(e) => onEnterKey(e, () => void commitRow(tx))}
                              placeholder="Kota / tujuan"
                              className="w-full px-1.5 py-1 text-[11.5px] font-semibold text-slate-900 bg-transparent border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white rounded focus:outline-none"
                            />
                          ) : (
                            <div className="text-[11.5px] font-semibold text-slate-900 px-1.5">
                              <MarqueeText>{d.destination}</MarqueeText>
                            </div>
                          )}
                          {canEdit ? (
                            <input
                              type="text"
                              value={d.notes}
                              onChange={(e) => updateDraft(tx.id, { notes: e.target.value })}
                              onBlur={() => void commitRow(tx)}
                              onKeyDown={(e) => onEnterKey(e, () => void commitRow(tx))}
                              placeholder="Catatan opsional..."
                              className="w-full px-1.5 py-0.5 text-[10.5px] text-slate-500 bg-transparent border border-transparent hover:border-slate-200 focus:border-teal-500 focus:bg-white rounded focus:outline-none"
                            />
                          ) : d.notes ? (
                            <div className="px-1.5 text-[10.5px] text-slate-500">{d.notes}</div>
                          ) : null}
                          {(() => {
                            const restoredLabel = formatRestoredBadgeID(tx);
                            return restoredLabel ? (
                              <div className="px-1.5 pt-0.5 text-[9.5px] font-medium text-emerald-700 leading-tight">
                                <MarqueeText>{restoredLabel}</MarqueeText>
                              </div>
                            ) : null;
                          })()}
                        </td>
                        <td className="px-2 py-1.5 border-r border-slate-100">
                          {canEdit ? (
                            <input
                              type="text"
                              value={d.resi}
                              onChange={(e) => updateDraft(tx.id, { resi: e.target.value })}
                              onBlur={() => void commitRow(tx)}
                              onKeyDown={(e) => onEnterKey(e, () => void commitRow(tx))}
                              placeholder="No. Resi"
                              className="w-full px-1.5 py-1 text-[11px] font-mono text-teal-800 bg-transparent border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white rounded focus:outline-none"
                            />
                          ) : (
                            <span className="text-[11px] font-mono text-slate-700 px-1.5">
                              {d.resi || '—'}
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-1.5 text-[11px] font-mono text-slate-700 border-r border-slate-100 whitespace-nowrap text-center">
                          {formatSlashShort(tx.date)}
                        </td>
                        <td className="px-2 py-1.5 border-r border-slate-100">
                          {canEdit ? (
                            <input
                              type="text"
                              inputMode="numeric"
                              value={formatInputDigits(d.codFee)}
                              onChange={(e) => updateDraft(tx.id, { codFee: e.target.value })}
                              onBlur={() => void commitRow(tx)}
                              onKeyDown={(e) => onEnterKey(e, () => void commitRow(tx))}
                              placeholder="0"
                              className={`w-full px-1.5 py-1 text-[11.5px] font-mono font-bold text-right bg-transparent border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white rounded focus:outline-none tabular-nums ${
                                isPaid ? 'text-emerald-700' : 'text-teal-700'
                              }`}
                            />
                          ) : (
                            <div
                              className={`text-[11.5px] font-bold ${
                                isPaid ? 'text-emerald-700' : 'text-teal-700'
                              }`}
                            >
                              <RupiahCell value={rowTotal} />
                            </div>
                          )}
                        </td>
                        <td className="px-2.5 py-1.5 border-r border-slate-100 text-[10.5px] font-medium text-slate-700">
                          <MarqueeText>{tx.paymentMethod || 'COD (Bayar di Tujuan)'}</MarqueeText>
                        </td>
                        <td className="px-2 py-1.5 border-r border-slate-100 text-center">
                          {renderStatusBadge(tx)}
                        </td>
                        <td className="px-1.5 py-1.5 text-center no-print">
                          <div className="inline-flex items-center gap-0.5">
                            {savingId === tx.id && (
                              <Loader2 className="w-3 h-3 animate-spin text-teal-600" />
                            )}
                            {savedId === tx.id && savingId !== tx.id && (
                              <Check className="w-3 h-3 text-emerald-600" />
                            )}
                            {!canEdit && <Lock className="w-3 h-3 text-slate-400" />}
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteTx(tx)}
                                title="Hapus baris"
                                className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}

                {/* Add New COD Row (simplified: 1 nominal input column Biaya COD) */}
                {viewMode === 'daily' && (
                  <tr className="bg-teal-50/45 no-print">
                    <td className="px-2 py-2 text-center text-teal-700 font-bold border-r border-slate-200">
                      <Plus className="w-3.5 h-3.5 mx-auto" />
                    </td>
                    <td className="px-2 py-2 border-r border-slate-200 space-y-1">
                      <input
                        type="text"
                        value={newDestination}
                        onChange={(e) => setNewDestination(e.target.value)}
                        onKeyDown={(e) => onEnterKey(e, () => void handleAddCod())}
                        placeholder="Tujuan pengiriman (contoh: POSO) *"
                        className="w-full px-2.5 py-1 rounded border border-teal-200 bg-white text-[11.5px] font-semibold focus:outline-none focus:border-teal-600"
                      />
                      <input
                        type="text"
                        value={newNotes}
                        onChange={(e) => setNewNotes(e.target.value)}
                        placeholder="Catatan opsional"
                        className="w-full px-2.5 py-0.5 rounded border border-slate-200 bg-white text-[10.5px] focus:outline-none focus:border-teal-500"
                      />
                    </td>
                    <td className="px-2 py-2 border-r border-slate-200">
                      <input
                        type="text"
                        value={newResi}
                        onChange={(e) => setNewResi(e.target.value)}
                        onKeyDown={(e) => onEnterKey(e, () => void handleAddCod())}
                        placeholder="No. Resi"
                        className="w-full px-2 py-1 rounded border border-slate-200 bg-white text-[11px] font-mono focus:outline-none focus:border-teal-600"
                      />
                    </td>
                    <td className="px-2 py-2 text-center text-[10.5px] font-mono text-slate-500 border-r border-slate-200">
                      {formatSlashShort(selectedDate)}
                    </td>
                    <td className="px-2 py-2 border-r border-slate-200">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={formatInputDigits(newCodFee)}
                        onChange={(e) => setNewCodFee(e.target.value)}
                        onKeyDown={(e) => onEnterKey(e, () => void handleAddCod())}
                        placeholder="Biaya COD *"
                        className="w-full px-2 py-1 rounded border border-teal-200 bg-white text-[11.5px] font-mono font-bold text-right tabular-nums text-teal-800 focus:outline-none focus:border-teal-600"
                      />
                    </td>
                    <td className="px-2.5 py-2 border-r border-slate-200 text-[10.5px] text-teal-700 font-semibold">
                      Bayar di Tujuan
                    </td>
                    <td colSpan={2} className="px-2 py-2 text-center">
                      <button
                        type="button"
                        disabled={addingNew}
                        onClick={() => void handleAddCod()}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-bold disabled:opacity-50 cursor-pointer whitespace-nowrap"
                      >
                        {addingNew ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Plus className="w-3.5 h-3.5" />
                        )}
                        Tambah
                      </button>
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 border-t-2 border-slate-300 font-bold text-slate-900">
                  <td colSpan={4} className="px-3 py-2.5 text-right text-xs uppercase tracking-wide">
                    TOTAL ({filteredRows.length} PAKET COD)
                  </td>
                  <td className="px-2.5 py-2.5 text-teal-800 border-l border-slate-200">
                    <RupiahCell value={filteredTotal} />
                  </td>
                  <td colSpan={3} className="px-3 py-2.5 text-[11px] font-semibold border-l border-slate-200">
                    <span className="text-teal-700">Piutang: {formatRupiah(filteredUnpaid)}</span>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>

      {/* Settle COD Payment Modal */}
      {settleTx && (
        <AppModal onClose={() => setSettleTx(null)}>
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full overflow-hidden shadow-2xl">
            <div className="h-1.5 w-full bg-gradient-to-r from-teal-600 via-emerald-500 to-teal-500" />
            <div className="p-5 sm:p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700 shrink-0">
                    <PackageCheck className="w-4.5 h-4.5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-bold text-slate-900">
                      Tandai Paket COD Lunas
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5 break-words">
                      Tujuan {getCodDestinationLabel(settleTx)}
                      {settleTx.resi ? ` · Resi ${settleTx.resi}` : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSettleTx(null)}
                  aria-label="Tutup"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="px-4 py-3 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-teal-900">Biaya COD Diterima</span>
                <span className="font-mono text-base font-bold text-teal-800 tabular-nums">
                  {formatRupiah(settleTx.amount)}
                </span>
              </div>
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Uang COD diterima melalui:
                </label>
                <div className="grid grid-cols-1 gap-2">
                  {COD_SETTLE_METHODS.map((m) => (
                    <label
                      key={m}
                      className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                        settleMethod === m
                          ? 'border-teal-600 bg-teal-50 text-teal-900 ring-1 ring-teal-600/20'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span>{m}</span>
                      <input
                        type="radio"
                        name="codSettleMethod"
                        value={m}
                        checked={settleMethod === m}
                        onChange={() => setSettleMethod(m)}
                        className="accent-teal-700"
                      />
                    </label>
                  ))}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setSettleTx(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={settling}
                  onClick={() => void handleConfirmSettle()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  {settling && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Simpan Lunas
                </button>
              </div>
            </div>
          </div>
        </AppModal>
      )}

      {/* Confirm Delete Modal */}
      {confirmDeleteTx && (
        <AppModal onClose={() => setConfirmDeleteTx(null)}>
          <div className="bg-white rounded-2xl border border-slate-200 max-w-sm w-full overflow-hidden shadow-2xl">
            <div className="h-1.5 w-full bg-gradient-to-r from-red-600 to-rose-500" />
            <div className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900">Hapus Pengiriman COD?</h3>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteTx(null)}
                  aria-label="Tutup"
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Data COD <strong>Tujuan {getCodDestinationLabel(confirmDeleteTx)}</strong> (
                {formatRupiah(confirmDeleteTx.amount)}) akan dipindahkan ke <strong>Riwayat Hapus</strong> dan dapat dipulihkan dalam 5 hari.
              </p>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteTx(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={deletingId === confirmDeleteTx.id}
                  onClick={() => void handleConfirmDelete()}
                  className="px-3.5 py-2 rounded-lg bg-[#DC2626] hover:bg-red-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  Hapus
                </button>
              </div>
            </div>
          </div>
        </AppModal>
      )}
    </Fragment>
  );
}
