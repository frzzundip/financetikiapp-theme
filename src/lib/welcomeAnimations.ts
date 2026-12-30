import type { HolidayTheme } from './holidayTheme';
import { getHolidayTitleFontClass, getMascotSrcForTheme } from './mascotAssets';

export type WelcomeAnimationKind =
  | 'aurora_sweep'
  | 'starlight_orbit'
  | 'route_flight'
  | 'kinetic_split'
  | 'glass_prism'
  | 'golden_ribbon'
  | 'hub_radar'
  | 'silk_wave'
  | 'spotlight_beam'
  | 'speed_lines'
  | 'ripple_halo'
  | 'origami_unfold'
  | 'constellation'
  | 'sunrise_glow'
  | 'editorial_frame';

export type WelcomeStageStyle =
  | 'spotlights'
  | 'sunburst'
  | 'express_arcs'
  | 'prism_rings'
  | 'gold_curtain'
  | 'radar_hub'
  | 'star_gala'
  | 'speed_ribbons'
  | 'horizon_flare';

export type WelcomeMascotPlacement = 'right' | 'left' | 'hero_pair';

export interface WelcomeStockConfig {
  index: number; // 0..14
  kind: WelcomeAnimationKind;
  angleDeg: number;
  stageStyle: WelcomeStageStyle;
  logoAnimClass: string;
  corpAnimClass: string;
  titleAnimClass: string;
  quoteAnimClass: string;
  mascotPlacement: WelcomeMascotPlacement;
  mascotFallbackId: number;
  secondaryMascotId?: number;
}

/**
 * 15 distinct luxury broadcast / awards-gala animation stocks.
 * Each cycles cleanly via localStorage per holiday/month and year.
 */
