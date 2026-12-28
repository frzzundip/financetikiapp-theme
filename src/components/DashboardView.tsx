import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  AreaChart,
  Area,
  Legend,
} from 'recharts';
import {
  Download,
  Printer,
  FileSpreadsheet,
  Database,
  Clock,
  Loader2,
  HandCoins,
  ArrowRight,
} from 'lucide-react';
import { UserAvatarChip } from './UserAvatarChip';
import {
  DEFAULT_BRANCH,
  MONTH_NAMES_ID,
  MONTH_SHORT_ID,
  getDebtPaidAmount,
  getDebtRemainingAmount,
  isDebtBorrowTransaction,
  isDebtRepayTransaction,
  normalizeDisplayCategory,
  type DebtRecord,
  type FinancialTransaction,
} from '../types/finance';
import {
  formatDateID,
  formatDateTimeWithTzID,
  formatRupiah,
  formatRupiahCompact,
} from '../lib/formatters';
import {
  computeFinancialTotals,
  countsInSummaryIncome,
  isCorporateTransaction,
} from '../lib/tikikuBreakdown';
import { downloadSummaryReportAsJpg } from '../lib/summaryReportJpg';
import { ExpenseDonutChart } from './ExpenseDonutChart';
import { RupiahCell } from './RupiahCell';

interface DashboardViewProps {
  selectedYear: number;
  transactions: FinancialTransaction[];
  debts?: DebtRecord[];
  canAccessKhusus?: boolean;
  loading: boolean;
  onOpenDailyReport: () => void;
  onOpenMonth: (month: number) => void;
  onOpenUtang?: () => void;
}

interface MonthlyRow {
  monthIndex: number;
  monthShort: string;
  monthName: string;
  pemasukan: number;
  pinjamanMasuk: number;
  pengeluaran: number;
  bersih: number;
  kumulatif: number;
  count: number;
}

