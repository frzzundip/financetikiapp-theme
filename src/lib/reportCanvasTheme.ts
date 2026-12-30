import { DEFAULT_BRANCH } from '../types/finance';
import { getActiveHolidayTheme, type HolidayMotif, type HolidayRouteKey, type HolidayTheme } from './holidayTheme';
import { getMascotSrcForTheme } from './mascotAssets';

export interface ReportCanvasPalette {
  theme: HolidayTheme;
  isHoliday: boolean;
  /** Dark solid header color for table headers, company name, and strong labels */
  headerBg: string;
  /** Secondary dark/accent color for gradients */
  headerBgEnd: string;
  /** Primary accent color used for subtle bars, highlights, and chips */
  accent: string;
  /** Secondary highlight color */
  accentSoft: string;
  /** Very light print-friendly header strip wash */
  headerWash: string;
  /** Soft border color for header/footer accents */
  borderTint: string;
  /** Light tinted badge background */
  badgeBg: string;
  /** Badge text color (high contrast) */
  badgeText: string;
  /** Badge border color */
  badgeBorder: string;
  /** Table category group header light wash */
  groupBg: string;
  /** Table category group border */
  groupBorder: string;
  /** Top/bottom accent gradient stops [color0, colorMid, colorEnd] */
  barStops: [string, string, string];
  /** Canvas display font family for major holidays only */
  titleFontFamily: string;
  /** Small tasteful mascot image src */
  mascotSrc: string;
}

const SANS_DEFAULT = '"Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
export const REPORT_SANS = SANS_DEFAULT;
export const REPORT_MONO = '"JetBrains Mono", "Consolas", "Courier New", monospace';
export const REPORT_LOGO_TRANSPARENT = '/assets/tiki-logo-lightbg.png';
export const REPORT_LOGO_FALLBACK = '/assets/aistudio/image_b0f2eab0.png';

/**
 * Parses an ISO date string (YYYY-MM-DD or YYYY-MM) safely in local midday
 * so timezone offsets never shift the holiday/month theme by a day.
 */