export const WELCOME_STOCK_LIST: WelcomeStockConfig[] = [
  {
    index: 0,
    kind: 'spotlight_beam',
    angleDeg: 142,
    stageStyle: 'spotlights',
    logoAnimClass: 'tiki-gala-logo-bloom',
    corpAnimClass: 'tiki-gala-corp-unveil',
    titleAnimClass: 'tiki-gala-title-sheen',
    quoteAnimClass: 'tiki-gala-quote-rise',
    mascotPlacement: 'right',
    mascotFallbackId: 23,
  },
  {
    index: 1,
    kind: 'route_flight',
    angleDeg: 126,
    stageStyle: 'express_arcs',
    logoAnimClass: 'tiki-gala-logo-glide',
    corpAnimClass: 'tiki-gala-corp-rise',
    titleAnimClass: 'tiki-gala-title-split',
    quoteAnimClass: 'tiki-gala-quote-focus',
    mascotPlacement: 'left',
    mascotFallbackId: 21,
  },
  {
    index: 2,
    kind: 'sunrise_glow',
    angleDeg: 168,
    stageStyle: 'sunburst',
    logoAnimClass: 'tiki-gala-logo-zoom',
    corpAnimClass: 'tiki-gala-corp-track',
    titleAnimClass: 'tiki-gala-title-sheen',
    quoteAnimClass: 'tiki-gala-quote-rise',
    mascotPlacement: 'hero_pair',
    mascotFallbackId: 34,
    secondaryMascotId: 18,
  },
  {
    index: 3,
    kind: 'golden_ribbon',
    angleDeg: 154,
    stageStyle: 'gold_curtain',
    logoAnimClass: 'tiki-gala-logo-wipe',
    corpAnimClass: 'tiki-gala-corp-unveil',
    titleAnimClass: 'tiki-gala-title-rise',
    quoteAnimClass: 'tiki-gala-quote-glide',
    mascotPlacement: 'right',
    mascotFallbackId: 18,
  },
  {
    index: 4,
    kind: 'starlight_orbit',
    angleDeg: 136,
    stageStyle: 'star_gala',
    logoAnimClass: 'tiki-gala-logo-bloom',
    corpAnimClass: 'tiki-gala-corp-track',
    titleAnimClass: 'tiki-gala-title-focus',
    quoteAnimClass: 'tiki-gala-quote-rise',
    mascotPlacement: 'left',
    mascotFallbackId: 19,
  },
  {
    index: 5,
    kind: 'hub_radar',
    angleDeg: 172,
    stageStyle: 'radar_hub',
    logoAnimClass: 'tiki-gala-logo-zoom',
    corpAnimClass: 'tiki-gala-corp-rise',
    titleAnimClass: 'tiki-gala-title-split',
    quoteAnimClass: 'tiki-gala-quote-focus',
    mascotPlacement: 'right',
    mascotFallbackId: 20,
  },
  {
    index: 6,
    kind: 'speed_lines',
    angleDeg: 118,
    stageStyle: 'speed_ribbons',
    logoAnimClass: 'tiki-gala-logo-glide',
    corpAnimClass: 'tiki-gala-corp-track',
    titleAnimClass: 'tiki-gala-title-sheen',
    quoteAnimClass: 'tiki-gala-quote-glide',
    mascotPlacement: 'left',
    mascotFallbackId: 24,
  },
  {
    index: 7,
    kind: 'glass_prism',
    angleDeg: 148,
    stageStyle: 'prism_rings',
    logoAnimClass: 'tiki-gala-logo-wipe',
    corpAnimClass: 'tiki-gala-corp-unveil',
    titleAnimClass: 'tiki-gala-title-focus',
    quoteAnimClass: 'tiki-gala-quote-rise',
    mascotPlacement: 'hero_pair',
    mascotFallbackId: 22,
    secondaryMascotId: 16,
  },
  {
    index: 8,
    kind: 'aurora_sweep',
    angleDeg: 160,
    stageStyle: 'horizon_flare',
    logoAnimClass: 'tiki-gala-logo-rise',
    corpAnimClass: 'tiki-gala-corp-rise',
    titleAnimClass: 'tiki-gala-title-sheen',
    quoteAnimClass: 'tiki-gala-quote-focus',
    mascotPlacement: 'right',
    mascotFallbackId: 17,
  },
  {
    index: 9,
    kind: 'kinetic_split',
    angleDeg: 132,
    stageStyle: 'spotlights',
    logoAnimClass: 'tiki-gala-logo-zoom',
    corpAnimClass: 'tiki-gala-corp-track',
    titleAnimClass: 'tiki-gala-title-split',
    quoteAnimClass: 'tiki-gala-quote-glide',
    mascotPlacement: 'left',
    mascotFallbackId: 29,
  },
  {
    index: 10,
    kind: 'ripple_halo',
    angleDeg: 176,
    stageStyle: 'radar_hub',
    logoAnimClass: 'tiki-gala-logo-bloom',
    corpAnimClass: 'tiki-gala-corp-unveil',
    titleAnimClass: 'tiki-gala-title-rise',
    quoteAnimClass: 'tiki-gala-quote-focus',
    mascotPlacement: 'right',
    mascotFallbackId: 14,
  },
  {
    index: 11,
    kind: 'origami_unfold',
    angleDeg: 124,
    stageStyle: 'prism_rings',
    logoAnimClass: 'tiki-gala-logo-wipe',
    corpAnimClass: 'tiki-gala-corp-rise',
    titleAnimClass: 'tiki-gala-title-sheen',
    quoteAnimClass: 'tiki-gala-quote-rise',
    mascotPlacement: 'left',
    mascotFallbackId: 38,
  },
  {
    index: 12,
    kind: 'constellation',
    angleDeg: 144,
    stageStyle: 'star_gala',
    logoAnimClass: 'tiki-gala-logo-rise',
    corpAnimClass: 'tiki-gala-corp-track',
    titleAnimClass: 'tiki-gala-title-focus',
    quoteAnimClass: 'tiki-gala-quote-glide',
    mascotPlacement: 'hero_pair',
    mascotFallbackId: 40,
    secondaryMascotId: 25,
  },
  {
    index: 13,
    kind: 'silk_wave',
    angleDeg: 158,
    stageStyle: 'express_arcs',
    logoAnimClass: 'tiki-gala-logo-glide',
    corpAnimClass: 'tiki-gala-corp-unveil',
    titleAnimClass: 'tiki-gala-title-rise',
    quoteAnimClass: 'tiki-gala-quote-rise',
    mascotPlacement: 'right',
    mascotFallbackId: 41,
  },
  {
    index: 14,
    kind: 'editorial_frame',
    angleDeg: 138,
    stageStyle: 'sunburst',
    logoAnimClass: 'tiki-gala-logo-bloom',
    corpAnimClass: 'tiki-gala-corp-track',
    titleAnimClass: 'tiki-gala-title-split',
    quoteAnimClass: 'tiki-gala-quote-focus',
    mascotPlacement: 'left',
    mascotFallbackId: 4,
  },
];

