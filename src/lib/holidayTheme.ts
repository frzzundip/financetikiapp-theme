export type HolidayMotif =
  | 'newyear'
  | 'natal'
  | 'lebaran'
  | 'ramadhan'
  | 'hutri'
  | 'imlek'
  | 'nyepi'
  | 'waisak'
  | 'iduladha'
  | 'pahlawan'
  | 'sumpahpemuda'
  | 'hariibu'
  | 'paskah'
  | 'islami'
  | 'jan_newstart'
  | 'feb_connect'
  | 'mar_nusantara'
  | 'apr_pelosok'
  | 'may_express'
  | 'jun_midyear'
  | 'jul_maritime'
  | 'aug_archipelago'
  | 'sep_harvest'
  | 'oct_global'
  | 'nov_mountain'
  | 'dec_yearend';

export type HolidayRouteKey =
  | 'dashboard'
  | 'daily'
  | 'utang'
  | 'corporate'
  | 'sub_agen'
  | 'khusus'
  | 'monthly'
  | 'annual';

export interface CourierRiddle {
  question: string;
  answer: string;
  hint?: string;
}

export function getRouteMotionClass(route: HolidayRouteKey): string {
  return `tiki-enter-${route}`;
}

export interface HolidayRouteVariant {
  tag: string;
  title: string;
  subtitle: string;
  bgClass: string;
  borderClass: string;
}

export interface HolidayPalette {
  primary: string;
  secondary: string;
  tertiary: string;
  light: string;
  accent: string;
}

export interface HolidayTheme {
  id: string;
  motif: HolidayMotif;
  yearLabel: string;
  title: string;
  subtitle: string;
  badgeText: string;
  sidebarChip: string;
  bannerBgClass: string;
  bannerBorderClass: string;
  titleClass: string;
  subtitleClass: string;
  badgeClass: string;
  accentGradientStyle: string;
  // Sidebar theming
  sidebarBgClass: string;
  sidebarActiveClass: string;
  sidebarActiveIconClass: string;
  sidebarFooterClass: string;
  sidebarSubtextClass: string;
  // Login theming
  loginHeroOverlayClass: string;
  loginCardBorderClass: string;
  loginTabActiveClass: string;
  palette: HolidayPalette;
  isHoliday?: boolean;
  riddle?: CourierRiddle;
  routeCopy: Record<HolidayRouteKey, { tag: string; title: string; subtitle: string; bgClass: string; borderClass: string }>;
}

function toDayIndex(year: number, month: number, day: number): number {
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

function diffDays(targetYMD: [number, number, number], nowYMD: [number, number, number]): number {
  return (
    toDayIndex(nowYMD[0], nowYMD[1], nowYMD[2]) -
    toDayIndex(targetYMD[0], targetYMD[1], targetYMD[2])
  );
}

function isWithin(
  target: [number, number, number] | undefined,
  now: [number, number, number],
  daysBefore: number,
  daysAfter: number
): boolean {
  if (!target) return false;
  const d = diffDays(target, now);
  return d >= -daysBefore && d <= daysAfter;
}

const IMLEK_DATES: Record<number, [number, number, number]> = {
  2025: [2025, 1, 29],
  2026: [2026, 2, 17],
  2027: [2027, 2, 6],
  2028: [2028, 1, 26],
  2029: [2029, 2, 13],
  2030: [2030, 2, 3],
};

const NYEPI_DATES: Record<number, [number, number, number]> = {
  2025: [2025, 3, 29],
  2026: [2026, 3, 19],
  2027: [2027, 3, 9],
  2028: [2028, 3, 26],
  2029: [2029, 3, 15],
  2030: [2030, 3, 5],
};

const WAISAK_DATES: Record<number, [number, number, number]> = {
  2025: [2025, 5, 12],
  2026: [2026, 5, 31],
  2027: [2027, 5, 20],
  2028: [2028, 5, 9],
  2029: [2029, 5, 27],
  2030: [2030, 5, 17],
};

const PASKAH_DATES: Record<number, [number, number, number]> = {
  2025: [2025, 4, 20],
  2026: [2026, 4, 5],
  2027: [2027, 3, 28],
  2028: [2028, 4, 16],
  2029: [2029, 4, 1],
  2030: [2030, 4, 21],
};

const IDUL_FITRI_DATES: Record<number, [number, number, number]> = {
  2025: [2025, 3, 31],
  2026: [2026, 3, 21],
  2027: [2027, 3, 10],
  2028: [2028, 2, 27],
  2029: [2029, 2, 15],
  2030: [2030, 2, 5],
};

const IDUL_ADHA_DATES: Record<number, [number, number, number]> = {
  2025: [2025, 6, 6],
  2026: [2026, 5, 27],
  2027: [2027, 5, 17],
  2028: [2028, 5, 5],
  2029: [2029, 4, 24],
  2030: [2030, 4, 14],
};

function getHijriParts(date: Date): { month: number; day: number } | null {
  try {
    const fmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {
      month: 'numeric',
      day: 'numeric',
    });
    const parts = fmt.formatToParts(date);
    const month = Number(parts.find((p) => p.type === 'month')?.value || 0);
    const day = Number(parts.find((p) => p.type === 'day')?.value || 0);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 30) {
      return { month, day };
    }
  } catch {
    // ignore unsupported locale
  }
  return null;
}

function buildGenericRouteCopy(
  eventName: string,
  shortBadge: string,
  gradients: [string, string, string, string, string, string, string],
  borderClass: string,
  subLine: string
): HolidayTheme['routeCopy'] {
  return {
    dashboard: {
      tag: `${shortBadge} · Ikhtisar`,
      title: eventName,
      subtitle: subLine,
      bgClass: gradients[0],
      borderClass,
    },
    daily: {
      tag: `${shortBadge} · Harian`,
      title: `Catatan Harian — ${eventName}`,
      subtitle: 'Tetap rapi, akurat, dan penuh semangat melayani di setiap transaksi hari ini.',
      bgClass: gradients[1],
      borderClass,
    },
    utang: {
      tag: `${shortBadge} · Utang`,
      title: `Kendali Utang & Cicilan — ${eventName}`,
      subtitle: 'Pantau pinjaman dan pelunasan secara transparan agar arus kas tetap sehat.',
      bgClass: gradients[4],
      borderClass,
    },
    corporate: {
      tag: `${shortBadge} · Corporate`,
      title: `Kemitraan Corporate — ${eventName}`,
      subtitle: 'Menjaga kepercayaan & layanan terbaik untuk seluruh mitra perusahaan.',
      bgClass: gradients[2],
      borderClass,
    },
    sub_agen: {
      tag: `${shortBadge} · Jaringan`,
      title: `Jaringan Sub Agen — ${eventName}`,
      subtitle: 'Semangat kebersamaan menjangkau seluruh cabang dan kota hingga pelosok negeri.',
      bgClass: gradients[3],
      borderClass,
    },
    khusus: {
      tag: `${shortBadge} · Khusus`,
      title: `Pos Keuangan Khusus — ${eventName}`,
      subtitle: 'Transparansi dan amanah menjadi fondasi pengelolaan cabang utama.',
      bgClass: gradients[4],
      borderClass,
    },
    monthly: {
      tag: `${shortBadge} · Bulanan`,
      title: `Refleksi Bulanan — ${eventName}`,
      subtitle: 'Merangkai pencapaian setiap hari menuju performa bulanan yang gemilang.',
      bgClass: gradients[5],
      borderClass,
    },
    annual: {
      tag: `${shortBadge} · Tahunan`,
      title: `Pencapaian Tahunan — ${eventName}`,
      subtitle: 'Bersama melangkah lebih jauh untuk kesuksesan PT. TIKI IRHANA BERKAH.',
      bgClass: gradients[6],
      borderClass,
    },
  };
}