export function DashboardView({
  selectedYear,
  transactions,
  debts = [],
  canAccessKhusus = false,
  loading,
  onOpenDailyReport,
  onOpenMonth,
  onOpenUtang,
}: DashboardViewProps) {
  const [exportingJpg, setExportingJpg] = useState(false);

  const totals = useMemo(() => {
    const fin = computeFinancialTotals(transactions, { includePaidCorporate: true });
    const activeDays = new Set<string>();
    let latestTx: FinancialTransaction | null = null;
    let latestMs = 0;

    for (const tx of transactions) {
      activeDays.add(tx.date);
      const ms = tx.updatedAt?.toMillis?.() ?? tx.createdAt?.toMillis?.() ?? 0;
      if (ms >= latestMs) {
        latestMs = ms;
        latestTx = tx;
      }
    }

    return {
      pemasukan: fin.pemasukanDiterima,
      pengeluaran: fin.pengeluaran,
      pengeluaranOperasional: fin.pengeluaranOperasional,
      pinjamanMasuk: fin.pinjamanMasuk,
      pembayaranUtang: fin.pembayaranUtang,
      bersih: fin.saldoKas,
      saldoTunai: fin.saldoTunai,
      saldoNonTunai: fin.saldoNonTunai,
      tikikuTransfer: fin.tikikuTransfer,
      tikikuQris: fin.tikikuQris,
      corporateTotal: fin.corporateTotal,
      corporatePaid: fin.corporatePaid,
      corporateUnpaid: fin.corporateUnpaid,
      count: transactions.length,
      activeDaysCount: activeDays.size,
      latestTx,
    };
  }, [transactions]);

  const debtSummary = useMemo(() => {
    let dailyUnpaid = 0;
    let khususUnpaid = 0;
    let unpaidCount = 0;
    let partialCount = 0;
    for (const d of debts) {
      if (d.scope === 'khusus' && !canAccessKhusus) continue;
      const paidAmt = getDebtPaidAmount(d);
      const remaining = getDebtRemainingAmount(d);
      if (remaining > 0) {
        unpaidCount += 1;
        if (paidAmt > 0) partialCount += 1;
        if (d.scope === 'khusus') khususUnpaid += remaining;
        else dailyUnpaid += remaining;
      }
    }
    return {
      dailyUnpaid,
      khususUnpaid,
      totalUnpaid: dailyUnpaid + khususUnpaid,
      unpaidCount,
      partialCount,
    };
  }, [debts, canAccessKhusus]);

  const monthlyData: MonthlyRow[] = useMemo(() => {
    const rows: MonthlyRow[] = MONTH_NAMES_ID.map((name, idx) => ({
      monthIndex: idx + 1,
      monthShort: MONTH_SHORT_ID[idx],
      monthName: name,
      pemasukan: 0,
      pinjamanMasuk: 0,
      pengeluaran: 0,
      bersih: 0,
      kumulatif: 0,
      count: 0,
    }));

    for (const tx of transactions) {
      const mIdx = tx.month - 1;
      if (mIdx >= 0 && mIdx < 12) {
        if (tx.type === 'pemasukan') {
          if (isDebtBorrowTransaction(tx)) {
            rows[mIdx].pinjamanMasuk += tx.amount;
          } else if (countsInSummaryIncome(tx)) {
            rows[mIdx].pemasukan += tx.amount;
          }
        } else {
          rows[mIdx].pengeluaran += tx.amount;
        }
        rows[mIdx].count += 1;
      }
    }

    let running = 0;
    for (const row of rows) {
      row.bersih = row.pemasukan + row.pinjamanMasuk - row.pengeluaran;
      running += row.bersih;
      row.kumulatif = running;
    }
    return rows;
  }, [transactions]);

  const expenseSlices = useMemo(() => {
    const map = new Map<string, { name: string; value: number; count: number }>();
    for (const tx of transactions) {
      if (tx.type !== 'pengeluaran') continue;
      const cat = normalizeDisplayCategory(tx.category);
      const existing = map.get(cat) || { name: cat, value: 0, count: 0 };
      existing.value += tx.amount;
      existing.count += 1;
      map.set(cat, existing);
    }
    return Array.from(map.values());
  }, [transactions]);

  const recentTransactions = useMemo(
    () => transactions.slice(0, 8),
    [transactions]
  );

  const byCategorySummary = useMemo(() => {
    const map = new Map<
      string,
      { category: string; count: number; pemasukan: number; pengeluaran: number }
    >();
    for (const tx of transactions) {
      const cat = normalizeDisplayCategory(tx.category);
      const entry = map.get(cat) || {
        category: cat,
        count: 0,
        pemasukan: 0,
        pengeluaran: 0,
      };
      if (tx.type === 'pemasukan') {
        if (countsInSummaryIncome(tx)) {
          entry.pemasukan += tx.amount;
        }
      } else {
        entry.pengeluaran += tx.amount;
      }
      entry.count += 1;
      map.set(cat, entry);
    }
    return Array.from(map.values());
  }, [transactions]);

  const handleExportJPG = async () => {
    setExportingJpg(true);
    try {
      const nowY = new Date().getFullYear();
      await downloadSummaryReportAsJpg({
        fileName: `DASBOR_KEUANGAN_${selectedYear}.jpg`,
        docBadge: 'DASBOR KEUANGAN',
        titleText: `Tahun ${selectedYear}`,
        periodTableTitle: `REKAPITULASI BULANAN (${selectedYear})`,
        periodColHeader: 'Bulan',
        themeDateISO: selectedYear === nowY ? undefined : `${selectedYear}-06-15`,
        routeKey: 'dashboard',
        periodRows: monthlyData.map((r) => ({
          label: r.monthName,
          count: r.count,
          pemasukan: r.pemasukan,
          pengeluaran: r.pengeluaran,
          saldo: r.bersih,
        })),
        categoryRows: byCategorySummary,
        totalPemasukan: totals.pemasukan,
        totalPengeluaran: totals.pengeluaran,
        saldoBersih: totals.bersih,
        saldoTunai: totals.saldoTunai,
        saldoNonTunai: totals.saldoNonTunai,
        tikikuTransfer: totals.tikikuTransfer,
        tikikuQris: totals.tikikuQris,
        corporateTotal: totals.corporateTotal,
        corporatePaid: totals.corporatePaid,
        corporateUnpaid: totals.corporateUnpaid,
        pinjamanMasuk: totals.pinjamanMasuk,
        pembayaranUtang: totals.pembayaranUtang,
        saldoUtang: debtSummary.totalUnpaid,
        unpaidDebtCount: debtSummary.unpaidCount,
        totalEntries: totals.count,
        latestUpdateLabel: totals.latestTx
          ? formatDateTimeWithTzID(
              totals.latestTx.updatedAt || totals.latestTx.createdAt,
              totals.latestTx.updatedTzId,
              totals.latestTx.updatedTz
            )
          : '',
        latestUpdatedBy: totals.latestTx
          ? totals.latestTx.updatedByName || totals.latestTx.createdByName
          : '',
      });
    } finally {
      setExportingJpg(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="h-24 rounded-xl bg-white border border-slate-200 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <div className="xl:col-span-7 h-80 rounded-xl bg-white border border-slate-200 animate-pulse" />
          <div className="xl:col-span-5 h-80 rounded-xl bg-white border border-slate-200 animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Control Header Bar (matching Laporan Keuangan Harian) */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-semibold text-[#0040C0]">Sinkronisasi Langsung</span>
            <span aria-hidden="true">·</span>
            <span className="font-medium text-slate-700">{DEFAULT_BRANCH}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              {totals.latestTx ? (
                <>
                  Update terakhir{' '}
                  <strong className="font-semibold text-slate-800">
                    {formatDateTimeWithTzID(
                      totals.latestTx.updatedAt || totals.latestTx.createdAt,
                      totals.latestTx.updatedTzId,
                      totals.latestTx.updatedTz
                    )}
                  </strong>{' '}
                  oleh{' '}
                  <UserAvatarChip
                    uid={totals.latestTx.updatedBy || totals.latestTx.createdBy}
                    name={totals.latestTx.updatedByName || totals.latestTx.createdByName}
                    size="sm"
                  />
                </>
              ) : (
                'Belum ada input laporan harian'
              )}
            </span>
          </div>
          <h2 className="text-xl font-bold text-slate-900">
            Dasbor Keuangan — Tahun {selectedYear}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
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
            {exportingJpg ? 'Mengunduh...' : 'Unduh JPG'}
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

      {/* Empty state when no daily report entries exist for the year */}
      {transactions.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-lg bg-[#0040C0]/10 text-[#0040C0] flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Belum Ada Data Laporan Keuangan Harian di Tahun {selectedYear}
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Silakan isi data pada menu Laporan Keuangan Harian agar dasbor, rekapitulasi bulanan, dan rekapitulasi tahunan terhitung otomatis.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenDailyReport}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#0040C0] hover:bg-[#002B7F] text-white cursor-pointer whitespace-nowrap shrink-0 no-print"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Buka Laporan Harian
          </button>
        </div>
      )}

      {/* 6 KPI Summary Cards (Corporate & Saldo Utang separated cleanly from operational income) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
          <p className="text-[11px] font-medium text-slate-500">Pemasukan Usaha</p>
          <p className="text-base font-bold font-mono tabular-nums text-[#0040C0] mt-1">
            {formatRupiah(totals.pemasukan)}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums truncate">
            {totals.pinjamanMasuk > 0
              ? `+ Pinjaman: ${formatRupiah(totals.pinjamanMasuk)}`
              : totals.corporatePaid > 0
                ? `Corp Lunas: ${formatRupiah(totals.corporatePaid)}`
                : `${totals.activeDaysCount} hari · ${totals.count} baris`}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
          <p className="text-[11px] font-medium text-slate-500">Total Pengeluaran</p>
          <p className="text-base font-bold font-mono tabular-nums text-[#DC2626] mt-1">
            {formatRupiah(totals.pengeluaran)}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums truncate">
            {totals.pembayaranUtang > 0
              ? `Bayar utang: ${formatRupiah(totals.pembayaranUtang)}`
              : `Saldo Kas: ${formatRupiah(totals.bersih)}`}
          </p>
        </div>
        <div className="bg-white border border-emerald-200/80 rounded-xl px-4 py-3.5">
          <p className="text-[11px] font-medium text-emerald-800">Saldo Tunai</p>
          <p
            className={`text-base font-bold font-mono tabular-nums mt-1 ${
              totals.saldoTunai >= 0 ? 'text-emerald-700' : 'text-[#DC2626]'
            }`}
          >
            {formatRupiah(totals.saldoTunai)}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5 truncate">
            Akumulasi kas fisik
          </p>
        </div>
        <div className="bg-white border border-indigo-200/80 rounded-xl px-4 py-3.5">
          <p className="text-[11px] font-medium text-indigo-800">Saldo Non-Tunai</p>
          <p className="text-base font-bold font-mono tabular-nums text-indigo-900 mt-1">
            {formatRupiah(totals.saldoNonTunai)}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums truncate">
            {totals.corporatePaid > 0
              ? `Tf + QRIS + Corp Lunas`
              : `Tf: ${formatRupiah(totals.tikikuTransfer)} · QRIS: ${formatRupiah(totals.tikikuQris)}`}
          </p>
        </div>
        <div className="bg-amber-50/60 border border-amber-200 rounded-xl px-4 py-3.5">
          <p className="text-[11px] font-semibold text-amber-800">Tagihan Corporate</p>
          <p className="text-base font-bold font-mono tabular-nums text-amber-700 mt-1">
            {formatRupiah(totals.corporateUnpaid)}
          </p>
          <p className="text-[11px] text-amber-800/80 mt-0.5 tabular-nums truncate">
            {totals.corporatePaid > 0
              ? `Piutang · Lunas: ${formatRupiah(totals.corporatePaid)}`
              : 'Piutang belum dibayar'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onOpenUtang?.()}
          className="text-left bg-rose-50/60 border border-rose-200 hover:border-rose-400 hover:bg-rose-50 rounded-xl px-4 py-3.5 transition-colors cursor-pointer"
        >
          <p className="text-[11px] font-semibold text-rose-800 flex items-center justify-between gap-1">
            <span className="inline-flex items-center gap-1">
              <HandCoins className="w-3.5 h-3.5" />
              Saldo Utang
            </span>
            <ArrowRight className="w-3 h-3 text-rose-500" />
          </p>
          <p className="text-base font-bold font-mono tabular-nums text-[#BE123C] mt-1">
            {formatRupiah(debtSummary.totalUnpaid)}
          </p>
          <p className="text-[11px] text-rose-800/80 mt-0.5 tabular-nums truncate">
            {debtSummary.unpaidCount > 0
              ? canAccessKhusus && debtSummary.khususUnpaid > 0
                ? `Harian: ${formatRupiahCompact(debtSummary.dailyUnpaid)} · Khusus: ${formatRupiahCompact(debtSummary.khususUnpaid)}`
                : `${debtSummary.unpaidCount} belum lunas${debtSummary.partialCount > 0 ? ` (${debtSummary.partialCount} dicicil)` : ''}`
              : 'Tidak ada utang aktif'}
          </p>
        </button>
      </div>

      {/* Main Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        {/* Annual Bar Chart */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-slate-900">
              Grafik Pemasukan & Pengeluaran {selectedYear}
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Perbandingan pemasukan usaha &amp; pengeluaran bulanan (tanpa pinjaman &amp; piutang belum lunas)
            </p>
          </div>

          <div className="h-[300px] w-full flex-1 min-h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyData} margin={{ top: 8, right: 8, left: 4, bottom: 4 }} barGap={4}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="monthShort"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={{ stroke: '#E2E8F0' }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v) => formatRupiahCompact(Number(v)).replace('Rp ', '')}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  width={62}
                />
                <Tooltip
                  formatter={(value: unknown, name: unknown) => [
                    formatRupiah(Number(value)),
                    name === 'pemasukan' ? 'Pemasukan' : 'Pengeluaran',
                  ]}
                  labelFormatter={(label) => `Bulan ${label} ${selectedYear}`}
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #E2E8F0',
                    boxShadow: '0 8px 24px rgba(15, 23, 42, 0.08)',
                    fontSize: '12px',
                  }}
                />
                <Legend
                  formatter={(value) => (value === 'pemasukan' ? 'Pemasukan' : 'Pengeluaran')}
                  wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }}
                />
                <Bar dataKey="pemasukan" fill="#0040C0" radius={[4, 4, 0, 0]} maxBarSize={24} />
                <Bar dataKey="pengeluaran" fill="#DC2626" radius={[4, 4, 0, 0]} maxBarSize={24} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Expense Category Donut Chart with Full-Width Accounting Table */}
        <div className="xl:col-span-5">
          <ExpenseDonutChart
            title={`Pengeluaran per Kategori (${selectedYear})`}
            subtitle="Proporsi pengeluaran sesuai input Laporan Keuangan Harian"
            data={expenseSlices}
            emptyMessage={`Belum ada pengeluaran tercatat di tahun ${selectedYear}.`}
          />
        </div>
      </div>

      {/* Second Row: Cumulative Cashflow Area Chart + Latest Daily Entries Table */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        <div className="xl:col-span-6 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <div className="mb-3">
            <h3 className="text-sm font-bold text-slate-900">
              Tren Arus Kas Kumulatif {selectedYear}
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Akumulasi selisih pemasukan dikurangi pengeluaran sepanjang tahun
            </p>
          </div>
          <div className="h-[240px] w-full flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyData} margin={{ top: 8, right: 8, left: 4, bottom: 4 }}>
                <defs>
                  <linearGradient id="tikiCashflowFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0040C0" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#0040C0" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="monthShort"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={{ stroke: '#E2E8F0' }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v) => formatRupiahCompact(Number(v)).replace('Rp ', '')}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  width={62}
                />
                <Tooltip
                  formatter={(value: unknown) => [formatRupiah(Number(value)), 'Arus Kas Kumulatif']}
                  labelFormatter={(label) => `Akhir Bulan ${label} ${selectedYear}`}
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="kumulatif"
                  stroke="#0040C0"
                  strokeWidth={2.5}
                  fill="url(#tikiCashflowFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Recent Transactions Table (matching Laporan Harian table format) */}
        <div className="xl:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Input Harian Terbaru
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Entri terakhir dari Laporan Keuangan Harian
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenDailyReport}
              className="text-xs font-semibold text-[#0040C0] hover:text-[#002B7F] cursor-pointer whitespace-nowrap no-print"
            >
              Lihat Semua
            </button>
          </div>

          <div className="overflow-x-auto lg:overflow-x-visible flex-1">
            <table className="w-full min-w-[460px] lg:min-w-0 lg:table-fixed text-xs border-collapse">
              <thead>
                <tr className="bg-[#002B7F] text-white font-semibold">
                  <th className="text-left px-3 py-2 w-[42%] border-r border-white/15">
                    Keterangan Transaksi
                  </th>
                  <th className="text-left px-2.5 py-2 w-[26%] border-r border-white/15">
                    Kategori
                  </th>
                  <th className="text-right px-2.5 py-2 w-[32%]">
                    Nominal (Rp)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {recentTransactions.map((tx) => {
                  const isCorp = isCorporateTransaction(tx);
                  const isCorpPaid = isCorp && tx.status === 'terverifikasi';
                  const isDebtBorrow = isDebtBorrowTransaction(tx);
                  const isDebtRepay = isDebtRepayTransaction(tx);
                  return (
                    <tr
                      key={tx.id}
                      onClick={isDebtBorrow || isDebtRepay ? () => onOpenUtang?.() : onOpenDailyReport}
                      className={`cursor-pointer transition-colors ${
                        isCorp
                          ? isCorpPaid
                            ? 'bg-emerald-50/35 hover:bg-emerald-50/60'
                            : 'bg-amber-50/35 hover:bg-amber-50/60'
                          : isDebtBorrow
                            ? 'bg-rose-50/35 hover:bg-rose-50/60'
                            : isDebtRepay
                              ? 'bg-emerald-50/30 hover:bg-emerald-50/55'
                              : 'hover:bg-blue-50/35'
                      }`}
                    >
                      <td className="px-3 py-2 border-r border-slate-100">
                        <p className="font-semibold text-slate-900 truncate">{tx.description}</p>
                        <div className="flex items-center gap-1.5 text-[10px] text-slate-500 min-w-0">
                          <span className="shrink-0">{formatDateID(tx.date)} ·</span>
                          <UserAvatarChip
                            uid={tx.updatedBy || tx.createdBy}
                            name={tx.updatedByName || tx.createdByName}
                            size="xs"
                            nameClassName="text-slate-600 font-medium"
                          />
                        </div>
                      </td>
                      <td
                        className={`px-2.5 py-2 border-r border-slate-100 truncate ${
                          isCorp
                            ? isCorpPaid
                              ? 'text-emerald-800 font-medium'
                              : 'text-amber-800 font-medium'
                            : isDebtBorrow
                              ? 'text-[#BE123C] font-medium'
                              : isDebtRepay
                                ? 'text-emerald-800 font-medium'
                                : 'text-slate-600'
                        }`}
                      >
                        {normalizeDisplayCategory(tx.category)}
                        {isCorp
                          ? isCorpPaid
                            ? ' (Lunas)'
                            : ' (Tempo)'
                          : isDebtBorrow
                            ? ' (Bukan Omzet)'
                            : ''}
                      </td>
                      <td
                        className={`px-2.5 py-2 font-semibold text-[11px] ${
                          isCorp
                            ? isCorpPaid
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                            : isDebtBorrow
                              ? 'text-[#BE123C]'
                              : tx.type === 'pemasukan'
                                ? 'text-[#0040C0]'
                                : 'text-[#DC2626]'
                        }`}
                      >
                        <RupiahCell value={tx.amount} />
                      </td>
                    </tr>
                  );
                })}
                {recentTransactions.length === 0 && (
                  <tr>
                    <td colSpan={3} className="px-4 py-10 text-center text-slate-500">
                      Belum ada transaksi tercatat di tahun {selectedYear}.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Annual 12-Month Recap Table (matching Laporan Keuangan Harian format) */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-bold text-slate-900">
            Ringkasan Rekapitulasi Bulanan {selectedYear}
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Klik baris bulan untuk membuka rincian pada menu Rekapitulasi Bulanan
          </p>
        </div>
        <div className="overflow-x-auto lg:overflow-x-visible">
          <table className="w-full min-w-[700px] lg:min-w-0 lg:table-fixed text-xs border-collapse">
            <thead>
              <tr className="bg-[#002B7F] text-white font-semibold">
                <th className="text-left px-3 py-2.5 w-[20%] border-r border-white/15">
                  Bulan
                </th>
                <th className="text-right px-2.5 py-2.5 w-[17%] border-r border-white/15">
                  Pemasukan (Rp)
                </th>
                <th className="text-right px-2.5 py-2.5 w-[17%] border-r border-white/15">
                  Pengeluaran (Rp)
                </th>
                <th className="text-right px-2.5 py-2.5 w-[17%] border-r border-white/15">
                  Saldo Bersih (Rp)
                </th>
                <th className="text-right px-2.5 py-2.5 w-[19%] border-r border-white/15">
                  Kumulatif (Rp)
                </th>
                <th className="text-center px-2 py-2.5 w-[10%]">
                  Baris
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {monthlyData.map((row) => (
                <tr
                  key={row.monthIndex}
                  onClick={() => onOpenMonth(row.monthIndex)}
                  className="hover:bg-blue-50/40 cursor-pointer transition-colors"
                >
                  <td className="px-3 py-2 font-semibold text-slate-900 border-r border-slate-100 truncate">
                    {row.monthName} {selectedYear}
                  </td>
                  <td className="px-2.5 py-2 border-r border-slate-100 text-[11px] font-semibold text-[#0040C0]">
                    <RupiahCell value={row.pemasukan} showZeroDash />
                    {row.pinjamanMasuk > 0 && (
                      <div className="text-[10px] font-medium text-[#BE123C] text-right mt-0.5 tabular-nums">
                        + Pinjaman {formatRupiahCompact(row.pinjamanMasuk)}
                      </div>
                    )}
                  </td>
                  <td className="px-2.5 py-2 border-r border-slate-100 text-[11px] font-semibold text-[#DC2626]">
                    <RupiahCell value={row.pengeluaran} showZeroDash />
                  </td>
                  <td
                    className={`px-2.5 py-2 border-r border-slate-100 text-[11px] font-semibold ${
                      row.bersih > 0
                        ? 'text-emerald-700'
                        : row.bersih < 0
                          ? 'text-[#DC2626]'
                          : 'text-slate-400'
                    }`}
                  >
                    <RupiahCell value={row.bersih} showZeroDash />
                  </td>
                  <td className="px-2.5 py-2 border-r border-slate-100 text-[11px] text-slate-700 font-medium">
                    <RupiahCell value={row.kumulatif} showZeroDash />
                  </td>
                  <td className="px-2 py-2 text-center font-mono tabular-nums text-slate-600">
                    {row.count > 0 ? row.count : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 border-t-2 border-slate-300 font-bold text-slate-900 text-[11px]">
                <td className="px-3 py-2.5 uppercase tracking-wide text-slate-700 border-r border-slate-200">
                  Total Tahun {selectedYear}
                </td>
                <td className="px-2.5 py-2.5 border-r border-slate-200 text-[#0040C0]">
                  <RupiahCell value={totals.pemasukan} />
                  {totals.pinjamanMasuk > 0 && (
                    <div className="text-[10px] font-medium text-[#BE123C] text-right mt-0.5 tabular-nums">
                      + Pinjaman {formatRupiahCompact(totals.pinjamanMasuk)}
                    </div>
                  )}
                </td>
                <td className="px-2.5 py-2.5 border-r border-slate-200 text-[#DC2626]">
                  <RupiahCell value={totals.pengeluaran} />
                </td>
                <td
                  className={`px-2.5 py-2.5 border-r border-slate-200 ${
                    totals.bersih >= 0 ? 'text-emerald-700' : 'text-[#DC2626]'
                  }`}
                >
                  <RupiahCell value={totals.bersih} />
                </td>
                <td className="px-2.5 py-2.5 border-r border-slate-200 text-slate-900">
                  <RupiahCell value={totals.bersih} />
                </td>
                <td className="px-2 py-2.5 text-center font-mono tabular-nums text-slate-700">
                  {totals.count}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

    </div>
  );
}