export function parseThemeDate(dateISO?: string): Date {
  if (!dateISO) return new Date();
  const clean = dateISO.trim();
  const mFull = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (mFull) {
    return new Date(Number(mFull[1]), Number(mFull[2]) - 1, Number(mFull[3]), 12, 0, 0);
  }
  const mYm = clean.match(/^(\d{4})-(\d{2})$/);
  if (mYm) {
    return new Date(Number(mYm[1]), Number(mYm[2]) - 1, 15, 12, 0, 0);
  }
  const parsed = new Date(clean);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

function getCanvasHolidayFont(theme: HolidayTheme): string {
  if (theme.isHoliday === false) return SANS_DEFAULT;
  switch (theme.motif) {
    case 'newyear':
    case 'waisak':
      return '"Cinzel", Georgia, serif';
    case 'lebaran':
    case 'ramadhan':
    case 'iduladha':
    case 'islami':
    case 'natal':
    case 'hariibu':
    case 'nyepi':
      return '"Playfair Display", Georgia, serif';
    case 'hutri':
    case 'sumpahpemuda':
    case 'pahlawan':
      return '"Righteous", "Plus Jakarta Sans", sans-serif';
    case 'imlek':
    case 'paskah':
      return '"Fredoka", "Plus Jakarta Sans", sans-serif';
    default:
      return SANS_DEFAULT;
  }
}

type MotifColors = {
  headerBg: string;
  headerBgEnd: string;
  accent: string;
  accentSoft: string;
  headerWash: string;
  borderTint: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  groupBg: string;
  groupBorder: string;
  barStops: [string, string, string];
};

const MOTIF_CANVAS_MAP: Partial<Record<HolidayMotif, MotifColors>> = {
  // Major Holidays
  newyear: {
    headerBg: '#0C1D4A',
    headerBgEnd: '#2E1065',
    accent: '#D97706',
    accentSoft: '#FBBF24',
    headerWash: '#F5F7FF',
    borderTint: '#CBD5F1',
    badgeBg: '#FEF3C7',
    badgeText: '#92400E',
    badgeBorder: '#FCD34D',
    groupBg: '#EEF2FF',
    groupBorder: '#C7D2FE',
    barStops: ['#0040C0', '#FBBF24', '#DC2626'],
  },
  lebaran: {
    headerBg: '#064E3B',
    headerBgEnd: '#047857',
    accent: '#059669',
    accentSoft: '#FBBF24',
    headerWash: '#F0FDF9',
    borderTint: '#A7F3D0',
    badgeBg: '#FEF3C7',
    badgeText: '#92400E',
    badgeBorder: '#FCD34D',
    groupBg: '#ECFDF5',
    groupBorder: '#A7F3D0',
    barStops: ['#047857', '#FBBF24', '#065F46'],
  },
  ramadhan: {
    headerBg: '#064E3B',
    headerBgEnd: '#0F3D3E',
    accent: '#047857',
    accentSoft: '#F59E0B',
    headerWash: '#F0FDF9',
    borderTint: '#A7F3D0',
    badgeBg: '#FEF3C7',
    badgeText: '#78350F',
    badgeBorder: '#FCD34D',
    groupBg: '#ECFDF5',
    groupBorder: '#A7F3D0',
    barStops: ['#065F46', '#FBBF24', '#0F766E'],
  },
  iduladha: {
    headerBg: '#134E4A',
    headerBgEnd: '#0F766E',
    accent: '#0D9488',
    accentSoft: '#FBBF24',
    headerWash: '#F0FDFA',
    borderTint: '#99F6E4',
    badgeBg: '#FEF3C7',
    badgeText: '#92400E',
    badgeBorder: '#FCD34D',
    groupBg: '#F0FDFA',
    groupBorder: '#99F6E4',
    barStops: ['#0F766E', '#FBBF24', '#134E4A'],
  },
  islami: {
    headerBg: '#0F766E',
    headerBgEnd: '#065F46',
    accent: '#0D9488',
    accentSoft: '#FBBF24',
    headerWash: '#F0FDFA',
    borderTint: '#99F6E4',
    badgeBg: '#FEF3C7',
    badgeText: '#92400E',
    badgeBorder: '#FCD34D',
    groupBg: '#F0FDFA',
    groupBorder: '#99F6E4',
    barStops: ['#0D9488', '#FBBF24', '#047857'],
  },
  imlek: {
    headerBg: '#7F1D1D',
    headerBgEnd: '#B91C1C',
    accent: '#DC2626',
    accentSoft: '#FBBF24',
    headerWash: '#FFF5F5',
    borderTint: '#FECACA',
    badgeBg: '#FEF3C7',
    badgeText: '#92400E',
    badgeBorder: '#F59E0B',
    groupBg: '#FEF2F2',
    groupBorder: '#FECACA',
    barStops: ['#991B1B', '#FBBF24', '#DC2626'],
  },
  nyepi: {
    headerBg: '#1E1B4B',
    headerBgEnd: '#312E81',
    accent: '#4338CA',
    accentSoft: '#F59E0B',
    headerWash: '#F5F3FF',
    borderTint: '#C7D2FE',
    badgeBg: '#FEF3C7',
    badgeText: '#78350F',
    badgeBorder: '#FCD34D',
    groupBg: '#EEF2FF',
    groupBorder: '#C7D2FE',
    barStops: ['#312E81', '#FBBF24', '#1E1B4B'],
  },
  waisak: {
    headerBg: '#78350F',
    headerBgEnd: '#B45309',
    accent: '#D97706',
    accentSoft: '#FDE68A',
    headerWash: '#FFFBEB',
    borderTint: '#FDE68A',
    badgeBg: '#FEF3C7',
    badgeText: '#78350F',
    badgeBorder: '#F59E0B',
    groupBg: '#FFFBEB',
    groupBorder: '#FDE68A',
    barStops: ['#92400E', '#FDE68A', '#B45309'],
  },
  hutri: {
    headerBg: '#991B1B',
    headerBgEnd: '#7F1D1D',
    accent: '#DC2626',
    accentSoft: '#B91C1C',
    headerWash: '#FFF5F5',
    borderTint: '#FECACA',
    badgeBg: '#FEE2E2',
    badgeText: '#991B1B',
    badgeBorder: '#FCA5A5',
    groupBg: '#FEF2F2',
    groupBorder: '#FECACA',
    barStops: ['#DC2626', '#E2E8F0', '#DC2626'],
  },
  hariibu: {
    headerBg: '#831843',
    headerBgEnd: '#BE185D',
    accent: '#DB2777',
    accentSoft: '#F9A8D4',
    headerWash: '#FDF2F8',
    borderTint: '#FBCFE8',
    badgeBg: '#FCE7F3',
    badgeText: '#9D174D',
    badgeBorder: '#F9A8D4',
    groupBg: '#FDF2F8',
    groupBorder: '#FBCFE8',
    barStops: ['#BE185D', '#FDE68A', '#DB2777'],
  },
  natal: {
    headerBg: '#14532D',
    headerBgEnd: '#7F1D1D',
    accent: '#15803D',
    accentSoft: '#DC2626',
    headerWash: '#F4FBF6',
    borderTint: '#BBF7D0',
    badgeBg: '#FEF2F2',
    badgeText: '#991B1B',
    badgeBorder: '#FCA5A5',
    groupBg: '#F0FDF4',
    groupBorder: '#BBF7D0',
    barStops: ['#15803D', '#FBBF24', '#DC2626'],
  },
  paskah: {
    headerBg: '#4C1D95',
    headerBgEnd: '#4338CA',
    accent: '#6D28D9',
    accentSoft: '#FDE68A',
    headerWash: '#F5F3FF',
    borderTint: '#DDD6FE',
    badgeBg: '#FEF3C7',
    badgeText: '#78350F',
    badgeBorder: '#FDE68A',
    groupBg: '#F5F3FF',
    groupBorder: '#DDD6FE',
    barStops: ['#6D28D9', '#FDE68A', '#38BDF8'],
  },
  sumpahpemuda: {
    headerBg: '#7F1D1D',
    headerBgEnd: '#1E3A8A',
    accent: '#DC2626',
    accentSoft: '#FBBF24',
    headerWash: '#F8F7FC',
    borderTint: '#CBD5E1',
    badgeBg: '#FEF3C7',
    badgeText: '#78350F',
    badgeBorder: '#FCD34D',
    groupBg: '#F1F5F9',
    groupBorder: '#CBD5E1',
    barStops: ['#DC2626', '#FBBF24', '#1D4ED8'],
  },
  pahlawan: {
    headerBg: '#451A03',
    headerBgEnd: '#7F1D1D',
    accent: '#B45309',
    accentSoft: '#DC2626',
    headerWash: '#FFF8F1',
    borderTint: '#FED7AA',
    badgeBg: '#FEF3C7',
    badgeText: '#92400E',
    badgeBorder: '#FDBA74',
    groupBg: '#FFFBEB',
    groupBorder: '#FDE68A',
    barStops: ['#B45309', '#FBBF24', '#DC2626'],
  },

  // 12 Monthly Themes (clean, calm & professional)
  jan_newstart: {
    headerBg: '#0C234B',
    headerBgEnd: '#0E7490',
    accent: '#0284C7',
    accentSoft: '#38BDF8',
    headerWash: '#F0F9FF',
    borderTint: '#BAE6FD',
    badgeBg: '#E0F2FE',
    badgeText: '#075985',
    badgeBorder: '#7DD3FC',
    groupBg: '#F0F9FF',
    groupBorder: '#BAE6FD',
    barStops: ['#0040C0', '#38BDF8', '#DC2626'],
  },
  feb_connect: {
    headerBg: '#1E1B4B',
    headerBgEnd: '#3730A3',
    accent: '#4F46E5',
    accentSoft: '#FB7185',
    headerWash: '#F5F3FF',
    borderTint: '#C7D2FE',
    badgeBg: '#FFE4E6',
    badgeText: '#9F1239',
    badgeBorder: '#FDA4AF',
    groupBg: '#EEF2FF',
    groupBorder: '#C7D2FE',
    barStops: ['#4338CA', '#FB7185', '#FBBF24'],
  },
  mar_nusantara: {
    headerBg: '#0F3D3E',
    headerBgEnd: '#0E7490',
    accent: '#0D9488',
    accentSoft: '#38BDF8',
    headerWash: '#F0FDFA',
    borderTint: '#99F6E4',
    badgeBg: '#CCFBF1',
    badgeText: '#115E59',
    badgeBorder: '#5EEAD4',
    groupBg: '#F0FDFA',
    groupBorder: '#99F6E4',
    barStops: ['#0D9488', '#38BDF8', '#FBBF24'],
  },
  apr_pelosok: {
    headerBg: '#1A332A',
    headerBgEnd: '#047857',
    accent: '#059669',
    accentSoft: '#84CC16',
    headerWash: '#F4FBF6',
    borderTint: '#A7F3D0',
    badgeBg: '#ECFCCB',
    badgeText: '#3F6212',
    badgeBorder: '#BEF264',
    groupBg: '#ECFDF5',
    groupBorder: '#A7F3D0',
    barStops: ['#059669', '#84CC16', '#FBBF24'],
  },
  may_express: {
    headerBg: '#0A2540',
    headerBgEnd: '#0040C0',
    accent: '#0040C0',
    accentSoft: '#FBBF24',
    headerWash: '#F0F6FF',
    borderTint: '#BFDBFE',
    badgeBg: '#FEF3C7',
    badgeText: '#92400E',
    badgeBorder: '#FCD34D',
    groupBg: '#EFF6FF',
    groupBorder: '#BFDBFE',
    barStops: ['#0040C0', '#FBBF24', '#0EA5E9'],
  },
  jun_midyear: {
    headerBg: '#172554',
    headerBgEnd: '#1E3A8A',
    accent: '#2563EB',
    accentSoft: '#14B8A6',
    headerWash: '#F8FAFC',
    borderTint: '#CBD5E1',
    badgeBg: '#E0E7FF',
    badgeText: '#1E3A8A',
    badgeBorder: '#A5B4FC',
    groupBg: '#EFF6FF',
    groupBorder: '#BFDBFE',
    barStops: ['#1E3A8A', '#6366F1', '#14B8A6'],
  },
  jul_maritime: {
    headerBg: '#082F49',
    headerBgEnd: '#0E7490',
    accent: '#0284C7',
    accentSoft: '#22D3EE',
    headerWash: '#ECFEFF',
    borderTint: '#A5F3FC',
    badgeBg: '#CFFAFE',
    badgeText: '#155E75',
    badgeBorder: '#67E8F9',
    groupBg: '#ECFEFF',
    groupBorder: '#A5F3FC',
    barStops: ['#0284C7', '#22D3EE', '#FBBF24'],
  },
  aug_archipelago: {
    headerBg: '#7F1D1D',
    headerBgEnd: '#1E293B',
    accent: '#DC2626',
    accentSoft: '#F87171',
    headerWash: '#FFF5F5',
    borderTint: '#FECACA',
    badgeBg: '#FEE2E2',
    badgeText: '#991B1B',
    badgeBorder: '#FCA5A5',
    groupBg: '#FEF2F2',
    groupBorder: '#FECACA',
    barStops: ['#DC2626', '#E2E8F0', '#DC2626'],
  },
  sep_harvest: {
    headerBg: '#451A03',
    headerBgEnd: '#92400E',
    accent: '#B45309',
    accentSoft: '#FBBF24',
    headerWash: '#FFFBEB',
    borderTint: '#FDE68A',
    badgeBg: '#FEF3C7',
    badgeText: '#92400E',
    badgeBorder: '#FCD34D',
    groupBg: '#FFFBEB',
    groupBorder: '#FDE68A',
    barStops: ['#B45309', '#FBBF24', '#EA580C'],
  },
  oct_global: {
    headerBg: '#1E1B4B',
    headerBgEnd: '#1E3A8A',
    accent: '#4F46E5',
    accentSoft: '#38BDF8',
    headerWash: '#F5F7FF',
    borderTint: '#C7D2FE',
    badgeBg: '#E0E7FF',
    badgeText: '#312E81',
    badgeBorder: '#A5B4FC',
    groupBg: '#EEF2FF',
    groupBorder: '#C7D2FE',
    barStops: ['#4F46E5', '#38BDF8', '#FBBF24'],
  },
  nov_mountain: {
    headerBg: '#1E293B',
    headerBgEnd: '#334155',
    accent: '#0F766E',
    accentSoft: '#FBBF24',
    headerWash: '#F8FAFC',
    borderTint: '#CBD5E1',
    badgeBg: '#FEF3C7',
    badgeText: '#92400E',
    badgeBorder: '#FCD34D',
    groupBg: '#F1F5F9',
    groupBorder: '#CBD5E1',
    barStops: ['#475569', '#FBBF24', '#0D9488'],
  },
  dec_yearend: {
    headerBg: '#0C1D4A',
    headerBgEnd: '#312E81',
    accent: '#0040C0',
    accentSoft: '#FBBF24',
    headerWash: '#F5F7FF',
    borderTint: '#C7D2FE',
    badgeBg: '#FEF3C7',
    badgeText: '#92400E',
    badgeBorder: '#FCD34D',
    groupBg: '#EEF2FF',
    groupBorder: '#C7D2FE',
    barStops: ['#0040C0', '#FBBF24', '#BE123C'],
  },
};

export function resolveReportCanvasPalette(
  dateISO?: string,
  route: HolidayRouteKey = 'daily'
): ReportCanvasPalette {
  const dt = parseThemeDate(dateISO);
  const theme = getActiveHolidayTheme(dt);
  const colors: MotifColors = MOTIF_CANVAS_MAP[theme.motif] ?? MOTIF_CANVAS_MAP.may_express ?? {
    headerBg: '#0A2540',
    headerBgEnd: '#0040C0',
    accent: '#0040C0',
    accentSoft: '#FBBF24',
    headerWash: '#F0F7FF',
    borderTint: '#BFDBFE',
    badgeBg: '#DBEAFE',
    badgeText: '#1E40AF',
    badgeBorder: '#93C5FD',
    groupBg: '#EFF6FF',
    groupBorder: '#BFDBFE',
    barStops: ['#0040C0', '#FBBF24', '#DC2626'],
  };
  return {
    theme,
    isHoliday: theme.isHoliday !== false,
    ...colors,
    titleFontFamily: getCanvasHolidayFont(theme),
    mascotSrc: getMascotSrcForTheme(theme, route, 'banner'),
  };
}

function drawRoundedPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawSparkleStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  fill: string
) {
  const inner = size * 0.28;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(cx, cy - size);
  ctx.lineTo(cx + inner, cy - inner);
  ctx.lineTo(cx + size, cy);
  ctx.lineTo(cx + inner, cy + inner);
  ctx.lineTo(cx, cy + size);
  ctx.lineTo(cx - inner, cy + inner);
  ctx.lineTo(cx - size, cy);
  ctx.lineTo(cx - inner, cy - inner);
  ctx.closePath();
  ctx.fill();
}