const MONTH_THEMES_CONFIG: Array<{
  motif: HolidayMotif;
  monthName: string;
  title: string;
  subtitle: string;
  badgeText: string;
  sidebarChip: string;
  sidebarBgClass: string;
  sidebarActiveClass: string;
  sidebarActiveIconClass: string;
  sidebarFooterClass: string;
  sidebarSubtextClass: string;
  accentGradientStyle: string;
  titleClass: string;
  subtitleClass: string;
  badgeClass: string;
  loginHeroOverlayClass: string;
  loginCardBorderClass: string;
  loginTabActiveClass: string;
  borderClass: string;
  palette: HolidayPalette;
  gradients: [string, string, string, string, string, string, string, string];
  riddle?: CourierRiddle;
}> = [
  // 0: Januari
  {
    motif: 'jan_newstart',
    monthName: 'Januari',
    title: 'Langkah Awal Nusantara',
    subtitle: 'Mengawali tahun dengan rute pengiriman segar dari kota besar hingga pelosok daerah.',
    badgeText: 'Edisi Januari',
    sidebarChip: 'Januari · Awal Baru',
    sidebarBgClass: 'bg-gradient-to-b from-[#0C234B] via-[#103066] to-[#0A1935]',
    sidebarActiveClass: 'bg-gradient-to-r from-sky-300 to-cyan-200 text-[#0B1E3D] font-bold shadow-sm',
    sidebarActiveIconClass: 'text-[#0B1E3D]',
    sidebarFooterClass: 'bg-[#08152C]/80 border-sky-300/20',
    sidebarSubtextClass: 'text-sky-100/80',
    accentGradientStyle: 'linear-gradient(90deg, #0040C0 0%, #38BDF8 55%, #DC2626 100%)',
    titleClass: 'text-sky-200',
    subtitleClass: 'text-slate-100/90',
    badgeClass: 'bg-sky-300/20 text-sky-100 border border-sky-200/35',
    loginHeroOverlayClass: 'bg-gradient-to-t from-[#08152C]/95 via-[#0C234B]/76 to-[#103066]/45',
    loginCardBorderClass: 'ring-1 ring-sky-200/70',
    loginTabActiveClass: 'bg-[#0369A1] text-white',
    borderClass: 'border-sky-300/35',
    palette: { primary: '#38BDF8', secondary: '#FBBF24', tertiary: '#93C5FD', light: '#F0F9FF', accent: '#0EA5E9' },
    gradients: [
      'bg-gradient-to-r from-[#0C234B] via-[#164E63] to-[#0E7490]',
      'bg-gradient-to-r from-[#0F2A56] via-[#0040C0] to-[#0369A1]',
      'bg-gradient-to-r from-[#0F172A] via-[#1E3A5F] to-[#0F4C81]',
      'bg-gradient-to-r from-[#1E293B] via-[#1D4ED8] to-[#0F2A56]',
      'bg-gradient-to-r from-[#082F49] via-[#0C4A6E] to-[#1E3A8A]',
      'bg-gradient-to-r from-[#0F172A] via-[#164E63] to-[#1E293B]',
      'bg-gradient-to-r from-[#1E3A8A] via-[#0284C7] to-[#0F2A56]',
      'bg-gradient-to-r from-[#0A1935] via-[#1E3A8A] to-[#0E7490]',
    ],
    riddle: {
      question: 'Benda apa yang setiap hari pergi keliling Indonesia dari Sabang sampai Merauke, tapi tidak pernah lelah?',
      answer: 'Paket berlabel resi! Selama rutenya terhubung di jaringan TIKI, ia siap meluncur ke mana saja.',
      hint: 'Selalu menempel di atas dus cokelat.',
    },
  },
  // 1: Februari
  {
    motif: 'feb_connect',
    monthName: 'Februari',
    title: 'Jembatan Kiriman & Kepercayaan',
    subtitle: 'Menyambungkan cerita hangat antar keluarga, sahabat, dan mitra di seluruh penjuru negeri.',
    badgeText: 'Edisi Februari',
    sidebarChip: 'Februari · Terhubung',
    sidebarBgClass: 'bg-gradient-to-b from-[#1E1B4B] via-[#312E81] to-[#1B173D]',
    sidebarActiveClass: 'bg-gradient-to-r from-rose-200 to-amber-200 text-[#1E1B4B] font-bold shadow-sm',
    sidebarActiveIconClass: 'text-[#1E1B4B]',
    sidebarFooterClass: 'bg-[#141230]/80 border-rose-200/20',
    sidebarSubtextClass: 'text-indigo-100/80',
    accentGradientStyle: 'linear-gradient(90deg, #4F46E5 0%, #FB7185 55%, #FBBF24 100%)',
    titleClass: 'text-rose-200',
    subtitleClass: 'text-indigo-50/90',
    badgeClass: 'bg-rose-300/20 text-rose-100 border border-rose-200/35',
    loginHeroOverlayClass: 'bg-gradient-to-t from-[#141230]/95 via-[#1E1B4B]/76 to-[#4C1D95]/40',
    loginCardBorderClass: 'ring-1 ring-rose-200/65',
    loginTabActiveClass: 'bg-[#4338CA] text-white',
    borderClass: 'border-rose-200/30',
    palette: { primary: '#FDA4AF', secondary: '#A5B4FC', tertiary: '#FDE68A', light: '#FFF1F2', accent: '#6366F1' },
    gradients: [
      'bg-gradient-to-r from-[#1E1B4B] via-[#3730A3] to-[#831843]',
      'bg-gradient-to-r from-[#2E1065] via-[#4338CA] to-[#312E81]',
      'bg-gradient-to-r from-[#312E81] via-[#4F46E5] to-[#701A75]',
      'bg-gradient-to-r from-[#1E293B] via-[#4338CA] to-[#881337]',
      'bg-gradient-to-r from-[#1E1B4B] via-[#4C1D95] to-[#1E293B]',
      'bg-gradient-to-r from-[#1F2937] via-[#312E81] to-[#4C1D95]',
      'bg-gradient-to-r from-[#312E81] via-[#6D28D9] to-[#831843]',
      'bg-gradient-to-r from-[#141230] via-[#3730A3] to-[#6B21A8]',
    ],
  },
  // 2: Maret
  {
    motif: 'mar_nusantara',
    monthName: 'Maret',
    title: 'Ekspedisi Langit Cerah',
    subtitle: 'Kiriman darat, laut, dan udara siap menjangkau kota besar maupun pulau terpencil.',
    badgeText: 'Edisi Maret',
    sidebarChip: 'Maret · Nusantara',
    sidebarBgClass: 'bg-gradient-to-b from-[#0F3D3E] via-[#115E59] to-[#082B2D]',
    sidebarActiveClass: 'bg-gradient-to-r from-amber-200 to-teal-100 text-[#082B2D] font-bold shadow-sm',
    sidebarActiveIconClass: 'text-[#082B2D]',
    sidebarFooterClass: 'bg-[#062122]/80 border-teal-300/20',
    sidebarSubtextClass: 'text-teal-100/80',
    accentGradientStyle: 'linear-gradient(90deg, #0D9488 0%, #38BDF8 55%, #FBBF24 100%)',
    titleClass: 'text-teal-200',
    subtitleClass: 'text-teal-50/90',
    badgeClass: 'bg-teal-300/20 text-teal-100 border border-teal-200/35',
    loginHeroOverlayClass: 'bg-gradient-to-t from-[#062122]/95 via-[#0F3D3E]/76 to-[#0E7490]/40',
    loginCardBorderClass: 'ring-1 ring-teal-200/70',
    loginTabActiveClass: 'bg-[#0F766E] text-white',
    borderClass: 'border-teal-300/35',
    palette: { primary: '#5EEAD4', secondary: '#FCD34D', tertiary: '#7DD3FC', light: '#F0FDFA', accent: '#14B8A6' },
    gradients: [
      'bg-gradient-to-r from-[#0F3D3E] via-[#0F766E] to-[#0369A1]',
      'bg-gradient-to-r from-[#083344] via-[#115E59] to-[#0E7490]',
      'bg-gradient-to-r from-[#134E4A] via-[#0D9488] to-[#155E75]',
      'bg-gradient-to-r from-[#0F172A] via-[#115E59] to-[#0C4A6E]',
      'bg-gradient-to-r from-[#062122] via-[#134E4A] to-[#0E7490]',
      'bg-gradient-to-r from-[#1E293B] via-[#0F766E] to-[#083344]',
      'bg-gradient-to-r from-[#0F766E] via-[#0284C7] to-[#134E4A]',
      'bg-gradient-to-r from-[#082B2D] via-[#0D9488] to-[#0369A1]',
    ],
    riddle: {
      question: 'Aku punya sayap tapi bukan burung, mengantar paket antar pulau dan negara dalam hitungan jam. Siapakah aku?',
      answer: 'Pesawat kargo! Andalan kiriman udara cepat ke seluruh Indonesia hingga luar negeri.',
    },
  },
  // 3: April
  {
    motif: 'apr_pelosok',
    monthName: 'April',
    title: 'Menjangkau Hingga Pelosok',
    subtitle: 'Tak ada jarak yang terlalu jauh saat semangat pelayanan selalu menyertai setiap kiriman.',
    badgeText: 'Edisi April',
    sidebarChip: 'April · Pelosok',
    sidebarBgClass: 'bg-gradient-to-b from-[#1A332A] via-[#1E4638] to-[#10231C]',
    sidebarActiveClass: 'bg-gradient-to-r from-lime-200 to-emerald-100 text-[#10231C] font-bold shadow-sm',
    sidebarActiveIconClass: 'text-[#10231C]',
    sidebarFooterClass: 'bg-[#0C1A15]/80 border-emerald-300/20',
    sidebarSubtextClass: 'text-emerald-100/80',
    accentGradientStyle: 'linear-gradient(90deg, #059669 0%, #84CC16 55%, #FBBF24 100%)',
    titleClass: 'text-lime-200',
    subtitleClass: 'text-emerald-50/90',
    badgeClass: 'bg-lime-300/20 text-lime-100 border border-lime-200/35',
    loginHeroOverlayClass: 'bg-gradient-to-t from-[#0C1A15]/95 via-[#1A332A]/76 to-[#065F46]/42',
    loginCardBorderClass: 'ring-1 ring-emerald-200/70',
    loginTabActiveClass: 'bg-[#047857] text-white',
    borderClass: 'border-emerald-300/30',
    palette: { primary: '#BEF264', secondary: '#6EE7B7', tertiary: '#FDE68A', light: '#F7FEE7', accent: '#10B981' },
    gradients: [
      'bg-gradient-to-r from-[#14532D] via-[#047857] to-[#115E59]',
      'bg-gradient-to-r from-[#1A332A] via-[#15803D] to-[#065F46]',
      'bg-gradient-to-r from-[#064E3B] via-[#0F766E] to-[#14532D]',
      'bg-gradient-to-r from-[#1E293B] via-[#047857] to-[#365314]',
      'bg-gradient-to-r from-[#0C1A15] via-[#166534] to-[#134E4A]',
      'bg-gradient-to-r from-[#1F2937] via-[#065F46] to-[#14532D]',
      'bg-gradient-to-r from-[#14532D] via-[#0D9488] to-[#064E3B]',
      'bg-gradient-to-r from-[#10231C] via-[#15803D] to-[#0F766E]',
    ],
  },
  // 4: Mei
  {
    motif: 'may_express',
    monthName: 'Mei',
    title: 'Gerak Cepat Satu Negeri',
    subtitle: 'Menjaga ketepatan waktu dan kerapian buku harian di tengah sibuknya arus kiriman.',
    badgeText: 'Edisi Mei',
    sidebarChip: 'Mei · Ekspres',
    sidebarBgClass: 'bg-gradient-to-b from-[#0A2540] via-[#133A63] to-[#07192C]',
    sidebarActiveClass: 'bg-gradient-to-r from-amber-300 to-yellow-200 text-[#0A2540] font-bold shadow-sm',
    sidebarActiveIconClass: 'text-[#0A2540]',
    sidebarFooterClass: 'bg-[#061423]/80 border-amber-300/20',
    sidebarSubtextClass: 'text-blue-100/80',
    accentGradientStyle: 'linear-gradient(90deg, #0040C0 0%, #FBBF24 55%, #0EA5E9 100%)',
    titleClass: 'text-amber-200',
    subtitleClass: 'text-blue-50/90',
    badgeClass: 'bg-amber-300/20 text-amber-100 border border-amber-200/35',
    loginHeroOverlayClass: 'bg-gradient-to-t from-[#061423]/95 via-[#0A2540]/76 to-[#1D4ED8]/42',
    loginCardBorderClass: 'ring-1 ring-amber-200/70',
    loginTabActiveClass: 'bg-[#0040C0] text-white',
    borderClass: 'border-amber-200/35',
    palette: { primary: '#FBBF24', secondary: '#38BDF8', tertiary: '#FDE68A', light: '#FFFBEB', accent: '#0040C0' },
    gradients: [
      'bg-gradient-to-r from-[#0A2540] via-[#0040C0] to-[#0369A1]',
      'bg-gradient-to-r from-[#0F172A] via-[#1D4ED8] to-[#0C4A6E]',
      'bg-gradient-to-r from-[#172554] via-[#1E40AF] to-[#334155]',
      'bg-gradient-to-r from-[#0A2540] via-[#0369A1] to-[#1E3A8A]',
      'bg-gradient-to-r from-[#07192C] via-[#1E3A8A] to-[#0F766E]',
      'bg-gradient-to-r from-[#1E293B] via-[#0040C0] to-[#0A2540]',
      'bg-gradient-to-r from-[#002B7F] via-[#0284C7] to-[#1E3A8A]',
      'bg-gradient-to-r from-[#07192C] via-[#1D4ED8] to-[#92400E]',
    ],
    riddle: {
      question: 'Makin banyak dikirim, makin senang penerimanya; meski ringan, kadang membawa rasa rindu. Apa itu?',
      answer: 'Oleh-oleh dan kiriman dari orang tercinta di kampung halaman!',
    },
  },
  // 5: Juni
  {
    motif: 'jun_midyear',
    monthName: 'Juni',
    title: 'Menapak Tengah Tahun',
    subtitle: 'Evaluasi rapi, langkah mantap — membangun ritme finansial yang solid hingga akhir tahun.',
    badgeText: 'Edisi Juni',
    sidebarChip: 'Juni · Evaluasi',
    sidebarBgClass: 'bg-gradient-to-b from-[#172554] via-[#1E293B] to-[#0F172A]',
    sidebarActiveClass: 'bg-gradient-to-r from-sky-200 to-indigo-200 text-[#0F172A] font-bold shadow-sm',
    sidebarActiveIconClass: 'text-[#0F172A]',
    sidebarFooterClass: 'bg-[#0B1120]/80 border-sky-200/20',
    sidebarSubtextClass: 'text-slate-200/80',
    accentGradientStyle: 'linear-gradient(90deg, #3B82F6 0%, #6366F1 55%, #14B8A6 100%)',
    titleClass: 'text-sky-200',
    subtitleClass: 'text-slate-100/90',
    badgeClass: 'bg-indigo-300/20 text-indigo-100 border border-indigo-200/35',
    loginHeroOverlayClass: 'bg-gradient-to-t from-[#0B1120]/95 via-[#172554]/78 to-[#312E81]/42',
    loginCardBorderClass: 'ring-1 ring-indigo-200/70',
    loginTabActiveClass: 'bg-[#1D4ED8] text-white',
    borderClass: 'border-indigo-200/35',
    palette: { primary: '#93C5FD', secondary: '#5EEAD4', tertiary: '#C7D2FE', light: '#F8FAFC', accent: '#6366F1' },
    gradients: [
      'bg-gradient-to-r from-[#172554] via-[#1E3A8A] to-[#312E81]',
      'bg-gradient-to-r from-[#0F172A] via-[#1E40AF] to-[#0F766E]',
      'bg-gradient-to-r from-[#1E293B] via-[#3730A3] to-[#172554]',
      'bg-gradient-to-r from-[#0F172A] via-[#334155] to-[#1E3A8A]',
      'bg-gradient-to-r from-[#0C4A6E] via-[#1E293B] to-[#312E81]',
      'bg-gradient-to-r from-[#111827] via-[#1E3A8A] to-[#1E293B]',
      'bg-gradient-to-r from-[#172554] via-[#0F766E] to-[#312E81]',
      'bg-gradient-to-r from-[#0F172A] via-[#4338CA] to-[#1E293B]',
    ],
  },
  // 6: Juli
  {
    motif: 'jul_maritime',
    monthName: 'Juli',
    title: 'Armada Laut Nusantara',
    subtitle: 'Menyeberangi selat dan samudra agar paket tetap tiba aman di ribuan pulau Indonesia.',
    badgeText: 'Edisi Juli',
    sidebarChip: 'Juli · Maritim',
    sidebarBgClass: 'bg-gradient-to-b from-[#082F49] via-[#0C4A6E] to-[#041E30]',
    sidebarActiveClass: 'bg-gradient-to-r from-cyan-200 to-sky-100 text-[#082F49] font-bold shadow-sm',
    sidebarActiveIconClass: 'text-[#082F49]',
    sidebarFooterClass: 'bg-[#041826]/80 border-cyan-300/20',
    sidebarSubtextClass: 'text-cyan-100/80',
    accentGradientStyle: 'linear-gradient(90deg, #0284C7 0%, #22D3EE 55%, #FBBF24 100%)',
    titleClass: 'text-cyan-200',
    subtitleClass: 'text-sky-50/90',
    badgeClass: 'bg-cyan-300/20 text-cyan-100 border border-cyan-200/35',
    loginHeroOverlayClass: 'bg-gradient-to-t from-[#041826]/95 via-[#082F49]/76 to-[#0E7490]/45',
    loginCardBorderClass: 'ring-1 ring-cyan-200/70',
    loginTabActiveClass: 'bg-[#0284C7] text-white',
    borderClass: 'border-cyan-300/35',
    palette: { primary: '#67E8F9', secondary: '#FBBF24', tertiary: '#BAE6FD', light: '#ECFEFF', accent: '#06B6D4' },
    gradients: [
      'bg-gradient-to-r from-[#082F49] via-[#0369A1] to-[#155E75]',
      'bg-gradient-to-r from-[#0C4A6E] via-[#0284C7] to-[#0E7490]',
      'bg-gradient-to-r from-[#083344] via-[#155E75] to-[#1E3A8A]',
      'bg-gradient-to-r from-[#0F172A] via-[#0C4A6E] to-[#0284C7]',
      'bg-gradient-to-r from-[#041E30] via-[#0E7490] to-[#1E3A8A]',
      'bg-gradient-to-r from-[#082F49] via-[#164E63] to-[#0C4A6E]',
      'bg-gradient-to-r from-[#0C4A6E] via-[#0891B2] to-[#1E3A8A]',
      'bg-gradient-to-r from-[#041826] via-[#0369A1] to-[#0F766E]',
    ],
    riddle: {
      question: 'Berapakah kurang lebih jumlah pulau yang membentuk Indonesia dan menjadi tantangan seru bagi para kurir?',
      answer: 'Lebih dari 17.000 pulau! Dari pulau besar hingga pelosok pesisir, jaringan pengiriman selalu berupaya menjangkau.',
    },
  },
  // 7: Agustus
  {
    motif: 'aug_archipelago',
    monthName: 'Agustus',
    title: 'Rute Semangat Merah Putih',
    subtitle: 'Bangga menjadi bagian dari penghubung ekonomi antar kota dan daerah di seluruh Indonesia.',
    badgeText: 'Edisi Agustus',
    sidebarChip: 'Agustus · Merdeka',
    sidebarBgClass: 'bg-gradient-to-b from-[#7F1D1D] via-[#450A0A] to-[#1E293B]',
    sidebarActiveClass: 'bg-white text-[#991B1B] font-bold shadow-sm',
    sidebarActiveIconClass: 'text-[#DC2626]',
    sidebarFooterClass: 'bg-[#171219]/80 border-red-300/20',
    sidebarSubtextClass: 'text-red-100/80',
    accentGradientStyle: 'linear-gradient(90deg, #DC2626 0%, #FFFFFF 50%, #DC2626 100%)',
    titleClass: 'text-red-100',
    subtitleClass: 'text-white/90',
    badgeClass: 'bg-white/20 text-white border border-white/40',
    loginHeroOverlayClass: 'bg-gradient-to-t from-[#1E1014]/95 via-[#7F1D1D]/74 to-[#991B1B]/42',
    loginCardBorderClass: 'ring-1 ring-red-200/70',
    loginTabActiveClass: 'bg-[#B91C1C] text-white',
    borderClass: 'border-red-200/35',
    palette: { primary: '#FCA5A5', secondary: '#FFFFFF', tertiary: '#FDE68A', light: '#FFFFFF', accent: '#DC2626' },
    gradients: [
      'bg-gradient-to-r from-[#7F1D1D] via-[#B91C1C] to-[#1E293B]',
      'bg-gradient-to-r from-[#991B1B] via-[#DC2626] to-[#450A0A]',
      'bg-gradient-to-r from-[#1E293B] via-[#991B1B] to-[#7F1D1D]',
      'bg-gradient-to-r from-[#7F1D1D] via-[#991B1B] to-[#334155]',
      'bg-gradient-to-r from-[#450A0A] via-[#7F1D1D] to-[#1E293B]',
      'bg-gradient-to-r from-[#1E293B] via-[#7F1D1D] to-[#991B1B]',
      'bg-gradient-to-r from-[#991B1B] via-[#B91C1C] to-[#1E293B]',
      'bg-gradient-to-r from-[#450A0A] via-[#B91C1C] to-[#1E3A8A]',
    ],
  },
  // 8: September
  {
    motif: 'sep_harvest',
    monthName: 'September',
    title: 'Panen Kemitraan & Karya',
    subtitle: 'Merawat kepercayaan pelanggan dan mencatat setiap transaksi dengan rapi serta jujur.',
    badgeText: 'Edisi September',
    sidebarChip: 'September · Hangat',
    sidebarBgClass: 'bg-gradient-to-b from-[#451A03] via-[#78350F] to-[#1C1917]',
    sidebarActiveClass: 'bg-gradient-to-r from-amber-200 to-orange-100 text-[#451A03] font-bold shadow-sm',
    sidebarActiveIconClass: 'text-[#451A03]',
    sidebarFooterClass: 'bg-[#1C140D]/80 border-amber-300/20',
    sidebarSubtextClass: 'text-amber-100/80',
    accentGradientStyle: 'linear-gradient(90deg, #B45309 0%, #FBBF24 55%, #EA580C 100%)',
    titleClass: 'text-amber-200',
    subtitleClass: 'text-amber-50/90',
    badgeClass: 'bg-amber-300/20 text-amber-100 border border-amber-200/35',
    loginHeroOverlayClass: 'bg-gradient-to-t from-[#1C140D]/95 via-[#451A03]/76 to-[#92400E]/42',
    loginCardBorderClass: 'ring-1 ring-amber-200/70',
    loginTabActiveClass: 'bg-[#B45309] text-white',
    borderClass: 'border-amber-300/35',
    palette: { primary: '#FCD34D', secondary: '#FDBA74', tertiary: '#FEF3C7', light: '#FFFBEB', accent: '#D97706' },
    gradients: [
      'bg-gradient-to-r from-[#451A03] via-[#92400E] to-[#1E293B]',
      'bg-gradient-to-r from-[#78350F] via-[#B45309] to-[#451A03]',
      'bg-gradient-to-r from-[#1C1917] via-[#78350F] to-[#9A3412]',
      'bg-gradient-to-r from-[#451A03] via-[#B45309] to-[#334155]',
      'bg-gradient-to-r from-[#292524] via-[#92400E] to-[#451A03]',
      'bg-gradient-to-r from-[#1C1917] via-[#78350F] to-[#B45309]',
      'bg-gradient-to-r from-[#78350F] via-[#9A3412] to-[#1C1917]',
      'bg-gradient-to-r from-[#451A03] via-[#D97706] to-[#1E293B]',
    ],
    riddle: {
      question: 'Apa yang harus dijaga baik oleh kurir maupun bagian keuangan supaya tidak pernah hilang di jalan?',
      answer: 'Amanah dan tanda terima! Paket sampai utuh, pembukuan pun selalu klop.',
    },
  },
  // 9: Oktober
  {
    motif: 'oct_global',
    monthName: 'Oktober',
    title: 'Jangkauan Lintas Negara',
    subtitle: 'Dari Palu ke seluruh provinsi hingga mancanegara — kolaborasi rapi tanpa batas.',
    badgeText: 'Edisi Oktober',
    sidebarChip: 'Oktober · Global',
    sidebarBgClass: 'bg-gradient-to-b from-[#1E1B4B] via-[#1E3A8A] to-[#0F172A]',
    sidebarActiveClass: 'bg-gradient-to-r from-amber-300 to-sky-200 text-[#0F172A] font-bold shadow-sm',
    sidebarActiveIconClass: 'text-[#0F172A]',
    sidebarFooterClass: 'bg-[#0C1226]/80 border-indigo-300/20',
    sidebarSubtextClass: 'text-indigo-100/80',
    accentGradientStyle: 'linear-gradient(90deg, #4F46E5 0%, #38BDF8 52%, #FBBF24 100%)',
    titleClass: 'text-indigo-200',
    subtitleClass: 'text-blue-50/90',
    badgeClass: 'bg-indigo-300/20 text-indigo-100 border border-indigo-200/35',
    loginHeroOverlayClass: 'bg-gradient-to-t from-[#0C1226]/95 via-[#1E1B4B]/78 to-[#1D4ED8]/42',
    loginCardBorderClass: 'ring-1 ring-indigo-200/70',
    loginTabActiveClass: 'bg-[#3730A3] text-white',
    borderClass: 'border-indigo-300/35',
    palette: { primary: '#818CF8', secondary: '#38BDF8', tertiary: '#FDE68A', light: '#EEF2FF', accent: '#4F46E5' },
    gradients: [
      'bg-gradient-to-r from-[#1E1B4B] via-[#1E40AF] to-[#0C4A6E]',
      'bg-gradient-to-r from-[#0F172A] via-[#3730A3] to-[#1E3A8A]',
      'bg-gradient-to-r from-[#172554] via-[#4338CA] to-[#0F172A]',
      'bg-gradient-to-r from-[#1E1B4B] via-[#0369A1] to-[#312E81]',
      'bg-gradient-to-r from-[#0F172A] via-[#1E3A8A] to-[#4C1D95]',
      'bg-gradient-to-r from-[#1E293B] via-[#3730A3] to-[#0C4A6E]',
      'bg-gradient-to-r from-[#312E81] via-[#1D4ED8] to-[#0F172A]',
      'bg-gradient-to-r from-[#0C1226] via-[#4F46E5] to-[#0284C7]',
    ],
  },
  // 10: November
  {
    motif: 'nov_mountain',
    monthName: 'November',
    title: 'Tangguh Menembus Bukit & Lembah',
    subtitle: 'Tak gentar tanjakan maupun cuaca — setiap laporan dan kiriman selalu tuntas tepat waktu.',
    badgeText: 'Edisi November',
    sidebarChip: 'November · Tangguh',
    sidebarBgClass: 'bg-gradient-to-b from-[#1E293B] via-[#334155] to-[#0F172A]',
    sidebarActiveClass: 'bg-gradient-to-r from-amber-300 to-yellow-200 text-[#0F172A] font-bold shadow-sm',
    sidebarActiveIconClass: 'text-[#0F172A]',
    sidebarFooterClass: 'bg-[#0B1120]/80 border-slate-400/20',
    sidebarSubtextClass: 'text-slate-200/80',
    accentGradientStyle: 'linear-gradient(90deg, #475569 0%, #FBBF24 55%, #0D9488 100%)',
    titleClass: 'text-amber-200',
    subtitleClass: 'text-slate-100/90',
    badgeClass: 'bg-amber-300/20 text-amber-100 border border-amber-200/35',
    loginHeroOverlayClass: 'bg-gradient-to-t from-[#0B1120]/95 via-[#1E293B]/78 to-[#334155]/45',
    loginCardBorderClass: 'ring-1 ring-slate-300/70',
    loginTabActiveClass: 'bg-[#334155] text-white',
    borderClass: 'border-slate-300/35',
    palette: { primary: '#FBBF24', secondary: '#5EEAD4', tertiary: '#CBD5E1', light: '#F8FAFC', accent: '#64748B' },
    gradients: [
      'bg-gradient-to-r from-[#0F172A] via-[#334155] to-[#115E59]',
      'bg-gradient-to-r from-[#1E293B] via-[#475569] to-[#0F172A]',
      'bg-gradient-to-r from-[#0F172A] via-[#1E293B] to-[#78350F]',
      'bg-gradient-to-r from-[#1E293B] via-[#0F766E] to-[#334155]',
      'bg-gradient-to-r from-[#0B1120] via-[#334155] to-[#1E3A8A]',
      'bg-gradient-to-r from-[#111827] via-[#475569] to-[#1E293B]',
      'bg-gradient-to-r from-[#1E293B] via-[#334155] to-[#065F46]',
      'bg-gradient-to-r from-[#0F172A] via-[#475569] to-[#92400E]',
    ],
    riddle: {
      question: 'Makin tinggi aku berada, makin sejuk udaranya; meski berkelok-kelok jalannya, paket tetap bisa sampai di puncak. Di mana itu?',
      answer: 'Pegunungan dan daerah dataran tinggi pelosok! Justru di sana kehadiran kurir paling dinanti.',
    },
  },
  // 11: Desember
  {
    motif: 'dec_yearend',
    monthName: 'Desember',
    title: 'Kilas Akhir Tahun Nusantara',
    subtitle: 'Merapikan perjalanan sepanjang tahun dengan syukur, siap mengantar resolusi tahun baru.',
    badgeText: 'Edisi Desember',
    sidebarChip: 'Desember · Kilas Balik',
    sidebarBgClass: 'bg-gradient-to-b from-[#0C1D4A] via-[#1E293B] to-[#2E1036]',
    sidebarActiveClass: 'bg-gradient-to-r from-amber-300 to-yellow-200 text-[#0B193D] font-bold shadow-sm',
    sidebarActiveIconClass: 'text-[#0B193D]',
    sidebarFooterClass: 'bg-[#090F24]/80 border-amber-300/20',
    sidebarSubtextClass: 'text-amber-100/80',
    accentGradientStyle: 'linear-gradient(90deg, #0040C0 0%, #FBBF24 52%, #BE123C 100%)',
    titleClass: 'text-amber-200',
    subtitleClass: 'text-slate-100/90',
    badgeClass: 'bg-amber-300/20 text-amber-100 border border-amber-200/35',
    loginHeroOverlayClass: 'bg-gradient-to-t from-[#090F24]/95 via-[#0C1D4A]/76 to-[#4C1D95]/42',
    loginCardBorderClass: 'ring-1 ring-amber-200/70',
    loginTabActiveClass: 'bg-[#0040C0] text-white',
    borderClass: 'border-amber-300/35',
    palette: { primary: '#FBBF24', secondary: '#93C5FD', tertiary: '#FDA4AF', light: '#FEF3C7', accent: '#BE123C' },
    gradients: [
      'bg-gradient-to-r from-[#0C1D4A] via-[#1E3A8A] to-[#4C1D95]',
      'bg-gradient-to-r from-[#0F244F] via-[#0369A1] to-[#1E1B4B]',
      'bg-gradient-to-r from-[#172554] via-[#312E81] to-[#831843]',
      'bg-gradient-to-r from-[#0F172A] via-[#0C4A6E] to-[#1E1B4B]',
      'bg-gradient-to-r from-[#111827] via-[#1E293B] to-[#78350F]',
      'bg-gradient-to-r from-[#1E1B4B] via-[#3730A3] to-[#0C4A6E]',
      'bg-gradient-to-r from-[#090F2B] via-[#1E3A8A] to-[#881337]',
      'bg-gradient-to-r from-[#090F24] via-[#312E81] to-[#78350F]',
    ],
    riddle: {
      question: 'Bulan terakhir dalam setahun, tapi di sinilah paket kado dan kiriman justru paling ramai melintas. Mengapa?',
      answer: 'Karena musim liburan akhir tahun! Saatnya berbagi kebahagiaan lintas kota hingga luar negeri.',
    },
  },
];

