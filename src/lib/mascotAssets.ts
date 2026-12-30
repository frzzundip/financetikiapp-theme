import type { HolidayMotif, HolidayRouteKey, HolidayTheme } from './holidayTheme';

export type MascotSlot = 'banner' | 'login' | 'footer' | 'riddle' | 'sidebar';

const MASCOT_FILE = (numOrSlug: number | string) => `/assets/mascot/mas_tiki_${numOrSlug}.png`;

/**
 * Maps each major holiday motif (or its explicit yearly fontStyle variant)
 * to an expressive Google Display Font class.
 * Normal monthly themes intentionally keep the crisp default Plus Jakarta Sans.
 */
export function getHolidayTitleFontClass(theme: HolidayTheme | null): string {
  if (!theme || theme.isHoliday === false) return '';

  // Honor explicit yearly fontStyle variant when provided by the holiday catalog
  if (theme.fontStyle) {
    switch (theme.fontStyle) {
      case 'cinzel':
        return 'font-holiday-cinzel';
      case 'playfair':
        return 'font-holiday-playfair';
      case 'playfair-italic':
        return 'font-holiday-playfair italic';
      case 'righteous':
        return 'font-holiday-righteous';
      case 'fredoka':
        return 'font-holiday-fredoka';
      case 'script':
        return 'font-holiday-script';
      case 'serif':
        return 'font-holiday-serif';
      default:
        break;
    }
  }

  const motif: HolidayMotif = theme.motif;
  switch (motif) {
    case 'newyear':
    case 'waisak':
    case 'pancasila':
    case 'darmasamudra':
      return 'font-holiday-cinzel';
    case 'lebaran':
    case 'ramadhan':
    case 'iduladha':
    case 'islami':
    case 'maulid':
    case 'isramikraj':
    case 'batik':
    case 'buku':
    case 'pers':
      return 'font-holiday-playfair';
    case 'natal':
    case 'hariibu':
    case 'nyepi':
    case 'kartini':
    case 'keluarga':
    case 'lansia':
    case 'paskah':
    case 'jumatagung':
    case 'kenaikan':
      return 'font-holiday-playfair italic';
    case 'valentine':
      return 'font-holiday-script';
    case 'tritura':
    case 'kesaktian':
    case 'veteran':
    case 'kejaksaan':
    case 'tni':
      return 'font-holiday-serif';
    case 'hutri':
    case 'hut_tiki':
    case 'sumpahpemuda':
    case 'pahlawan':
    case 'buruh':
    case 'kebangkitan':
    case 'pramuka':
    case 'pekerja':
    case 'pasarmodal':
      return 'font-holiday-righteous';
    case 'imlek':
    case 'gizi':
    case 'tani':
    case 'dokter':
    case 'bidan':
    case 'pmi':
    case 'guru':
      return 'font-holiday-fredoka';
    default:
      return '';
  }
}

/**
 * Official 3D Mas TIKI PNG resolver tailored to:
 * - Active major holiday costume (custom Batik, HUT TIKI, Natal, Guru, Dokter, TNI + official library poses)
 * - Active monthly theme (sprout April, flying hero May, speedboat July, flag August, etc.)
 * - Active menu route & slot (balanced placement across every page)
 */
