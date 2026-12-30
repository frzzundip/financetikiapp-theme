import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  RotateCcw,
  Trash2,
  Search,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw,
  Clock,
  History,
  X,
} from 'lucide-react';
import type { TrashItem, TrashSourceMenu } from '../types/finance';
import {
  deleteTrashPermanentServer,
  emptyTrashServer,
  fetchTrashServer,
  restoreTrashItemServer,
} from '../lib/serverSync';
import { formatDateID, formatRupiah, formatTimeWithTzID } from '../lib/formatters';
import { KpiCard } from './KpiCard';
import { AppModal } from './AppModal';
import { UserAvatarChip } from './UserAvatarChip';

interface TrashViewProps {
  isAdmin: boolean;
  refreshSignal?: number;
  onRestored?: (item: TrashItem) => void;
}

const SOURCE_BADGE: Record<TrashSourceMenu, { bg: string; text: string; border: string; label: string }> = {
  daily: {
    bg: 'bg-blue-50',
    text: 'text-[#0040C0]',
    border: 'border-blue-200',
    label: 'Laporan Harian',
  },
  corporate: {
    bg: 'bg-amber-50',
    text: 'text-amber-800',
    border: 'border-amber-200',
    label: 'Corporate',
  },
  cod: {
    bg: 'bg-teal-50',
    text: 'text-teal-800',
    border: 'border-teal-200',
    label: 'COD',
  },
  khusus: {
    bg: 'bg-indigo-50',
    text: 'text-indigo-800',
    border: 'border-indigo-200',
    label: 'Keuangan Khusus',
  },
  utang: {
    bg: 'bg-rose-50',
    text: 'text-[#BE123C]',
    border: 'border-rose-200',
    label: 'Utang',
  },
};

function formatDayDateID(ms: number, tzId?: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: tzId || undefined,
    }).format(new Date(ms));
  } catch {
    return new Intl.DateTimeFormat('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(ms));
  }
}

const TRASH_RETENTION_MS = 5 * 24 * 60 * 60 * 1000;

function formatRemainingRetentionID(deletedAtMs: number): { label: string; urgent: boolean } {
  const remaining = Math.max(0, TRASH_RETENTION_MS - (Date.now() - Number(deletedAtMs || 0)));
  const totalHours = Math.ceil(remaining / (60 * 60 * 1000));
  if (totalHours <= 0) return { label: 'Akan segera dihapus', urgent: true };
  if (totalHours < 24) return { label: `Sisa ${totalHours} jam`, urgent: true };
  const days = Math.ceil(totalHours / 24);
  return { label: `Sisa ${days} hari`, urgent: days <= 1 };
}