export function getMonthlyTheme(dateInput: Date = new Date()): HolidayTheme {
  const year = dateInput.getFullYear();
  const monthIdx = Math.max(0, Math.min(11, dateInput.getMonth()));
  const cfg = MONTH_THEMES_CONFIG[monthIdx];
  const g = cfg.gradients;

  return {
    id: `month-${year}-${monthIdx + 1}`,
    motif: cfg.motif,
    yearLabel: String(year),
    title: `${cfg.title} · ${cfg.monthName} ${year}`,
    subtitle: cfg.subtitle,
    badgeText: cfg.badgeText,
    sidebarChip: cfg.sidebarChip,
    bannerBgClass: g[0],
    bannerBorderClass: cfg.borderClass,
    titleClass: cfg.titleClass,
    subtitleClass: cfg.subtitleClass,
    badgeClass: cfg.badgeClass,
    accentGradientStyle: cfg.accentGradientStyle,
    sidebarBgClass: cfg.sidebarBgClass,
    sidebarActiveClass: cfg.sidebarActiveClass,
    sidebarActiveIconClass: cfg.sidebarActiveIconClass,
    sidebarFooterClass: cfg.sidebarFooterClass,
    sidebarSubtextClass: cfg.sidebarSubtextClass,
    loginHeroOverlayClass: cfg.loginHeroOverlayClass,
    loginCardBorderClass: cfg.loginCardBorderClass,
    loginTabActiveClass: cfg.loginTabActiveClass,
    palette: cfg.palette,
    isHoliday: false,
    riddle: cfg.riddle,
    routeCopy: {
      dashboard: {
        tag: `${cfg.monthName} · Ikhtisar`,
        title: cfg.title,
        subtitle: cfg.subtitle,
        bgClass: g[0],
        borderClass: cfg.borderClass,
      },
      daily: {
        tag: `${cfg.monthName} · Harian`,
        title: `Operasional Harian ${cfg.monthName}`,
        subtitle: 'Catat pemasukan, pengeluaran, dan kanal pembayaran dengan cepat & rapi.',
        bgClass: g[1],
        borderClass: cfg.borderClass,
      },
      utang: {
        tag: `${cfg.monthName} · Utang`,
        title: `Pantau Utang & Cicilan`,
        subtitle: 'Kelola sisa pinjaman lintas hari secara tertib agar arus kas selalu seimbang.',
        bgClass: g[2],
        borderClass: cfg.borderClass,
      },
      corporate: {
        tag: `${cfg.monthName} · Corporate`,
        title: `Mitra & Tagihan Corporate`,
        subtitle: 'Invoice, surat tagihan, dan piutang perusahaan terpantau rapi setiap hari.',
        bgClass: g[3],
        borderClass: cfg.borderClass,
      },
      sub_agen: {
        tag: `${cfg.monthName} · Jaringan`,
        title: `Jaringan Sub Agen Pelosok`,
        subtitle: 'Menghubungkan cabang utama ke seluruh sub agen antar kota dan daerah.',
        bgClass: g[4],
        borderClass: cfg.borderClass,
      },
      khusus: {
        tag: `${cfg.monthName} · Khusus`,
        title: `Pos Keuangan Khusus`,
        subtitle: 'Pengawasan ekstra untuk anggaran khusus, operasional besar, dan amanah cabang.',
        bgClass: g[5],
        borderClass: cfg.borderClass,
      },
      monthly: {
        tag: `${cfg.monthName} · Bulanan`,
        title: `Rekapitulasi ${cfg.monthName} ${year}`,
        subtitle: 'Menyatukan catatan harian menjadi peta performa bulanan yang mudah dibaca.',
        bgClass: g[6],
        borderClass: cfg.borderClass,
      },
      annual: {
        tag: `Rekap ${year} · Tahunan`,
        title: `Perjalanan Tahunan ${year}`,
        subtitle: 'Melihat pertumbuhan PT. TIKI IRHANA BERKAH dari bulan ke bulan.',
        bgClass: g[7],
        borderClass: cfg.borderClass,
      },
    },
  };
}