export function getMascotSrcForTheme(
  theme: HolidayTheme | null,
  route: HolidayRouteKey = 'dashboard',
  slot: MascotSlot = 'banner'
): string {
  if (slot === 'riddle') {
    return MASCOT_FILE(25); // Thinking / explaining Mas TIKI 3D
  }

  const isHoliday = Boolean(theme && theme.isHoliday !== false);
  const motif = theme?.motif;

  // Holiday-priority 3D Mas TIKI costumes for hero/login/footer slots
  if (isHoliday && motif) {
    const holidayCostume: Partial<Record<HolidayMotif, number | string>> = {
      // Custom generated transparent 3D holiday costumes
      batik: 'batik',
      kartini: 'batik',
      hut_tiki: 'hut_tiki',
      natal: 'natal',
      guru: 'guru',
      buku: 'guru',
      dokter: 'dokter',
      bidan: 'dokter',
      pmi: 'dokter',
      tni: 'tni',
      veteran: 'tni',
      kejaksaan: 'tni',
      // Official TIKI 3D mascot library costumes
      lebaran: 5,        // Baju koko putih salam
      ramadhan: 5,
      iduladha: 5,
      islami: 5,
      maulid: 5,
      isramikraj: 5,
      imlek: 13,         // Changshan merah-emas Imlek
      nyepi: 32,         // Adat Bali / udeng putih
      hutri: 34,         // Bendera Merah Putih
      pancasila: 34,
      kebangkitan: 34,
      kesaktian: 34,
      sumpahpemuda: 42,  // Seragam Pramuka
      pramuka: 42,
      darmasamudra: 23,  // Speedboat / maritim
      tani: 3,           // Pegang tunas hijau
      gizi: 3,
      paskah: 3,
      pasarmodal: 22,    // Formal dinamis / profesional
      pekerja: 22,
      buruh: 22,
      pers: 25,          // Editorial berpikir
      tritura: 25,
      pahlawan: 18,      // Rompi merah gagah
      hariibu: 16,       // Biru formal santun
      valentine: 16,
      keluarga: 16,
      lansia: 16,
      jumatagung: 16,
      kenaikan: 16,
      waisak: 16,
      newyear: 38,       // Mobil balap + bendera finish Tahun Baru
    };

    if (slot === 'login') {
      return MASCOT_FILE(holidayCostume[motif] ?? 41);
    }
    if (slot === 'footer') {
      return MASCOT_FILE(motif === 'newyear' ? 40 : (holidayCostume[motif] ?? 1));
    }
    if (slot === 'banner' && (route === 'dashboard' || route === 'annual')) {
      return MASCOT_FILE(holidayCostume[motif] ?? 1);
    }
  }

  // Login & footer for normal monthly themes
  if (slot === 'login') {
    return MASCOT_FILE(41); // Megaphone welcoming pose
  }
  if (slot === 'footer') {
    if (motif === 'jul_maritime') return MASCOT_FILE(23);
    if (motif === 'aug_archipelago') return MASCOT_FILE(34);
    if (motif === 'dec_yearend') return MASCOT_FILE(38);
    if (motif === 'may_express') return MASCOT_FILE(29);
    return MASCOT_FILE(1);
  }

  // Route-specific balanced 3D poses so EVERY menu feels distinct & authentic
  switch (route) {
    case 'dashboard':
      if (motif === 'jan_newstart') return MASCOT_FILE(1);
      if (motif === 'feb_connect') return MASCOT_FILE(7);
      if (motif === 'mar_nusantara') return MASCOT_FILE(20);
      if (motif === 'apr_pelosok') return MASCOT_FILE(3);
      if (motif === 'may_express') return MASCOT_FILE(29);
      if (motif === 'jun_midyear') return MASCOT_FILE(22);
      if (motif === 'jul_maritime') return MASCOT_FILE(23);
      if (motif === 'aug_archipelago') return MASCOT_FILE(34);
      if (motif === 'sep_harvest') return MASCOT_FILE(24);
      if (motif === 'oct_global') return MASCOT_FILE(20);
      if (motif === 'nov_mountain') return MASCOT_FILE(17);
      if (motif === 'dec_yearend') return MASCOT_FILE(38);
      return MASCOT_FILE(7);

    case 'daily':
      return MASCOT_FILE(19); // Riding TIKI scooter!

    case 'utang':
      return MASCOT_FILE(4); // Holding two balanced boxes!

    case 'corporate':
      return MASCOT_FILE(21); // Driving TIKI cargo truck!

    case 'cod':
      return MASCOT_FILE(19); // Riding TIKI courier scooter!

    case 'sub_agen':
      return motif === 'jul_maritime' ? MASCOT_FILE(23) : MASCOT_FILE(12); // TIKI trolley box / speedboat

    case 'khusus':
      return motif === 'jun_midyear' ? MASCOT_FILE(22) : MASCOT_FILE(14); // Blue uniform + walkie talkie

    case 'monthly':
      return MASCOT_FILE(20); // Flying TIKI airplane!

    case 'annual':
      return MASCOT_FILE(40); // F1 checkered flag & speedometer ramp!

    case 'settings':
      return MASCOT_FILE(16); // Blue formal pose

    case 'guide':
      return MASCOT_FILE(25); // Explaining / thinking Mas TIKI 3D

    case 'trash':
      return MASCOT_FILE(16);
  }
}

export interface MenuMascotPlacement {
  side: 'left' | 'right';
  animClass: string;
}

/**
 * Assigns subtle, varied mascot side placement & motion per menu
 * so every screen feels balanced and thoughtfully arranged without clutter.
 */
export function getMenuMascotPlacement(route: HolidayRouteKey): MenuMascotPlacement {
  switch (route) {
    case 'utang':
    case 'sub_agen':
      return { side: 'left', animClass: 'tiki-mascot-bob' };
    case 'daily':
      return { side: 'right', animClass: 'tiki-scooter-glide' };
    case 'monthly':
      return { side: 'right', animClass: 'tiki-plane-arc' };
    case 'annual':
      return { side: 'right', animClass: 'tiki-pop-pulse' };
    case 'corporate':
    case 'cod':
      return { side: 'right', animClass: 'tiki-scooter-glide' };
    case 'khusus':
      return { side: 'left', animClass: 'tiki-mascot-bob' };
    case 'dashboard':
    default:
      return { side: 'right', animClass: 'tiki-mascot-bob' };
  }
}

/**
 * Official TIKI sub-brand ornament stickers from the user's Drive folder.
 * Shown tastefully in the bottom showcase strip only (never crowding data tables).
 */
export function getThemeOrnaments(theme: HolidayTheme | null): Array<{ src: string; alt: string }> {
  const all = {
    sobatiki: { src: '/assets/ornaments/sobatiki.png', alt: 'SobaTIKI' },
    jempol: { src: '/assets/ornaments/jempol.png', alt: 'TIKI Jempol' },
    serlok: { src: '/assets/ornaments/serlok.png', alt: 'TIKI Serlok' },
    cod: { src: '/assets/ornaments/cod.png', alt: 'TIKI COD' },
    froozy: { src: '/assets/ornaments/froozy.png', alt: 'TIKI Froozy' },
    berbagi: { src: '/assets/ornaments/berbagi.png', alt: 'TIKI Budayakan Berbagi' },
    tirex: { src: '/assets/ornaments/tirex.png', alt: 'TIKI TiREX' },
  };

  if (theme?.isHoliday !== false) {
    // Richer ornament selection during major holidays
    if (theme?.motif === 'ramadhan' || theme?.motif === 'lebaran' || theme?.motif === 'iduladha') {
      return [all.berbagi, all.sobatiki, all.jempol, all.cod];
    }
    return [all.sobatiki, all.jempol, all.serlok, all.cod];
  }

  // Subtle, calm 2-3 ornaments for normal monthly themes
  if (theme?.motif === 'jan_newstart' || theme?.motif === 'jun_midyear') {
    return [all.froozy, all.sobatiki];
  }
  if (theme?.motif === 'apr_pelosok' || theme?.motif === 'nov_mountain') {
    return [all.tirex, all.jempol];
  }
  return [all.sobatiki, all.serlok];
}
