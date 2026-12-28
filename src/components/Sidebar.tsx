import {
  LayoutDashboard,
  LogOut,
  X,
  FileSpreadsheet,
  CalendarDays,
  CalendarRange,
  Building2,
  MapPin,
  ShieldCheck,
  Lock,
  Bell,
  Camera,
  HandCoins,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { TikiLogo } from './TikiLogo';
import { TikiMascotSvg } from './TikiMascotSvg';
import { InitialsAvatar } from './UserAvatarChip';
import { HolidaySidebarBackdrop, HolidaySidebarBadge } from './HolidayDecorations';
import { getActiveHolidayTheme } from '../lib/holidayTheme';
import type { UserProfile, UserRole } from '../types/finance';

export type ActiveRoute =
  | 'dashboard'
  | 'daily'
  | 'corporate'
  | 'sub_agen'
  | 'khusus'
  | 'utang'
  | 'monthly'
  | 'annual';

export const KARYAWAN_ALLOWED_ROUTES = new Set<ActiveRoute>(['daily', 'corporate', 'utang']);

interface SidebarProps {
  activeRoute: ActiveRoute;
  onNavigate: (route: ActiveRoute) => void;
  canAccessRoute: (route: ActiveRoute) => boolean;
  pendingMenuRoutes?: Set<string>;
  profile: UserProfile | null;
  username?: string;
  role: UserRole;
  isAdmin: boolean;
  isDirektur: boolean;
  canAccessFullMenu: boolean;
  pendingCount: number;
  onOpenApprovals: () => void;
  onEditAvatar: () => void;
  onSignOut: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const NAV_ITEMS: Array<{
  route: ActiveRoute;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { route: 'dashboard', label: 'Dasbor Keuangan', icon: LayoutDashboard },
  { route: 'daily', label: 'Laporan Keuangan Harian', icon: FileSpreadsheet },
  { route: 'utang', label: 'Utang', icon: HandCoins },
  { route: 'corporate', label: 'Pengiriman Corporate', icon: Building2 },
  { route: 'sub_agen', label: 'Rekap Sub Agen', icon: MapPin },
  { route: 'khusus', label: 'Keuangan Khusus', icon: ShieldCheck },
  { route: 'monthly', label: 'Rekapitulasi Bulanan', icon: CalendarDays },
  { route: 'annual', label: 'Rekapitulasi Tahunan', icon: CalendarRange },
];

export function Sidebar({
  activeRoute,
  onNavigate,
  canAccessRoute,
  pendingMenuRoutes,
  profile,
  username,
  role,
  isAdmin,
  isDirektur,
  canAccessFullMenu,
  pendingCount,
  onOpenApprovals,
  onEditAvatar,
  onSignOut,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const rawAvatarSrc = profile?.avatarUrl?.trim() || '';
  const [imgFailed, setImgFailed] = useState(false);
  useEffect(() => {
    setImgFailed(false);
  }, [rawAvatarSrc]);
  const avatarSrc = imgFailed ? '' : rawAvatarSrc;
  const displayName = (profile?.displayName || username || 'Pegawai TIKI').trim();

  const handleNav = (route: ActiveRoute) => {
    onNavigate(route);
    onCloseMobile();
  };

  const roleLabel =
    role === 'direktur'
      ? 'Direktur TIKI PLW'
      : role === 'admin'
        ? 'Admin Akses Penuh'
        : 'Karyawan Operasional';

  const holidayTheme = getActiveHolidayTheme();

  const sidebarContent = (
    <div
      className={`relative flex flex-col h-full text-white w-[248px] shrink-0 select-none overflow-hidden tiki-gradient-flow ${
        holidayTheme ? holidayTheme.sidebarBgClass : 'bg-[#002366]'
      }`}
    >
      {/* Holiday Atmospheric SVG Backdrop */}
      <HolidaySidebarBackdrop theme={holidayTheme} />

      {/* Top Accent Strip */}
      <div
        className="relative z-10 h-1.5 w-full tiki-gradient-flow bg-gradient-to-r from-[#0040C0] via-[#3B82F6] to-[#DC2626]"
        style={holidayTheme ? { background: holidayTheme.accentGradientStyle } : undefined}
      />

      {/* Brand Header */}
      <div className="relative z-10 px-4 py-4 flex items-center justify-between border-b border-white/12">
        <button
          type="button"
          onClick={() => handleNav(canAccessRoute('dashboard') ? 'dashboard' : 'daily')}
          className="text-left cursor-pointer w-full pr-2"
        >
          <TikiLogo variant="dark" size="sm" />
          <p className="text-[11px] font-semibold text-white/95 mt-2 tracking-wide">
            PT. TIKI IRHANA BERKAH
          </p>
          <p className={`text-[10px] ${holidayTheme ? holidayTheme.sidebarSubtextClass : 'text-blue-300/80'}`}>
            Cabang Utama Kota Palu
          </p>
          <div className="mt-1 flex items-end justify-between gap-2">
            <HolidaySidebarBadge theme={holidayTheme} />
            <TikiMascotSvg
              route={activeRoute}
              theme={holidayTheme}
              slot="footer"
              size="xs"
              className="tiki-mascot-bob -mb-1"
            />
          </div>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 rounded-md text-blue-200 hover:bg-white/10 cursor-pointer shrink-0"
          aria-label="Tutup navigasi"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="relative z-10 flex-1 overflow-y-auto sidebar-scroll px-3 py-4 space-y-1">
        <p className={`px-3 text-[10px] font-semibold uppercase tracking-wider mb-2 ${holidayTheme ? holidayTheme.sidebarSubtextClass : 'text-blue-300/75'}`}>
          Menu Utama
        </p>
        {NAV_ITEMS.map(({ route, label, icon: Icon }) => {
          const active = activeRoute === route;
          const locked = !canAccessFullMenu && !canAccessRoute(route);
          const isPending = locked && Boolean(pendingMenuRoutes?.has(route));
          return (
            <button
              key={route}
              type="button"
              onClick={() => handleNav(route)}
              title={
                locked
                  ? isPending
                    ? `${label} — menunggu izin Direktur / Admin`
                    : `${label} — klik untuk mengajukan akses`
                  : label
              }
              className={`relative overflow-hidden w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[13px] font-medium transition-all whitespace-nowrap cursor-pointer ${
                active
                  ? locked
                    ? 'bg-white/15 text-blue-100 ring-1 ring-white/25'
                    : holidayTheme
                      ? `${holidayTheme.sidebarActiveClass} ring-1 ring-white/25`
                      : 'bg-[#0040C0] text-white shadow-sm'
                  : locked
                    ? 'text-white/50 hover:bg-white/10 hover:text-white/85'
                    : 'text-white/90 hover:bg-white/12 hover:text-white hover:translate-x-0.5'
              }`}
            >
              {active && !locked && (
                <span
                  aria-hidden="true"
                  className="tiki-ad-sheen pointer-events-none absolute inset-y-0 left-0 w-1/3 opacity-35"
                  style={{
                    background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.75), transparent)',
                  }}
                />
              )}
              <Icon
                className={`relative z-10 w-4 h-4 shrink-0 ${
                  locked
                    ? 'text-white/45'
                    : active
                      ? holidayTheme
                        ? holidayTheme.sidebarActiveIconClass
                        : 'text-white'
                      : 'text-white/80'
                }`}
              />
              <span className="relative z-10 truncate flex-1 text-left">{label}</span>
              {isPending ? (
                <span
                  className="relative z-10 w-2 h-2 rounded-full bg-amber-400 shrink-0"
                  title="Pengajuan menunggu izin"
                />
              ) : (
                locked && <Lock className="relative z-10 w-3.5 h-3.5 shrink-0 text-white/45" />
              )}
            </button>
          );
        })}

        {(isDirektur || isAdmin) && (
          <div className="pt-4 mt-4 border-t border-white/15">
            <p className={`px-3 text-[10px] font-semibold uppercase tracking-wider mb-2 ${holidayTheme ? holidayTheme.sidebarSubtextClass : 'text-blue-300/75'}`}>
              Manajemen Akses
            </p>
            <button
              type="button"
              onClick={() => {
                onOpenApprovals();
                onCloseMobile();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[13px] font-medium text-blue-100/90 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
            >
              <Bell className="w-4 h-4 shrink-0 text-amber-300" />
              <span className="truncate flex-1 text-left">Izin Akun & Menu</span>
              {pendingCount > 0 && (
                <span className="px-1.5 py-0.5 min-w-[20px] text-center rounded-full bg-[#DC2626] text-white text-[10px] font-bold tabular-nums">
                  {pendingCount}
                </span>
              )}
            </button>
          </div>
        )}
      </nav>

      {/* Logged-in User Footer */}
      <div
        className={`relative z-10 p-3 border-t ${
          holidayTheme ? holidayTheme.sidebarFooterClass : 'border-white/10 bg-[#001A4D]/60'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            onEditAvatar();
            onCloseMobile();
          }}
          title="Klik untuk ganti foto profil"
          className="w-full flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-white/10 transition-colors cursor-pointer text-left group"
        >
          <div className="relative shrink-0">
            {avatarSrc ? (
              <img
                src={avatarSrc}
                alt={displayName}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-9 h-9 rounded-full object-cover border border-white/25"
              />
            ) : (
              <InitialsAvatar
                name={displayName}
                seed={username || displayName}
                className="w-9 h-9 text-xs border border-white/30 shadow-xs"
              />
            )}
            <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#0040C0] border border-[#001A4D] flex items-center justify-center text-white group-hover:bg-blue-500 transition-colors">
              <Camera className="w-2.5 h-2.5" />
            </span>
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white truncate">
              {profile?.displayName || 'Pegawai TIKI'}
            </p>
            <p className="text-[11px] text-blue-200/85 truncate">
              {username ? `@${username} · ` : ''}
              {roleLabel}
            </p>
          </div>
        </button>
        <button
          type="button"
          onClick={onSignOut}
          className="mt-1 w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-blue-100 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Keluar Akun
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <aside className="hidden lg:block sticky top-0 h-screen shrink-0 no-print">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
