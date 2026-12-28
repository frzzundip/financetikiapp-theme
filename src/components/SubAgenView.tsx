import { useMemo, useState } from 'react';
import {
  MapPin,
  Download,
  Printer,
  Search,
  ArrowRight,
  Clock,
  Receipt,
  Building,
  TrendingUp,
  Plus,
  Trash2,
  Loader2,
} from 'lucide-react';
import { UserAvatarChip } from './UserAvatarChip';
import {
  DEFAULT_BRANCH,
  EXPENSE_PIE_COLORS,
  MONTH_NAMES_ID,
  type FinancialTransaction,
} from '../types/finance';
import {
  DISPLAY_SUB_AGEN_ORDER,
  OTHER_SUB_AGEN_NAME,
  extractSubAgenExpenses,
} from '../lib/subAgen';
import {
  formatDateID,
  formatDateTimeWithTzID,
  formatRupiah,
} from '../lib/formatters';
import { downloadSubAgenReportAsJpg } from '../lib/summaryReportJpg';
import { ExpenseDonutChart } from './ExpenseDonutChart';
import { RupiahCell } from './RupiahCell';

interface SubAgenViewProps {
  selectedYear: number;
  selectedMonth: number;
  transactions: FinancialTransaction[];
  customSubAgens?: string[];
  onAddSubAgen?: (name: string) => Promise<void>;
  onDeleteSubAgen?: (name: string) => Promise<void>;
  isManager?: boolean;
  onOpenDate: (isoDate: string) => void;
}