export interface DrawThemedHeaderOptions {
  ctx: CanvasRenderingContext2D;
  pageW: number;
  padX: number;
  headerH: number;
  palette: ReportCanvasPalette;
  logoImg: HTMLImageElement | null;
  mascotImg: HTMLImageElement | null;
  isTransparentLogo: boolean;
  docBadge: string;
  titleText: string;
  updateText: string;
  metaText: string;
}

/**
 * Draws a refined, print-friendly themed A4 header (NOT cluttered):
 * - Top gradient accent ribbon matching holiday/month
 * - Gentle light tinted header wash + subtle tiny sparkle dots on holidays only
 * - Transparent PNG TIKI logo + company info on left
 * - Small crisp 3D Mas TIKI mascot beside the title block (optional, tastefully scaled)
 * - Clean theme chip pill + expressive holiday title font (holidays only)
 */
export function drawThemedReportHeader({
  ctx,
  pageW,
  padX,
  headerH,
  palette,
  logoImg,
  mascotImg,
  isTransparentLogo,
  docBadge,
  titleText,
  updateText,
  metaText,
}: DrawThemedHeaderOptions): void {
  const scale = headerH / 236;

  // Soft tinted header background (very light & clean for print)
  const washGrad = ctx.createLinearGradient(0, 0, pageW, headerH);
  washGrad.addColorStop(0, '#FFFFFF');
  washGrad.addColorStop(0.55, palette.headerWash);
  washGrad.addColorStop(1, '#FFFFFF');
  ctx.fillStyle = washGrad;
  ctx.fillRect(0, 0, pageW, headerH);

  // Subtle decorative motif ONLY inside header strip & kept super delicate (never noisy!)
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, pageW, headerH);
  ctx.clip();
  ctx.globalAlpha = palette.isHoliday ? 0.14 : 0.07;
  // Soft corner arc on right
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(pageW - 140, headerH * 0.15, 190 * scale, 0, Math.PI * 2);
  ctx.stroke();

  if (palette.isHoliday) {
    ctx.globalAlpha = 0.28;
    drawSparkleStar(ctx, pageW - 420, 48 * scale, 9 * scale, palette.accentSoft);
    drawSparkleStar(ctx, pageW - 110, headerH - 36 * scale, 7 * scale, palette.accent);
    drawSparkleStar(ctx, padX + 350, 56 * scale, 6 * scale, palette.accentSoft);
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = palette.accentSoft;
    ctx.beginPath();
    ctx.arc(padX + 430, headerH - 42 * scale, 4 * scale, 0, Math.PI * 2);
    ctx.arc(pageW - 490, headerH - 48 * scale, 3.5 * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Top themed gradient bar
  const barH = Math.max(10, Math.round(16 * scale));
  const barGrad = ctx.createLinearGradient(0, 0, pageW, 0);
  barGrad.addColorStop(0, palette.barStops[0]);
  barGrad.addColorStop(0.55, palette.barStops[1]);
  barGrad.addColorStop(1, palette.barStops[2]);
  ctx.fillStyle = barGrad;
  ctx.fillRect(0, 0, pageW, barH);

  // Left: Transparent PNG TiKi Logo (or fallback crop)
  const logoH = Math.round(60 * scale);
  const logoY = Math.round(44 * scale);
  if (logoImg) {
    if (isTransparentLogo) {
      const ratio = logoImg.naturalWidth / Math.max(1, logoImg.naturalHeight);
      const drawW = Math.round(logoH * ratio);
      ctx.drawImage(logoImg, padX, logoY, drawW, logoH);
    } else {
      const frameW = Math.round(230 * scale);
      const frameH = Math.round(52 * scale);
      ctx.save();
      drawRoundedPath(ctx, padX, logoY, frameW + 14, frameH + 12, 10);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = palette.borderTint;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.clip();
      const cropY = Math.round(logoImg.naturalHeight * 0.36);
      const cropH = Math.round(logoImg.naturalHeight * 0.28);
      ctx.drawImage(
        logoImg,
        0,
        cropY,
        logoImg.naturalWidth,
        cropH,
        padX + 7,
        logoY + 6,
        frameW,
        frameH
      );
      ctx.restore();
    }
  } else {
    ctx.fillStyle = palette.headerBg;
    ctx.font = `800 ${Math.round(38 * scale)}px ${REPORT_SANS}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('TiKi', padX, logoY + 4);
  }

  // Company name & branch
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = palette.headerBg;
  ctx.font = `800 ${Math.max(20, Math.round(27 * scale))}px ${REPORT_SANS}`;
  ctx.fillText('PT. TIKI IRHANA BERKAH', padX, Math.round(126 * scale));

  ctx.fillStyle = '#475569';
  ctx.font = `600 ${Math.max(16, Math.round(20 * scale))}px ${REPORT_SANS}`;
  ctx.fillText(DEFAULT_BRANCH, padX, Math.round(162 * scale));

  // Small crisp theme chip below branch name (subtle & refined)
  const chipLabel = palette.isHoliday
    ? `✦ ${palette.theme.sidebarChip}`
    : palette.theme.badgeText;
  ctx.font = `700 ${Math.max(12, Math.round(13.5 * scale))}px ${REPORT_SANS}`;
  const chipTextW = ctx.measureText(chipLabel).width;
  const chipW = chipTextW + 24;
  const chipH = Math.round(26 * scale);
  const chipY = Math.round(194 * scale);
  if (chipY + chipH < headerH - 4) {
    ctx.save();
    drawRoundedPath(ctx, padX, chipY, chipW, chipH, chipH / 2);
    ctx.fillStyle = palette.badgeBg;
    ctx.fill();
    ctx.strokeStyle = palette.badgeBorder;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = palette.badgeText;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(chipLabel, padX + 12, chipY + chipH / 2 + 0.5);
    ctx.restore();
  }

  // Small clean 3D Mas TIKI mascot tucked tastefully to the left of the right title block
  let mascotReserveW = 0;
  if (mascotImg) {
    const mH = Math.round(132 * scale);
    const ratio = mascotImg.naturalWidth / Math.max(1, mascotImg.naturalHeight);
    const mW = Math.min(Math.round(150 * scale), Math.round(mH * ratio));
    const rightTextMaxW = 920;
    const mX = pageW - padX - rightTextMaxW - mW - 22;
    const mY = headerH - mH - Math.round(12 * scale);
    if (mX > padX + 460) {
      ctx.save();
      ctx.globalAlpha = 0.94;
      ctx.drawImage(mascotImg, mX, mY, mW, mH);
      ctx.restore();
      mascotReserveW = mW + 18;
    }
  }
  void mascotReserveW;

  // Header Right: Doc badge, Title (holiday font if major holiday!), update & meta
  const rightEdge = pageW - padX;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillStyle = palette.accent;
  ctx.font = `800 ${Math.max(14, Math.round(17.5 * scale))}px ${REPORT_SANS}`;
  ctx.fillText(docBadge, rightEdge, Math.round(48 * scale));

  ctx.fillStyle = palette.headerBg;
  const titleFontSize = Math.max(28, Math.round((palette.isHoliday ? 41 : 40) * scale));
  ctx.font = `800 ${titleFontSize}px ${palette.titleFontFamily}`;
  ctx.fillText(titleText, rightEdge, Math.round(80 * scale));

  ctx.fillStyle = '#475569';
  ctx.font = `500 ${Math.max(15, Math.round(19 * scale))}px ${REPORT_SANS}`;
  ctx.fillText(updateText, rightEdge, Math.round(142 * scale));

  ctx.fillStyle = '#64748B';
  ctx.font = `500 ${Math.max(13, Math.round(16 * scale))}px ${REPORT_SANS}`;
  ctx.fillText(metaText, rightEdge, Math.round(176 * scale));

  // Clean bottom hairline divider for header
  ctx.strokeStyle = palette.borderTint;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(padX, headerH);
  ctx.lineTo(pageW - padX, headerH);
  ctx.stroke();
}

let activeReportDownloaderName = '';

export function setReportDownloaderName(name: string): void {
  activeReportDownloaderName = (name || '').trim();
}

export function drawThemedReportFooter({
  ctx,
  pageW,
  pageH,
  padX,
  palette,
  downloadedAtLabel,
  downloadedByName,
}: {
  ctx: CanvasRenderingContext2D;
  pageW: number;
  pageH: number;
  padX: number;
  palette: ReportCanvasPalette;
  downloadedAtLabel: string;
  downloadedByName?: string;
}): void {
  const footerLineY = pageH - 58;
  ctx.strokeStyle = palette.borderTint;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, footerLineY);
  ctx.lineTo(pageW - padX, footerLineY);
  ctx.stroke();

  const themeNote = palette.isHoliday
    ? `${palette.theme.sidebarChip} · `
    : `${palette.theme.badgeText} · `;

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#64748B';
  ctx.font = `600 15px ${REPORT_SANS}`;
  ctx.fillText(
    `${themeNote}PT. TIKI IRHANA BERKAH · ${DEFAULT_BRANCH} · #PaketmuDuniaku`,
    padX,
    footerLineY + 25
  );

  const actor = (downloadedByName || activeReportDownloaderName || '').trim();
  const footerRight = actor
    ? `Diunduh pada: ${downloadedAtLabel} · oleh ${actor}`
    : `Diunduh pada: ${downloadedAtLabel}`;

  ctx.textAlign = 'right';
  ctx.fillStyle = '#64748B';
  ctx.font = `500 15px ${REPORT_SANS}`;
  ctx.fillText(footerRight, pageW - padX, footerLineY + 25);

  // Subtle thin bottom themed accent bar
  const barGrad = ctx.createLinearGradient(0, 0, pageW, 0);
  barGrad.addColorStop(0, palette.barStops[0]);
  barGrad.addColorStop(0.55, palette.barStops[1]);
  barGrad.addColorStop(1, palette.barStops[2]);
  ctx.fillStyle = barGrad;
  ctx.fillRect(0, pageH - 8, pageW, 8);
}

/**
 * Loads transparent TIKI logo (falling back to original crop PNG) and small 3D Mas TIKI mascot.
 */
export async function loadReportAssets(palette: ReportCanvasPalette): Promise<{
  logoImg: HTMLImageElement | null;
  mascotImg: HTMLImageElement | null;
  isTransparentLogo: boolean;
}> {
  const load = (src: string) =>
    new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });

  const [transparentLogo, mascotImg] = await Promise.all([
    load(REPORT_LOGO_TRANSPARENT),
    load(palette.mascotSrc),
  ]);
  if (transparentLogo) {
    return { logoImg: transparentLogo, mascotImg, isTransparentLogo: true };
  }
  const fallbackLogo = await load(REPORT_LOGO_FALLBACK);
  return { logoImg: fallbackLogo, mascotImg, isTransparentLogo: false };
}

/**
 * Creates a crisp high-DPI canvas backing store so exported JPGs stay razor-sharp
 * even when zoomed in on phones or desktops, while safely staying within browser
 * max-canvas-pixel limits for very tall reports.
 */
export function createHdCanvas(
  logicalWidth: number,
  logicalHeight: number,
  targetScale = 2
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; scale: number } {
  const MAX_PIXELS = 42_000_000;
  const maxSafeScale = Math.sqrt(MAX_PIXELS / Math.max(1, logicalWidth * logicalHeight));
  const scale = Math.max(1, Math.min(targetScale, maxSafeScale));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(logicalWidth * scale);
  canvas.height = Math.round(logicalHeight * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }
  ctx.scale(scale, scale);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  return { canvas, ctx, scale };
}