const POSITIVE_BASE_QUOTES: string[] = [
  'Dedikasi dan ketelitian hari ini adalah fondasi prestasi besar esok hari.',
  'Setiap paket yang terkirim membawa kepercayaan. Mari layani dengan hati dan data yang presisi.',
  'Langkah konsisten dan kerja solid selalu membawa Agen Utama Kota Palu menuju hasil terbaik.',
  'Kerja cerdas, integritas tinggi, dan pembukuan akurat untuk kemajuan bersama.',
  'Menyatukan harapan dari Kota Palu hingga seluruh Nusantara dengan penuh kebanggaan.',
  'Mulailah hari dengan semangat terbaik, jalani dengan jujur, akhiri dengan pencapaian.',
  'Rapi dalam laporan, cepat dalam pelayanan, kuat dalam kebersamaan.',
  'Energi terbaik melahirkan pelayanan terbaik bagi setiap pelanggan TIKI hari ini.',
  'Setiap resi menyimpan amanah, setiap angka mencerminkan komitmen kita bersama.',
  'Disiplin adalah jembatan antara target hari ini dan keberhasilan masa depan.',
  'Kejujuran dan ketelitian menjaga kepercayaan pelanggan dari generasi ke generasi.',
  'Satu transaksi tuntas dengan rapi adalah satu kemenangan bagi tim TIKI PLW.',
  'Terus melaju menjangkau pelosok negeri dengan pelayanan yang tulus dan tepercaya.',
  'Kualitas terbaik hadir dari tim yang kompak, fokus, dan saling menguatkan.',
  'Semoga hari ini dipenuhi kelancaran, keberkahan, dan pencapaian membanggakan.',
];

export interface WelcomePalette {
  bgCss: string;
  deepBase: string;
  metalPrimary: string;
  metalBright: string;
  secondaryAccent: string;
  beamColor: string;
  flareColor: string;
  emberColor: string;
}

const MOTIF_GALA_PALETTES: Record<
  string,
  { a: string; b: string; c: string; metal: string; bright: string; sec: string }