export function TrashView({ isAdmin, refreshSignal = 0, onRestored }: TrashViewProps) {
  const [items, setItems] = useState<TrashItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | TrashSourceMenu>('all');
  const [tab, setTab] = useState<'deleted' | 'restored' | 'all'>('deleted');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmPermanent, setConfirmPermanent] = useState<TrashItem | null>(null);
  const [confirmEmptyOpen, setConfirmEmptyOpen] = useState(false);

  const loadTrash = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchTrashServer();
      setItems(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat riwayat hapus.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTrash();
  }, [loadTrash, refreshSignal]);

  const counts = useMemo(() => {
    const active = items.filter((i) => !i.restoredAtMs).length;
    const restored = items.filter((i) => Boolean(i.restoredAtMs)).length;
    const totalValue = items
      .filter((i) => !i.restoredAtMs)
      .reduce((sum, i) => sum + (Number(i.amount) || 0), 0);
    return { active, restored, total: items.length, totalValue };
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (tab === 'deleted' && item.restoredAtMs) return false;
      if (tab === 'restored' && !item.restoredAtMs) return false;
      if (sourceFilter !== 'all' && item.sourceMenu !== sourceFilter) return false;
      if (!q) return true;
      const hay = [
        item.title,
        item.category || '',
        item.sourceLabel,
        item.notes || '',
        item.resi || '',
        item.deletedByName,
        item.restoredByName || '',
        item.dateISO,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [items, tab, sourceFilter, search]);

  const handleRestore = async (item: TrashItem) => {
    setBusyId(item.id);
    setError(null);
    setFeedback(null);
    try {
      const res = await restoreTrashItemServer(item.id);
      setItems((prev) => prev.map((it) => (it.id === item.id ? res.item : it)));
      setFeedback(
        `"${item.title}" berhasil dipulihkan kembali ke ${item.sourceLabel}${
          item.dateISO ? ` (${formatDateID(item.dateISO)})` : ''
        }.`
      );
      onRestored?.(res.item);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memulihkan data.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeletePermanent = async () => {
    if (!confirmPermanent) return;
    setBusyId(confirmPermanent.id);
    setError(null);
    setFeedback(null);
    try {
      await deleteTrashPermanentServer(confirmPermanent.id);
      setItems((prev) => prev.filter((it) => it.id !== confirmPermanent.id));
      setFeedback(`"${confirmPermanent.title}" dihapus permanen.`);
      setConfirmPermanent(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus permanen.');
    } finally {
      setBusyId(null);
    }
  };

  const handleEmptyTrash = async () => {
    setBusyId('__empty__');
    setError(null);
    setFeedback(null);
    try {
      const removed = await emptyTrashServer();
      setItems((prev) => prev.filter((it) => Boolean(it.restoredAtMs)));
      setFeedback(`${removed} data di tempat sampah dihapus permanen.`);
      setConfirmEmptyOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengosongkan tempat sampah.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-[#002B7F] shrink-0">
            <History className="w-4.5 h-4.5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Riwayat Hapus & Tempat Sampah</h2>
            <p className="text-xs text-slate-500">
              Data yang dihapus tercatat bersama nama akun, hari, dan jam penghapusan serta dapat dipulihkan ke menu asalnya. Data terhapus otomatis hilang permanen setelah 5 hari.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadTrash()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Segarkan
          </button>
          {isAdmin && counts.active > 0 && (
            <button
              type="button"
              onClick={() => setConfirmEmptyOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#DC2626] hover:bg-red-700 text-xs font-semibold text-white cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Kosongkan
            </button>
          )}
        </div>
      </div>

      {/* Feedback / Error */}
      {error && (
        <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs font-medium">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
          <button type="button" onClick={() => setError(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {feedback && (
        <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{feedback}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Compact KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <KpiCard tone="rose" label="Di Tempat Sampah" value={String(counts.active)} valueMono={false} />
        <KpiCard tone="emerald" label="Sudah Dipulihkan" value={String(counts.restored)} valueMono={false} />
        <KpiCard tone="amber" label="Nominal Terhapus" value={formatRupiah(counts.totalValue)} />
        <KpiCard tone="slate" label="Total Riwayat" value={String(counts.total)} valueMono={false} />
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col md:flex-row md:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'deleted', label: `Terhapus (${counts.active})` },
              { id: 'restored', label: `Dipulihkan (${counts.restored})` },
              { id: 'all', label: `Semua (${counts.total})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                tab === t.id
                  ? 'bg-[#002B7F] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as 'all' | TrashSourceMenu)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#0040C0] cursor-pointer"
            aria-label="Filter menu asal"
          >
            <option value="all">Semua Menu</option>
            <option value="daily">Laporan Harian</option>
            <option value="corporate">Pengiriman Corporate</option>
            <option value="cod">Pengiriman COD</option>
            <option value="utang">Utang</option>
            <option value="khusus">Keuangan Khusus</option>
          </select>

          <div className="relative flex-1 sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari data, resi, akun..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 text-xs focus:outline-none focus:border-[#0040C0]"
            />
          </div>
        </div>
      </div>

      {/* Trash Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-xs border-collapse">
            <thead>
              <tr className="bg-[#002B7F] text-white font-semibold">
                <th className="text-center px-2 py-2.5 w-10 border-r border-white/15">No</th>
                <th className="text-left px-3 py-2.5 w-36 border-r border-white/15">Menu Asal</th>
                <th className="text-left px-3 py-2.5 border-r border-white/15">Rincian Data</th>
                <th className="text-right px-3 py-2.5 w-32 border-r border-white/15">Nominal</th>
                <th className="text-left px-3 py-2.5 w-56 border-r border-white/15">Dihapus Oleh</th>
                <th className="text-left px-3 py-2.5 w-48">Status / Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-500">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[#0040C0]" />
                    Memuat riwayat hapus...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-500">
                    <Trash2 className="w-7 h-7 mx-auto mb-2 text-slate-300" />
                    <p className="font-semibold text-slate-700">Tidak ada data di bagian ini</p>
                  </td>
                </tr>
              ) : (
                filtered.map((item, idx) => {
                  const badge = SOURCE_BADGE[item.sourceMenu] || SOURCE_BADGE.daily;
                  const isRestored = Boolean(item.restoredAtMs);
                  const isBusy = busyId === item.id;
                  return (
                    <tr
                      key={item.id}
                      className={isRestored ? 'bg-emerald-50/35' : 'hover:bg-slate-50'}
                    >
                      <td className="px-2 py-2.5 text-center font-mono font-semibold text-slate-500 border-r border-slate-100 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-2.5 border-r border-slate-100 align-top">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md border text-[10px] font-bold ${badge.bg} ${badge.text} ${badge.border}`}
                        >
                          {item.sourceLabel}
                        </span>
                        {item.dateISO && (
                          <div className="text-[10px] text-slate-500 mt-1 tabular-nums">
                            Tgl Data: {formatDateID(item.dateISO)}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 border-r border-slate-100 align-top">
                        <div className="font-bold text-slate-900">{item.title}</div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-slate-600 mt-0.5">
                          {item.category && <span>{item.category}</span>}
                          {item.resi && (
                            <span className="font-mono font-semibold text-amber-800">
                              Resi: {item.resi}
                            </span>
                          )}
                          {item.paymentMethod && <span>· {item.paymentMethod}</span>}
                        </div>
                        {item.notes && (
                          <p className="text-[10.5px] text-slate-500 mt-0.5 break-words">
                            {item.notes}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right border-r border-slate-100 font-mono font-bold tabular-nums align-top">
                        <span
                          className={
                            item.txType === 'pemasukan' ? 'text-[#0040C0]' : 'text-[#DC2626]'
                          }
                        >
                          {formatRupiah(item.amount)}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 border-r border-slate-100 align-top">
                        <UserAvatarChip
                          uid={item.deletedBy}
                          name={item.deletedByName}
                          size="xs"
                          nameClassName="text-slate-900 font-semibold text-[11px]"
                        />
                        <div className="flex items-center gap-1 text-[10px] text-slate-600 mt-1 tabular-nums">
                          <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                          <span>
                            {formatTimeWithTzID(item.deletedAtMs, item.deletedTzId, item.deletedTz)}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {formatDayDateID(item.deletedAtMs, item.deletedTzId)}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 align-top">
                        {isRestored ? (
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                              <CheckCircle2 className="w-3 h-3" />
                              Dipulihkan
                            </span>
                            <div className="text-[10px] text-emerald-900 leading-snug">
                              Oleh <strong>{item.restoredByName || 'Akun'}</strong>
                              <br />
                              {formatTimeWithTzID(
                                item.restoredAtMs,
                                item.restoredTzId,
                                item.restoredTz
                              )}{' '}
                              · {formatDayDateID(item.restoredAtMs || 0, item.restoredTzId)}
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleRestore(item)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0040C0] hover:bg-[#002B7F] text-white text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                              >
                                {isBusy ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <RotateCcw className="w-3 h-3" />
                                )}
                                Pulihkan
                              </button>
                              {isAdmin && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setConfirmPermanent(item)}
                                  title="Hapus permanen"
                                  className="p-1.5 rounded-lg border border-red-200 text-[#DC2626] hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                            {(() => {
                              const rem = formatRemainingRetentionID(item.deletedAtMs);
                              return (
                                <div
                                  className={`text-[10px] font-semibold ${
                                    rem.urgent ? 'text-[#DC2626]' : 'text-amber-700'
                                  }`}
                                >
                                  {rem.label}
                                </div>
                              );
                            })()}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Confirm Permanent Delete Modal */}
      {confirmPermanent && (
        <AppModal onClose={() => setConfirmPermanent(null)}>
          <div className="bg-white rounded-2xl border border-slate-200 max-w-sm w-full overflow-hidden shadow-2xl">
            <div className="h-1.5 w-full bg-gradient-to-r from-red-600 to-rose-500" />
            <div className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900">Hapus Permanen?</h3>
                <button
                  type="button"
                  onClick={() => setConfirmPermanent(null)}
                  aria-label="Tutup"
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Data <strong>{confirmPermanent.title}</strong> ({formatRupiah(confirmPermanent.amount)}) akan dihapus permanen dan tidak dapat dipulihkan kembali.
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmPermanent(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={busyId === confirmPermanent.id}
                  onClick={() => void handleDeletePermanent()}
                  className="px-3.5 py-2 rounded-lg bg-[#DC2626] text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                >
                  Hapus Permanen
                </button>
              </div>
            </div>
          </div>
        </AppModal>
      )}

      {/* Confirm Empty Trash Modal */}
      {confirmEmptyOpen && (
        <AppModal onClose={() => setConfirmEmptyOpen(false)}>
          <div className="bg-white rounded-2xl border border-slate-200 max-w-sm w-full overflow-hidden shadow-2xl">
            <div className="h-1.5 w-full bg-gradient-to-r from-red-600 to-rose-500" />
            <div className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900">Kosongkan Tempat Sampah?</h3>
                <button
                  type="button"
                  onClick={() => setConfirmEmptyOpen(false)}
                  aria-label="Tutup"
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Sebanyak <strong>{counts.active}</strong> data terhapus akan dihapus permanen dan tidak dapat dipulihkan lagi.
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmEmptyOpen(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={busyId === '__empty__'}
                  onClick={() => void handleEmptyTrash()}
                  className="px-3.5 py-2 rounded-lg bg-[#DC2626] text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                >
                  Kosongkan
                </button>
              </div>
            </div>
          </div>
        </AppModal>
      )}
    </div>
  );
}
