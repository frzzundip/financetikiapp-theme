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
import { Download, Printer, Clock, Loader2 } from 'lucide-react';
import { KpiCard, PiutangKpiCard } from './KpiCard';
import { UserAvatarChip } from './UserAvatarChip';
import { MarqueeText } from './MarqueeText';
import type { DebtRecord, FinancialTransaction } from '../types/finance';
import {
  DEFAULT_BRANCH,
  MONTH_NAMES_ID,
  getDebtPaidAmount,
  getDebtRemainingAmount,
  isDebtBorrowTransaction,
  isMonthlyDirectorTransaction,
  normalizeDisplayCategory,
} from '../types/finance';
import {
  formatDateID,
  formatDateTimeWithTzID,
  formatRupiah,
  formatRupiahCompact,
} from '../lib/formatters';
import { computeFinancialTotals, countsInSummaryIncome } from '../lib/tikikuBreakdown';
import { downloadSummaryReportAsJpg } from '../lib/summaryReportJpg';
import { ExpenseDonutChart } from './ExpenseDonutChart';
import { RupiahCell } from './RupiahCell';
import { CategoryDetailModal } from './CategoryDetailModal';

interface MonthlyReportViewProps {
  selectedYear: number;
  selectedMonth: number; // 1..12
  onChangeMonth: (month: number) => void;
  transactions: FinancialTransaction[];
  debts?: DebtRecord[];
  canAccessKhusus?: boolean;
  onOpenUtang?: () => void;
  onOpenDate: (isoDate: string, onlyKhusus?: boolean) => void;
}

