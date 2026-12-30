import { useCallback, useEffect, useState } from 'react';
import {
  X,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Clock,
  Trash2,
  Ban,
  Loader2,
  AlertCircle,
  RefreshCw,
  KeyRound,
  Lock,
  LockOpen,
} from 'lucide-react';
import { MarqueeText } from './MarqueeText';
import { AppModal } from './AppModal';
import {
  LOCKABLE_MENU_ITEMS,
  type AppSessionUser,
  type LockableMenuRoute,
} from '../types/finance';
import { useAuth } from '../context/AuthContext';
import { getActiveHolidayTheme } from '../lib/holidayTheme';
import { getHolidayTitleFontClass } from '../lib/mascotAssets';
import { TikiMascotSvg } from './TikiMascotSvg';

interface AccountApprovalsModalProps {
  open: boolean;
  onClose: () => void;
  onChanged?: () => void;
  liveRefreshKey?: number;
}

const JSON_HEADERS = {
  'Content-Type': 'application/json',
  'X-Requested-With': 'XMLHttpRequest',
};

const MENU_LABEL_MAP = new Map<LockableMenuRoute, string>(
  LOCKABLE_MENU_ITEMS.map((item) => [item.route, item.label])
);

function formatTimestamp(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AccountApprovalsModal({
  open,
  onClose,
  onChanged,
  liveRefreshKey = 0,
}: AccountApprovalsModalProps) {
  const { refreshPendingCount, syncFirestoreUserActive } = useAuth();
  const [accounts, setAccounts] = useState<AppSessionUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const holidayTheme = getActiveHolidayTheme();
  const titleFontClass = getHolidayTitleFontClass(holidayTheme);
  const isHoliday = holidayTheme.isHoliday !== false;

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const resp = await fetch('/api/accounts', {
        method: 'GET',
        credentials: 'include',
      });
      const data = (await resp.json()) as { accounts?: AppSessionUser[]; error?: string };
      if (!resp.ok) {
        setErrorMsg(data.error || 'Gagal memuat daftar akun.');
        return;
      }
      setAccounts(data.accounts || []);
      await refreshPendingCount();
    } catch {
      setErrorMsg('Gagal terhubung ke server untuk memuat daftar akun.');
    } finally {
      setLoading(false);
    }
  }, [refreshPendingCount]);

  useEffect(() => {
    if (open) {
      setNoticeMsg(null);
      void loadAccounts();
    }
  }, [open, liveRefreshKey, loadAccounts]);

  if (!open) return null;

  const runAction = async (
    acc: AppSessionUser,
    action: 'approve' | 'reject' | 'revoke' | 'delete'
  ) => {
    setBusyKey(acc.id);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const resp = await fetch(`/api/accounts/${encodeURIComponent(acc.id)}/${action}`, {
        method: 'POST',
        headers: JSON_HEADERS,
        credentials: 'include',
        body: JSON.stringify({}),
      });
      const data = (await resp.json()) as { error?: string };
      if (!resp.ok) {
        setErrorMsg(data.error || 'Gagal memproses permintaan.');
        return;
      }

      if (acc.googleUid) {
        if (action === 'approve') {
          await syncFirestoreUserActive(acc.googleUid, true);
        } else if (action === 'reject' || action === 'revoke') {
          await syncFirestoreUserActive(acc.googleUid, false);
        }
      }

      const labelMap = {
        approve: `Akun "${acc.username}" telah DIIZINKAN untuk login sebagai Karyawan.`,
        reject: `Permintaan akun "${acc.username}" telah ditolak.`,
        revoke: `Akses akun "${acc.username}" telah dihentikan (Berhenti Izinkan).`,
        delete: `Akun "${acc.username}" telah dihapus.`,
      };
      setNoticeMsg(labelMap[action]);
      await loadAccounts();
      onChanged?.();
    } catch {
      setErrorMsg('Gagal menghubungi server.');
    } finally {
      setBusyKey(null);
    }
  };

  const setMenuPermission = async (
    acc: AppSessionUser,
    route: LockableMenuRoute,
    allow: boolean
  ) => {
    const key = `menu:${acc.id}:${route}`;
    setBusyKey(key);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const resp = await fetch(`/api/accounts/${encodeURIComponent(acc.id)}/menus`, {
        method: 'POST',
        headers: JSON_HEADERS,
        credentials: 'include',
        body: JSON.stringify({ route, allow }),
      });
      const data = (await resp.json()) as { error?: string };
      if (!resp.ok) {
        setErrorMsg(data.error || 'Gagal memperbarui izin menu.');
        return;
      }
      const menuName = MENU_LABEL_MAP.get(route) || route;
      setNoticeMsg(
        allow
          ? `Akses menu "${menuName}" untuk @${acc.username} telah DIIZINKAN.`
          : `Akses menu "${menuName}" untuk @${acc.username} telah DIKUNCI kembali.`
      );
      await loadAccounts();
      onChanged?.();
    } catch {
      setErrorMsg('Gagal menghubungi server.');
    } finally {
      setBusyKey(null);
    }
  };

  const pendingAccounts = accounts.filter((a) => !a.isBuiltIn && a.status === 'pending');
  const otherAccounts = accounts.filter((a) => a.isBuiltIn || a.status !== 'pending');

  const pendingMenuItems = accounts.flatMap((acc) => {
    if (acc.isBuiltIn || acc.status !== 'approved') return [];
    const reqs = Array.isArray(acc.menuRequests) ? acc.menuRequests : [];
    return reqs
      .filter((r) => r.status === 'pending')
      .map((r) => ({ account: acc, request: r }));
  });

  return (
    <AppModal onClose={onClose} className="no-print">
      <div
        className={`bg-white rounded-2xl border border-slate-200/80 shadow-2xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden ${holidayTheme.loginCardBorderClass}`}
      >
        {/* Top themed accent ribbon */}
        <div
          className="h-1.5 w-full shrink-0"
          style={{ background: holidayTheme.accentGradientStyle }}
        />

        {/* Header */}
        <div
          className={`relative overflow-hidden px-6 py-4 border-b border-white/15 flex items-center justify-between gap-3 text-white ${
            isHoliday ? 'tiki-gradient-flow' : ''
          } ${holidayTheme.bannerBgClass}`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className={`text-base font-bold min-w-0 ${titleFontClass}`}>
                  <MarqueeText>Notifikasi &amp; Izin Akses Akun / Menu</MarqueeText>
                </h3>
                <span className={`hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${holidayTheme.badgeClass}`}>
                  {holidayTheme.sidebarChip}
                </span>
              </div>
              <p className={`text-[11px] ${holidayTheme.subtitleClass}`}>
                <MarqueeText>DIREKTUR &amp; ADMIN TIKI PLW · Atur izin login karyawan &amp; akses menu terkunci</MarqueeText>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <TikiMascotSvg
              theme={holidayTheme}
              route="khusus"
              slot="footer"
              size="xs"
              className="hidden sm:block w-10 h-10 -my-1 tiki-mascot-bob"
            />
            <button
              type="button"
              onClick={() => void loadAccounts()}
              disabled={loading}
              className="p-2 rounded-lg text-white/85 hover:bg-white/15 cursor-pointer disabled:opacity-50"
              aria-label="Muat ulang daftar akun"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-white/85 hover:bg-white/15 cursor-pointer"
              aria-label="Tutup modal"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {errorMsg && (
            <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
          {noticeMsg && (
            <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{noticeMsg}</span>
            </div>
          )}

          {/* Section 1: Pending Account Registrations */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wide text-amber-800 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-amber-600" />
              Menunggu Izin Login Akun Baru ({pendingAccounts.length})
            </h4>

            {pendingAccounts.length === 0 ? (
              <div className="border border-dashed border-slate-200 rounded-xl p-4 text-center text-xs text-slate-500">
                Tidak ada pendaftaran akun baru yang menunggu izin saat ini.
              </div>
            ) : (
              <div className="space-y-2.5">
                {pendingAccounts.map((acc) => {
                  const busy = busyKey === acc.id;
                  return (
                    <div
                      key={acc.id}
                      className="bg-amber-50/70 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900">
                            {acc.displayName}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-white border border-amber-200 font-mono text-[11px] font-bold text-[#002B7F]">
                            {acc.username}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-amber-200/70 text-amber-900 text-[10px] font-semibold">
                            Menunggu Izin
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600">
                          <MarqueeText>Email Google: <strong>{acc.googleEmail || '—'}</strong> · Daftar: {formatTimestamp(acc.createdAt)}</MarqueeText>
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void runAction(acc, 'approve')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50 cursor-pointer"
                        >
                          {busy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          Izinkan
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void runAction(acc, 'reject')}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-red-300 bg-white hover:bg-red-50 text-red-700 disabled:opacity-50 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Tolak
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Section 2: Pending Menu Access Requests */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wide text-[#002B7F] flex items-center gap-1.5">
              <KeyRound className="w-4 h-4 text-[#0040C0]" />
              Pengajuan Akses Menu Terkunci ({pendingMenuItems.length})
            </h4>

            {pendingMenuItems.length === 0 ? (
              <div className="border border-dashed border-slate-200 rounded-xl p-4 text-center text-xs text-slate-500">
                Belum ada pengajuan akses menu terkunci dari karyawan.
              </div>
            ) : (
              <div className="space-y-2.5">
                {pendingMenuItems.map(({ account: acc, request: req }) => {
                  const busy = busyKey === `menu:${acc.id}:${req.route}`;
                  const menuLabel = MENU_LABEL_MAP.get(req.route) || req.route;
                  return (
                    <div
                      key={`${acc.id}-${req.route}`}
                      className="bg-blue-50/70 border border-blue-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900">
                            {acc.displayName}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-white border border-blue-200 font-mono text-[11px] font-bold text-[#002B7F]">
                            @{acc.username}
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#0040C0] text-white text-[10px] font-semibold">
                            <LockOpen className="w-3 h-3" />
                            {menuLabel}
                          </span>
                        </div>
                        {req.reason && (
                          <p className="text-xs text-slate-700 bg-white/80 border border-blue-100 rounded-md px-2.5 py-1.5">
                            Alasan: &ldquo;{req.reason}&rdquo;
                          </p>
                        )}
                        <p className="text-[11px] text-slate-500">
                          Diajukan: {formatTimestamp(req.requestedAt)}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void setMenuPermission(acc, req.route, true)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50 cursor-pointer"
                        >
                          {busy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          Izinkan
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void setMenuPermission(acc, req.route, false)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-red-300 bg-white hover:bg-red-50 text-red-700 disabled:opacity-50 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Tolak
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Section 3: All Registered & Built-in Accounts + Quick Menu Toggles */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">
              Daftar Seluruh Akun & Hak Menu ({otherAccounts.length})
            </h4>
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[660px] text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                      <th className="text-left px-3 py-2">Pengguna</th>
                      <th className="text-left px-3 py-2">Username</th>
                      <th className="text-left px-3 py-2">Akses Menu Tambahan</th>
                      <th className="text-center px-3 py-2">Status</th>
                      <th className="text-center px-3 py-2 w-[200px]">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {otherAccounts.map((acc) => {
                      const busy = busyKey === acc.id;
                      const allowedSet = new Set<LockableMenuRoute>(acc.allowedMenus || []);
                      return (
                        <tr key={acc.id} className="hover:bg-slate-50/70 align-top">
                          <td className="px-3 py-2.5">
                            <p className="font-semibold text-slate-900">{acc.displayName}</p>
                            <p className="text-[10px] text-slate-500">
                              {acc.googleEmail || (acc.isBuiltIn ? 'Akun Utama Sistem' : '—')}
                            </p>
                          </td>
                          <td className="px-3 py-2.5">
                            <p className="font-mono font-semibold text-[#002B7F]">
                              {acc.username}
                            </p>
                            <p className="text-[10px] text-slate-500">
                              {acc.role === 'direktur'
                                ? 'Direktur (Penuh)'
                                : acc.role === 'admin'
                                  ? 'Admin (Penuh)'
                                  : 'Karyawan'}
                            </p>
                          </td>
                          <td className="px-3 py-2.5">
                            {acc.isBuiltIn || acc.role !== 'karyawan' ? (
                              <span className="text-[11px] font-medium text-emerald-700">
                                Semua menu terbuka
                              </span>
                            ) : (
                              <div className="flex flex-wrap gap-1.5">
                                {LOCKABLE_MENU_ITEMS.map((item) => {
                                  const isAllowed = allowedSet.has(item.route);
                                  const tBusy = busyKey === `menu:${acc.id}:${item.route}`;
                                  return (
                                    <button
                                      key={item.route}
                                      type="button"
                                      disabled={tBusy || acc.status !== 'approved'}
                                      onClick={() =>
                                        void setMenuPermission(acc, item.route, !isAllowed)
                                      }
                                      title={
                                        isAllowed
                                          ? `Klik untuk mengunci ${item.label}`
                                          : `Klik untuk mengizinkan ${item.label}`
                                      }
                                      className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-semibold border transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                                        isAllowed
                                          ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                                          : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-700'
                                      }`}
                                    >
                                      {tBusy ? (
                                        <Loader2 className="w-2.5 h-2.5 animate-spin" />
                                      ) : isAllowed ? (
                                        <LockOpen className="w-2.5 h-2.5" />
                                      ) : (
                                        <Lock className="w-2.5 h-2.5" />
                                      )}
                                      {item.shortLabel}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded text-[10px] font-semibold ${
                                acc.status === 'approved'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : acc.status === 'rejected'
                                    ? 'bg-red-100 text-red-800'
                                    : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              {acc.status === 'approved'
                                ? 'Aktif'
                                : acc.status === 'rejected'
                                  ? 'Ditolak'
                                  : 'Nonaktif'}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            {acc.isBuiltIn ? (
                              <span className="text-[10px] font-medium text-slate-400">
                                Bawaan Sistem
                              </span>
                            ) : (
                              <div className="inline-flex items-center justify-center gap-1.5">
                                {acc.status === 'approved' ? (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void runAction(acc, 'revoke')}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold rounded-lg bg-red-600 hover:bg-red-700 text-white cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                  >
                                    {busy ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <Ban className="w-3.5 h-3.5" />
                                    )}
                                    Berhenti Izinkan
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void runAction(acc, 'approve')}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                  >
                                    {busy ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                    )}
                                    Izinkan
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void runAction(acc, 'delete')}
                                  title="Hapus akun permanen"
                                  className="p-1.5 rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer disabled:opacity-50"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div
          className="px-6 py-3.5 border-t border-slate-200 flex items-center justify-between gap-3"
          style={{ background: `linear-gradient(90deg, ${holidayTheme.palette.light}80 0%, #F8FAFC 100%)` }}
        >
          <span className="text-[11px] text-slate-500">
            {holidayTheme.sidebarChip} · PT. TIKI IRHANA BERKAH
          </span>
          <button
            type="button"
            onClick={onClose}
            className={`px-4 py-2 text-xs font-semibold rounded-lg text-white hover:brightness-110 transition-all cursor-pointer shadow-xs ${holidayTheme.loginTabActiveClass}`}
          >
            Tutup
          </button>
        </div>
      </div>
    </AppModal>
  );
}
