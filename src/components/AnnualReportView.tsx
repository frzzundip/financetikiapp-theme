import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Download, Printer, ArrowRight, Clock, Loader2, HandCoins } from 'lucide-react';
import { UserAvatarChip } from './UserAvatarChip';
import {
  DEFAULT_BRANCH,
  MONTH_NAMES_ID,
  MONTH_SHORT_ID,
  getDebtPaidAmount,
  getDebtRemainingAmount,
  isDebtBorrowTransaction,
  normalizeDisplayCategory,
  type DebtRecord,
  type FinancialTransaction,
} from '../types/finance';
import {
  formatDateTimeWithTzID,
  formatRupiah,
  formatRupiahCompact,
} from '../lib/formatters';
import { computeFinancialTotals, countsInSummaryIncome } from '../lib/tikikuBreakdown';
import { downloadSummaryReportAsJpg } from '../lib/summaryReportJpg';
import { ExpenseDonutChart } from './ExpenseDonutChart';
import { RupiahCell } from './RupiahCell';

interface AnnualReportViewProps {
  selectedYear: number;
  transactions: FinancialTransaction[];
  debts?: DebtRecord[];
  canAccessKhusus?: boolean;
  onOpenUtang?: () => void;
  onOpenMonth: (month: number) => void;
}