export function MonthlyReportView({
  selectedYear,
  selectedMonth,
  onChangeMonth,
  transactions,
  debts = [],
  canAccessKhusus = false,
  onOpenUtang,
  onOpenDate,
}: MonthlyReportViewProps) {
  const [exportingJpg, setExportingJpg] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  const monthTxs = useMemo(
    () =>
      transactions.filter(
        (tx) => tx.year === selectedYear && tx.month === selectedMonth
      ),
    [transactions, selectedYear, selectedMonth]
  );

  const totals = useMemo(() => {
    const fin = computeFinancialTotals(monthTxs, { includePaidCorporate: true });
    let latestTx: FinancialTransaction | null = null;
    let latestMs = 0;

    for (const tx of monthTxs) {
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
      totalKasMasuk: fin.totalKasMasuk,
      tunaiIn: fin.tunaiIn,
      tunaiOut: fin.tunaiOut,
      nonTunaiTransfer: fin.nonTunaiTransfer,
      nonTunaiQris: fin.nonTunaiQris,
      nonTunaiOut: fin.nonTunaiOut,
      saldo: fin.saldoKas,
      saldoTunai: fin.saldoTunai,
      saldoNonTunai: fin.saldoNonTunai,
      tikikuTransfer: fin.tikikuTransfer,
      tikikuQris: fin.tikikuQris,
      corporateTotal: fin.corporateTotal,
      corporatePaid: fin.corporatePaid,
      corporateUnpaid: fin.corporateUnpaid,
      codPaid: fin.codPaid,
      codUnpaid: fin.codUnpaid,
      count: monthTxs.length,
      latestTx,
    };
  }, [monthTxs]);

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

  const byCategory = useMemo(() => {
    const map = new Map<
      string,
      { category: string; pemasukan: number; pinjamanMasuk: number; pengeluaran: number; count: number }
    >();
    for (const tx of monthTxs) {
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
  }, [monthTxs]);

  const expenseSlices = useMemo(() => {
    const map = new Map<string, { name: string; value: number; count: number }>();
    for (const tx of monthTxs) {
      if (tx.type !== 'pengeluaran') continue;
      const cat = normalizeDisplayCategory(tx.category);
      const existing = map.get(cat) || { name: cat, value: 0, count: 0 };
      existing.value += tx.amount;
      existing.count += 1;
      map.set(cat, existing);
    }
    return Array.from(map.values());
  }, [monthTxs]);

  const byDay = useMemo(() => {
    const map = new Map<
      string,
      {
        date: string;
        pemasukan: number;
        pinjamanMasuk: number;
        pengeluaran: number;
        count: number;
        hasDaily: boolean;
        hasKhusus: boolean;
        latestTx: FinancialTransaction;
      }
    >();
    for (const tx of monthTxs) {
      const isLoan = tx.type === 'pemasukan' && isDebtBorrowTransaction(tx);
      const cashIn = !isLoan && countsInSummaryIncome(tx) ? tx.amount : 0;
      const loanIn = isLoan ? tx.amount : 0;
      const cashOut = tx.type === 'pengeluaran' ? tx.amount : 0;
      const isKhusus = isMonthlyDirectorTransaction(tx);
      const existing = map.get(tx.date);
      if (!existing) {
        map.set(tx.date, {
          date: tx.date,
          pemasukan: cashIn,
          pinjamanMasuk: loanIn,
          pengeluaran: cashOut,
          count: 1,
          hasDaily: !isKhusus,
          hasKhusus: isKhusus,
          latestTx: tx,
        });
      } else {
        existing.pemasukan += cashIn;
        existing.pinjamanMasuk += loanIn;
        existing.pengeluaran += cashOut;
        existing.count += 1;
        if (isKhusus) existing.hasKhusus = true;
        else existing.hasDaily = true;
        const currMs = existing.latestTx.updatedAt?.toMillis?.() ?? 0;
        const nextMs = tx.updatedAt?.toMillis?.() ?? 0;
        if (nextMs >= currMs) existing.latestTx = tx;
      }
    }
    return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
  }, [monthTxs]);

  const chartData = useMemo(
    () =>
      byDay.map((d) => ({
        dayLabel: d.date.slice(8, 10),
        pemasukan: d.pemasukan,
        pengeluaran: d.pengeluaran,
      })),
    [byDay]
  );

  const monthName = MONTH_NAMES_ID[selectedMonth - 1] || '';

  const handleExportJPG = async () => {
    setExportingJpg(true);
    try {
      const nowD = new Date();
      const isCurrentPeriod =
        selectedYear === nowD.getFullYear() && selectedMonth === nowD.getMonth() + 1;
      await downloadSummaryReportAsJpg({
        fileName: `REKAP_BULANAN_${monthName.toUpperCase()}_${selectedYear}.jpg`,
        docBadge: 'REKAPITULASI BULANAN',
        titleText: `${monthName} ${selectedYear}`,
        periodTableTitle: `RINCIAN HARIAN (${monthName.toUpperCase()} ${selectedYear})`,
        periodColHeader: 'Tanggal',
        themeDateISO: isCurrentPeriod
          ? undefined
          : `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-15`,
        routeKey: 'monthly',
        periodRows: byDay.map((d) => ({
          label: formatDateID(d.date),
          count: d.count,
          pemasukan: d.pemasukan,
          pengeluaran: d.pengeluaran,
          saldo: d.pemasukan + d.pinjamanMasuk - d.pengeluaran,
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
        totalKasMasuk: totals.totalKasMasuk,
        tunaiIn: totals.tunaiIn,
        tunaiOut: totals.tunaiOut,
        nonTunaiTransfer: totals.nonTunaiTransfer,
        nonTunaiQris: totals.nonTunaiQris,
        nonTunaiOut: totals.nonTunaiOut,
        tikikuTransfer: totals.tikikuTransfer,
        tikikuQris: totals.tikikuQris,
        corporateTotal: totals.corporateTotal,
        corporatePaid: totals.corporatePaid,
        corporateUnpaid: totals.corporateUnpaid,
        codPaid: totals.codPaid,
        codUnpaid: totals.codUnpaid,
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
      {/* Header & Month Selector (matching Laporan Keuangan Harian) */}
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
                'Belum ada input pada bulan ini'
              )}
            </span>
          </div>
          <div className="space-y-0.5">
            <h2 className="text-xl font-bold text-slate-900 leading-tight">
              Rekapitulasi Bulanan
            </h2>
            <p className="text-xs font-semibold text-[#0040C0]">
              {monthName} {selectedYear}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
          <select
            value={selectedMonth}
            onChange={(e) => onChangeMonth(Number(e.target.value))}
            aria-label="Pilih bulan"
            className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 focus:border-[#0040C0] focus:outline-none cursor-pointer"
          >
            {MONTH_NAMES_ID.map((m, i) => (
              <option key={m} value={i + 1}>
                {m} {selectedYear}
              </option>
            ))}
          </select>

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

      {/* 6 KPI Summary Cards (aligned with Dashboard, Daily, Annual, and Utang) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        <KpiCard
          tone="blue"
          label="Pemasukan Usaha"
          value={formatRupiah(totals.pemasukan)}
          sub={
            totals.pinjamanMasuk > 0
              ? `+ Pinj. ${formatRupiah(totals.pinjamanMasuk)} · Total ${formatRupiah(totals.totalKasMasuk)}`
              : `${byDay.length} hari`
          }
        />
        <KpiCard
          tone="red"
          label="Total Pengeluaran"
          value={formatRupiah(totals.pengeluaran)}
          sub={
            totals.pembayaranUtang > 0
              ? `Utang ${formatRupiah(totals.pembayaranUtang)} · Kas ${formatRupiah(totals.saldo)}`
              : `Saldo Kas: ${formatRupiah(totals.saldo)}`
          }
        />
        <KpiCard
          tone={totals.saldoTunai >= 0 ? 'emerald' : 'red'}
          label="Saldo Tunai"
          value={formatRupiah(totals.saldoTunai)}
          sub={`Masuk ${formatRupiah(totals.tunaiIn)} − Keluar ${formatRupiah(totals.tunaiOut)}`}
        />
        <KpiCard
          tone="indigo"
          label="Saldo Non-Tunai"
          value={formatRupiah(totals.saldoNonTunai)}
          sub={
            totals.nonTunaiOut > 0
              ? `Tf ${formatRupiah(totals.nonTunaiTransfer)} · QRIS ${formatRupiah(totals.nonTunaiQris)} − ${formatRupiah(totals.nonTunaiOut)}`
              : `Tf: ${formatRupiah(totals.nonTunaiTransfer)} · QRIS: ${formatRupiah(totals.nonTunaiQris)}`
          }
        />
        <PiutangKpiCard
          corporateUnpaid={totals.corporateUnpaid}
          codUnpaid={totals.codUnpaid}
          corporatePaid={totals.corporatePaid}
          codPaid={totals.codPaid}
        />
        <KpiCard
          tone={debtSummary.totalUnpaid > 0 ? 'rose' : 'slate'}
          label="Saldo Utang"
          value={formatRupiah(debtSummary.totalUnpaid)}
          onClick={() => onOpenUtang?.()}
          sub={
            debtSummary.unpaidCount > 0
              ? canAccessKhusus && debtSummary.khususUnpaid > 0
                ? `Harian: ${formatRupiahCompact(debtSummary.dailyUnpaid)} · Khusus: ${formatRupiahCompact(debtSummary.khususUnpaid)}`
                : `${debtSummary.unpaidCount} belum lunas${debtSummary.partialCount > 0 ? ` (${debtSummary.partialCount} dicicil)` : ''}`
              : 'Tidak ada utang aktif'
          }
        />
      </div>

      {/* Charts Row: Daily Trend Bar + Expense Category Donut */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <h3 className="text-sm font-bold text-slate-900 mb-0.5">
            Grafik Harian {monthName} {selectedYear}
          </h3>
          <p className="text-[11px] text-slate-500 mb-4">
            Perbandingan pemasukan dan pengeluaran berdasarkan tanggal input
          </p>
          {chartData.length > 0 ? (
            <div className="h-[260px] w-full flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: 4, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="dayLabel" tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} />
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
                    labelFormatter={(label) => `Tgl ${label} ${monthName} ${selectedYear}`}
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
          ) : (
            <div className="flex-1 flex items-center justify-center py-12 text-center text-xs text-slate-500">
              Belum ada data transaksi pada bulan {monthName} {selectedYear}.
            </div>
          )}
        </div>

        <div className="xl:col-span-5">
          <ExpenseDonutChart
            title={`Proporsi Pengeluaran per Kategori (${monthName})`}
            subtitle="Diagram bulat porsi masing-masing kategori pengeluaran bulan ini"
            data={expenseSlices}
            emptyMessage={`Belum ada pengeluaran tercatat di bulan ${monthName} ${selectedYear}.`}
            onSliceClick={(name) => setSelectedCategory(name)}
          />
        </div>
      </div>

      {/* Category Summary + Daily Recap Tables (matching Laporan Keuangan Harian format) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-4 py-3.5 border-b border-slate-200">
            <h3 className="text-sm font-bold text-slate-900">Rekapitulasi per Kategori</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Akumulasi tiap kategori pada bulan {monthName} {selectedYear}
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
                    Pemasukan
                  </th>
                  <th className="text-right px-2 py-2.5 w-[31%]">
                    Pengeluaran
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
                      onClick={() => setSelectedCategory(c.category)}
                      title={`Klik untuk melihat rincian ${c.category}`}
                      className={`cursor-pointer transition-colors ${
                        isCorp
                          ? c.pemasukan > 0
                            ? 'bg-emerald-50/40 hover:bg-emerald-100/70'
                            : 'bg-amber-50/40 hover:bg-amber-100/70'
                          : isLoanCat
                            ? 'bg-rose-50/35 hover:bg-rose-100/70'
                            : 'hover:bg-blue-50/60'
                      }`}
                    >
                      <td
                        className={`px-3 py-2 font-medium border-r border-slate-100 ${
                          isCorp
                            ? c.pemasukan > 0
                              ? 'text-emerald-900'
                              : 'text-amber-900'
                            : isLoanCat
                              ? 'text-[#BE123C]'
                              : 'text-slate-900'
                        }`}
                      >
                        <MarqueeText>{c.category}</MarqueeText>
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
                    <td colSpan={3} className="px-4 py-8 text-center text-slate-500">
                      Tidak ada kategori tercatat.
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

        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-4 py-3.5 border-b border-slate-200">
            <h3 className="text-sm font-bold text-slate-900">Rincian Harian</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Klik tanggal untuk membuka Laporan Keuangan Harian tanggal tersebut
            </p>
          </div>
          <div className="overflow-x-auto lg:overflow-x-visible flex-1">
            <table className="w-full min-w-[620px] lg:min-w-0 lg:table-fixed text-xs border-collapse">
              <thead>
                <tr className="bg-[#002B7F] text-white font-semibold">
                  <th className="text-left px-3 py-2.5 w-[21%] border-r border-white/15">
                    Tanggal
                  </th>
                  <th className="text-right px-2 py-2.5 w-[18%] border-r border-white/15">
                    Pemasukan
                  </th>
                  <th className="text-right px-2 py-2.5 w-[18%] border-r border-white/15">
                    Pengeluaran
                  </th>
                  <th className="text-right px-2 py-2.5 w-[18%] border-r border-white/15">
                    Saldo
                  </th>
                  <th className="text-left px-2.5 py-2.5 w-[25%]">
                    Update Terakhir
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {byDay.map((d) => {
                  const net = d.pemasukan + d.pinjamanMasuk - d.pengeluaran;
                  return (
                    <tr
                      key={d.date}
                      onClick={() => onOpenDate(d.date, !d.hasDaily && d.hasKhusus)}
                      className="hover:bg-blue-50/40 cursor-pointer transition-colors"
                    >
                      <td className="px-3 py-2 font-semibold text-slate-900 border-r border-slate-100">
                        <MarqueeText>{formatDateID(d.date)}</MarqueeText>
                      </td>
                      <td className="px-2 py-2 border-r border-slate-100 text-[11px] font-semibold text-[#0040C0]">
                        <RupiahCell value={d.pemasukan} showZeroDash />
                        {d.pinjamanMasuk > 0 && (
                          <div className="text-[10px] font-medium text-[#BE123C] text-right mt-0.5 tabular-nums">
                            + Pinjaman {formatRupiahCompact(d.pinjamanMasuk)}
                          </div>
                        )}
                      </td>
                      <td className="px-2 py-2 border-r border-slate-100 text-[11px] font-semibold text-[#DC2626]">
                        <RupiahCell value={d.pengeluaran} showZeroDash />
                      </td>
                      <td
                        className={`px-2 py-2 border-r border-slate-100 text-[11px] font-semibold ${
                          net >= 0 ? 'text-emerald-700' : 'text-[#DC2626]'
                        }`}
                      >
                        <RupiahCell value={net} />
                      </td>
                      <td className="px-2.5 py-2 text-[11px] text-slate-500 overflow-hidden">
                        <div className="flex items-center gap-1.5 min-w-0 overflow-hidden">
                          <span className="shrink-0 tabular-nums">
                            {formatDateTimeWithTzID(
                              d.latestTx.updatedAt || d.latestTx.createdAt,
                              d.latestTx.updatedTzId,
                              d.latestTx.updatedTz
                            )}{' '}
                            ·
                          </span>
                          <UserAvatarChip
                            uid={d.latestTx.updatedBy || d.latestTx.createdBy}
                            name={d.latestTx.updatedByName || d.latestTx.createdByName}
                            size="xs"
                            className="min-w-0 flex-1 overflow-hidden"
                            nameClassName="text-slate-600 font-medium"
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {byDay.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      Belum ada laporan harian di bulan {monthName} {selectedYear}.
                    </td>
                  </tr>
                )}
              </tbody>
              {byDay.length > 0 && (
                <tfoot>
                  <tr className="bg-slate-100 border-t-2 border-slate-300 font-bold text-slate-900 text-[11px]">
                    <td className="px-3 py-2.5 uppercase tracking-wide text-slate-700 border-r border-slate-200">
                      Total {monthName}
                    </td>
                    <td className="px-2 py-2.5 border-r border-slate-200 text-[#0040C0]">
                      <RupiahCell value={totals.pemasukan} />
                      {totals.pinjamanMasuk > 0 && (
                        <div className="space-y-0.5 mt-0.5 text-[10px] text-right tabular-nums">
                          <div className="font-medium text-[#BE123C]">
                            + Pinj. {formatRupiahCompact(totals.pinjamanMasuk)}
                          </div>
                          <div className="font-bold text-slate-800">
                            Total {formatRupiahCompact(totals.totalKasMasuk)}
                          </div>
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
                    <td className="px-2.5 py-2.5" />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      </div>

      {selectedCategory && (
        <CategoryDetailModal
          categoryName={selectedCategory}
          periodLabel={`${monthName} ${selectedYear}`}
          transactions={monthTxs.filter(
            (tx) => normalizeDisplayCategory(tx.category) === selectedCategory
          )}
          onClose={() => setSelectedCategory(null)}
          onOpenDate={onOpenDate}
          routeKey="monthly"
        />
      )}
    </div>
  );
}
