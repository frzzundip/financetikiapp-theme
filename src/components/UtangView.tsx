import { Fragment, useMemo, useState } from 'react';
import {
  HandCoins,
  CheckCircle2,
  Clock,
  Lock,
  Printer,
  Trash2,
  RotateCcw,
  Wallet,
  ShieldCheck,
  AlertCircle,
  Banknote,
  History,
  ChevronUp,
  CalendarRange,
  Info,
  Download,
  Loader2,
} from 'lucide-react';
import { KpiCard } from './KpiCard';
import { UserAvatarChip } from './UserAvatarChip';
import { RupiahCell } from './RupiahCell';
import { MarqueeText } from './MarqueeText';
import {
  DEFAULT_BRANCH,
  MONTH_NAMES_ID,
  PAYMENT_METHODS,
  getDebtPaidAmount,
  getDebtPayments,
  getDebtRemainingAmount,
  type DebtRecord,
  type DebtScope,
  type DebtStatus,
} from '../types/finance';
import type { AddDebtPaymentPayload } from '../lib/serverSync';
import {
  formatDateID,
  formatDateTimeWithTzID,
  formatRestoredBadgeID,
  formatRupiah,
  getTodayISO,
} from '../lib/formatters';
import { downloadDebtReportAsJpg } from '../lib/summaryReportJpg';

type DebtPeriodFilter = 'all' | 'range' | 'month';

const SETTLE_METHODS = ['Tunai / Kas', 'Transfer Bank', 'QRIS'] as const;