> = {
  newyear: { a: '#040814', b: '#0B1739', c: '#160E2E', metal: '#D4A843', bright: '#FFF2B2', sec: '#60A5FA' },
  lebaran: { a: '#031914', b: '#063C2E', c: '#08261E', metal: '#D9AE4E', bright: '#FEF0B8', sec: '#34D399' },
  ramadhan: { a: '#041A1C', b: '#0B373A', c: '#0A1C33', metal: '#E0A83E', bright: '#FDE9A8', sec: '#2DD4BF' },
  iduladha: { a: '#062120', b: '#0B4944', c: '#0E1A26', metal: '#D8AD4A', bright: '#FEF3C7', sec: '#5EEAD4' },
  islami: { a: '#041F1B', b: '#074C38', c: '#0A2926', metal: '#D9AE4E', bright: '#FFF0BA', sec: '#6EE7B7' },
  maulid: { a: '#042219', b: '#064E3B', c: '#0E243B', metal: '#E2B857', bright: '#FEF5CA', sec: '#34D399' },
  isramikraj: { a: '#060A18', b: '#13163B', c: '#08292E', metal: '#DFB14B', bright: '#FFF2BA', sec: '#7DD3FC' },
  imlek: { a: '#2A0505', b: '#6E0D10', c: '#3D0707', metal: '#F0BC42', bright: '#FFF0AE', sec: '#FCA5A5' },
  nyepi: { a: '#09091A', b: '#191742', c: '#0E102B', metal: '#E5BC5B', bright: '#FEF4C8', sec: '#A5B4FC' },
  waisak: { a: '#240E03', b: '#522408', c: '#2E1405', metal: '#EAB949', bright: '#FFF2BF', sec: '#FDBA74' },
  hutri: { a: '#2B0408', b: '#6D0D14', c: '#0F172A', metal: '#F1C150', bright: '#FFFFFF', sec: '#EF4444' },
  hut_tiki: { a: '#040C24', b: '#002B7F', c: '#3A0A14', metal: '#F5C443', bright: '#FFF5C2', sec: '#EF4444' },
  hariibu: { a: '#290414', b: '#5E1132', c: '#31091C', metal: '#E9B989', bright: '#FCE7F3', sec: '#F9A8D4' },
  natal: { a: '#041A10', b: '#0D3B24', c: '#3A0A0E', metal: '#E8BD4F', bright: '#FFF3BF', sec: '#86EFAC' },
  paskah: { a: '#170833', b: '#321466', c: '#0E1E4A', metal: '#E8BF5A', bright: '#FEF5CC', sec: '#C4B5FD' },
  sumpahpemuda: { a: '#280707', b: '#182238', c: '#0D1B42', metal: '#E9B949', bright: '#FFF1B8', sec: '#F87171' },
  pahlawan: { a: '#1E0C03', b: '#4A1F08', c: '#3D0C0C', metal: '#E5B245', bright: '#FDEFB2', sec: '#FB923C' },
  valentine: { a: '#290310', b: '#630E2F', c: '#36071A', metal: '#EAB89B', bright: '#FFE4EC', sec: '#FB7185' },
  kartini: { a: '#210F06', b: '#4E1F0C', c: '#2A0F44', metal: '#E8B852', bright: '#FFF0C2', sec: '#E879F9' },
  batik: { a: '#1B0E07', b: '#3F210D', c: '#111827', metal: '#EAB344', bright: '#FDEEB4', sec: '#D97706' },
  guru: { a: '#06132B', b: '#0F2A5E', c: '#073B3A', metal: '#E8BC4B', bright: '#FFF2B8', sec: '#60A5FA' },
  tni: { a: '#0B1710', b: '#1B3325', c: '#1E293B', metal: '#E2B448', bright: '#FEF0B6', sec: '#4ADE80' },
  dokter: { a: '#041A24', b: '#0B4659', c: '#083333', metal: '#E4C16B', bright: '#ECFEFF', sec: '#22D3EE' },
  tani: { a: '#0E1A04', b: '#253D0E', c: '#063B29', metal: '#E5BA4E', bright: '#F7FEE7', sec: '#A3E635' },
};

const MONTHLY_GALA_PALETTES: Record<
  string,
  { a: string; b: string; c: string; metal: string; bright: string; sec: string }
> = {
  jan_newstart: { a: '#040E22', b: '#08254E', c: '#083B4C', metal: '#E4B84F', bright: '#FFF3C4', sec: '#38BDF8' },
  feb_connect: { a: '#0B0924', b: '#1F184E', c: '#1E1B4B', metal: '#E6B882', bright: '#FFF0DB', sec: '#818CF8' },
  mar_nusantara: { a: '#041922', b: '#0A4042', c: '#082C3E', metal: '#E3B94E', bright: '#FEF4C8', sec: '#2DD4BF' },
  apr_pelosok: { a: '#061912', b: '#064732', c: '#0C3522', metal: '#E0B854', bright: '#F0FDF4', sec: '#4ADE80' },
  may_express: { a: '#030D24', b: '#002266', c: '#0A1940', metal: '#F2C144', bright: '#FFF4BF', sec: '#38BDF8' },
  jun_midyear: { a: '#070D1E', b: '#112554', c: '#1E1B4B', metal: '#E3B852', bright: '#FEF3C7', sec: '#60A5FA' },
  jul_maritime: { a: '#041322', b: '#053B62', c: '#083948', metal: '#E4BC56', bright: '#ECFEFF', sec: '#22D3EE' },
  aug_archipelago: { a: '#240507', b: '#5C0D12', c: '#0C142B', metal: '#F0C04A', bright: '#FFF7D6', sec: '#F87171' },
  sep_harvest: { a: '#1E0D04', b: '#4D2209', c: '#291205', metal: '#F0BC46', bright: '#FFF2B8', sec: '#FBBF24' },
  oct_global: { a: '#0B0B26', b: '#142862', c: '#201850', metal: '#E4BC55', bright: '#EFF6FF', sec: '#38BDF8' },
  nov_mountain: { a: '#070F1C', b: '#142436', c: '#073B3A', metal: '#E4B852', bright: '#FEF3C7', sec: '#5EEAD4' },
  dec_yearend: { a: '#040A1E', b: '#0F1C44', c: '#1E1848', metal: '#F2C24B', bright: '#FFF4C2', sec: '#60A5FA' },
};