/**
 * Returns the active major holiday theme during holiday windows.
 * Outside holiday windows, automatically returns the distinct monthly theme (Januari–Desember).
 */
export function getActiveHolidayTheme(dateInput: Date = new Date()): HolidayTheme {
  const year = dateInput.getFullYear();
  const month = dateInput.getMonth() + 1;
  const day = dateInput.getDate();
  const now: [number, number, number] = [year, month, day];
  const hijri = getHijriParts(dateInput);

  // 1. Idul Fitri
  const lebaran = IDUL_FITRI_DATES[year];
  const isLebaranHijri =
    (hijri?.month === 10 && hijri.day <= 4) || (hijri?.month === 9 && hijri.day >= 28);
  if (isWithin(lebaran, now, 2, 4) || (!lebaran && isLebaranHijri)) {
    return {
      id: `idul-fitri-${year}`,
      motif: 'lebaran',
      yearLabel: String(year),
      title: 'Selamat Hari Raya Idul Fitri',
      subtitle: 'Mohon Maaf Lahir dan Batin — Semoga keberkahan & kelancaran menyertai kita semua.',
      badgeText: 'Edisi Lebaran',
      sidebarChip: 'Idul Fitri',
      bannerBgClass: 'bg-gradient-to-r from-[#052E2B] via-[#047857] to-[#065F46]',
      bannerBorderClass: 'border-amber-300/40',
      titleClass: 'text-amber-200',
      subtitleClass: 'text-emerald-50/95',
      badgeClass: 'bg-amber-300/20 text-amber-100 border border-amber-200/40',
      accentGradientStyle: 'linear-gradient(90deg, #059669 0%, #FBBF24 50%, #059669 100%)',
      sidebarBgClass: 'bg-gradient-to-b from-[#064E3B] via-[#065F46] to-[#022C22]',
      sidebarActiveClass:
        'bg-gradient-to-r from-amber-400 to-yellow-300 text-emerald-950 font-bold shadow-md shadow-emerald-950/40',
      sidebarActiveIconClass: 'text-emerald-950',
      sidebarFooterClass: 'bg-[#022C22]/75 border-amber-300/20',
      sidebarSubtextClass: 'text-emerald-100/85',
      loginHeroOverlayClass:
        'bg-gradient-to-t from-[#022C22]/95 via-[#064E3B]/75 to-[#065F46]/45',
      loginCardBorderClass: 'ring-1 ring-emerald-200/70',
      loginTabActiveClass: 'bg-[#047857] text-white',
      palette: {
        primary: '#FBBF24',
        secondary: '#34D399',
        tertiary: '#FEF3C7',
        light: '#FFFFFF',
        accent: '#065F46',
      },
      routeCopy: buildGenericRouteCopy(
        'Selamat Hari Raya Idul Fitri',
        'Idul Fitri',
        [
          'bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#065F46]',
          'bg-gradient-to-r from-[#0F766E] via-[#059669] to-[#047857]',
          'bg-gradient-to-r from-[#022C22] via-[#065F46] to-[#115E59]',
          'bg-gradient-to-r from-[#047857] via-[#0D9488] to-[#064E3B]',
          'bg-gradient-to-r from-[#064E3B] via-[#134E4A] to-[#022C22]',
          'bg-gradient-to-r from-[#065F46] via-[#047857] to-[#0F766E]',
          'bg-gradient-to-r from-[#022C22] via-[#047857] to-[#78350F]',
        ],
        'border-amber-300/40',
        'Mohon Maaf Lahir dan Batin — Semoga penuh keberkahan & kemenangan.'
      ),
    };
  }

  // 2. Idul Adha
  const idulAdha = IDUL_ADHA_DATES[year];
  const isAdhaHijri = hijri?.month === 12 && hijri.day >= 9 && hijri.day <= 12;
  if (isWithin(idulAdha, now, 1, 2) || (!idulAdha && isAdhaHijri)) {
    return {
      id: `idul-adha-${year}`,
      motif: 'iduladha',
      yearLabel: String(year),
      title: 'Selamat Hari Raya Idul Adha',
      subtitle: 'Semangat keikhlasan, kepedulian, dan kebersamaan untuk keluarga besar TIKI PLW.',
      badgeText: 'Idul Adha',
      sidebarChip: 'Idul Adha',
      bannerBgClass: 'bg-gradient-to-r from-[#134E4A] via-[#0F766E] to-[#115E59]',
      bannerBorderClass: 'border-amber-300/40',
      titleClass: 'text-amber-200',
      subtitleClass: 'text-teal-50/95',
      badgeClass: 'bg-amber-300/20 text-amber-100 border border-amber-200/40',
      accentGradientStyle: 'linear-gradient(90deg, #0D9488 0%, #FBBF24 50%, #0D9488 100%)',
      sidebarBgClass: 'bg-gradient-to-b from-[#0F766E] via-[#115E59] to-[#042F2E]',
      sidebarActiveClass:
        'bg-gradient-to-r from-amber-400 to-amber-300 text-teal-950 font-bold shadow-md',
      sidebarActiveIconClass: 'text-teal-950',
      sidebarFooterClass: 'bg-[#042F2E]/75 border-amber-200/20',
      sidebarSubtextClass: 'text-teal-100/85',
      loginHeroOverlayClass:
        'bg-gradient-to-t from-[#042F2E]/95 via-[#0F766E]/75 to-[#134E4A]/45',
      loginCardBorderClass: 'ring-1 ring-teal-200/70',
      loginTabActiveClass: 'bg-[#0F766E] text-white',
      palette: {
        primary: '#FBBF24',
        secondary: '#2DD4BF',
        tertiary: '#FEF3C7',
        light: '#FFFFFF',
        accent: '#134E4A',
      },
      routeCopy: buildGenericRouteCopy(
        'Selamat Hari Raya Idul Adha',
        'Idul Adha',
        [
          'bg-gradient-to-r from-[#134E4A] via-[#0F766E] to-[#115E59]',
          'bg-gradient-to-r from-[#0F766E] via-[#0D9488] to-[#042F2E]',
          'bg-gradient-to-r from-[#042F2E] via-[#115E59] to-[#065F46]',
          'bg-gradient-to-r from-[#0D9488] via-[#0F766E] to-[#134E4A]',
          'bg-gradient-to-r from-[#042F2E] via-[#134E4A] to-[#0F766E]',
          'bg-gradient-to-r from-[#115E59] via-[#0D9488] to-[#134E4A]',
          'bg-gradient-to-r from-[#042F2E] via-[#0F766E] to-[#78350F]',
        ],
        'border-amber-300/35',
        'Semangat berbagi, keikhlasan, dan kebersamaan dalam berkarya.'
      ),
    };
  }

  // 3. Tahun Baru Imlek
  if (isWithin(IMLEK_DATES[year], now, 4, 2)) {
    return {
      id: `imlek-${year}`,
      motif: 'imlek',
      yearLabel: String(year),
      title: 'Gong Xi Fa Cai — Tahun Baru Imlek',
      subtitle: 'Semoga tahun baru membawa kesehatan, keberuntungan, dan kesuksesan berlimpah.',
      badgeText: 'Edisi Imlek',
      sidebarChip: 'Imlek',
      bannerBgClass: 'bg-gradient-to-r from-[#7F1D1D] via-[#B91C1C] to-[#991B1B]',
      bannerBorderClass: 'border-amber-300/45',
      titleClass: 'text-amber-200',
      subtitleClass: 'text-red-50/95',
      badgeClass: 'bg-amber-300/20 text-amber-100 border border-amber-200/45',
      accentGradientStyle: 'linear-gradient(90deg, #DC2626 0%, #FBBF24 50%, #DC2626 100%)',
      sidebarBgClass: 'bg-gradient-to-b from-[#991B1B] via-[#7F1D1D] to-[#450A0A]',
      sidebarActiveClass:
        'bg-gradient-to-r from-amber-400 to-yellow-300 text-red-950 font-bold shadow-md',
      sidebarActiveIconClass: 'text-red-950',
      sidebarFooterClass: 'bg-[#450A0A]/80 border-amber-300/25',
      sidebarSubtextClass: 'text-amber-100/85',
      loginHeroOverlayClass:
        'bg-gradient-to-t from-[#450A0A]/95 via-[#991B1B]/75 to-[#7F1D1D]/45',
      loginCardBorderClass: 'ring-1 ring-amber-300/60',
      loginTabActiveClass: 'bg-[#B91C1C] text-white',
      palette: {
        primary: '#FBBF24',
        secondary: '#FCA5A5',
        tertiary: '#FEF3C7',
        light: '#FFFFFF',
        accent: '#DC2626',
      },
      routeCopy: buildGenericRouteCopy(
        'Gong Xi Fa Cai — Tahun Baru Imlek',
        'Imlek',
        [
          'bg-gradient-to-r from-[#7F1D1D] via-[#B91C1C] to-[#991B1B]',
          'bg-gradient-to-r from-[#991B1B] via-[#DC2626] to-[#7F1D1D]',
          'bg-gradient-to-r from-[#450A0A] via-[#991B1B] to-[#78350F]',
          'bg-gradient-to-r from-[#B91C1C] via-[#991B1B] to-[#450A0A]',
          'bg-gradient-to-r from-[#450A0A] via-[#7F1D1D] to-[#991B1B]',
          'bg-gradient-to-r from-[#991B1B] via-[#B91C1C] to-[#92400E]',
          'bg-gradient-to-r from-[#7F1D1D] via-[#92400E] to-[#450A0A]',
        ],
        'border-amber-300/45',
        'Keberuntungan, kesehatan, dan kemakmuran berlimpah untuk kita semua.'
      ),
    };
  }

  // 4. Hari Raya Nyepi
  if (isWithin(NYEPI_DATES[year], now, 1, 1)) {
    return {
      id: `nyepi-${year}`,
      motif: 'nyepi',
      yearLabel: String(year),
      title: 'Selamat Hari Raya Nyepi',
      subtitle: 'Selamat menjalankan Catur Brata Penyepian dalam ketenangan dan kedamaian.',
      badgeText: 'Nyepi',
      sidebarChip: 'Nyepi',
      bannerBgClass: 'bg-gradient-to-r from-[#1E1B4B] via-[#312E81] to-[#1E1B4B]',
      bannerBorderClass: 'border-amber-200/35',
      titleClass: 'text-amber-200',
      subtitleClass: 'text-indigo-100/95',
      badgeClass: 'bg-amber-200/15 text-amber-100 border border-amber-200/35',
      accentGradientStyle: 'linear-gradient(90deg, #4338CA 0%, #FBBF24 50%, #4338CA 100%)',
      sidebarBgClass: 'bg-gradient-to-b from-[#1E1B4B] via-[#312E81] to-[#0F172A]',
      sidebarActiveClass:
        'bg-gradient-to-r from-amber-300 to-yellow-200 text-indigo-950 font-bold shadow-md',
      sidebarActiveIconClass: 'text-indigo-950',
      sidebarFooterClass: 'bg-[#0F172A]/80 border-amber-200/20',
      sidebarSubtextClass: 'text-indigo-200/85',
      loginHeroOverlayClass:
        'bg-gradient-to-t from-[#0F172A]/95 via-[#1E1B4B]/80 to-[#312E81]/45',
      loginCardBorderClass: 'ring-1 ring-indigo-200/70',
      loginTabActiveClass: 'bg-[#3730A3] text-white',
      palette: {
        primary: '#FDE68A',
        secondary: '#A5B4FC',
        tertiary: '#FBBF24',
        light: '#FFFFFF',
        accent: '#312E81',
      },
      routeCopy: buildGenericRouteCopy(
        'Selamat Hari Raya Nyepi',
        'Nyepi',
        [
          'bg-gradient-to-r from-[#1E1B4B] via-[#312E81] to-[#0F172A]',
          'bg-gradient-to-r from-[#312E81] via-[#3730A3] to-[#1E1B4B]',
          'bg-gradient-to-r from-[#0F172A] via-[#1E1B4B] to-[#312E81]',
          'bg-gradient-to-r from-[#1E1B4B] via-[#4338CA] to-[#1E1B4B]',
          'bg-gradient-to-r from-[#0F172A] via-[#312E81] to-[#451A03]',
          'bg-gradient-to-r from-[#312E81] via-[#1E1B4B] to-[#3730A3]',
          'bg-gradient-to-r from-[#0F172A] via-[#312E81] to-[#1E1B4B]',
        ],
        'border-amber-200/35',
        'Hening sejenak dalam kedamaian, harmoni, dan ketenangan batin.'
      ),
    };
  }

  // 5. Hari Raya Waisak
  if (isWithin(WAISAK_DATES[year], now, 1, 1)) {
    return {
      id: `waisak-${year}`,
      motif: 'waisak',
      yearLabel: String(year),
      title: 'Selamat Hari Raya Waisak',
      subtitle: 'Semoga kebijaksanaan, cinta kasih, dan kedamaian senantiasa menyinari langkah kita.',
      badgeText: 'Waisak',
      sidebarChip: 'Waisak',
      bannerBgClass: 'bg-gradient-to-r from-[#78350F] via-[#B45309] to-[#92400E]',
      bannerBorderClass: 'border-amber-200/45',
      titleClass: 'text-amber-100',
      subtitleClass: 'text-amber-50/95',
      badgeClass: 'bg-white/15 text-amber-50 border border-amber-100/35',
      accentGradientStyle: 'linear-gradient(90deg, #D97706 0%, #FDE68A 50%, #D97706 100%)',
      sidebarBgClass: 'bg-gradient-to-b from-[#92400E] via-[#78350F] to-[#451A03]',
      sidebarActiveClass:
        'bg-gradient-to-r from-amber-200 to-yellow-100 text-amber-950 font-bold shadow-md',
      sidebarActiveIconClass: 'text-amber-950',
      sidebarFooterClass: 'bg-[#451A03]/80 border-amber-200/20',
      sidebarSubtextClass: 'text-amber-100/85',
      loginHeroOverlayClass:
        'bg-gradient-to-t from-[#451A03]/95 via-[#78350F]/75 to-[#B45309]/45',
      loginCardBorderClass: 'ring-1 ring-amber-200/70',
      loginTabActiveClass: 'bg-[#B45309] text-white',
      palette: {
        primary: '#FDE68A',
        secondary: '#FBBF24',
        tertiary: '#FEF3C7',
        light: '#FFFFFF',
        accent: '#B45309',
      },
      routeCopy: buildGenericRouteCopy(
        'Selamat Hari Raya Waisak',
        'Waisak',
        [
          'bg-gradient-to-r from-[#78350F] via-[#B45309] to-[#92400E]',
          'bg-gradient-to-r from-[#92400E] via-[#D97706] to-[#78350F]',
          'bg-gradient-to-r from-[#451A03] via-[#92400E] to-[#78350F]',
          'bg-gradient-to-r from-[#B45309] via-[#92400E] to-[#451A03]',
          'bg-gradient-to-r from-[#451A03] via-[#78350F] to-[#92400E]',
          'bg-gradient-to-r from-[#92400E] via-[#B45309] to-[#78350F]',
          'bg-gradient-to-r from-[#451A03] via-[#B45309] to-[#78350F]',
        ],
        'border-amber-200/40',
        'Cahaya kebijaksanaan dan kedamaian untuk seluruh makhluk.'
      ),
    };
  }

  // 6. HUT Kemerdekaan RI (17 Agustus)
  if (month === 8 && day >= 10 && day <= 20) {
    const riAge = year - 1945;
    return {
      id: `hut-ri-${year}`,
      motif: 'hutri',
      yearLabel: `ke-${riAge}`,
      title: `Dirgahayu Republik Indonesia ke-${riAge}`,
      subtitle: 'Merdeka! Mari terus berkarya dan melayani sepenuh hati untuk kemajuan bersama.',
      badgeText: '17 Agustus',
      sidebarChip: `HUT RI ke-${riAge}`,
      bannerBgClass: 'bg-gradient-to-r from-[#B91C1C] via-[#991B1B] to-[#7F1D1D]',
      bannerBorderClass: 'border-white/35',
      titleClass: 'text-white',
      subtitleClass: 'text-red-50/95',
      badgeClass: 'bg-white/20 text-white border border-white/40',
      accentGradientStyle:
        'linear-gradient(90deg, #DC2626 0%, #DC2626 49%, #FFFFFF 50%, #FFFFFF 100%)',
      sidebarBgClass: 'bg-gradient-to-b from-[#991B1B] via-[#7F1D1D] to-[#450A0A]',
      sidebarActiveClass: 'bg-white text-[#991B1B] font-bold shadow-md',
      sidebarActiveIconClass: 'text-[#DC2626]',
      sidebarFooterClass: 'bg-[#450A0A]/80 border-white/20',
      sidebarSubtextClass: 'text-red-100/85',
      loginHeroOverlayClass:
        'bg-gradient-to-t from-[#450A0A]/95 via-[#991B1B]/72 to-[#DC2626]/40',
      loginCardBorderClass: 'ring-1 ring-red-200/80',
      loginTabActiveClass: 'bg-[#DC2626] text-white',
      palette: {
        primary: '#FFFFFF',
        secondary: '#FDE68A',
        tertiary: '#FCA5A5',
        light: '#FFFFFF',
        accent: '#DC2626',
      },
      routeCopy: buildGenericRouteCopy(
        `Dirgahayu RI ke-${riAge}`,
        '17 Agustus',
        [
          'bg-gradient-to-r from-[#B91C1C] via-[#DC2626] to-[#7F1D1D]',
          'bg-gradient-to-r from-[#991B1B] via-[#B91C1C] to-[#450A0A]',
          'bg-gradient-to-r from-[#7F1D1D] via-[#991B1B] to-[#1E3A8A]',
          'bg-gradient-to-r from-[#DC2626] via-[#991B1B] to-[#7F1D1D]',
          'bg-gradient-to-r from-[#450A0A] via-[#7F1D1D] to-[#991B1B]',
          'bg-gradient-to-r from-[#991B1B] via-[#DC2626] to-[#991B1B]',
          'bg-gradient-to-r from-[#7F1D1D] via-[#B91C1C] to-[#450A0A]',
        ],
        'border-white/35',
        'Merdeka! Bersatu, melayani sepenuh hati, dan terus melangkah maju.'
      ),
    };
  }

  // 7. Hari Ibu (22 Des)
  if (month === 12 && day >= 21 && day <= 22) {
    return {
      id: `hari-ibu-${year}`,
      motif: 'hariibu',
      yearLabel: String(year),
      title: 'Selamat Hari Ibu',
      subtitle: 'Terima kasih atas kasih sayang, doa, dan dedikasi tanpa batas para ibu hebat.',
      badgeText: 'Hari Ibu',
      sidebarChip: 'Hari Ibu',
      bannerBgClass: 'bg-gradient-to-r from-[#831843] via-[#BE185D] to-[#9D174D]',
      bannerBorderClass: 'border-pink-200/40',
      titleClass: 'text-pink-100',
      subtitleClass: 'text-pink-50/95',
      badgeClass: 'bg-white/15 text-pink-50 border border-pink-200/40',
      accentGradientStyle: 'linear-gradient(90deg, #EC4899 0%, #FDE68A 50%, #EC4899 100%)',
      sidebarBgClass: 'bg-gradient-to-b from-[#9D174D] via-[#831843] to-[#500724]',
      sidebarActiveClass:
        'bg-gradient-to-r from-pink-200 to-rose-100 text-pink-950 font-bold shadow-md',
      sidebarActiveIconClass: 'text-pink-900',
      sidebarFooterClass: 'bg-[#500724]/80 border-pink-200/20',
      sidebarSubtextClass: 'text-pink-100/85',
      loginHeroOverlayClass:
        'bg-gradient-to-t from-[#500724]/95 via-[#9D174D]/72 to-[#BE185D]/40',
      loginCardBorderClass: 'ring-1 ring-pink-200/70',
      loginTabActiveClass: 'bg-[#BE185D] text-white',
      palette: {
        primary: '#FBCFE8',
        secondary: '#FDE68A',
        tertiary: '#F472B6',
        light: '#FFFFFF',
        accent: '#BE185D',
      },
      routeCopy: buildGenericRouteCopy(
        'Selamat Hari Ibu',
        'Hari Ibu',
        [
          'bg-gradient-to-r from-[#831843] via-[#BE185D] to-[#9D174D]',
          'bg-gradient-to-r from-[#9D174D] via-[#DB2777] to-[#831843]',
          'bg-gradient-to-r from-[#500724] via-[#831843] to-[#9D174D]',
          'bg-gradient-to-r from-[#BE185D] via-[#9D174D] to-[#500724]',
          'bg-gradient-to-r from-[#500724] via-[#9D174D] to-[#831843]',
          'bg-gradient-to-r from-[#9D174D] via-[#BE185D] to-[#500724]',
          'bg-gradient-to-r from-[#831843] via-[#BE185D] to-[#4C0519]',
        ],
        'border-pink-200/40',
        'Penghargaan setinggi-tingginya untuk cinta & kekuatan para ibu.'
      ),
    };
  }

  // 8. Hari Raya Natal (23–26 Des)
  if (month === 12 && day >= 23 && day <= 26) {
    return {
      id: `natal-${year}`,
      motif: 'natal',
      yearLabel: String(year),
      title: 'Selamat Hari Raya Natal',
      subtitle: 'Semoga damai, sukacita, dan kehangatan senantiasa menyertai Anda dan keluarga.',
      badgeText: 'Edisi Natal',
      sidebarChip: 'Edisi Natal',
      bannerBgClass: 'bg-gradient-to-r from-[#14532D] via-[#166534] to-[#7F1D1D]',
      bannerBorderClass: 'border-amber-200/40',
      titleClass: 'text-amber-200',
      subtitleClass: 'text-emerald-50/95',
      badgeClass: 'bg-red-500/30 text-amber-100 border border-amber-200/40',
      accentGradientStyle: 'linear-gradient(90deg, #15803D 0%, #FBBF24 50%, #DC2626 100%)',
      sidebarBgClass: 'bg-gradient-to-b from-[#14532D] via-[#166534] to-[#052E16]',
      sidebarActiveClass:
        'bg-gradient-to-r from-red-600 to-rose-600 text-white font-bold shadow-md ring-1 ring-amber-200/50',
      sidebarActiveIconClass: 'text-amber-200',
      sidebarFooterClass: 'bg-[#052E16]/80 border-amber-200/20',
      sidebarSubtextClass: 'text-emerald-100/85',
      loginHeroOverlayClass:
        'bg-gradient-to-t from-[#052E16]/95 via-[#14532D]/78 to-[#7F1D1D]/45',
      loginCardBorderClass: 'ring-1 ring-emerald-200/70',
      loginTabActiveClass: 'bg-[#15803D] text-white',
      palette: {
        primary: '#FDE68A',
        secondary: '#4ADE80',
        tertiary: '#FCA5A5',
        light: '#FFFFFF',
        accent: '#DC2626',
      },
      routeCopy: buildGenericRouteCopy(
        'Selamat Hari Raya Natal',
        'Natal',
        [
          'bg-gradient-to-r from-[#14532D] via-[#166534] to-[#7F1D1D]',
          'bg-gradient-to-r from-[#052E16] via-[#15803D] to-[#14532D]',
          'bg-gradient-to-r from-[#7F1D1D] via-[#991B1B] to-[#14532D]',
          'bg-gradient-to-r from-[#166534] via-[#14532D] to-[#052E16]',
          'bg-gradient-to-r from-[#052E16] via-[#14532D] to-[#7F1D1D]',
          'bg-gradient-to-r from-[#15803D] via-[#166534] to-[#991B1B]',
          'bg-gradient-to-r from-[#14532D] via-[#7F1D1D] to-[#052E16]',
        ],
        'border-amber-200/40',
        'Damai, sukacita, dan kehangatan menyertai kita semua.'
      ),
    };
  }

  // 9. Tahun Baru (27 Des – 3 Jan) — Active right now (2026-12-27 -> Tahun Baru 2027)
  if ((month === 12 && day >= 27) || (month === 1 && day <= 3)) {
    const newYear = month === 12 ? year + 1 : year;
    const isEve = month === 12;
    return {
      id: `tahun-baru-${newYear}`,
      motif: 'newyear',
      yearLabel: String(newYear),
      title: isEve ? `Menyambut Tahun Baru ${newYear}` : `Selamat Tahun Baru ${newYear}`,
      subtitle: 'Semoga tahun yang baru penuh semangat, kelancaran rezeki, dan pencapaian terbaik.',
      badgeText: `Tahun Baru ${newYear}`,
      sidebarChip: `Tahun Baru ${newYear}`,
      bannerBgClass: 'bg-gradient-to-r from-[#0A1A44] via-[#172B6E] to-[#2E1065]',
      bannerBorderClass: 'border-amber-300/45',
      titleClass: 'text-amber-200',
      subtitleClass: 'text-blue-100/95',
      badgeClass: 'bg-amber-300/20 text-amber-100 border border-amber-300/45',
      accentGradientStyle:
        'linear-gradient(90deg, #0040C0 0%, #38BDF8 25%, #FBBF24 52%, #FDE68A 68%, #DC2626 100%)',
      sidebarBgClass: 'bg-gradient-to-b from-[#0C1D4A] via-[#131F52] to-[#1E103E]',
      sidebarActiveClass:
        'bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 text-[#0B193D] font-bold shadow-md shadow-amber-900/30',
      sidebarActiveIconClass: 'text-[#0B193D]',
      sidebarFooterClass: 'bg-[#090F26]/80 border-amber-300/20',
      sidebarSubtextClass: 'text-amber-100/80',
      loginHeroOverlayClass:
        'bg-gradient-to-t from-[#090F2B]/95 via-[#132158]/78 to-[#2E1065]/45',
      loginCardBorderClass: 'ring-1 ring-amber-200/75',
      loginTabActiveClass: 'bg-[#0040C0] text-white',
      palette: {
        primary: '#FBBF24',
        secondary: '#60A5FA',
        tertiary: '#F472B6',
        light: '#FEF3C7',
        accent: '#34D399',
      },
      isHoliday: true,
      riddle: {
        question: 'Apa yang punya ribuan kota, pulau, dan negara, tapi tak punya satu pun jalan raya?',
        answer: 'Peta! Seperti jaringan pengiriman TIKI yang siap menjangkau setiap titik hingga pelosok.',
        hint: 'Biasanya dibuka sebelum kirim paket jauh.',
      },
      routeCopy: {
        dashboard: {
          tag: `Edisi Spesial · ${newYear}`,
          title: isEve ? `Menyambut Tahun Baru ${newYear}` : `Selamat Tahun Baru ${newYear}`,
          subtitle: 'Langkah baru, semangat baru, dan capaian finansial terbaik untuk PT. TIKI IRHANA BERKAH.',
          bgClass: 'bg-gradient-to-r from-[#0A1944] via-[#1D3587] to-[#3B0764]',
          borderClass: 'border-amber-300/45',
        },
        daily: {
          tag: `Catatan Akhir Tahun`,
          title: isEve ? `Tutup Buku Harian Menuju ${newYear}` : `Awal Hari Pertama di ${newYear}`,
          subtitle: 'Merapikan setiap transaksi harian agar transisi tahun berjalan mulus & akurat.',
          bgClass: 'bg-gradient-to-r from-[#0F244F] via-[#0B4A8B] to-[#1E1B4B]',
          borderClass: 'border-sky-300/40',
        },
        utang: {
          tag: `Catatan Bersih · ${newYear}`,
          title: `Berbenah Utang Menuju ${newYear}`,
          subtitle: 'Pantau pinjaman dan pelunasan dengan tertib agar langkah ke tahun baru terasa ringan.',
          bgClass: 'bg-gradient-to-r from-[#0F2942] via-[#115E59] to-[#1E1B4B]',
          borderClass: 'border-teal-300/40',
        },
        corporate: {
          tag: `Sinergi Mitra · ${newYear}`,
          title: `Kemitraan Corporate Melesat di ${newYear}`,
          subtitle: 'Pelayanan makin cepat, barcode akurat, dan hubungan bisnis makin erat bersama mitra.',
          bgClass: 'bg-gradient-to-r from-[#172554] via-[#312E81] to-[#4C1D95]',
          borderClass: 'border-violet-300/40',
        },
        sub_agen: {
          tag: `Jaringan Sulteng · ${newYear}`,
          title: `Rute Sub Agen Bersinar di ${newYear}`,
          subtitle: 'Palu terhubung dengan 11 Sub Agen — melangkah serentak menyambut tahun penuh berkah.',
          bgClass: 'bg-gradient-to-r from-[#082F49] via-[#0F4C81] to-[#1E1B4B]',
          borderClass: 'border-cyan-300/40',
        },
        khusus: {
          tag: `Pos Strategis · ${newYear}`,
          title: `Komitmen & Amanah ${newYear}`,
          subtitle: 'Perencanaan operasional matang untuk menjaga ketahanan finansial cabang sepanjang tahun.',
          bgClass: 'bg-gradient-to-r from-[#111827] via-[#1E293B] to-[#451A03]',
          borderClass: 'border-amber-400/45',
        },
        monthly: {
          tag: `Kilas Bulan · ${newYear}`,
          title: isEve ? `Garis Finish Desember ${year}` : `Lembaran Awal Januari ${newYear}`,
          subtitle: 'Setiap hari adalah batu loncatan menuju target bulanan yang semakin gemilang.',
          bgClass: 'bg-gradient-to-r from-[#1E1B4B] via-[#3730A3] to-[#0C4A6E]',
          borderClass: 'border-indigo-300/40',
        },
        annual: {
          tag: `Kaleidoskop · ${year} → ${newYear}`,
          title: `Puncak Perjalanan ${year} & Visi Emas ${newYear}`,
          subtitle: 'Merayakan kerja keras sepanjang tahun dan siap mencetak rekor baru di tahun mendatang.',
          bgClass: 'bg-gradient-to-r from-[#090F2B] via-[#312E81] to-[#78350F]',
          borderClass: 'border-amber-300/50',
        },
      },
    };
  }

  // 10. Ramadhan
  if (hijri?.month === 9 && hijri.day >= 1 && hijri.day <= 27) {
    return {
      id: `ramadhan-${year}`,
      motif: 'ramadhan',
      yearLabel: String(year),
      title: 'Marhaban ya Ramadhan',
      subtitle: 'Selamat menunaikan ibadah puasa. Semoga penuh berkah, kelancaran, dan kebaikan.',
      badgeText: `Ramadhan ke-${hijri.day}`,
      sidebarChip: `Ramadhan`,
      bannerBgClass: 'bg-gradient-to-r from-[#064E3B] via-[#065F46] to-[#0F3D3E]',
      bannerBorderClass: 'border-amber-300/35',
      titleClass: 'text-amber-200',
      subtitleClass: 'text-emerald-50/95',
      badgeClass: 'bg-amber-300/20 text-amber-100 border border-amber-200/35',
      accentGradientStyle: 'linear-gradient(90deg, #047857 0%, #FBBF24 50%, #047857 100%)',
      sidebarBgClass: 'bg-gradient-to-b from-[#064E3B] via-[#0F3D3E] to-[#022C22]',
      sidebarActiveClass:
        'bg-gradient-to-r from-amber-300 to-yellow-200 text-emerald-950 font-bold shadow-md',
      sidebarActiveIconClass: 'text-emerald-950',
      sidebarFooterClass: 'bg-[#022C22]/80 border-amber-200/20',
      sidebarSubtextClass: 'text-emerald-100/85',
      loginHeroOverlayClass:
        'bg-gradient-to-t from-[#022C22]/95 via-[#064E3B]/75 to-[#0F3D3E]/45',
      loginCardBorderClass: 'ring-1 ring-emerald-200/70',
      loginTabActiveClass: 'bg-[#047857] text-white',
      palette: {
        primary: '#FDE68A',
        secondary: '#34D399',
        tertiary: '#FBBF24',
        light: '#FFFFFF',
        accent: '#047857',
      },
      routeCopy: buildGenericRouteCopy(
        'Marhaban ya Ramadhan',
        `Ramadhan`,
        [
          'bg-gradient-to-r from-[#064E3B] via-[#065F46] to-[#0F3D3E]',
          'bg-gradient-to-r from-[#0F3D3E] via-[#047857] to-[#022C22]',
          'bg-gradient-to-r from-[#022C22] via-[#065F46] to-[#134E4A]',
          'bg-gradient-to-r from-[#047857] via-[#0F766E] to-[#064E3B]',
          'bg-gradient-to-r from-[#022C22] via-[#0F3D3E] to-[#065F46]',
          'bg-gradient-to-r from-[#065F46] via-[#047857] to-[#115E59]',
          'bg-gradient-to-r from-[#022C22] via-[#064E3B] to-[#78350F]',
        ],
        'border-amber-300/35',
        'Semoga setiap langkah dan ibadah di bulan suci ini penuh berkah.'
      ),
    };
  }

  // 11. Paskah
  if (isWithin(PASKAH_DATES[year], now, 2, 1)) {
    return {
      id: `paskah-${year}`,
      motif: 'paskah',
      yearLabel: String(year),
      title: 'Selamat Hari Raya Paskah',
      subtitle: 'Damai dan pengharapan baru untuk seluruh rekan dan keluarga.',
      badgeText: 'Paskah',
      sidebarChip: 'Paskah',
      bannerBgClass: 'bg-gradient-to-r from-[#4C1D95] via-[#6D28D9] to-[#4338CA]',
      bannerBorderClass: 'border-amber-200/40',
      titleClass: 'text-amber-100',
      subtitleClass: 'text-violet-100/95',
      badgeClass: 'bg-white/15 text-violet-50 border border-white/30',
      accentGradientStyle: 'linear-gradient(90deg, #8B5CF6 0%, #FDE68A 50%, #38BDF8 100%)',
      sidebarBgClass: 'bg-gradient-to-b from-[#4C1D95] via-[#3730A3] to-[#1E1B4B]',
      sidebarActiveClass: 'bg-amber-200 text-indigo-950 font-bold shadow-md',
      sidebarActiveIconClass: 'text-indigo-950',
      sidebarFooterClass: 'bg-[#1E1B4B]/80 border-white/20',
      sidebarSubtextClass: 'text-violet-100/85',
      loginHeroOverlayClass:
        'bg-gradient-to-t from-[#1E1B4B]/95 via-[#4C1D95]/75 to-[#6D28D9]/40',
      loginCardBorderClass: 'ring-1 ring-violet-200/70',
      loginTabActiveClass: 'bg-[#6D28D9] text-white',
      palette: {
        primary: '#FDE68A',
        secondary: '#C4B5FD',
        tertiary: '#7DD3FC',
        light: '#FFFFFF',
        accent: '#6D28D9',
      },
      routeCopy: buildGenericRouteCopy(
        'Selamat Hari Raya Paskah',
        'Paskah',
        [
          'bg-gradient-to-r from-[#4C1D95] via-[#6D28D9] to-[#4338CA]',
          'bg-gradient-to-r from-[#3730A3] via-[#5B21B6] to-[#1E1B4B]',
          'bg-gradient-to-r from-[#1E1B4B] via-[#4C1D95] to-[#0C4A6E]',
          'bg-gradient-to-r from-[#5B21B6] via-[#4338CA] to-[#312E81]',
          'bg-gradient-to-r from-[#1E1B4B] via-[#3730A3] to-[#4C1D95]',
          'bg-gradient-to-r from-[#4C1D95] via-[#4338CA] to-[#1E1B4B]',
          'bg-gradient-to-r from-[#1E1B4B] via-[#6D28D9] to-[#0F766E]',
        ],
        'border-amber-200/35',
        'Damai, sukacita, dan pengharapan baru menyertai kita semua.'
      ),
    };
  }

  // 12. Hari Besar Islam Lainnya
  const islamicMeta =
    hijri?.month === 1 && hijri.day <= 2
      ? { id: `muharram-${year}`, title: 'Selamat Tahun Baru Islam', badge: '1 Muharram' }
      : hijri?.month === 3 && hijri.day >= 11 && hijri.day <= 13
        ? { id: `maulid-${year}`, title: 'Maulid Nabi Muhammad SAW', badge: 'Maulid Nabi' }
        : hijri?.month === 7 && hijri.day >= 26 && hijri.day <= 28
          ? { id: `isra-miraj-${year}`, title: "Isra Mi'raj Nabi Muhammad SAW", badge: "Isra Mi'raj" }
          : null;

  if (islamicMeta) {
    return {
      id: islamicMeta.id,
      motif: 'islami',
      yearLabel: String(year),
      title: islamicMeta.title,
      subtitle: 'Semoga keberkahan, kedamaian, dan amanah senantiasa menyertai langkah kita.',
      badgeText: islamicMeta.badge,
      sidebarChip: islamicMeta.badge,
      bannerBgClass: 'bg-gradient-to-r from-[#0F766E] via-[#047857] to-[#134E4A]',
      bannerBorderClass: 'border-amber-300/40',
      titleClass: 'text-amber-200',
      subtitleClass: 'text-emerald-50/95',
      badgeClass: 'bg-amber-300/20 text-amber-100 border border-amber-200/35',
      accentGradientStyle: 'linear-gradient(90deg, #0D9488 0%, #FBBF24 50%, #059669 100%)',
      sidebarBgClass: 'bg-gradient-to-b from-[#0F766E] via-[#065F46] to-[#042F2E]',
      sidebarActiveClass: 'bg-amber-300 text-teal-950 font-bold shadow-md',
      sidebarActiveIconClass: 'text-teal-950',
      sidebarFooterClass: 'bg-[#042F2E]/80 border-amber-200/20',
      sidebarSubtextClass: 'text-teal-100/85',
      loginHeroOverlayClass:
        'bg-gradient-to-t from-[#042F2E]/95 via-[#0F766E]/75 to-[#065F46]/45',
      loginCardBorderClass: 'ring-1 ring-teal-200/70',
      loginTabActiveClass: 'bg-[#0F766E] text-white',
      palette: {
        primary: '#FDE68A',
        secondary: '#2DD4BF',
        tertiary: '#FEF3C7',
        light: '#FFFFFF',
        accent: '#0D9488',
      },
      routeCopy: buildGenericRouteCopy(
        islamicMeta.title,
        islamicMeta.badge,
        [
          'bg-gradient-to-r from-[#0F766E] via-[#047857] to-[#134E4A]',
          'bg-gradient-to-r from-[#065F46] via-[#0D9488] to-[#042F2E]',
          'bg-gradient-to-r from-[#042F2E] via-[#0F766E] to-[#1E3A8A]',
          'bg-gradient-to-r from-[#0D9488] via-[#059669] to-[#134E4A]',
          'bg-gradient-to-r from-[#042F2E] via-[#134E4A] to-[#065F46]',
          'bg-gradient-to-r from-[#0F766E] via-[#065F46] to-[#042F2E]',
          'bg-gradient-to-r from-[#042F2E] via-[#047857] to-[#78350F]',
        ],
        'border-amber-300/35',
        'Semoga keberkahan dan semangat amanah selalu menyertai kita.'
      ),
    };
  }

  // 13. Hari Sumpah Pemuda (28 Okt)
  if (month === 10 && day >= 27 && day <= 29) {
    return {
      id: `sumpah-pemuda-${year}`,
      motif: 'sumpahpemuda',
      yearLabel: String(year),
      title: 'Selamat Hari Sumpah Pemuda',
      subtitle: 'Satu Nusa, Satu Bangsa, Satu Bahasa — semangat bersatu untuk terus maju.',
      badgeText: '28 Oktober',
      sidebarChip: 'Sumpah Pemuda',
      bannerBgClass: 'bg-gradient-to-r from-[#7F1D1D] via-[#991B1B] to-[#1E3A8A]',
      bannerBorderClass: 'border-amber-300/40',
      titleClass: 'text-amber-200',
      subtitleClass: 'text-red-50/95',
      badgeClass: 'bg-white/15 text-white border border-white/30',
      accentGradientStyle: 'linear-gradient(90deg, #DC2626 0%, #FBBF24 50%, #1D4ED8 100%)',
      sidebarBgClass: 'bg-gradient-to-b from-[#7F1D1D] via-[#450A0A] to-[#1E1B4B]',
      sidebarActiveClass: 'bg-amber-300 text-slate-950 font-bold shadow-md',
      sidebarActiveIconClass: 'text-slate-950',
      sidebarFooterClass: 'bg-[#0F172A]/80 border-amber-200/20',
      sidebarSubtextClass: 'text-red-100/85',
      loginHeroOverlayClass:
        'bg-gradient-to-t from-[#1E1B4B]/95 via-[#7F1D1D]/72 to-[#1E3A8A]/45',
      loginCardBorderClass: 'ring-1 ring-amber-200/70',
      loginTabActiveClass: 'bg-[#991B1B] text-white',
      palette: {
        primary: '#FDE68A',
        secondary: '#FCA5A5',
        tertiary: '#93C5FD',
        light: '#FFFFFF',
        accent: '#DC2626',
      },
      routeCopy: buildGenericRouteCopy(
        'Selamat Hari Sumpah Pemuda',
        '28 Oktober',
        [
          'bg-gradient-to-r from-[#7F1D1D] via-[#991B1B] to-[#1E3A8A]',
          'bg-gradient-to-r from-[#991B1B] via-[#7F1D1D] to-[#1E1B4B]',
          'bg-gradient-to-r from-[#1E3A8A] via-[#7F1D1D] to-[#450A0A]',
          'bg-gradient-to-r from-[#7F1D1D] via-[#1E3A8A] to-[#0F172A]',
          'bg-gradient-to-r from-[#450A0A] via-[#7F1D1D] to-[#1E1B4B]',
          'bg-gradient-to-r from-[#991B1B] via-[#1E3A8A] to-[#312E81]',
          'bg-gradient-to-r from-[#450A0A] via-[#991B1B] to-[#1E3A8A]',
        ],
        'border-amber-300/35',
        'Satu semangat, satu karya, melangkah bersama memajukan bangsa.'
      ),
    };
  }

  // 14. Hari Pahlawan (10 Nov)
  if (month === 11 && day >= 9 && day <= 11) {
    return {
      id: `hari-pahlawan-${year}`,
      motif: 'pahlawan',
      yearLabel: String(year),
      title: 'Selamat Hari Pahlawan',
      subtitle: 'Mengenang jasa para pahlawan dan meneruskan semangat pengabdian dalam berkarya.',
      badgeText: '10 November',
      sidebarChip: 'Hari Pahlawan',
      bannerBgClass: 'bg-gradient-to-r from-[#451A03] via-[#9A3412] to-[#7F1D1D]',
      bannerBorderClass: 'border-amber-300/40',
      titleClass: 'text-amber-200',
      subtitleClass: 'text-amber-50/95',
      badgeClass: 'bg-amber-300/20 text-amber-100 border border-amber-200/35',
      accentGradientStyle: 'linear-gradient(90deg, #B45309 0%, #FBBF24 50%, #DC2626 100%)',
      sidebarBgClass: 'bg-gradient-to-b from-[#7C2D12] via-[#451A03] to-[#1C1917]',
      sidebarActiveClass: 'bg-amber-300 text-amber-950 font-bold shadow-md',
      sidebarActiveIconClass: 'text-amber-950',
      sidebarFooterClass: 'bg-[#1C1917]/80 border-amber-300/20',
      sidebarSubtextClass: 'text-amber-100/85',
      loginHeroOverlayClass:
        'bg-gradient-to-t from-[#1C1917]/95 via-[#7C2D12]/72 to-[#9A3412]/40',
      loginCardBorderClass: 'ring-1 ring-amber-200/70',
      loginTabActiveClass: 'bg-[#9A3412] text-white',
      palette: {
        primary: '#FBBF24',
        secondary: '#FB923C',
        tertiary: '#FCA5A5',
        light: '#FEF3C7',
        accent: '#DC2626',
      },
      routeCopy: buildGenericRouteCopy(
        'Selamat Hari Pahlawan',
        '10 November',
        [
          'bg-gradient-to-r from-[#451A03] via-[#9A3412] to-[#7F1D1D]',
          'bg-gradient-to-r from-[#7C2D12] via-[#B45309] to-[#451A03]',
          'bg-gradient-to-r from-[#1C1917] via-[#7F1D1D] to-[#9A3412]',
          'bg-gradient-to-r from-[#9A3412] via-[#7C2D12] to-[#1C1917]',
          'bg-gradient-to-r from-[#1C1917] via-[#451A03] to-[#7F1D1D]',
          'bg-gradient-to-r from-[#7C2D12] via-[#9A3412] to-[#451A03]',
          'bg-gradient-to-r from-[#451A03] via-[#7F1D1D] to-[#1C1917]',
        ],
        'border-amber-300/40',
        'Meneruskan semangat juang dan dedikasi terbaik dalam berkarya.'
      ),
    };
  }

  return getMonthlyTheme(dateInput);
}