export function SubAgenView({
  selectedYear,
  selectedMonth,
  transactions,
  customSubAgens = [],
  onAddSubAgen,
  onDeleteSubAgen,
  isManager = false,
  onOpenDate,
}: SubAgenViewProps) {
  const [monthFilter, setMonthFilter] = useState<number>(0); // 0 = Semua Bulan (Tahunan)
  const [subAgenFilter, setSubAgenFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [addingOpen, setAddingOpen] = useState(false);
  const [newSubAgenName, setNewSubAgenName] = useState('');
  const [savingSubAgen, setSavingSubAgen] = useState(false);
  const [subAgenError, setSubAgenError] = useState<string | null>(null);
  const [exportingJpg, setExportingJpg] = useState(false);

  // All sub agen expenses for selectedYear (official + custom + auto-detected SA ...)
  const yearSubAgenEntries = useMemo(() => {
    const yearTxs = transactions.filter((tx) => tx.year === selectedYear);
    return extractSubAgenExpenses(yearTxs, customSubAgens);
  }, [transactions, selectedYear, customSubAgens]);

  // Filtered by selected month (0 = whole year)
  const periodEntries = useMemo(() => {
    if (monthFilter === 0) return yearSubAgenEntries;
    return yearSubAgenEntries.filter((e) => e.tx.month === monthFilter);
  }, [yearSubAgenEntries, monthFilter]);

  const officialSet = useMemo(
    () => new Set(DISPLAY_SUB_AGEN_ORDER.map((n) => n.toLowerCase())),
    []
  );
  const customSet = useMemo(
    () => new Set(customSubAgens.map((n) => n.trim().toLowerCase())),
    [customSubAgens]
  );

  // Summary per all 11 official Sub Agen + custom + auto-detected (+ Lainnya if present)
  const summaryRows = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        total: number;
        count: number;
        lastDate: string;
        isOfficial: boolean;
        isCustom: boolean;
        isAuto: boolean;
      }
    >();

    for (const name of DISPLAY_SUB_AGEN_ORDER) {
      map.set(name, {
        name,
        total: 0,
        count: 0,
        lastDate: '',
        isOfficial: true,
        isCustom: false,
        isAuto: false,
      });
    }

    for (const rawName of customSubAgens) {
      const clean = rawName.trim();
      if (!clean || officialSet.has(clean.toLowerCase())) continue;
      if (!map.has(clean)) {
        map.set(clean, {
          name: clean,
          total: 0,
          count: 0,
          lastDate: '',
          isOfficial: false,
          isCustom: true,
          isAuto: false,
        });
      }
    }

    for (const entry of periodEntries) {
      const isOfficial = officialSet.has(entry.subAgenName.toLowerCase());
      const isCustom = !isOfficial && customSet.has(entry.subAgenName.toLowerCase());
      const isOther = entry.subAgenName === OTHER_SUB_AGEN_NAME;
      const existing = map.get(entry.subAgenName) || {
        name: entry.subAgenName,
        total: 0,
        count: 0,
        lastDate: '',
        isOfficial,
        isCustom,
        isAuto: !isOfficial && !isCustom && !isOther,
      };
      existing.total += entry.tx.amount;
      existing.count += 1;
      if (!existing.lastDate || entry.tx.date > existing.lastDate) {
        existing.lastDate = entry.tx.date;
      }
      map.set(entry.subAgenName, existing);
    }

    const orderedOfficial = DISPLAY_SUB_AGEN_ORDER.map((n) => map.get(n)!);
    const extras = Array.from(map.values())
      .filter((r) => !r.isOfficial && r.name !== OTHER_SUB_AGEN_NAME)
      .sort((a, b) => a.name.localeCompare(b.name, 'id'));
    const other = map.get(OTHER_SUB_AGEN_NAME);
    return [
      ...orderedOfficial,
      ...extras,
      ...(other && other.count > 0 ? [other] : []),
    ];
  }, [periodEntries, customSubAgens, officialSet, customSet]);

  const knownSubAgenOptions = useMemo(
    () => summaryRows.map((r) => r.name),
    [summaryRows]
  );

  const totalRegisteredCount = useMemo(
    () => summaryRows.filter((r) => r.name !== OTHER_SUB_AGEN_NAME).length,
    [summaryRows]
  );

  const totalAmount = useMemo(
    () => periodEntries.reduce((sum, e) => sum + e.tx.amount, 0),
    [periodEntries]
  );

  const activeOfficialCount = useMemo(
    () => summaryRows.filter((r) => r.name !== OTHER_SUB_AGEN_NAME && r.count > 0).length,
    [summaryRows]
  );

  const handleSubmitNewSubAgen = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddSubAgen) return;
    const clean = newSubAgenName.trim();
    if (clean.length < 2) {
      setSubAgenError('Nama Sub Agen minimal 2 karakter.');
      return;
    }
    setSavingSubAgen(true);
    setSubAgenError(null);
    try {
      await onAddSubAgen(clean);
      setNewSubAgenName('');
      setAddingOpen(false);
    } catch (err) {
      setSubAgenError(err instanceof Error ? err.message : 'Gagal menambahkan Sub Agen.');
    } finally {
      setSavingSubAgen(false);
    }
  };

  const topSubAgen = useMemo(() => {
    const withVal = summaryRows.filter((r) => r.total > 0);
    if (withVal.length === 0) return null;
    return withVal.reduce((best, curr) => (curr.total > best.total ? curr : best));
  }, [summaryRows]);

  const latestEntry = useMemo(() => {
    let best: (typeof periodEntries)[number] | null = null;
    let bestMs = 0;
    for (const e of periodEntries) {
      const ms = e.tx.updatedAt?.toMillis?.() ?? e.tx.createdAt?.toMillis?.() ?? 0;
      if (ms >= bestMs) {
        bestMs = ms;
        best = e;
      }
    }
    return best;
  }, [periodEntries]);

  // Donut slices for Sub Agen expense chart
  const donutData = useMemo(
    () =>
      summaryRows
        .filter((r) => r.total > 0)
        .map((r) => ({
          name: r.name,
          value: r.total,
          count: r.count,
        })),
    [summaryRows]
  );

  // Filtered detailed ledger rows
  const detailEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return periodEntries.filter((e) => {
      if (subAgenFilter !== 'ALL' && e.subAgenName !== subAgenFilter) return false;
      if (!q) return true;
      return (
        e.subAgenName.toLowerCase().includes(q) ||
        e.tx.description.toLowerCase().includes(q) ||
        (e.tx.notes || '').toLowerCase().includes(q) ||
        formatDateID(e.tx.date).toLowerCase().includes(q)
      );
    });
  }, [periodEntries, subAgenFilter, searchQuery]);

  const detailTotal = useMemo(
    () => detailEntries.reduce((sum, e) => sum + e.tx.amount, 0),
    [detailEntries]
  );

  const periodLabel =
    monthFilter > 0
      ? `${MONTH_NAMES_ID[monthFilter - 1]} ${selectedYear}`
      : `Tahun ${selectedYear}`;

  const handleExportJPG = async () => {
    setExportingJpg(true);
    try {
      const monthSlug =
        monthFilter > 0 ? `${MONTH_NAMES_ID[monthFilter - 1].toUpperCase()}_` : '';
      const nowD = new Date();
      const themeDateISO =
        monthFilter > 0 &&
        !(selectedYear === nowD.getFullYear() && monthFilter === nowD.getMonth() + 1)
          ? `${selectedYear}-${String(monthFilter).padStart(2, '0')}-15`
          : selectedYear !== nowD.getFullYear()
            ? `${selectedYear}-06-15`
            : undefined;
      await downloadSubAgenReportAsJpg({
        fileName: `REKAP_SUB_AGEN_${monthSlug}${selectedYear}.jpg`,
        periodLabel,
        themeDateISO,
        filterLabel:
          subAgenFilter === 'ALL' ? 'Semua Sub Agen' : `Filter: Sub Agen ${subAgenFilter}`,
        summaryRows: summaryRows.map((r) => ({
          name: r.name === OTHER_SUB_AGEN_NAME ? r.name : `Sub Agen ${r.name}`,
          count: r.count,
          total: r.total,
          pct: totalAmount > 0 ? (r.total / totalAmount) * 100 : 0,
          lastDateLabel: r.lastDate ? formatDateID(r.lastDate) : '—',
        })),
        detailRows: detailEntries.map((e) => ({
          dateLabel: formatDateID(e.tx.date),
          subAgenName: e.subAgenName,
          description: e.tx.description,
          notes: e.tx.notes || '',
          amount: e.tx.amount,
        })),
        totalAmount,
        totalTransactions: periodEntries.length,
        activeSubAgenCount: activeOfficialCount,
        totalSubAgenCount: totalRegisteredCount,
        topSubAgenName: topSubAgen ? topSubAgen.name : '',
        topSubAgenTotal: topSubAgen ? topSubAgen.total : 0,
        latestUpdateLabel: latestEntry
          ? formatDateTimeWithTzID(
              latestEntry.tx.updatedAt || latestEntry.tx.createdAt,
              latestEntry.tx.updatedTzId,
              latestEntry.tx.updatedTz
            )
          : '',
        latestUpdatedBy: latestEntry
          ? latestEntry.tx.updatedByName || latestEntry.tx.createdByName
          : '',
      });
    } finally {
      setExportingJpg(false);
    }
  };

  // Map Sub Agen name -> consistent color for badges
  const colorBySubAgen = useMemo(() => {
    const m = new Map<string, string>();
    const sorted = [...summaryRows].sort((a, b) => b.total - a.total);
    sorted.forEach((r, idx) => {
      m.set(r.name, EXPENSE_PIE_COLORS[idx % EXPENSE_PIE_COLORS.length]);
    });
    return m;
  }, [summaryRows]);

  return (
    <div className="space-y-5">
      {/* Header Control Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-semibold text-[#0040C0]">Otomatis dari Laporan Harian</span>
            <span aria-hidden="true">·</span>
            <span className="font-medium text-slate-700">{DEFAULT_BRANCH}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              {latestEntry ? (
                <>
                  Update terakhir{' '}
                  <strong className="font-semibold text-slate-800">
                    {formatDateTimeWithTzID(
                      latestEntry.tx.updatedAt || latestEntry.tx.createdAt,
                      latestEntry.tx.updatedTzId,
                      latestEntry.tx.updatedTz
                    )}
                  </strong>{' '}
                  oleh{' '}
                  <UserAvatarChip
                    uid={latestEntry.tx.updatedBy || latestEntry.tx.createdBy}
                    name={latestEntry.tx.updatedByName || latestEntry.tx.createdByName}
                    size="sm"
                  />
                </>
              ) : (
                'Belum ada pengeluaran Sub Agen pada periode ini'
              )}
            </span>
          </div>
          <h2 className="text-xl font-bold text-slate-900">
            Rekapitulasi Pengeluaran Sub Agen — {periodLabel}
          </h2>
          <p className="text-xs text-slate-500">
            Otomatis mendeteksi pengeluaran bertuliskan <strong>SA</strong> / <strong>sa</strong> / <strong>Sub Agen</strong> (seperti <em>SA Buol</em>, <em>Sub Agen Donggala</em>, <em>SUB AGEN Parigi</em>, dll.) dari Laporan Keuangan Harian.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(Number(e.target.value))}
            aria-label="Filter bulan Sub Agen"
            className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 focus:border-[#0040C0] focus:outline-none cursor-pointer"
          >
            <option value={0}>Semua Bulan ({selectedYear})</option>
            {MONTH_NAMES_ID.map((m, i) => (
              <option key={m} value={i + 1}>
                {m} {selectedYear}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setMonthFilter(monthFilter === selectedMonth ? 0 : selectedMonth)}
            className={`px-3 py-2 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
              monthFilter === selectedMonth
                ? 'border-[#0040C0] bg-blue-50 text-[#002B7F]'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {monthFilter === selectedMonth ? 'Tampilkan Setahun' : `Bulan ${MONTH_NAMES_ID[selectedMonth - 1]}`}
          </button>

          <button
            type="button"
            onClick={() => void handleExportJPG()}
            disabled={exportingJpg}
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

          {onAddSubAgen && (
            <button
              type="button"
              onClick={() => {
                setAddingOpen((v) => !v);
                setSubAgenError(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#0040C0] text-white hover:bg-[#002B7F] cursor-pointer whitespace-nowrap transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Sub Agen
            </button>
          )}
        </div>
      </div>

      {/* Inline Add Sub Agen Form (Live-synced to all accounts) */}
      {addingOpen && onAddSubAgen && (
        <form
          onSubmit={handleSubmitNewSubAgen}
          className="bg-blue-50/70 border border-blue-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-3 no-print"
        >
          <div className="flex-1 min-w-0">
            <label className="block text-[11px] font-bold text-[#002B7F] mb-1">
              Tambah Sub Agen Baru (Otomatis Tersimpan &amp; Terhubung ke Semua Akun)
            </label>
            <input
              type="text"
              value={newSubAgenName}
              onChange={(e) => setNewSubAgenName(e.target.value)}
              placeholder="Contoh: Morowali Utara / Banggai Laut / Palu Timur"
              className="w-full px-3 py-2 text-xs rounded-lg border border-blue-300 bg-white focus:border-[#0040C0] focus:outline-none"
              autoFocus
            />
            {subAgenError && (
              <p className="text-[11px] font-medium text-red-600 mt-1">{subAgenError}</p>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0 sm:pt-4">
            <button
              type="submit"
              disabled={savingSubAgen}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0040C0] text-white hover:bg-[#002B7F] disabled:opacity-50 cursor-pointer"
            >
              {savingSubAgen ? 'Menyimpan...' : 'Simpan'}
            </button>
            <button
              type="button"
              onClick={() => {
                setAddingOpen(false);
                setSubAgenError(null);
                setNewSubAgenName('');
              }}
              className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Batal
            </button>
          </div>
        </form>
      )}

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-red-200/80 rounded-xl px-4 py-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-red-800">
            <Receipt className="w-3.5 h-3.5" />
            Total Pengeluaran Sub Agen
          </div>
          <p className="text-lg font-bold font-mono tabular-nums text-[#DC2626] mt-1">
            {formatRupiah(totalAmount)}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            Periode {periodLabel}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
            <MapPin className="w-3.5 h-3.5" />
            Total Transaksi
          </div>
          <p className="text-lg font-bold font-mono tabular-nums text-[#002B7F] mt-1">
            {periodEntries.length} transaksi
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Otomatis terbaca dari input harian
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
            <TrendingUp className="w-3.5 h-3.5" />
            Sub Agen Tertinggi
          </div>
          <p className="text-lg font-bold text-slate-900 mt-1 truncate">
            {topSubAgen ? topSubAgen.name : '—'}
          </p>
          <p className="text-[11px] font-mono tabular-nums text-[#DC2626] mt-0.5">
            {topSubAgen ? formatRupiah(topSubAgen.total) : 'Belum ada data'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
            <Building className="w-3.5 h-3.5" />
            Sub Agen Aktif
          </div>
          <p className="text-lg font-bold font-mono tabular-nums text-emerald-700 mt-1">
            {activeOfficialCount} / {totalRegisteredCount}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Total {totalRegisteredCount} Sub Agen (resmi &amp; tambahan)
          </p>
        </div>
      </div>

      {/* Chart + 11 Sub Agen Summary Table */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        <div className="xl:col-span-5">
          <ExpenseDonutChart
            title={`Diagram Bulat Pengeluaran Sub Agen (${periodLabel})`}
            subtitle="Porsi nominal pengeluaran masing-masing Sub Agen (Donggala, Buol, Parigi, dll.)"
            data={donutData}
            emptyMessage={`Belum ada pengeluaran Sub Agen pada ${periodLabel}. Masukkan pengeluaran dengan tulisan "SA" atau "Sub Agen" beserta nama kota di Laporan Harian.`}
          />
        </div>

        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Ringkasan {totalRegisteredCount} Sub Agen ({periodLabel})
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Sub Agen baru dari input harian (<em>SA ...</em> / <em>Sub Agen ...</em>) otomatis tertambah di sini
              </p>
            </div>
            {subAgenFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSubAgenFilter('ALL')}
                className="px-2.5 py-1 text-[11px] font-semibold rounded-md bg-blue-50 text-[#0040C0] hover:bg-blue-100 cursor-pointer no-print"
              >
                Tampilkan Semua
              </button>
            )}
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full min-w-[540px] text-xs border-collapse">
              <thead>
                <tr className="bg-[#002B7F] text-white font-semibold">
                  <th className="text-center px-2 py-2.5 w-[40px] border-r border-white/15">No</th>
                  <th className="text-left px-3 py-2.5 border-r border-white/15">Sub Agen</th>
                  <th className="text-center px-2 py-2.5 w-[78px] border-r border-white/15">Jumlah</th>
                  <th className="text-right px-2 py-2.5 w-[78px] border-r border-white/15">Porsi</th>
                  <th className="text-right px-2.5 py-2.5 w-[150px] border-r border-white/15">Total Keluar (Rp)</th>
                  <th className="text-left px-3 py-2.5 w-[124px]">Terakhir</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {summaryRows.map((row, idx) => {
                  const pct = totalAmount > 0 ? (row.total / totalAmount) * 100 : 0;
                  const selected = subAgenFilter === row.name;
                  const dotColor = colorBySubAgen.get(row.name) || '#64748B';
                  return (
                    <tr
                      key={row.name}
                      onClick={() => setSubAgenFilter(selected ? 'ALL' : row.name)}
                      className={`cursor-pointer transition-colors ${
                        selected ? 'bg-blue-50/90' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="px-2 py-2 text-center font-mono text-[11px] text-slate-500 border-r border-slate-100">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-2 border-r border-slate-100">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-sm shrink-0"
                              style={{ backgroundColor: row.total > 0 ? dotColor : '#CBD5E1' }}
                            />
                            <span className="font-semibold text-slate-900 truncate">
                              {row.name === OTHER_SUB_AGEN_NAME
                                ? row.name
                                : `Sub Agen ${row.name}`}
                            </span>
                            {row.isCustom && (
                              <span className="px-1.5 py-0.5 rounded bg-blue-50 text-[#0040C0] text-[9px] font-bold uppercase shrink-0">
                                Baru
                              </span>
                            )}
                            {row.isAuto && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[9px] font-bold uppercase shrink-0">
                                Otomatis
                              </span>
                            )}
                          </div>
                          {row.isCustom && isManager && onDeleteSubAgen && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void onDeleteSubAgen(row.name);
                              }}
                              title={`Hapus ${row.name}`}
                              className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer no-print"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="px-2 py-2 text-center font-mono text-[11px] text-slate-600 border-r border-slate-100">
                        {row.count > 0 ? `${row.count}x` : '—'}
                      </td>
                      <td className="px-2 py-2 text-right font-mono tabular-nums text-[11px] font-semibold text-slate-700 border-r border-slate-100">
                        {row.total > 0 ? `${pct.toFixed(1)}%` : '—'}
                      </td>
                      <td
                        className={`px-2.5 py-2 border-r border-slate-100 text-[11px] font-semibold ${
                          row.total > 0 ? 'text-[#DC2626]' : 'text-slate-400'
                        }`}
                      >
                        <RupiahCell value={row.total} showZeroDash />
                      </td>
                      <td className="px-3 py-2 text-[11px] text-slate-600 whitespace-nowrap">
                        {row.lastDate ? formatDateID(row.lastDate) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 border-t-2 border-slate-300 font-bold text-slate-900 text-[11px]">
                  <td colSpan={2} className="px-3 py-2.5 uppercase tracking-wide text-slate-700 border-r border-slate-200">
                    Total Keseluruhan
                  </td>
                  <td className="px-2 py-2.5 text-center font-mono border-r border-slate-200">
                    {periodEntries.length}x
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono border-r border-slate-200">
                    {totalAmount > 0 ? '100.0%' : '0.0%'}
                  </td>
                  <td className="px-2.5 py-2.5 border-r border-slate-200 text-[#DC2626]">
                    <RupiahCell value={totalAmount} />
                  </td>
                  <td className="px-3 py-2.5 text-[10px] text-slate-500 font-medium">
                    {activeOfficialCount} Sub Agen
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>

      {/* Detailed Transaction History */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Rincian Pengeluaran Sub Agen (Kapan &amp; Untuk Sub Agen Mana)
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Menampilkan <strong>{detailEntries.length}</strong> transaksi · Total{' '}
              <strong className="text-[#DC2626]">{formatRupiah(detailTotal)}</strong>. Klik tanggal untuk membuka Laporan Keuangan Harian tanggal tersebut.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 no-print">
            <select
              value={subAgenFilter}
              onChange={(e) => setSubAgenFilter(e.target.value)}
              aria-label="Filter Sub Agen"
              className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 cursor-pointer"
            >
              <option value="ALL">Semua Sub Agen</option>
              {knownSubAgenOptions.map((name) => (
                <option key={name} value={name}>
                  {name === OTHER_SUB_AGEN_NAME ? name : `Sub Agen ${name}`}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari sub agen / keterangan..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:outline-none w-52"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-xs border-collapse">
            <thead>
              <tr className="bg-[#002B7F] text-white font-semibold">
                <th className="text-center px-2 py-2.5 w-[42px] border-r border-white/15">No</th>
                <th className="text-left px-3 py-2.5 w-[138px] border-r border-white/15">Tanggal</th>
                <th className="text-left px-3 py-2.5 w-[156px] border-r border-white/15">Sub Agen</th>
                <th className="text-left px-3 py-2.5 border-r border-white/15">Nama Pengeluaran</th>
                <th className="text-left px-3 py-2.5 w-[180px] border-r border-white/15">Catatan</th>
                <th className="text-right px-3 py-2.5 w-[142px] border-r border-white/15">Nominal (Rp)</th>
                <th className="text-left px-3 py-2.5 w-[130px] border-r border-white/15">Diinput Oleh</th>
                <th className="w-[38px] no-print"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {detailEntries.map(({ tx, subAgenName }, idx) => (
                <tr
                  key={tx.id}
                  onClick={() => onOpenDate(tx.date)}
                  className="hover:bg-blue-50/40 cursor-pointer transition-colors"
                >
                  <td className="px-2 py-2 text-center font-mono text-[11px] text-slate-500 border-r border-slate-100">
                    {idx + 1}
                  </td>
                  <td className="px-3 py-2 font-semibold text-slate-900 border-r border-slate-100 whitespace-nowrap">
                    {formatDateID(tx.date)}
                  </td>
                  <td className="px-3 py-2 border-r border-slate-100 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-slate-100 text-slate-800 text-[11px] font-semibold">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: colorBySubAgen.get(subAgenName) || '#0040C0' }}
                      />
                      {subAgenName}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-slate-800 font-medium border-r border-slate-100">
                    {tx.description}
                  </td>
                  <td className="px-3 py-2 text-slate-500 text-[11px] border-r border-slate-100">
                    {tx.notes || '—'}
                  </td>
                  <td className="px-3 py-2 font-semibold text-[#DC2626] border-r border-slate-100">
                    <RupiahCell value={tx.amount} />
                  </td>
                  <td className="px-3 py-2 text-[11px] text-slate-600 border-r border-slate-100">
                    <UserAvatarChip
                      uid={tx.updatedBy || tx.createdBy}
                      name={tx.updatedByName || tx.createdByName}
                      size="xs"
                      nameClassName="text-slate-700 font-medium"
                    />
                  </td>
                  <td className="px-2 py-2 text-center no-print">
                    <ArrowRight className="w-3.5 h-3.5 text-[#0040C0] inline" />
                  </td>
                </tr>
              ))}
              {detailEntries.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                    Belum ada transaksi pengeluaran Sub Agen yang cocok dengan filter ini.
                  </td>
                </tr>
              )}
            </tbody>
            {detailEntries.length > 0 && (
              <tfoot>
                <tr className="bg-slate-100 border-t-2 border-slate-300 font-bold text-[11px]">
                  <td colSpan={5} className="px-3 py-2.5 text-right uppercase tracking-wide text-slate-700 border-r border-slate-200">
                    Total Rincian ({detailEntries.length} transaksi)
                  </td>
                  <td className="px-3 py-2.5 text-[#DC2626] border-r border-slate-200">
                    <RupiahCell value={detailTotal} />
                  </td>
                  <td colSpan={2} className="px-3 py-2.5 text-slate-500 font-medium">
                    {periodLabel}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

    </div>
  );
}