export function resolveWelcomePalette(
  theme: HolidayTheme,
  stock: WelcomeStockConfig,
  year: number
): WelcomePalette {
  const base =
    MOTIF_GALA_PALETTES[theme.motif] ||
    MONTHLY_GALA_PALETTES[theme.motif] ||
    MONTHLY_GALA_PALETTES.may_express;

  const yearRot = (year % 4) * 18;
  const angle = (stock.angleDeg + yearRot) % 360;
  const bgCss = `radial-gradient(ellipse 85% 65% at 50% 42%, ${base.b} 0%, ${base.a} 58%, #02050D 100%), linear-gradient(${angle}deg, ${base.a} 0%, ${base.c} 100%)`;

  return {
    bgCss,
    deepBase: base.a,
    metalPrimary: base.metal,
    metalBright: base.bright,
    secondaryAccent: base.sec,
    beamColor: `${base.metal}38`,
    flareColor: `${base.bright}66`,
    emberColor: base.metal,
  };
}

export interface WelcomeSessionSelection {
  stock: WelcomeStockConfig;
  palette: WelcomePalette;
  quote: string;
  headlineFontClass: string;
  periodLabel: string;
  yearEdition: number;
  mascotSrc: string;
  secondaryMascotSrc: string | null;
}

/**
 * Picks the next unused animation stock (1..15) for the current period (holiday/month) + year.
 * Automatically loops after all 15 stocks have played.
 */
export function selectNextWelcomeAnimation(
  theme: HolidayTheme,
  now: Date = new Date()
): WelcomeSessionSelection {
  const year = now.getFullYear();
  const periodKey = `${theme.id || theme.motif}_${year}`;
  const storageKey = `tiki_welcome_stock_${periodKey}`;

  let idx = 0;
  try {
    const raw = window.localStorage.getItem(storageKey);
    const parsed = raw !== null ? Number.parseInt(raw, 10) : -1;
    idx = Number.isFinite(parsed) && parsed >= 0 ? (parsed + 1) % 15 : 0;
    window.localStorage.setItem(storageKey, String(idx));
  } catch {
    idx = (now.getSeconds() + now.getDate() + year) % 15;
  }

  const seedHash =
    (periodKey.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) + year * 7) % 15;
  const resolvedStockIdx = (idx + seedHash) % 15;
  const stock = WELCOME_STOCK_LIST[resolvedStockIdx];
  const palette = resolveWelcomePalette(theme, stock, year);

  // Use official holiday costume mascot on major holidays; rotate expressive 3D delivery poses on normal days
  const isHoliday = theme.isHoliday !== false;
  const primaryMascotSrc = isHoliday
    ? getMascotSrcForTheme(theme, 'dashboard', 'login')
    : `/assets/mascot/mas_tiki_${stock.mascotFallbackId}.png`;

  const secondaryMascotSrc =
    stock.mascotPlacement === 'hero_pair' && stock.secondaryMascotId
      ? `/assets/mascot/mas_tiki_${stock.secondaryMascotId}.png`
      : null;

  const baseQuote = POSITIVE_BASE_QUOTES[(idx + seedHash * 2) % POSITIVE_BASE_QUOTES.length];
  const themeTag = isHoliday
    ? `Di momen ${theme.sidebarChip}, `
    : `Di bulan ${theme.sidebarChip}, `;
  const quote =
    idx % 3 === 0
      ? `${themeTag}${baseQuote.charAt(0).toLowerCase()}${baseQuote.slice(1)}`
      : baseQuote;

  return {
    stock,
    palette,
    quote,
    headlineFontClass: getHolidayTitleFontClass(theme),
    periodLabel: theme.sidebarChip || theme.badgeText,
    yearEdition: year,
    mascotSrc: primaryMascotSrc,
    secondaryMascotSrc,
  };
}