function shiftDateISO(iso: string, deltaDays: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

interface UtangViewProps {
  debts: DebtRecord[];
  canAccessKhusus: boolean;
  isManager: boolean;
  currentUserId?: string;
  onAddDebtPayment: (debtId: string, payload: AddDebtPaymentPayload) => Promise<void>;
  onDeleteDebtPayment: (debtId: string, paymentId: string) => Promise<void>;
  onUpdateDebtStatus: (debtId: string, status: DebtStatus, paidDate?: string) => Promise<void>;
  onDeleteDebt: (debtId: string) => Promise<void>;
  onNavigateKhusus: () => void;
}

export function UtangView({
  debts,
  canAccessKhusus,
  isManager,
  currentUserId,
  onAddDebtPayment,
  onDeleteDebtPayment,
  onUpdateDebtStatus,
  onDeleteDebt,
  onNavigateKhusus,
}: UtangViewProps) {
  const todayISO = getTodayISO();
  const [todayYear, todayMonth] = todayISO.split('-').map(Number);

  // Period filter state
  const [filterMode, setFilterMode] = useState<DebtPeriodFilter>('all');
  const [rangeStart, setRangeStart] = useState(() => shiftDateISO(todayISO, -6));
  const [rangeEnd, setRangeEnd] = useState(todayISO);
  const [filterMonth, setFilterMonth] = useState(todayMonth || 1);
  const [filterYear, setFilterYear] = useState(todayYear || new Date().getFullYear());

  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmResetId, setConfirmResetId] = useState<string | null>(null);
  const [tableFeedback, setTableFeedback] = useState<{
    scope: DebtScope;
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Inline installment / cicilan form state
  const [payDebtId, setPayDebtId] = useState<string | null>(null);
  const [payAmountRaw, setPayAmountRaw] = useState('');
  const [payDate, setPayDate] = useState(todayISO);
  const [payMethod, setPayMethod] = useState<string>(SETTLE_METHODS[0]);
  const [payNotes, setPayNotes] = useState('');
  const [payError, setPayError] = useState<string | null>(null);
  const [paySubmitting, setPaySubmitting] = useState(false);

  // Inline full settlement (Lunasi) method selector state
  const [settleDebtId, setSettleDebtId] = useState<string | null>(null);
  const [settleDate, setSettleDate] = useState(todayISO);
  const [settleMethod, setSettleMethod] = useState<string>(SETTLE_METHODS[0]);
  const [settleError, setSettleError] = useState<string | null>(null);
  const [settleSubmitting, setSettleSubmitting] = useState(false);

  // Inline payment history drawer state
  const [historyDebtId, setHistoryDebtId] = useState<string | null>(null);
  const [confirmDeletePaymentKey, setConfirmDeletePaymentKey] = useState<string | null>(null);
  const [exportingJpg, setExportingJpg] = useState(false);

  const yearOptions = useMemo(() => {
    const currentYear = todayYear || new Date().getFullYear();
    let minYear = Math.min(2000, filterYear);
    let maxYear = Math.max(currentYear + 50, filterYear + 10);
    for (const d of debts) {
      const y = Number(d.borrowDate?.slice(0, 4));
      if (Number.isFinite(y) && y > 1900) {
        if (y < minYear) minYear = y;
        if (y > maxYear) maxYear = y;
      }
    }
    const years: number[] = [];
    for (let y = maxYear; y >= minYear; y -= 1) years.push(y);
    return years;
  }, [debts, todayYear, filterYear]);

  const effectiveRange = useMemo(() => {
    const s = rangeStart || todayISO;
    const e = rangeEnd || todayISO;
    return s <= e ? { start: s, end: e } : { start: e, end: s };
  }, [rangeStart, rangeEnd, todayISO]);

  const activePeriodLabel = useMemo(() => {
    if (filterMode === 'all') return 'Keseluruhan';
    if (filterMode === 'range') {
      return `${formatDateID(effectiveRange.start)} s/d ${formatDateID(effectiveRange.end)}`;
    }
    return `${MONTH_NAMES_ID[(filterMonth - 1 + 12) % 12] || ''} ${filterYear}`;
  }, [filterMode, effectiveRange, filterMonth, filterYear]);

  const filteredDebts = useMemo(() => {
    if (filterMode === 'all') return debts;
    if (filterMode === 'range') {
      return debts.filter(
        (d) => d.borrowDate >= effectiveRange.start && d.borrowDate <= effectiveRange.end
      );
    }
    const prefix = `${filterYear}-${String(filterMonth).padStart(2, '0')}-`;
    return debts.filter((d) => d.borrowDate.startsWith(prefix));
  }, [debts, filterMode, effectiveRange, filterMonth, filterYear]);

  const dailyDebts = useMemo(
    () =>
      filteredDebts
        .filter((d) => d.scope === 'daily')
        .sort((a, b) => b.borrowDate.localeCompare(a.borrowDate) || b.createdAtMs - a.createdAtMs),
    [filteredDebts]
  );

  const khususDebts = useMemo(
    () =>
      filteredDebts
        .filter((d) => d.scope === 'khusus')
        .sort((a, b) => b.borrowDate.localeCompare(a.borrowDate) || b.createdAtMs - a.createdAtMs),
    [filteredDebts]
  );

  const stats = useMemo(() => {
    const summarize = (list: DebtRecord[]) => {
      let unpaid = 0;
      let paid = 0;
      let unpaidCount = 0;
      let partialCount = 0;
      for (const d of list) {
        const paidAmt = getDebtPaidAmount(d);
        const remaining = getDebtRemainingAmount(d);
        paid += paidAmt;
        unpaid += remaining;
        if (remaining > 0) {
          unpaidCount += 1;
          if (paidAmt > 0) partialCount += 1;
        }
      }
      return { unpaid, paid, unpaidCount, partialCount };
    };
    const daily = summarize(dailyDebts);
    const khusus = summarize(khususDebts);
    let overallUnpaid = 0;
    for (const d of debts) {
      if (d.scope === 'khusus' && !canAccessKhusus) continue;
      overallUnpaid += getDebtRemainingAmount(d);
    }
    return {
      dailyUnpaid: daily.unpaid,
      dailyPaid: daily.paid,
      dailyUnpaidCount: daily.unpaidCount,
      dailyPartialCount: daily.partialCount,
      khususUnpaid: khusus.unpaid,
      khususPaid: khusus.paid,
      khususUnpaidCount: khusus.unpaidCount,
      khususPartialCount: khusus.partialCount,
      totalUnpaid: daily.unpaid + (canAccessKhusus ? khusus.unpaid : 0),
      totalPaid: daily.paid + (canAccessKhusus ? khusus.paid : 0),
      overallUnpaid,
    };
  }, [debts, dailyDebts, khususDebts, canAccessKhusus]);

  const handleExportJPG = async () => {
    setExportingJpg(true);
    try {
      const visible = [...dailyDebts, ...(canAccessKhusus ? khususDebts : [])].sort(
        (a, b) => b.borrowDate.localeCompare(a.borrowDate) || b.createdAtMs - a.createdAtMs
      );
      let latestMs = 0;
      let latestLabel = '';
      let latestBy = '';
      for (const d of visible) {
        const ms = Number(d.updatedAtMs || d.createdAtMs || 0);
        if (ms > latestMs) {
          latestMs = ms;
          latestLabel = formatDateTimeWithTzID(ms, d.updatedTzId, d.updatedTz);
          latestBy = d.updatedByName || d.createdByName || '';
        }
      }
      const rows = visible.map((d) => {
        const paidAmount = getDebtPaidAmount(d);
        const remainingAmount = getDebtRemainingAmount(d);
        const statusLabel: 'Lunas' | 'Cicilan' | 'Belum Terbayar' =
          remainingAmount === 0
            ? 'Lunas'
            : paidAmount > 0
              ? 'Cicilan'
              : 'Belum Terbayar';
        const updMs = Number(d.updatedAtMs || d.createdAtMs || 0);
        return {
          scope: (d.scope === 'khusus' ? 'Khusus' : 'Harian') as 'Harian' | 'Khusus',
          borrowDate: formatDateID(d.borrowDate),
          lenderName: d.lenderName,
          notes: d.notes || undefined,
          paymentMethod: d.paymentMethod,
          originalAmount: d.amount,
          paidAmount,
          remainingAmount,
          statusLabel,
          updatedLabel: updMs ? formatDateTimeWithTzID(updMs, d.updatedTzId, d.updatedTz) : '',
          updatedBy: d.updatedByName || d.createdByName || '',
          restoredLabel: d.restoredAtMs ? formatRestoredBadgeID(d) || undefined : undefined,
        };
      });
      const safePeriod = activePeriodLabel
        .replace(/[^a-zA-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .toUpperCase();
      await downloadDebtReportAsJpg({
        fileName: `UTANG_${safePeriod || 'SEMUA'}_${todayISO}.jpg`,
        periodLabel: activePeriodLabel,
        dailyUnpaid: stats.dailyUnpaid,
        dailyCount: stats.dailyUnpaidCount,
        khususUnpaid: stats.khususUnpaid,
        khususCount: stats.khususUnpaidCount,
        showKhusus: canAccessKhusus,
        totalUnpaid: stats.totalUnpaid,
        totalPaid: stats.totalPaid,
        rows,
        latestUpdateLabel: latestLabel,
        latestUpdatedBy: latestBy,
        themeDateISO: todayISO,
      });
    } catch (err) {
      setTableFeedback({
        scope: 'daily',
        type: 'error',
        message: err instanceof Error ? err.message : 'Gagal mengunduh gambar JPG.',
      });
    } finally {
      setExportingJpg(false);
    }
  };

  const openPayForm = (debt: DebtRecord) => {
    if (payDebtId === debt.id) {
      setPayDebtId(null);
      setPayError(null);
      return;
    }
    const remaining = getDebtRemainingAmount(debt);
    setSettleDebtId(null);
    setSettleError(null);
    setPayDebtId(debt.id);
    setPayAmountRaw(remaining > 0 ? remaining.toLocaleString('id-ID') : '');
    setPayDate(todayISO);
    setPayMethod(
      SETTLE_METHODS.includes(debt.paymentMethod as (typeof SETTLE_METHODS)[number])
        ? debt.paymentMethod
        : SETTLE_METHODS[0]
    );
    setPayNotes('');
    setPayError(null);
    setTableFeedback(null);
  };

  const openSettleForm = (debt: DebtRecord) => {
    if (settleDebtId === debt.id) {
      setSettleDebtId(null);
      setSettleError(null);
      return;
    }
    setPayDebtId(null);
    setPayError(null);
    setSettleDebtId(debt.id);
    setSettleDate(todayISO);
    setSettleMethod(
      SETTLE_METHODS.includes(debt.paymentMethod as (typeof SETTLE_METHODS)[number])
        ? debt.paymentMethod
        : SETTLE_METHODS[0]
    );
    setSettleError(null);
    setTableFeedback(null);
  };

  const toggleHistory = (debtId: string) => {
    setHistoryDebtId((prev) => (prev === debtId ? null : debtId));
    setConfirmDeletePaymentKey(null);
  };

  const applyQuickRange = (days: number) => {
    setFilterMode('range');
    setRangeEnd(todayISO);
    setRangeStart(shiftDateISO(todayISO, -(days - 1)));
  };

  const handleAddPaymentSubmit = async (e: React.FormEvent, debt: DebtRecord) => {
    e.preventDefault();
    setPayError(null);
    const remaining = getDebtRemainingAmount(debt);
    const numeric = Number(payAmountRaw.replace(/[^0-9]/g, ''));
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setPayError('Nominal pembayaran harus lebih dari Rp 0.');
      return;
    }
    if (numeric > remaining) {
      setPayError(`Nominal melebihi sisa utang (${formatRupiah(remaining)}).`);
      return;
    }
    if (!payDate || payDate > todayISO) {
      setPayError('Tanggal bayar tidak boleh melebihi hari ini.');
      return;
    }
    setPaySubmitting(true);
    setBusyId(debt.id);
    try {
      await onAddDebtPayment(debt.id, {
        amount: numeric,
        paidDate: payDate,
        paymentMethod: payMethod,
        notes: payNotes.trim(),
      });
      const afterRemaining = Math.max(0, remaining - numeric);
      setTableFeedback({
        scope: debt.scope,
        type: 'success',
        message:
          afterRemaining === 0
            ? `Pelunasan ${formatRupiah(numeric)} untuk ${debt.lenderName} tercatat. Utang kini lunas & saldo ${payMethod} berkurang.`
            : `Cicilan ${formatRupiah(numeric)} untuk ${debt.lenderName} tercatat. Sisa utang tinggal ${formatRupiah(afterRemaining)}.`,
      });
      setPayDebtId(null);
      setPayAmountRaw('');
      setPayNotes('');
      setHistoryDebtId(debt.id);
    } catch (err) {
      setPayError(err instanceof Error ? err.message : 'Gagal menyimpan pembayaran.');
    } finally {
      setPaySubmitting(false);
      setBusyId(null);
    }
  };

  const handleConfirmSettle = async (debt: DebtRecord) => {
    const remaining = getDebtRemainingAmount(debt);
    if (remaining <= 0) return;
    if (!settleDate || settleDate > todayISO) {
      setSettleError('Tanggal pelunasan tidak boleh melebihi hari ini.');
      return;
    }
    setSettleError(null);
    setSettleSubmitting(true);
    setBusyId(debt.id);
    setTableFeedback(null);
    const paidAmount = getDebtPaidAmount(debt);
    try {
      await onAddDebtPayment(debt.id, {
        amount: remaining,
        paidDate: settleDate,
        paymentMethod: settleMethod,
        notes: paidAmount > 0 ? 'Pelunasan sisa cicilan' : 'Pelunasan penuh',
      });
      setSettleDebtId(null);
      setPayDebtId((prev) => (prev === debt.id ? null : prev));
      setHistoryDebtId(debt.id);
      setTableFeedback({
        scope: debt.scope,
        type: 'success',
        message: `Sisa utang ${formatRupiah(remaining)} ke ${debt.lenderName} dilunasi via ${settleMethod} & saldo terpotong.`,
      });
    } catch (err) {
      setSettleError(err instanceof Error ? err.message : 'Gagal melunasi utang.');
    } finally {
      setSettleSubmitting(false);
      setBusyId(null);
    }
  };

  const handleResetDebt = async (debt: DebtRecord) => {
    setBusyId(debt.id);
    setTableFeedback(null);
    try {
      await onUpdateDebtStatus(debt.id, 'belum_terbayar');
      setConfirmResetId(null);
      setHistoryDebtId((prev) => (prev === debt.id ? null : prev));
      setTableFeedback({
        scope: debt.scope,
        type: 'success',
        message: `Seluruh pembayaran untuk ${debt.lenderName} dibatalkan. Saldo utang kembali ${formatRupiah(debt.amount)}.`,
      });
    } catch (err) {
      setTableFeedback({
        scope: debt.scope,
        type: 'error',
        message: err instanceof Error ? err.message : 'Gagal mereset status utang.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeletePayment = async (debt: DebtRecord, paymentId: string, amount: number) => {
    setBusyId(debt.id);
    setTableFeedback(null);
    try {
      await onDeleteDebtPayment(debt.id, paymentId);
      setConfirmDeletePaymentKey(null);
      setTableFeedback({
        scope: debt.scope,
        type: 'success',
        message: `Pembayaran ${formatRupiah(amount)} untuk ${debt.lenderName} dibatalkan & saldo kas/non-tunai dipulihkan.`,
      });
    } catch (err) {
      setTableFeedback({
        scope: debt.scope,
        type: 'error',
        message: err instanceof Error ? err.message : 'Gagal membatalkan riwayat cicilan.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (debt: DebtRecord) => {
    setBusyId(debt.id);
    setTableFeedback(null);
    try {
      await onDeleteDebt(debt.id);
      setConfirmDeleteId(null);
      setPayDebtId((prev) => (prev === debt.id ? null : prev));
      setHistoryDebtId((prev) => (prev === debt.id ? null : prev));
    } catch (err) {
      setTableFeedback({
        scope: debt.scope,
        type: 'error',
        message: err instanceof Error ? err.message : 'Gagal menghapus catatan utang.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const renderDebtTable = (
    title: string,
    subtitle: string,
    rows: DebtRecord[],
    unpaidTotal: number,
    tableScope: DebtScope
  ) => (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-4 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
              tableScope === 'khusus'
                ? 'bg-indigo-50 text-indigo-700'
                : 'bg-amber-50 text-amber-700'
            }`}
          >
            {tableScope === 'khusus' ? (
              <ShieldCheck className="w-4 h-4" />
            ) : (
              <Wallet className="w-4 h-4" />
            )}
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">{title}</h3>
            <p className="text-[11px] text-slate-500">{subtitle}</p>
          </div>
        </div>
        <div className="text-left sm:text-right">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            Sisa Belum Terbayar
          </p>
          <p className="text-sm font-bold font-mono tabular-nums text-[#DC2626]">
            {formatRupiah(unpaidTotal)}
          </p>
        </div>
      </div>

      {tableFeedback && tableFeedback.scope === tableScope && (
        <div
          className={`mx-4 mt-3 flex items-center justify-between gap-2 text-xs font-medium rounded-lg px-3 py-2 border no-print ${
            tableFeedback.type === 'success'
              ? 'text-emerald-800 bg-emerald-50 border-emerald-200'
              : 'text-red-700 bg-red-50 border-red-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {tableFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{tableFeedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setTableFeedback(null)}
            className="text-[11px] font-semibold underline cursor-pointer shrink-0 opacity-75 hover:opacity-100"
          >
            Tutup
          </button>
        </div>
      )}

      <div className="overflow-x-auto mt-1">
        <table className="w-full min-w-[860px] text-xs border-collapse">
          <thead>
            <tr className="bg-[#002B7F] text-white font-semibold">
              <th className="text-center px-2 py-2.5 w-[40px] border-r border-white/15">No</th>
              <th className="text-left px-3 py-2.5 w-[112px] border-r border-white/15">Tgl Pinjam</th>
              <th className="text-left px-3 py-2.5 border-r border-white/15">Nama / Sumber Pinjaman</th>
              <th className="text-left px-3 py-2.5 w-[118px] border-r border-white/15">Metode Awal</th>
              <th className="text-right px-3 py-2.5 w-[170px] border-r border-white/15">Pinjaman / Sisa</th>
              <th className="text-center px-3 py-2.5 w-[144px] border-r border-white/15">Status</th>
              <th className="text-left px-3 py-2.5 w-[164px] border-r border-white/15">Diperbarui</th>
              <th className="text-center px-2.5 py-2.5 w-[186px] no-print">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {rows.map((debt, idx) => {
              const payments = getDebtPayments(debt).slice().sort((a, b) =>
                a.paidDate.localeCompare(b.paidDate) || a.createdAtMs - b.createdAtMs
              );
              const paidAmount = getDebtPaidAmount(debt);
              const remaining = getDebtRemainingAmount(debt);
              const isPaid = remaining === 0;
              const isPartial = paidAmount > 0 && remaining > 0;
              const progressPct =
                debt.amount > 0 ? Math.min(100, Math.round((paidAmount / debt.amount) * 100)) : 0;
              const isBusy = busyId === debt.id;
              const canDelete = isManager || (!!currentUserId && debt.createdBy === currentUserId);
              const isPayOpen = payDebtId === debt.id;
              const isSettleOpen = settleDebtId === debt.id;
              const isHistoryOpen = historyDebtId === debt.id;
              const enteredPayAmount = Number(payAmountRaw.replace(/[^0-9]/g, ''));
              const previewAfterPay =
                Number.isFinite(enteredPayAmount) && enteredPayAmount > 0
                  ? Math.max(0, remaining - enteredPayAmount)
                  : remaining;

              const presetOptions: { label: string; value: number }[] = [];
              if (remaining > 20000) {
                const p25 = Math.floor(remaining * 0.25 / 1000) * 1000;
                const p50 = Math.floor(remaining * 0.5 / 1000) * 1000;
                if (p25 > 0) presetOptions.push({ label: '25%', value: p25 });
                if (p50 > 0 && p50 !== p25) presetOptions.push({ label: '50%', value: p50 });
              }
              if (remaining > 0) {
                presetOptions.push({ label: 'Lunasi', value: remaining });
              }

              return (
                <Fragment key={debt.id}>
                  <tr
                    className={
                      isPaid
                        ? 'bg-emerald-50/25'
                        : isPartial
                        ? 'bg-amber-50/20 hover:bg-amber-50/35'
                        : 'hover:bg-slate-50'
                    }
                  >
                    <td className="px-2 py-2.5 text-center font-mono text-[11px] text-slate-500 border-r border-slate-100 align-top">
                      {idx + 1}
                    </td>
                    <td className="px-3 py-2.5 font-medium text-slate-700 border-r border-slate-100 whitespace-nowrap align-top">
                      {formatDateID(debt.borrowDate)}
                      {isPaid && debt.paidDate && (
                        <div className="text-[10px] text-emerald-700 mt-0.5">
                          Lunas {formatDateID(debt.paidDate)}
                        </div>
                      )}
                      {isPartial && payments.length > 0 && (
                        <div className="text-[10px] text-amber-700 mt-0.5">
                          {payments.length}x cicilan
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 border-r border-slate-100 align-top">
                      <p className="font-semibold text-slate-900">{debt.lenderName}</p>
                      {debt.notes && (
                        <p className="text-[11px] text-slate-500 mt-0.5">{debt.notes}</p>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-[11px] font-medium text-slate-700 border-r border-slate-100 whitespace-nowrap align-top">
                      {debt.paymentMethod}
                    </td>
                    <td className="px-3 py-2.5 border-r border-slate-100 align-top">
                      <div className="font-bold text-slate-800">
                        <RupiahCell value={debt.amount} />
                      </div>
                      {paidAmount > 0 && (
                        <div className="mt-1 space-y-0.5 text-[10px] font-mono tabular-nums">
                          <div className="flex items-center justify-between gap-2 text-emerald-700">
                            <span className="font-sans">Terbayar</span>
                            <span className="font-semibold">{formatRupiah(paidAmount)}</span>
                          </div>
                          {remaining > 0 && (
                            <div className="flex items-center justify-between gap-2 text-[#DC2626]">
                              <span className="font-sans">Sisa</span>
                              <span className="font-bold">{formatRupiah(remaining)}</span>
                            </div>
                          )}
                          {isPartial && (
                            <div className="h-1.5 w-full rounded-full bg-amber-100 overflow-hidden mt-1">
                              <div
                                className="h-full rounded-full bg-amber-500 transition-all"
                                style={{ width: `${progressPct}%` }}
                              />
                            </div>
                          )}
                        </div>
                      )}
                      {paidAmount === 0 && (
                        <div className="mt-0.5 text-[10px] font-semibold text-[#DC2626] text-right">
                          Belum dibayar
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-center border-r border-slate-100 align-top">
                      {isPaid ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Lunas
                        </span>
                      ) : isPartial ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold">
                          <Banknote className="w-3.5 h-3.5" />
                          Cicilan ({progressPct}%)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-100 text-red-700 text-[11px] font-bold">
                          <Clock className="w-3.5 h-3.5" />
                          Belum Terbayar
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-[11px] text-slate-600 border-r border-slate-100 align-top">
                      <UserAvatarChip
                        uid={debt.updatedBy || debt.createdBy}
                        name={debt.updatedByName || debt.createdByName}
                        size="xs"
                        nameClassName="text-slate-700 font-medium"
                      />
                      <div className="text-[10px] text-slate-400 tabular-nums mt-0.5">
                        {formatDateTimeWithTzID(
                          debt.updatedAtMs || debt.createdAtMs,
                          debt.updatedTzId,
                          debt.updatedTz
                        )}
                      </div>
                      {(() => {
                        const restoredLabel = formatRestoredBadgeID(debt);
                        return restoredLabel ? (
                          <div className="text-[9.5px] font-medium text-emerald-700 leading-tight mt-0.5" title={restoredLabel}>
                            {restoredLabel}
                          </div>
                        ) : null;
                      })()}
                    </td>
                    <td className="px-2.5 py-2.5 text-center no-print align-top">
                      <div className="flex flex-wrap items-center justify-center gap-1">
                        {!isPaid && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => openPayForm(debt)}
                              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors disabled:opacity-50 ${
                                isPayOpen
                                  ? 'bg-[#002B7F] text-white'
                                  : 'bg-[#0040C0] text-white hover:bg-[#002B7F]'
                              }`}
                              title="Catat pembayaran sebagian / cicilan"
                            >
                              {isPayOpen ? (
                                <ChevronUp className="w-3 h-3" />
                              ) : (
                                <Banknote className="w-3 h-3" />
                              )}
                              Cicil
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => openSettleForm(debt)}
                              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors disabled:opacity-50 ${
                                isSettleOpen
                                  ? 'bg-emerald-800 text-white'
                                  : 'bg-emerald-600 text-white hover:bg-emerald-700'
                              }`}
                              title={`Pilih metode pembayaran untuk melunasi sisa ${formatRupiah(remaining)}`}
                            >
                              {isSettleOpen ? (
                                <ChevronUp className="w-3 h-3" />
                              ) : (
                                <CheckCircle2 className="w-3 h-3" />
                              )}
                              Lunasi
                            </button>
                          </>
                        )}

                        {payments.length > 0 && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => toggleHistory(debt.id)}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors disabled:opacity-50 ${
                              isHistoryOpen
                                ? 'bg-slate-800 text-white'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                            title="Lihat riwayat pembayaran / cicilan"
                          >
                            <History className="w-3 h-3" />
                            {payments.length}
                          </button>
                        )}

                        {paidAmount > 0 &&
                          (confirmResetId === debt.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleResetDebt(debt)}
                                className="px-1.5 py-1 rounded bg-amber-600 text-white text-[10px] font-bold hover:bg-amber-700 cursor-pointer"
                              >
                                Ya
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmResetId(null)}
                                className="px-1.5 py-1 rounded bg-slate-200 text-slate-700 text-[10px] font-semibold cursor-pointer"
                              >
                                Tidak
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmResetId(debt.id)}
                              title="Batalkan semua pembayaran & kembalikan saldo utang penuh"
                              className="p-1 rounded text-slate-500 hover:text-amber-700 hover:bg-amber-50 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          ))}

                        {canDelete &&
                          (confirmDeleteId === debt.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDelete(debt)}
                                className="px-1.5 py-1 rounded bg-red-600 text-white text-[10px] font-bold hover:bg-red-700 cursor-pointer"
                              >
                                Ya
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-1.5 py-1 rounded bg-slate-200 text-slate-700 text-[10px] font-semibold cursor-pointer"
                              >
                                Tidak
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmDeleteId(debt.id)}
                              title="Hapus catatan utang beserta seluruh riwayat pembayarannya"
                              className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          ))}
                      </div>
                    </td>
                  </tr>

                  {/* Expandable Installment Payment Form */}
                  {isPayOpen && !isPaid && (
                    <tr className="bg-blue-50/40 no-print">
                      <td colSpan={8} className="px-4 py-3.5 border-b border-blue-200/70">
                        <form
                          onSubmit={(e) => void handleAddPaymentSubmit(e, debt)}
                          className="space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <h4 className="text-xs font-bold text-[#002B7F] flex items-center gap-1.5">
                                <Banknote className="w-3.5 h-3.5" />
                                Bayar / Cicil Utang: {debt.lenderName}
                              </h4>
                              <p className="text-[11px] text-slate-600">
                                Sisa saat ini:{' '}
                                <strong className="text-[#DC2626] font-mono tabular-nums">
                                  {formatRupiah(remaining)}
                                </strong>
                                {Number.isFinite(enteredPayAmount) &&
                                  enteredPayAmount > 0 &&
                                  enteredPayAmount <= remaining && (
                                    <>
                                      {' '}
                                      → Setelah bayar:{' '}
                                      <strong
                                        className={`font-mono tabular-nums ${
                                          previewAfterPay === 0
                                            ? 'text-emerald-700'
                                            : 'text-amber-700'
                                        }`}
                                      >
                                        {previewAfterPay === 0
                                          ? 'Lunas (Rp 0)'
                                          : formatRupiah(previewAfterPay)}
                                      </strong>
                                    </>
                                  )}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {presetOptions.map((preset) => (
                                <button
                                  key={preset.label}
                                  type="button"
                                  onClick={() =>
                                    setPayAmountRaw(preset.value.toLocaleString('id-ID'))
                                  }
                                  className="px-2.5 py-1 text-[10px] font-bold rounded-md border border-blue-200 bg-white text-[#0040C0] hover:bg-blue-50 cursor-pointer"
                                >
                                  {preset.label} ({formatRupiah(preset.value)})
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                                Nominal Bayar (Rp)
                              </label>
                              <input
                                type="text"
                                inputMode="numeric"
                                value={payAmountRaw}
                                onChange={(e) => {
                                  const digits = e.target.value.replace(/[^0-9]/g, '');
                                  setPayAmountRaw(
                                    digits ? Number(digits).toLocaleString('id-ID') : ''
                                  );
                                }}
                                placeholder="Contoh: 20.000"
                                className="w-full px-3 py-1.5 text-xs font-mono font-semibold rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                                Tanggal Bayar
                              </label>
                              <input
                                type="date"
                                value={payDate}
                                max={todayISO}
                                onChange={(e) => {
                                  const v = e.target.value;
                                  if (v && v <= todayISO) setPayDate(v);
                                }}
                                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                                Metode Bayar (Potong Saldo)
                              </label>
                              <select
                                value={payMethod}
                                onChange={(e) => setPayMethod(e.target.value)}
                                className="w-full px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:outline-none cursor-pointer"
                              >
                                {PAYMENT_METHODS.filter(
                                  (m) => m !== 'Tempo Korporat' && m !== 'COD (Bayar di Tujuan)'
                                ).map((pm) => (
                                  <option key={pm} value={pm}>
                                    {pm}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                                Catatan (Opsional)
                              </label>
                              <input
                                type="text"
                                value={payNotes}
                                onChange={(e) => setPayNotes(e.target.value)}
                                placeholder="Misal: cicilan dari pemasukan hari ini"
                                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:outline-none"
                              />
                            </div>
                          </div>

                          {payError && (
                            <div className="flex items-center gap-1.5 text-[11px] font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5">
                              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                              <span>{payError}</span>
                            </div>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-[10px] text-slate-500">
                              Tercatat sebagai <strong>Pembayaran Utang</strong> pada
                              tanggal bayar &amp; memotong saldo <strong>{payMethod}</strong>.
                            </p>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setPayDebtId(null);
                                  setPayError(null);
                                }}
                                className="px-3 py-1.5 text-[11px] font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                Batal
                              </button>
                              <button
                                type="submit"
                                disabled={paySubmitting}
                                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-[11px] font-bold rounded-lg bg-[#0040C0] text-white hover:bg-[#002B7F] disabled:opacity-50 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {paySubmitting ? 'Menyimpan...' : 'Simpan Pembayaran'}
                              </button>
                            </div>
                          </div>
                        </form>
                      </td>
                    </tr>
                  )}

                  {/* Expandable Quick Full Settlement (Lunasi) Method Choice Panel */}
                  {isSettleOpen && !isPaid && (
                    <tr className="bg-emerald-50/50 no-print">
                      <td colSpan={8} className="px-4 py-3.5 border-b border-emerald-200/80">
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <h4 className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                Lunasi Utang: {debt.lenderName}
                              </h4>
                              <p className="text-[11px] text-emerald-800">
                                Pilih metode pelunasan untuk sisa utang{' '}
                                <strong className="font-mono tabular-nums">
                                  {formatRupiah(remaining)}
                                </strong>
                                . Saldo metode terpilih akan terpotong.
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-col md:flex-row md:items-end gap-3">
                            <div className="flex-1">
                              <label className="block text-[10px] font-semibold text-emerald-900 mb-1.5">
                                Metode Pelunasan
                              </label>
                              <div className="flex flex-wrap gap-2">
                                {SETTLE_METHODS.map((method) => {
                                  const selected = settleMethod === method;
                                  return (
                                    <button
                                      key={method}
                                      type="button"
                                      onClick={() => setSettleMethod(method)}
                                      className={`px-3.5 py-2 text-xs font-bold rounded-lg border transition-colors cursor-pointer ${
                                        selected
                                          ? 'bg-emerald-600 border-emerald-600 text-white'
                                          : 'bg-white border-emerald-200 text-slate-700 hover:bg-emerald-50'
                                      }`}
                                    >
                                      {method}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            <div>
                              <label className="block text-[10px] font-semibold text-emerald-900 mb-1.5">
                                Tanggal Pelunasan
                              </label>
                              <input
                                type="date"
                                value={settleDate}
                                max={todayISO}
                                onChange={(e) => {
                                  const v = e.target.value;
                                  if (v && v <= todayISO) setSettleDate(v);
                                }}
                                className="px-3 py-1.5 text-xs rounded-lg border border-emerald-300 bg-white focus:border-emerald-600 focus:outline-none"
                              />
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setSettleDebtId(null);
                                  setSettleError(null);
                                }}
                                className="px-3 py-2 text-[11px] font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                Batal
                              </button>
                              <button
                                type="button"
                                disabled={settleSubmitting || isBusy}
                                onClick={() => void handleConfirmSettle(debt)}
                                className="inline-flex items-center gap-1.5 px-4 py-2 text-[11px] font-bold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {settleSubmitting ? 'Memproses...' : 'Konfirmasi Lunas'}
                              </button>
                            </div>
                          </div>

                          {settleError && (
                            <div className="flex items-center gap-1.5 text-[11px] font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5">
                              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                              <span>{settleError}</span>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}

                  {/* Expandable Payment History Drawer */}
                  {isHistoryOpen && payments.length > 0 && (
                    <tr className="bg-slate-50/80 no-print">
                      <td colSpan={8} className="px-4 py-3 border-b border-slate-200">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="text-[11px] font-bold text-slate-800 flex items-center gap-1.5">
                              <History className="w-3.5 h-3.5 text-[#0040C0]" />
                              Riwayat Pembayaran / Cicilan — {debt.lenderName} ({payments.length}{' '}
                              transaksi)
                            </h4>
                            <button
                              type="button"
                              onClick={() => setHistoryDebtId(null)}
                              className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                            >
                              Tutup
                            </button>
                          </div>

                          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                            <table className="w-full min-w-[600px] text-[11px] border-collapse">
                              <thead>
                                <tr className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
                                  <th className="text-left px-3 py-1.5 w-[90px]">Tahap</th>
                                  <th className="text-left px-3 py-1.5 w-[112px]">Tgl Bayar</th>
                                  <th className="text-left px-3 py-1.5 w-[124px]">Metode</th>
                                  <th className="text-right px-3 py-1.5 w-[130px]">Nominal</th>
                                  <th className="text-left px-3 py-1.5">Catatan</th>
                                  <th className="text-left px-3 py-1.5 w-[160px]">Dicatat Oleh</th>
                                  <th className="text-center px-2.5 py-1.5 w-[96px]">Aksi</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {payments.map((p, pIdx) => {
                                  const canUndo =
                                    isManager ||
                                    (!!currentUserId &&
                                      (debt.createdBy === currentUserId ||
                                        p.createdBy === currentUserId));
                                  const key = `${debt.id}:${p.id}`;
                                  return (
                                    <tr key={p.id} className="hover:bg-slate-50">
                                      <td className="px-3 py-2 font-semibold text-slate-700">
                                        {payments.length === 1 && remaining === 0
                                          ? 'Pelunasan'
                                          : `Cicilan ${pIdx + 1}`}
                                      </td>
                                      <td className="px-3 py-2 text-slate-700 whitespace-nowrap">
                                        {formatDateID(p.paidDate)}
                                      </td>
                                      <td className="px-3 py-2 text-slate-700 whitespace-nowrap">
                                        {p.paymentMethod}
                                      </td>
                                      <td className="px-3 py-2 text-right font-mono font-bold text-emerald-700 tabular-nums">
                                        {formatRupiah(p.amount)}
                                      </td>
                                      <td className="px-3 py-2 text-slate-500">
                                        {p.notes || '-'}
                                      </td>
                                      <td className="px-3 py-2 text-slate-600">
                                        <div className="font-medium text-slate-700">
                                          <MarqueeText>{p.createdByName || '-'}</MarqueeText>
                                        </div>
                                        <div className="text-[10px] text-slate-400 tabular-nums">
                                          {formatDateTimeWithTzID(
                                            p.createdAtMs,
                                            p.updatedTzId,
                                            p.updatedTz
                                          )}
                                        </div>
                                      </td>
                                      <td className="px-2.5 py-2 text-center">
                                        {canUndo ? (
                                          confirmDeletePaymentKey === key ? (
                                            <div className="inline-flex items-center gap-1">
                                              <button
                                                type="button"
                                                disabled={isBusy}
                                                onClick={() =>
                                                  void handleDeletePayment(debt, p.id, p.amount)
                                                }
                                                className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold hover:bg-red-700 cursor-pointer"
                                              >
                                                Ya
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => setConfirmDeletePaymentKey(null)}
                                                className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-semibold cursor-pointer"
                                              >
                                                Batal
                                              </button>
                                            </div>
                                          ) : (
                                            <button
                                              type="button"
                                              disabled={isBusy}
                                              onClick={() => setConfirmDeletePaymentKey(key)}
                                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                                              title="Batalkan cicilan ini & kembalikan sisa utang"
                                            >
                                              <RotateCcw className="w-3 h-3" />
                                              Undo
                                            </button>
                                          )
                                        ) : (
                                          <span className="text-slate-300">-</span>
                                        )}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                  {filterMode === 'all' ? (
                    'Belum ada catatan pinjaman / utang pada bagian ini.'
                  ) : (
                    <div className="space-y-2">
                      <p>
                        Tidak ada catatan pinjaman / utang pada periode{' '}
                        <strong className="text-slate-700">{activePeriodLabel}</strong>.
                      </p>
                      <button
                        type="button"
                        onClick={() => setFilterMode('all')}
                        className="inline-flex items-center gap-1 px-3 py-1 text-[11px] font-semibold rounded-md border border-slate-300 bg-white text-[#0040C0] hover:bg-slate-50 cursor-pointer"
                      >
                        Tampilkan Keseluruhan
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-semibold text-[#0040C0]">Saldo Utang Berjalan</span>
            <span aria-hidden="true">·</span>
            <span className="font-medium text-slate-700">{DEFAULT_BRANCH}</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <HandCoins className="w-5 h-5 text-[#0040C0]" />
            Catatan Pinjam Uang &amp; Utang
          </h2>
          <p className="text-xs text-slate-500">
            Saldo utang tetap tersimpan sampai lunas. Pembayaran bisa
            dilakukan bertahap/<strong>cicilan</strong> dari pemasukan hari berikutnya; saat
            pinjaman dicatat saldo bertambah, dan setiap cicilan memotong saldo pada
            tanggal bayar.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-start lg:self-auto no-print">
          <button
            type="button"
            disabled={exportingJpg}
            onClick={() => void handleExportJPG()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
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
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak
          </button>
        </div>
      </div>

      {/* 3 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <KpiCard
          tone={stats.dailyUnpaid > 0 ? 'amber' : 'slate'}
          label="Utang Harian Belum Dibayar"
          value={formatRupiah(stats.dailyUnpaid)}
          sub={`${stats.dailyUnpaidCount} pinjaman aktif${
            stats.dailyPartialCount > 0 ? ` · ${stats.dailyPartialCount} dicicil` : ''
          }`}
        />
        <KpiCard
          tone={canAccessKhusus ? 'indigo' : 'slate'}
          label="Utang Khusus Belum Dibayar"
          value={canAccessKhusus ? formatRupiah(stats.khususUnpaid) : undefined}
          valueContent={
            !canAccessKhusus ? (
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                <Lock className="w-3.5 h-3.5" />
                Perlu Izin Akses Khusus
              </div>
            ) : undefined
          }
          sub={
            canAccessKhusus
              ? `${stats.khususUnpaidCount} pinjaman aktif${
                  stats.khususPartialCount > 0 ? ` · ${stats.khususPartialCount} dicicil` : ''
                }`
              : undefined
          }
        />
        <KpiCard
          tone={stats.totalUnpaid > 0 ? 'rose' : 'slate'}
          label="Total Sisa Utang"
          value={formatRupiah(stats.totalUnpaid)}
          sub={
            filterMode === 'all'
              ? 'Akumulasi'
              : `Total semua periode: ${formatRupiah(stats.overallUnpaid)}`
          }
        />
      </div>

      {/* Period Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 mr-1">
              <CalendarRange className="w-4 h-4 text-[#0040C0]" />
              Periode Rincian:
            </span>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              {(
                [
                  { id: 'all', label: 'Keseluruhan' },
                  { id: 'range', label: 'Pekan / Rentang' },
                  { id: 'month', label: 'Bulan & Tahun' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterMode(tab.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                    filterMode === tab.id
                      ? 'bg-[#0040C0] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500">
              Menampilkan: <strong className="text-slate-800">{activePeriodLabel}</strong>
            </span>
            {filterMode !== 'all' && (
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className="px-2.5 py-1 text-[11px] font-semibold rounded-md border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {filterMode === 'range' && (
          <div className="pt-2 border-t border-slate-100 flex flex-col md:flex-row md:items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                  Dari Tanggal
                </label>
                <input
                  type="date"
                  value={rangeStart}
                  max={todayISO}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v && v <= todayISO) setRangeStart(v);
                  }}
                  className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:outline-none"
                />
              </div>
              <span className="text-xs text-slate-400 pb-2">s/d</span>
              <div>
                <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                  Sampai Tanggal
                </label>
                <input
                  type="date"
                  value={rangeEnd}
                  max={todayISO}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v && v <= todayISO) setRangeEnd(v);
                  }}
                  className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-slate-500 mr-1">Cepat:</span>
              {[
                { label: '7 Hari', days: 7 },
                { label: '14 Hari', days: 14 },
                { label: '30 Hari', days: 30 },
              ].map((preset) => (
                <button
                  key={preset.days}
                  type="button"
                  onClick={() => applyQuickRange(preset.days)}
                  className="px-2.5 py-1 text-[11px] font-semibold rounded-md border border-blue-200 bg-blue-50 text-[#0040C0] hover:bg-blue-100 cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {filterMode === 'month' && (
          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                Bulan
              </label>
              <select
                value={filterMonth}
                onChange={(e) => setFilterMonth(Number(e.target.value))}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:outline-none cursor-pointer min-w-[140px]"
              >
                {MONTH_NAMES_ID.map((m, idx) => (
                  <option key={m} value={idx + 1}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                Tahun
              </label>
              <select
                value={filterYear}
                onChange={(e) => setFilterYear(Number(e.target.value))}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:outline-none cursor-pointer min-w-[100px]"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        <div className="flex items-start gap-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
          <Info className="w-3.5 h-3.5 text-[#0040C0] shrink-0 mt-0.5" />
          <span>
            Menu ini khusus menampilkan rincian dan pengelolaan utang (cicil, lunasi, riwayat).
            Untuk menambah catatan pinjaman baru, silakan input melalui menu{' '}
            <strong className="text-slate-700">Laporan Harian</strong> atau{' '}
            <strong className="text-slate-700">Keuangan Khusus</strong>.
          </span>
        </div>
      </div>

      {/* Table 1: Utang Pengeluaran Harian */}
      {renderDebtTable(
        'Utang Pengeluaran Harian',
        'Dapat diakses dan dikontrol oleh semua akun yang terdaftar (Karyawan, Admin, dan Direktur).',
        dailyDebts,
        stats.dailyUnpaid,
        'daily'
      )}

      {/* Table 2: Utang Keuangan Khusus */}
      {canAccessKhusus ? (
        renderDebtTable(
          'Utang Keuangan Khusus',
          'Hanya dapat diakses oleh Direktur, Admin, atau karyawan yang telah diberi izin Keuangan Khusus.',
          khususDebts,
          stats.khususUnpaid,
          'khusus'
        )
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Utang Keuangan Khusus Terkunci</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Bagian ini hanya terbuka untuk Direktur, Admin, atau akun yang telah mendapat izin
                menu <strong>Keuangan Khusus</strong>.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onNavigateKhusus}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#0040C0] text-white hover:bg-[#002B7F] cursor-pointer shrink-0 transition-colors"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            Ajukan Izin Akses
          </button>
        </div>
      )}

    </div>
  );
}
