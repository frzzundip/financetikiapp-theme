import { useMemo, useState } from 'react';
import { Download, Loader2, X } from 'lucide-react';
import {
  isDebtBorrowTransaction,
  type FinancialTransaction,
} from '../types/finance';
import {
  formatDateID,
  formatRestoredBadgeID,
  formatRupiah,
  formatTimeWithTzID,
} from '../lib/formatters';
import {
  countsInSummaryIncome,
  isCodTransaction,
  isCorporateTransaction,
} from '../lib/tikikuBreakdown';
import { downloadDetailReportAsJpg } from '../lib/summaryReportJpg';
import type { HolidayRouteKey } from '../lib/holidayTheme';
import { AppModal } from './AppModal';
import { RupiahCell } from './RupiahCell';
import { UserAvatarChip } from './UserAvatarChip';
import { MarqueeText } from './MarqueeText';

interface CategoryDetailModalProps {
  categoryName: string;
  periodLabel: string;
  transactions: FinancialTransaction[];
  onClose: () => void;
  onOpenDate?: (isoDate: string, onlyKhusus?: boolean) => void;
  routeKey?: HolidayRouteKey;
}

export function CategoryDetailModal({
  categoryName,
  periodLabel,
  transactions,
  onClose,
  onOpenDate,
  routeKey = 'monthly',
}: CategoryDetailModalProps) {
  const [exportingJpg, setExportingJpg] = useState(false);

  const sortedTxs = useMemo(() => {
    return [...transactions].sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      const am = a.updatedAt?.toMillis?.() ?? a.createdAt?.toMillis?.() ?? 0;
      const bm = b.updatedAt?.toMillis?.() ?? b.createdAt?.toMillis?.() ?? 0;
      return bm - am;
    });
  }, [transactions]);

  const totals = useMemo(() => {
    let pemasukan = 0;
    let piutang = 0;
    let pinjamanMasuk = 0;
    let pengeluaran = 0;
    for (const tx of sortedTxs) {
      if (tx.type === 'pemasukan') {
        if (isDebtBorrowTransaction(tx)) {
          pinjamanMasuk += tx.amount;
        } else if (countsInSummaryIncome(tx)) {
          pemasukan += tx.amount;
        } else if (isCorporateTransaction(tx) || isCodTransaction(tx)) {
          piutang += tx.amount;
        }
      } else {
        pengeluaran += tx.amount;
      }
    }
    return { pemasukan, piutang, pinjamanMasuk, pengeluaran };
  }, [sortedTxs]);

  const isLoanCat = totals.pinjamanMasuk > 0 && totals.pemasukan === 0;

  const handleDownloadJpg = async () => {
    setExportingJpg(true);
    try {
      await downloadDetailReportAsJpg({
        title: categoryName,
        periodLabel,
        routeKey,
        totalPemasukan: totals.pemasukan,
        totalPiutang: totals.piutang,
        totalPinjaman: totals.pinjamanMasuk,
        totalPengeluaran: totals.pengeluaran,
        rows: sortedTxs.map((tx, idx) => {
          const isBorrow = isDebtBorrowTransaction(tx);
          const isUnpaidReceivable =
            (isCorporateTransaction(tx) || isCodTransaction(tx)) &&
            tx.status !== 'terverifikasi';
          const timeLbl = formatTimeWithTzID(
            tx.updatedAt || tx.createdAt,
            tx.updatedTzId,
            tx.updatedTz
          );
          const authorLbl = tx.updatedByName || tx.createdByName || '';
          return {
            no: idx + 1,
            dateLabel: formatDateID(tx.date),
            description: tx.description,
            pemasukan: tx.type === 'pemasukan' ? tx.amount : 0,
            pengeluaran: tx.type === 'pengeluaran' ? tx.amount : 0,
            notes: [tx.notes, isUnpaidReceivable ? 'Piutang belum lunas' : '']
              .filter(Boolean)
              .join(' · '),
            updatedLabel: [timeLbl, authorLbl].filter(Boolean).join(' · '),
            isPiutang: isUnpaidReceivable,
            isBorrow,
          };
        }),
      });
    } finally {
      setExportingJpg(false);
    }
  };

  return (
    <AppModal
      onClose={onClose}
      ariaLabel={`Rincian kategori ${categoryName}`}
      className="no-print"
    >
      <div className="bg-white w-full max-w-4xl max-h-[86vh] rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden my-auto">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50/90 shrink-0">
          <div className="min-w-0 flex-1">
            <h3 className="text-sm sm:text-base font-bold text-slate-900">
              <MarqueeText>{categoryName}</MarqueeText>
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {periodLabel} · {sortedTxs.length} transaksi
              {totals.piutang > 0 ? ` · Piutang belum lunas: ${formatRupiah(totals.piutang)}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={exportingJpg || sortedTxs.length === 0}
              onClick={() => void handleDownloadJpg()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0040C0] hover:bg-[#002B7F] text-white text-xs font-semibold cursor-pointer disabled:opacity-50 transition-colors"
            >
              {exportingJpg ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>Unduh JPG</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer"
              aria-label="Tutup rincian kategori"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Table Content */}
        <div className="overflow-auto flex-1">
          <table className="w-full min-w-[680px] text-xs border-collapse">
            <thead className="sticky top-0 z-10">
              <tr className="bg-[#002B7F] text-white font-semibold">
                <th className="text-center px-2 py-2.5 w-[38px] border-r border-white/15">No</th>
                <th className="text-left px-2.5 py-2.5 w-[112px] border-r border-white/15">
                  Tanggal
                </th>
                <th className="text-left px-2.5 py-2.5 border-r border-white/15">
                  Nama Pengeluaran / Pemasukan
                </th>
                <th className="text-right px-2.5 py-2.5 w-[124px] border-r border-white/15">
                  Pemasukan
                </th>
                <th className="text-right px-2.5 py-2.5 w-[124px] border-r border-white/15">
                  Pengeluaran
                </th>
                <th className="text-left px-2.5 py-2.5 w-[160px] border-r border-white/15">
                  Keterangan
                </th>
                <th className="text-left px-2.5 py-2.5 w-[136px]">
                  Jam &amp; Pengupdate
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {sortedTxs.map((tx, idx) => {
                const isBorrow = isDebtBorrowTransaction(tx);
                const isReceivable = isCorporateTransaction(tx) || isCodTransaction(tx);
                const isUnpaidReceivable = isReceivable && tx.status !== 'terverifikasi';
                const isKhusus = tx.id.startsWith('monthly_dir_');
                const restoredLabel = formatRestoredBadgeID(tx);
                return (
                  <tr
                    key={tx.id}
                    onClick={
                      onOpenDate
                        ? () => {
                            onClose();
                            onOpenDate(tx.date, isKhusus);
                          }
                        : undefined
                    }
                    className={`transition-colors ${
                      isUnpaidReceivable
                        ? 'bg-amber-50/40'
                        : ''
                    } ${
                      onOpenDate ? 'cursor-pointer hover:bg-blue-50/60' : 'hover:bg-slate-50/80'
                    }`}
                  >
                    <td className="px-2 py-2 text-center font-mono text-[11px] text-slate-500 border-r border-slate-100 tabular-nums align-top">
                      {idx + 1}
                    </td>
                    <td className="px-2.5 py-2 text-[11px] font-semibold text-slate-800 border-r border-slate-100 whitespace-nowrap align-top">
                      {formatDateID(tx.date)}
                    </td>
                    <td className="px-2.5 py-2 text-slate-900 font-medium border-r border-slate-100 align-top">
                      <div className="leading-snug">{tx.description}</div>
                      {tx.paymentMethod && (
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {tx.paymentMethod}
                        </div>
                      )}
                    </td>
                    <td
                      className={`px-2.5 py-2 border-r border-slate-100 text-[11px] font-semibold align-top ${
                        isBorrow
                          ? 'text-[#BE123C]'
                          : isUnpaidReceivable
                            ? 'text-amber-700'
                            : isReceivable
                              ? 'text-emerald-700'
                              : 'text-[#0040C0]'
                      }`}
                    >
                      {tx.type === 'pemasukan' ? (
                        <div>
                          <RupiahCell value={tx.amount} />
                          {isUnpaidReceivable && (
                            <div className="text-[9.5px] font-medium text-amber-700 text-right mt-0.5">
                              Piutang
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="text-right text-slate-300">—</div>
                      )}
                    </td>
                    <td className="px-2.5 py-2 border-r border-slate-100 text-[11px] font-semibold text-[#DC2626] align-top">
                      {tx.type === 'pengeluaran' ? (
                        <RupiahCell value={tx.amount} />
                      ) : (
                        <div className="text-right text-slate-300">—</div>
                      )}
                    </td>
                    <td className="px-2.5 py-2 text-[11px] text-slate-600 border-r border-slate-100 align-top break-words">
                      {tx.notes || '—'}
                    </td>
                    <td className="px-2.5 py-2 align-top">
                      <div className="leading-tight min-w-0">
                        <div className="font-mono text-[10.5px] font-semibold text-slate-800 tabular-nums">
                          {formatTimeWithTzID(
                            tx.updatedAt || tx.createdAt,
                            tx.updatedTzId,
                            tx.updatedTz
                          )}
                        </div>
                        <UserAvatarChip
                          uid={tx.updatedBy || tx.createdBy}
                          name={tx.updatedByName || tx.createdByName}
                          size="xs"
                          nameClassName="text-[10.5px] text-slate-600 font-medium"
                        />
                        {restoredLabel && (
                          <div
                            className="mt-0.5 text-[9.5px] font-medium text-emerald-700 leading-tight"
                            title={restoredLabel}
                          >
                            {restoredLabel}
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {sortedTxs.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    Tidak ada rincian transaksi pada kategori ini.
                  </td>
                </tr>
              )}
            </tbody>
            {sortedTxs.length > 0 && (
              <tfoot>
                <tr className="bg-slate-100 border-t-2 border-slate-300 font-bold text-[11px]">
                  <td
                    colSpan={3}
                    className="px-3 py-2.5 text-right uppercase tracking-wide text-slate-700 border-r border-slate-200"
                  >
                    Total {categoryName}
                  </td>
                  <td
                    className={`px-2.5 py-2.5 border-r border-slate-200 ${
                      isLoanCat ? 'text-[#BE123C]' : 'text-[#0040C0]'
                    }`}
                  >
                    <RupiahCell
                      value={isLoanCat ? totals.pinjamanMasuk : totals.pemasukan}
                      showZeroDash
                    />
                    {totals.piutang > 0 && (
                      <div className="text-[9.5px] font-medium text-amber-700 text-right mt-0.5">
                        Piutang: {formatRupiah(totals.piutang)}
                      </div>
                    )}
                  </td>
                  <td className="px-2.5 py-2.5 border-r border-slate-200 text-[#DC2626]">
                    <RupiahCell value={totals.pengeluaran} showZeroDash />
                  </td>
                  <td colSpan={2} className="px-2.5 py-2.5 text-[10px] font-medium text-slate-500">
                    {onOpenDate ? 'Klik baris untuk membuka tanggal tersebut' : ''}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </AppModal>
  );
}