export function AnnualReportView({
  selectedYear,
  transactions,
  debts = [],
  canAccessKhusus = false,
  onOpenUtang,
  onOpenMonth,
}: AnnualReportViewProps) {
  const [exportingJpg, setExportingJpg] = useState(false);

  const yearTxs = useMemo(
    () => transactions.filter((tx) => tx.year === selectedYear),
    [transactions, selectedYear]
  );

  const monthlyRows = useMemo(() => {
    const rows = MONTH_NAMES_ID.map((name, i) => ({
      monthIndex: i + 1,
      monthShort: MONTH_SHORT_ID[i],
      monthName: name,
      pemasukan: 0,
      pinjamanMasuk: 0,
      pengeluaran: 0,
      saldo: 0,
      count: 0,
    }));
    for (const tx of yearTxs) {
      const idx = tx.month - 1;
      if (idx >= 0 && idx < 12) {
        if (tx.type === 'pemasukan') {
          if (isDebtBorrowTransaction(tx)) {
            rows[idx].pinjamanMasuk += tx.amount;
          } else if (countsInSummaryIncome(tx)) {
            rows[idx].pemasukan += tx.amount;
          }
        } else {
          rows[idx].pengeluaran += tx.amount;
        }
        rows[idx].count += 1;
      }
    }
    for (const r of rows) {
      r.saldo = r.pemasukan + r.pinjamanMasuk - r.pengeluaran;
    }
    return rows;
  }, [yearTxs]);

  const byCategory = useMemo(() => {
    const map = new Map<
      string,
      { category: string; pemasukan: number; pinjamanMasuk: number; pengeluaran: number; count: number }
    >();
    for (const tx of yearTxs) {
      const cat = normalizeDisplayCategory(tx.category);
      const entry = map.get(cat) || {
        category: cat,
        pemasukan: 0,
        pinjamanMasuk: 0,
        pengeluaran: 0,
        count: 0,
      };
      if (tx.type === 'pemasukan') {
        if (isDebtBorrowTransaction(tx)) {
          entry.pinjamanMasuk += tx.amount;
        } else if (countsInSummaryIncome(tx)) {
          entry.pemasukan += tx.amount;
        }
      } else {
        entry.pengeluaran += tx.amount;
      }
      entry.count += 1;
      map.set(cat, entry);
    }
    return Array.from(map.values()).sort(
      (a, b) =>
        b.pemasukan + b.pinjamanMasuk + b.pengeluaran -
        (a.pemasukan + a.pinjamanMasuk + a.pengeluaran)
    );
  }, [yearTxs]);

  const expenseSlices = useMemo(() => {
    const map = new Map<string, { name: string; value: number; count: number }>();
    for (const tx of yearTxs) {
      if (tx.type !== 'pengeluaran') continue;
      const cat = normalizeDisplayCategory(tx.category);
      const existing = map.get(cat) || { name: cat, value: 0, count: 0 };
      existing.value += tx.amount;
      existing.count += 1;
      map.set(cat, existing);
    }
    return Array.from(map.values());
  }, [yearTxs]);

  const totals = useMemo(() => {
    const fin = computeFinancialTotals(yearTxs, { includePaidCorporate: true });
    const activeDays = new Set<string>();
    let latestTx: FinancialTransaction | null = null;
    let latestMs = 0;

    for (const tx of yearTxs) {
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
      saldo: fin.saldoKas,
      saldoTunai: fin.saldoTunai,
      saldoNonTunai: fin.saldoNonTunai,
      tikikuTransfer: fin.tikikuTransfer,
      tikikuQris: fin.tikikuQris,
      corporateTotal: fin.corporateTotal,
      corporatePaid: fin.corporatePaid,
      corporateUnpaid: fin.corporateUnpaid,
      count: yearTxs.length,
      activeDaysCount: activeDays.size,
      latestTx,
    };
  }, [yearTxs]);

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

  const handleExportJPG = async () => {
    setExportingJpg(true);
    try {
      const nowY = new Date().getFullYear();
      await downloadSummaryReportAsJpg({
        fileName: `REKAP_TAHUNAN_${selectedYear}.jpg`,
        docBadge: 'REKAPITULASI TAHUNAN',
        titleText: `Tahun ${selectedYear}`,
        periodTableTitle: `REKAPITULASI 12 BULAN (${selectedYear})`,
        periodColHeader: 'Bulan',
        themeDateISO: selectedYear === nowY ? undefined : `${selectedYear}-06-15`,
        routeKey: 'annual',
        periodRows: monthlyRows.map((r) => ({
          label: r.monthName,
          count: r.count,
          pemasukan: r.pemasukan,
          pengeluaran: r.pengeluaran,
          saldo: r.saldo,
        })),
        categoryRows: byCategory.map((c) => ({
          category: c.category,
          count: c.count,
          pemasukan: c.pemasukan,
          pengeluaran: c.pengeluaran,
        })),
        totalPemasukan: totals.pemasukan,
        totalPengeluaran: totals.pengeluaran,
        saldoBersih: totals.saldo,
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

  return (
    <div className="space-y-5">
      {/* Header Bar (matching Laporan Keuangan Harian) */}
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
                'Belum ada input pada tahun ini'
              )}
            </span>
          </div>
          <h2 className="text-xl font-bold text-slate-900">
            Rekapitulasi Tahunan — {selectedYear}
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

      {/* 6 KPI Summary Cards (aligned with Dashboard, Daily, Monthly, and Utang) */}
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
              : `Saldo Kas: ${formatRupiah(totals.saldo)}`}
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
              ? 'Tf + QRIS + Corp Lunas'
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

      {/* Charts Row: Annual Bar + Annual Expense Category Donut */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <h3 className="text-sm font-bold text-slate-900 mb-0.5">
            Diagram Pemasukan & Pengeluaran {selectedYear}
          </h3>
          <p className="text-[11px] text-slate-500 mb-4">
            Tersinkronisasi langsung dengan Dasbor Keuangan & Laporan Keuangan Harian
          </p>
          <div className="h-[260px] w-full flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyRows} margin={{ top: 8, right: 8, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="monthShort" tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} />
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
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Legend
                  formatter={(v) => (v === 'pemasukan' ? 'Pemasukan' : 'Pengeluaran')}
                  wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }}
                />
                <Bar dataKey="pemasukan" fill="#0040C0" radius={[4, 4, 0, 0]} maxBarSize={24} />
                <Bar dataKey="pengeluaran" fill="#DC2626" radius={[4, 4, 0, 0]} maxBarSize={24} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-5">
          <ExpenseDonutChart
            title={`Proporsi Pengeluaran per Kategori (${selectedYear})`}
            subtitle="Diagram bulat porsi masing-masing kategori pengeluaran selama setahun"
            data={expenseSlices}
            emptyMessage={`Belum ada pengeluaran tercatat di tahun ${selectedYear}.`}
          />
        </div>
      </div>

      {/* Tables: Monthly Recap + Category Annual Recap */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-4 py-3.5 border-b border-slate-200">
            <h3 className="text-sm font-bold text-slate-900">
              Rekapitulasi 12 Bulan ({selectedYear})
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Klik baris bulan untuk membuka rincian Rekapitulasi Bulanan
            </p>
          </div>
          <div className="overflow-x-auto lg:overflow-x-visible flex-1">
            <table className="w-full min-w-[540px] lg:min-w-0 lg:table-fixed text-xs border-collapse">
              <thead>
                <tr className="bg-[#002B7F] text-white font-semibold">
                  <th className="text-left px-3 py-2.5 w-[22%] border-r border-white/15">
                    Bulan
                  </th>
                  <th className="text-right px-2 py-2.5 w-[24%] border-r border-white/15">
                    Pemasukan (Rp)
                  </th>
                  <th className="text-right px-2 py-2.5 w-[24%] border-r border-white/15">
                    Pengeluaran (Rp)
                  </th>
                  <th className="text-right px-2 py-2.5 w-[24%] border-r border-white/15">
                    Saldo Bersih (Rp)
                  </th>
                  <th className="text-center px-1 py-2.5 w-[6%] no-print"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {monthlyRows.map((r) => (
                  <tr
                    key={r.monthIndex}
                    onClick={() => onOpenMonth(r.monthIndex)}
                    className="hover:bg-blue-50/40 cursor-pointer transition-colors"
                  >
                    <td className="px-3 py-2 font-semibold text-slate-900 border-r border-slate-100 truncate">
                      {r.monthName}
                      {r.count > 0 && (
                        <span className="text-[10px] font-normal text-slate-400 ml-1">
                          ({r.count})
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-2 border-r border-slate-100 text-[11px] font-semibold text-[#0040C0]">
                      <RupiahCell value={r.pemasukan} showZeroDash />
                      {r.pinjamanMasuk > 0 && (
                        <div className="text-[10px] font-medium text-[#BE123C] text-right mt-0.5 tabular-nums">
                          + Pinjaman {formatRupiahCompact(r.pinjamanMasuk)}
                        </div>
                      )}
                    </td>
                    <td className="px-2 py-2 border-r border-slate-100 text-[11px] font-semibold text-[#DC2626]">
                      <RupiahCell value={r.pengeluaran} showZeroDash />
                    </td>
                    <td
                      className={`px-2 py-2 border-r border-slate-100 text-[11px] font-semibold ${
                        r.saldo > 0
                          ? 'text-emerald-700'
                          : r.saldo < 0
                            ? 'text-[#DC2626]'
                            : 'text-slate-400'
                      }`}
                    >
                      <RupiahCell value={r.saldo} showZeroDash />
                    </td>
                    <td className="px-1 py-2 text-center no-print">
                      <ArrowRight className="w-3.5 h-3.5 text-[#0040C0] inline" />
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 border-t-2 border-slate-300 font-bold text-slate-900 text-[11px]">
                  <td className="px-3 py-2.5 uppercase tracking-wide text-slate-700 border-r border-slate-200">
                    Total {selectedYear}
                  </td>
                  <td className="px-2 py-2.5 border-r border-slate-200 text-[#0040C0]">
                    <RupiahCell value={totals.pemasukan} />
                    {totals.pinjamanMasuk > 0 && (
                      <div className="text-[10px] font-medium text-[#BE123C] text-right mt-0.5 tabular-nums">
                        + Pinjaman {formatRupiahCompact(totals.pinjamanMasuk)}
                      </div>
                    )}
                  </td>
                  <td className="px-2 py-2.5 border-r border-slate-200 text-[#DC2626]">
                    <RupiahCell value={totals.pengeluaran} />
                  </td>
                  <td
                    className={`px-2 py-2.5 border-r border-slate-200 ${
                      totals.saldo >= 0 ? 'text-emerald-700' : 'text-[#DC2626]'
                    }`}
                  >
                    <RupiahCell value={totals.saldo} />
                  </td>
                  <td className="no-print"></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-4 py-3.5 border-b border-slate-200">
            <h3 className="text-sm font-bold text-slate-900">Rekapitulasi Kategori Setahun</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Total pemasukan & pengeluaran per pos kategori
            </p>
          </div>
          <div className="overflow-x-auto lg:overflow-x-visible flex-1">
            <table className="w-full min-w-[380px] lg:min-w-0 lg:table-fixed text-xs border-collapse">
              <thead>
                <tr className="bg-[#002B7F] text-white font-semibold">
                  <th className="text-left px-3 py-2.5 w-[38%] border-r border-white/15">
                    Kategori
                  </th>
                  <th className="text-right px-2 py-2.5 w-[31%] border-r border-white/15">
                    Pemasukan (Rp)
                  </th>
                  <th className="text-right px-2 py-2.5 w-[31%]">
                    Pengeluaran (Rp)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {byCategory.map((c) => {
                  const isCorp = c.category.toLowerCase().includes('pengiriman corporate');
                  const isLoanCat = c.pinjamanMasuk > 0 && c.pemasukan === 0;
                  return (
                    <tr
                      key={c.category}
                      className={
                        isCorp
                          ? c.pemasukan > 0
                            ? 'bg-emerald-50/40 hover:bg-emerald-50/70'
                            : 'bg-amber-50/40 hover:bg-amber-50/70'
                          : isLoanCat
                            ? 'bg-rose-50/35 hover:bg-rose-50/60'
                            : 'hover:bg-slate-50/70'
                      }
                    >
                      <td
                        className={`px-3 py-2 font-medium border-r border-slate-100 truncate ${
                          isCorp
                            ? c.pemasukan > 0
                              ? 'text-emerald-900'
                              : 'text-amber-900'
                            : isLoanCat
                              ? 'text-[#BE123C]'
                              : 'text-slate-900'
                        }`}
                      >
                        {c.category}
                        <span className="text-[10px] text-slate-400 ml-1">({c.count})</span>
                        {isCorp && (
                          <span
                            className={`text-[10px] font-semibold ml-1 ${
                              c.pemasukan > 0 ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {c.pemasukan > 0 ? '· Lunas' : '· Belum Lunas'}
                          </span>
                        )}
                        {isLoanCat && (
                          <span className="text-[10px] font-semibold ml-1 text-[#BE123C]">
                            · Bukan Omzet
                          </span>
                        )}
                      </td>
                      <td
                        className={`px-2 py-2 border-r border-slate-100 text-[11px] font-semibold ${
                          isCorp
                            ? c.pemasukan > 0
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                            : isLoanCat
                              ? 'text-[#BE123C]'
                              : 'text-[#0040C0]'
                        }`}
                      >
                        {isLoanCat ? (
                          <RupiahCell value={c.pinjamanMasuk} />
                        ) : (
                          <>
                            <RupiahCell value={c.pemasukan} showZeroDash />
                            {c.pinjamanMasuk > 0 && (
                              <div className="text-[10px] font-medium text-[#BE123C] text-right mt-0.5 tabular-nums">
                                + Pinjaman {formatRupiahCompact(c.pinjamanMasuk)}
                              </div>
                            )}
                          </>
                        )}
                      </td>
                      <td className="px-2 py-2 text-[11px] font-semibold text-[#DC2626]">
                        <RupiahCell value={c.pengeluaran} showZeroDash />
                      </td>
                    </tr>
                  );
                })}
                {byCategory.length === 0 && (
                  <tr>
                    <td colSpan={3} className="px-4 py-10 text-center text-slate-500">
                      Belum ada transaksi tercatat di tahun {selectedYear}.
                    </td>
                  </tr>
                )}
              </tbody>
              {byCategory.length > 0 && (
                <tfoot>
                  <tr className="bg-slate-100 border-t-2 border-slate-300 font-bold text-slate-900 text-[11px]">
                    <td className="px-3 py-2.5 uppercase tracking-wide text-slate-700 border-r border-slate-200">
                      Total
                    </td>
                    <td className="px-2 py-2.5 border-r border-slate-200 text-[#0040C0]">
                      <RupiahCell value={totals.pemasukan} />
                    </td>
                    <td className="px-2 py-2.5 text-[#DC2626]">
                      <RupiahCell value={totals.pengeluaran} />
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      </div>

    </div>
  );
}
