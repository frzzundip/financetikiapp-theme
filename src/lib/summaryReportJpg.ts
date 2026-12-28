import { EXPENSE_PIE_COLORS, getCategorySortRank } from '../types/finance';
import { formatRupiah, getLocalTimeZoneId, getLocalTimezoneLabel } from './formatters';
import type { HolidayRouteKey } from './holidayTheme';
import {
  drawThemedReportFooter,
  drawThemedReportHeader,
  loadReportAssets,
  REPORT_MONO,
  REPORT_SANS,
  resolveReportCanvasPalette,
} from './reportCanvasTheme';

export interface SummaryPeriodRow {
  label: string;
  count: number;
  pemasukan: number;
  pengeluaran: number;
  saldo: number;
}

export interface SummaryCategoryRow {
  category: string;
  count: number;
  pemasukan: number;
  pengeluaran: number;
}

export interface SummaryReportJpgPayload {
  fileName: string; // e.g., REKAP_BULANAN_DESEMBER_2026.jpg
  docBadge: string; // e.g., REKAPITULASI BULANAN
  titleText: string; // e.g., Desember 2026
  periodTableTitle: string; // e.g., RINCIAN HARIAN
  periodColHeader: string; // e.g., Tanggal / Bulan
  periodRows: SummaryPeriodRow[];
  categoryRows: SummaryCategoryRow[];
  totalPemasukan: number;
  totalPengeluaran: number;
  saldoBersih: number;
  saldoTunai: number;
  saldoNonTunai: number;
  tikikuTransfer: number;
  tikikuQris: number;
  corporateTotal: number;
  corporatePaid?: number;
  corporateUnpaid?: number;
  pinjamanMasuk?: number;
  pembayaranUtang?: number;
  saldoUtang?: number;
  unpaidDebtCount?: number;
  totalEntries: number;
  latestUpdateLabel: string;
  latestUpdatedBy: string;
  themeDateISO?: string;
  routeKey?: HolidayRouteKey;
}

// A4 Landscape proportions (297mm x 210mm) at ~200 DPI
const PAGE_W = 2338;
const BASE_PAGE_H = 1654;
const PAD_X = 88;
const CONTENT_W = PAGE_W - PAD_X * 2;

function drawRoundedRect(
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

function clipText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  const clean = text.trim();
  if (ctx.measureText(clean).width <= maxWidth) return clean;
  let clipped = clean;
  while (clipped.length > 0 && ctx.measureText(`${clipped}…`).width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return `${clipped}…`;
}

function formatNowLocalTz(): string {
  const tzId = getLocalTimeZoneId();
  const tzLabel = getLocalTimezoneLabel();
  try {
    const formatted = new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: tzId,
    })
      .format(new Date())
      .replace('.', ':');
    return `${formatted} ${tzLabel}`;
  } catch {
    return `${new Date().toLocaleString('id-ID')} ${tzLabel}`;
  }
}

export async function downloadSummaryReportAsJpg(
  payload: SummaryReportJpgPayload
): Promise<string> {
  if (document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Fallback system fonts
    }
  }

  const palette = resolveReportCanvasPalette(payload.themeDateISO, payload.routeKey || 'monthly');
  const { logoImg, mascotImg, isTransparentLogo } = await loadReportAssets(palette);

  const SANS = REPORT_SANS;
  const MONO = REPORT_MONO;

  // Precompute density so even 31 days or 40+ categories stay on 1 single A4 page
  const pRows = payload.periodRows;
  const pCount = Math.max(1, pRows.length);
  const sortedCategories = [...payload.categoryRows].sort((a, b) => {
    const ra = getCategorySortRank(a.category);
    const rb = getCategorySortRank(b.category);
    if (ra !== rb) return ra - rb;
    return a.category.localeCompare(b.category, 'id');
  });
  const cCount = Math.max(1, sortedCategories.length);
  const maxRowsEither = Math.max(pCount, cCount);
  const isDense = maxRowsEither > 22;
  const isUltraDense = maxRowsEither > 36;

  const headerStripH = isUltraDense ? 198 : isDense ? 216 : 236;
  const kpiY = headerStripH + (isUltraDense ? 18 : 26);
  const kpiH = isUltraDense ? 100 : isDense ? 112 : 124;
  const areaTop = kpiY + kpiH + (isUltraDense ? 20 : 28);
  const bottomFooterReserve = 74;
  const sectionTitleH = 30;
  const tableHeaderH = isUltraDense ? 42 : isDense ? 48 : 54;
  const tableFooterH = isUltraDense ? 46 : isDense ? 52 : 58;
  const baseMaxTableH = BASE_PAGE_H - areaTop - sectionTitleH - bottomFooterReserve;

  const MIN_ROW_H = 18;
  const pRowH = Math.max(MIN_ROW_H, Math.min(58, Math.floor((baseMaxTableH - tableHeaderH - tableFooterH) / pCount)));
  const pTableH = tableHeaderH + pCount * pRowH + tableFooterH;

  const expenseCats = sortedCategories
    .filter((c) => c.pengeluaran > 0)
    .sort((a, b) => b.pengeluaran - a.pengeluaran);
  const rawExpenseReserve = expenseCats.length > 0 && payload.totalPengeluaran > 0
    ? Math.min(isDense ? 240 : 340, 76 + expenseCats.length * (isDense ? 28 : 36))
    : 0;
  const maxCatTableBase = baseMaxTableH - (rawExpenseReserve > 0 ? rawExpenseReserve + 22 : 0);
  const cRowH = Math.max(MIN_ROW_H, Math.min(54, Math.floor((maxCatTableBase - tableHeaderH - tableFooterH) / cCount)));
  const cTableH = tableHeaderH + cCount * cRowH + tableFooterH;

  // Keep EXACTLY 1 A4 page unless mathematically impossible at MIN_ROW_H
  const neededPageH = areaTop + sectionTitleH + Math.max(pTableH, cTableH) + bottomFooterReserve;
  const PAGE_H = neededPageH > BASE_PAGE_H ? neededPageH : BASE_PAGE_H;
  const maxAreaH = PAGE_H - areaTop - bottomFooterReserve;
  const maxTableH = maxAreaH - sectionTitleH;
  void maxTableH;

  const canvas = document.createElement('canvas');
  canvas.width = PAGE_W;
  canvas.height = PAGE_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }

  // White A4 background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);

  // Subtle themed A4 Header
  const updateText = payload.latestUpdateLabel
    ? `Update terakhir: ${payload.latestUpdateLabel} · oleh ${payload.latestUpdatedBy}`
    : 'Belum ada pembaruan tersimpan pada periode ini';
  drawThemedReportHeader({
    ctx,
    pageW: PAGE_W,
    padX: PAD_X,
    headerH: headerStripH,
    palette,
    logoImg,
    mascotImg,
    isTransparentLogo,
    docBadge: payload.docBadge,
    titleText: payload.titleText,
    updateText,
    metaText: `Dokumen Keuangan Resmi · ${payload.totalEntries} entri laporan`,
  });

  // 6 Colored KPI Cards (aligned across Dashboard, Daily, Monthly, Annual, and Utang)
  const kpiGap = 14;
  const kpiW = (CONTENT_W - kpiGap * 5) / 6;
  const loanIn = payload.pinjamanMasuk || 0;
  const debtRepay = payload.pembayaranUtang || 0;
  const debtBalance = payload.saldoUtang || 0;
  const debtCount = payload.unpaidDebtCount || 0;

  const kpiCards = [
    {
      label: 'PEMASUKAN USAHA',
      value: formatRupiah(payload.totalPemasukan),
      sub:
        loanIn > 0
          ? `+ Pinjaman: ${formatRupiah(loanIn)}`
          : (payload.corporatePaid ?? 0) > 0
            ? `Termasuk Corp Lunas: ${formatRupiah(payload.corporatePaid ?? 0)}`
            : 'Tanpa piutang & utang',
      bg: '#EFF6FF',
      border: '#BFDBFE',
      accent: '#0040C0',
      valueColor: '#0040C0',
    },
    {
      label: 'TOTAL PENGELUARAN',
      value: formatRupiah(payload.totalPengeluaran),
      sub:
        debtRepay > 0
          ? `Bayar utang: ${formatRupiah(debtRepay)}`
          : `Saldo Kas: ${formatRupiah(payload.saldoBersih)}`,
      bg: '#FEF2F2',
      border: '#FECACA',
      accent: '#DC2626',
      valueColor: '#DC2626',
    },
    {
      label: 'SALDO TUNAI',
      value: formatRupiah(payload.saldoTunai),
      sub: 'Kas fisik di tangan',
      bg: payload.saldoTunai >= 0 ? '#ECFDF5' : '#FEF2F2',
      border: payload.saldoTunai >= 0 ? '#A7F3D0' : '#FECACA',
      accent: payload.saldoTunai >= 0 ? '#059669' : '#DC2626',
      valueColor: payload.saldoTunai >= 0 ? '#047857' : '#DC2626',
    },
    {
      label: 'SALDO NON-TUNAI',
      value: formatRupiah(payload.saldoNonTunai),
      sub:
        (payload.corporatePaid ?? 0) > 0
          ? 'Tf + QRIS + Corp Lunas'
          : `Tf: ${formatRupiah(payload.tikikuTransfer)} · QRIS: ${formatRupiah(payload.tikikuQris)}`,
      bg: '#EEF2FF',
      border: '#C7D2FE',
      accent: '#3730A3',
      valueColor: '#1E3A8A',
    },
    {
      label: 'TAGIHAN CORPORATE',
      value: formatRupiah(payload.corporateUnpaid ?? payload.corporateTotal),
      sub:
        (payload.corporatePaid ?? 0) > 0
          ? `Piutang · Lunas: ${formatRupiah(payload.corporatePaid!)}`
          : 'Piutang belum dibayar',
      bg: '#FFFBEB',
      border: '#FDE68A',
      accent: '#D97706',
      valueColor: '#B45309',
    },
    {
      label: 'SALDO UTANG',
      value: formatRupiah(debtBalance),
      sub: debtCount > 0 ? `${debtCount} belum lunas` : 'Tidak ada utang aktif',
      bg: debtBalance > 0 ? '#FFF1F2' : '#F8FAFC',
      border: debtBalance > 0 ? '#FECDD3' : '#E2E8F0',
      accent: debtBalance > 0 ? '#BE123C' : '#64748B',
      valueColor: debtBalance > 0 ? '#BE123C' : '#475569',
    },
  ];

  kpiCards.forEach((card, idx) => {
    const cx = PAD_X + idx * (kpiW + kpiGap);
    ctx.save();
    drawRoundedRect(ctx, cx, kpiY, kpiW, kpiH, 14);
    ctx.fillStyle = card.bg;
    ctx.fill();
    ctx.strokeStyle = card.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.clip();
    ctx.fillStyle = card.accent;
    ctx.fillRect(cx, kpiY, 8, kpiH);
    ctx.restore();

    const kpiScale = kpiH / 124;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#475569';
    ctx.font = `700 ${Math.max(10.5, Math.round(13 * kpiScale))}px ${SANS}`;
    ctx.fillText(card.label, cx + 18, kpiY + Math.round(18 * kpiScale));

    ctx.fillStyle = card.valueColor;
    ctx.font = `700 ${Math.max(18, Math.round(24 * kpiScale))}px ${MONO}`;
    ctx.fillText(clipText(ctx, card.value, kpiW - 30), cx + 18, kpiY + Math.round(48 * kpiScale));

    ctx.fillStyle = '#64748B';
    ctx.font = `500 ${Math.max(10.5, Math.round(12.5 * kpiScale))}px ${SANS}`;
    ctx.fillText(clipText(ctx, card.sub, kpiW - 28), cx + 18, kpiY + Math.round(90 * kpiScale));
  });

  // Two-Column Executive Layout below KPI Cards
  const colGap = 32;
  const leftW = Math.round(CONTENT_W * 0.56);
  const rightW = CONTENT_W - leftW - colGap;
  const rightX = PAD_X + leftW + colGap;

  // Section titles
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = palette.headerBg;
  ctx.font = `800 ${isUltraDense ? 16 : 19}px ${SANS}`;
  ctx.fillText(payload.periodTableTitle, PAD_X, areaTop);
  ctx.fillText('REKAPITULASI PER KATEGORI (TERURUT)', rightX, areaTop);

  const tableTop = areaTop + sectionTitleH;

  // Helper to draw accounting Rp cell (Rp left, number right)
  const drawRpCell = (
    x: number,
    w: number,
    midY: number,
    value: number,
    color: string,
    font: string,
    showZeroDash = false
  ) => {
    ctx.font = font;
    if (showZeroDash && value === 0) {
      ctx.fillStyle = '#CBD5E1';
      ctx.textAlign = 'right';
      ctx.fillText('—', x + w - 16, midY);
      return;
    }
    const isNeg = value < 0;
    const text = isNeg
      ? `-${Math.abs(Math.round(value)).toLocaleString('id-ID')}`
      : Math.round(value).toLocaleString('id-ID');
    ctx.fillStyle = color;
    ctx.textAlign = 'left';
    ctx.fillText('Rp', x + 16, midY);
    ctx.textAlign = 'right';
    ctx.fillText(text, x + w - 16, midY);
  };

  // --- LEFT TABLE: Period Breakdown (Daily or 12 Months) ---
  const pFontSize = pRowH < 28 ? Math.max(9.5, Math.round(pRowH * 0.54)) : pRowH < 38 ? 13.5 : 17;
  const pCols = [
    Math.round(leftW * 0.28),
    Math.round(leftW * 0.24),
    Math.round(leftW * 0.24),
    leftW - Math.round(leftW * 0.28) - Math.round(leftW * 0.24) * 2,
  ];
  const pHeaders = [
    payload.periodColHeader,
    'Pemasukan (Rp)',
    'Pengeluaran (Rp)',
    'Saldo (Rp)',
  ];

  ctx.save();
  drawRoundedRect(ctx, PAD_X, tableTop, leftW, pTableH, 12);
  ctx.clip();

  ctx.fillStyle = palette.headerBg;
  ctx.fillRect(PAD_X, tableTop, leftW, tableHeaderH);
  ctx.fillStyle = palette.accentSoft;
  ctx.fillRect(PAD_X, tableTop + tableHeaderH - 3, leftW, 3);

  let px = PAD_X;
  pHeaders.forEach((h, i) => {
    if (i > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px, tableTop);
      ctx.lineTo(px, tableTop + tableHeaderH);
      ctx.stroke();
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 16px ${SANS}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = i === 0 ? 'left' : 'right';
    ctx.fillText(h, i === 0 ? px + 18 : px + pCols[i] - 16, tableTop + tableHeaderH / 2);
    px += pCols[i];
  });

  if (pRows.length === 0) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(PAD_X, tableTop + tableHeaderH, leftW, pRowH);
    ctx.fillStyle = '#94A3B8';
    ctx.font = `500 16px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Belum ada data pada periode ini', PAD_X + leftW / 2, tableTop + tableHeaderH + pRowH / 2);
  } else {
    pRows.forEach((r, rIdx) => {
      const ry = tableTop + tableHeaderH + rIdx * pRowH;
      ctx.fillStyle = rIdx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
      ctx.fillRect(PAD_X, ry, leftW, pRowH);

      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(PAD_X, ry + pRowH);
      ctx.lineTo(PAD_X + leftW, ry + pRowH);
      ctx.stroke();

      let cx = PAD_X;
      const midY = ry + pRowH / 2;
      ctx.textBaseline = 'middle';

      ctx.fillStyle = '#0F172A';
      ctx.font = `600 ${pFontSize}px ${SANS}`;
      ctx.textAlign = 'left';
      const labelTxt = r.count > 0 ? `${r.label} (${r.count})` : r.label;
      ctx.fillText(clipText(ctx, labelTxt, pCols[0] - 28), cx + 18, midY);
      cx += pCols[0];

      ctx.strokeStyle = '#E2E8F0';
      ctx.beginPath();
      ctx.moveTo(cx, ry);
      ctx.lineTo(cx, ry + pRowH);
      ctx.stroke();
      drawRpCell(cx, pCols[1], midY, r.pemasukan, '#0040C0', `700 ${pFontSize}px ${MONO}`, true);
      cx += pCols[1];

      ctx.strokeStyle = '#E2E8F0';
      ctx.beginPath();
      ctx.moveTo(cx, ry);
      ctx.lineTo(cx, ry + pRowH);
      ctx.stroke();
      drawRpCell(cx, pCols[2], midY, r.pengeluaran, '#DC2626', `700 ${pFontSize}px ${MONO}`, true);
      cx += pCols[2];

      ctx.strokeStyle = '#E2E8F0';
      ctx.beginPath();
      ctx.moveTo(cx, ry);
      ctx.lineTo(cx, ry + pRowH);
      ctx.stroke();
      const sColor = r.saldo > 0 ? '#047857' : r.saldo < 0 ? '#DC2626' : '#94A3B8';
      drawRpCell(cx, pCols[3], midY, r.saldo, sColor, `700 ${pFontSize}px ${MONO}`, true);
    });
  }

  // Left Footer Total
  const pfy = tableTop + tableHeaderH + pCount * pRowH;
  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(PAD_X, pfy, leftW, tableFooterH);
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(PAD_X, pfy);
  ctx.lineTo(PAD_X + leftW, pfy);
  ctx.stroke();

  let pfx = PAD_X;
  const pfmY = pfy + tableFooterH / 2;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#334155';
  ctx.font = `800 16px ${SANS}`;
  ctx.fillText('TOTAL', pfx + 18, pfmY);
  pfx += pCols[0];

  drawRpCell(pfx, pCols[1], pfmY, payload.totalPemasukan, '#0040C0', `800 17px ${MONO}`);
  pfx += pCols[1];
  drawRpCell(pfx, pCols[2], pfmY, payload.totalPengeluaran, '#DC2626', `800 17px ${MONO}`);
  pfx += pCols[2];
  drawRpCell(
    pfx,
    pCols[3],
    pfmY,
    payload.saldoBersih,
    payload.saldoBersih >= 0 ? '#047857' : '#DC2626',
    `800 17px ${MONO}`
  );
  ctx.restore();

  ctx.save();
  drawRoundedRect(ctx, PAD_X, tableTop, leftW, pTableH, 12);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  // --- RIGHT TABLE: Sorted Category Breakdown ---
  const cFontSize = cRowH < 28 ? Math.max(9.5, Math.round(cRowH * 0.54)) : cRowH < 38 ? 13.5 : 16;
  const cCols = [
    Math.round(rightW * 0.4),
    Math.round(rightW * 0.3),
    rightW - Math.round(rightW * 0.4) - Math.round(rightW * 0.3),
  ];
  const cHeaders = ['Kategori', 'Pemasukan (Rp)', 'Pengeluaran (Rp)'];

  ctx.save();
  drawRoundedRect(ctx, rightX, tableTop, rightW, cTableH, 12);
  ctx.clip();

  ctx.fillStyle = palette.headerBg;
  ctx.fillRect(rightX, tableTop, rightW, tableHeaderH);
  ctx.fillStyle = palette.accentSoft;
  ctx.fillRect(rightX, tableTop + tableHeaderH - 3, rightW, 3);

  let cx = rightX;
  cHeaders.forEach((h, i) => {
    if (i > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx, tableTop);
      ctx.lineTo(cx, tableTop + tableHeaderH);
      ctx.stroke();
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 16px ${SANS}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = i === 0 ? 'left' : 'right';
    ctx.fillText(h, i === 0 ? cx + 18 : cx + cCols[i] - 16, tableTop + tableHeaderH / 2);
    cx += cCols[i];
  });

  if (sortedCategories.length === 0) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(rightX, tableTop + tableHeaderH, rightW, cRowH);
    ctx.fillStyle = '#94A3B8';
    ctx.font = `500 16px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Belum ada kategori tercatat', rightX + rightW / 2, tableTop + tableHeaderH + cRowH / 2);
  } else {
    sortedCategories.forEach((cat, idx) => {
      const ry = tableTop + tableHeaderH + idx * cRowH;
      const isCorpCat = cat.category.toLowerCase().includes('pengiriman corporate');
      const isCorpHasPaid = isCorpCat && cat.pemasukan > 0;
      ctx.fillStyle = isCorpCat
        ? isCorpHasPaid
          ? '#ECFDF5'
          : '#FFFBEB'
        : idx % 2 === 0
          ? '#FFFFFF'
          : '#F8FAFC';
      ctx.fillRect(rightX, ry, rightW, cRowH);

      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(rightX, ry + cRowH);
      ctx.lineTo(rightX + rightW, ry + cRowH);
      ctx.stroke();

      let rx = rightX;
      const midY = ry + cRowH / 2;
      ctx.textBaseline = 'middle';

      ctx.fillStyle = isCorpCat ? (isCorpHasPaid ? '#065F46' : '#92400E') : '#0F172A';
      ctx.font = `600 ${cFontSize}px ${SANS}`;
      ctx.textAlign = 'left';
      const catLabel = isCorpCat
        ? `${cat.category} (${cat.count}) · ${isCorpHasPaid ? 'Lunas' : 'Belum Lunas'}`
        : `${cat.category} (${cat.count})`;
      ctx.fillText(clipText(ctx, catLabel, cCols[0] - 28), rx + 18, midY);
      rx += cCols[0];

      ctx.strokeStyle = '#E2E8F0';
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx, ry + cRowH);
      ctx.stroke();
      drawRpCell(
        rx,
        cCols[1],
        midY,
        cat.pemasukan,
        isCorpCat ? (isCorpHasPaid ? '#047857' : '#B45309') : '#0040C0',
        `700 ${cFontSize}px ${MONO}`,
        true
      );
      rx += cCols[1];

      ctx.strokeStyle = '#E2E8F0';
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx, ry + cRowH);
      ctx.stroke();
      drawRpCell(rx, cCols[2], midY, cat.pengeluaran, '#DC2626', `700 ${cFontSize}px ${MONO}`, true);
    });
  }

  // Right Table Footer
  const cfy = tableTop + tableHeaderH + cCount * cRowH;
  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(rightX, cfy, rightW, tableFooterH);
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(rightX, cfy);
  ctx.lineTo(rightX + rightW, cfy);
  ctx.stroke();

  let cfx = rightX;
  const cfmY = cfy + tableFooterH / 2;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#334155';
  ctx.font = `800 16px ${SANS}`;
  ctx.fillText('TOTAL', cfx + 18, cfmY);
  cfx += cCols[0];

  drawRpCell(cfx, cCols[1], cfmY, payload.totalPemasukan, '#0040C0', `800 17px ${MONO}`);
  cfx += cCols[1];
  drawRpCell(cfx, cCols[2], cfmY, payload.totalPengeluaran, '#DC2626', `800 17px ${MONO}`);
  ctx.restore();

  ctx.save();
  drawRoundedRect(ctx, rightX, tableTop, rightW, cTableH, 12);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  // --- RIGHT BOTTOM: Visual Expense Proportion Card ---
  if (expenseCats.length > 0 && payload.totalPengeluaran > 0) {
    const barBoxY = tableTop + cTableH + 28;
    const barBoxH = Math.min(PAGE_H - bottomFooterReserve - barBoxY, 82 + expenseCats.length * 36);
    if (barBoxH >= 100) {
      ctx.save();
      drawRoundedRect(ctx, rightX, barBoxY, rightW, barBoxH, 12);
      ctx.fillStyle = '#F8FAFC';
      ctx.fill();
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#0F172A';
      ctx.font = `800 16px ${SANS}`;
      ctx.fillText('PROPORSI PENGELUARAN PER KATEGORI', rightX + 24, barBoxY + 20);

      const maxBars = Math.max(1, Math.floor((barBoxH - 64) / 36));
      expenseCats.slice(0, maxBars).forEach((cat, idx) => {
        const pct = (cat.pengeluaran / payload.totalPengeluaran) * 100;
        const color = EXPENSE_PIE_COLORS[idx % EXPENSE_PIE_COLORS.length];
        const by = barBoxY + 56 + idx * 36;

        ctx.fillStyle = color;
        ctx.fillRect(rightX + 24, by + 5, 12, 12);

        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#1E293B';
        ctx.font = `600 15px ${SANS}`;
        ctx.fillText(clipText(ctx, cat.category, 210), rightX + 46, by + 11);

        // Progress bar track
        const trackX = rightX + 266;
        const trackW = rightW - 266 - 190;
        ctx.fillStyle = '#E2E8F0';
        drawRoundedRect(ctx, trackX, by + 4, trackW, 14, 7);
        ctx.fill();

        const fillW = Math.max(6, Math.round((pct / 100) * trackW));
        ctx.fillStyle = color;
        drawRoundedRect(ctx, trackX, by + 4, fillW, 14, 7);
        ctx.fill();

        ctx.textAlign = 'right';
        ctx.fillStyle = '#0F172A';
        ctx.font = `700 14px ${MONO}`;
        ctx.fillText(`${pct.toFixed(1)}%`, rightX + rightW - 115, by + 11);

        ctx.fillStyle = '#DC2626';
        ctx.font = `600 13px ${MONO}`;
        ctx.fillText(formatRupiah(cat.pengeluaran), rightX + rightW - 22, by + 11);
      });
    }
  }

  // Bottom Document Footer Metadata + subtle themed bottom bar
  drawThemedReportFooter({
    ctx,
    pageW: PAGE_W,
    pageH: PAGE_H,
    padX: PAD_X,
    palette,
    downloadedAtLabel: formatNowLocalTz(),
  });

  // Auto-download JPG
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.94)
  );
  if (!blob) {
    throw new Error('Gagal membuat file JPG');
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = payload.fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);

  return payload.fileName;
}

export interface CorporateReportJpgRow {
  no: number;
  dateLabel: string;
  description: string;
  amount: number;
  isPaid: boolean;
  notes: string;
  updatedLabel: string;
}

export interface CorporateReportJpgPayload {
  year: number;
  filterLabel: string;
  rows: CorporateReportJpgRow[];
  totalAmount: number;
  paidAmount: number;
  unpaidAmount: number;
  latestUpdateLabel: string;
  latestUpdatedBy: string;
  themeDateISO?: string;
}

export async function downloadCorporateReportAsJpg(
  payload: CorporateReportJpgPayload
): Promise<string> {
  if (document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Fallback system fonts
    }
  }

  const palette = resolveReportCanvasPalette(payload.themeDateISO, 'corporate');
  const { logoImg, mascotImg, isTransparentLogo } = await loadReportAssets(palette);

  const SANS = REPORT_SANS;
  const MONO = REPORT_MONO;

  const rowCount = Math.max(1, payload.rows.length);
  const isDense = rowCount > 20;
  const isUltraDense = rowCount > 36;
  const headerStripH = isUltraDense ? 198 : isDense ? 216 : 236;
  const kpiY = headerStripH + (isUltraDense ? 18 : 26);
  const kpiH = isUltraDense ? 100 : isDense ? 112 : 124;
  const tableTop = kpiY + kpiH + (isUltraDense ? 20 : 28);
  const headerH = isUltraDense ? 44 : isDense ? 52 : 62;
  const footerH = isUltraDense ? 56 : isDense ? 64 : 72;
  const bottomReserve = 74;

  const MIN_ROW_H = 19;
  const rawRowH = Math.floor((BASE_PAGE_H - tableTop - bottomReserve - headerH - footerH) / rowCount);
  const rowH = Math.max(MIN_ROW_H, Math.min(64, rawRowH));
  const tableH = headerH + rowCount * rowH + footerH;
  const neededPageH = tableTop + tableH + bottomReserve;
  const PAGE_H = neededPageH > BASE_PAGE_H ? neededPageH : BASE_PAGE_H;

  const canvas = document.createElement('canvas');
  canvas.width = PAGE_W;
  canvas.height = PAGE_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);

  const updateText = payload.latestUpdateLabel
    ? `Update terakhir: ${payload.latestUpdateLabel} · oleh ${payload.latestUpdatedBy}`
    : 'Belum ada tagihan corporate tersimpan';
  drawThemedReportHeader({
    ctx,
    pageW: PAGE_W,
    padX: PAD_X,
    headerH: headerStripH,
    palette,
    logoImg,
    mascotImg,
    isTransparentLogo,
    docBadge: 'REKAPITULASI PENGIRIMAN CORPORATE',
    titleText: `Tahun ${payload.year}`,
    updateText,
    metaText: `Filter: ${payload.filterLabel} · ${payload.rows.length} baris pengiriman`,
  });

  // 4 KPI Cards
  const kpiGap = 22;
  const kpiW = (CONTENT_W - kpiGap * 3) / 4;
  const kpiCards = [
    {
      label: 'TOTAL TAGIHAN CORPORATE',
      value: formatRupiah(payload.totalAmount),
      sub: 'Terpisah dari saldo kas harian',
      bg: '#FFFBEB',
      border: '#FDE68A',
      accent: '#D97706',
      valueColor: '#B45309',
    },
    {
      label: 'BELUM DIBAYAR (PIUTANG)',
      value: formatRupiah(payload.unpaidAmount),
      sub: 'Menunggu pelunasan invoice',
      bg: '#FEF2F2',
      border: '#FECACA',
      accent: '#DC2626',
      valueColor: '#DC2626',
    },
    {
      label: 'SUDAH DIBAYAR (LUNAS)',
      value: formatRupiah(payload.paidAmount),
      sub: 'Otomatis masuk Pemasukan Bln/Thn',
      bg: '#ECFDF5',
      border: '#A7F3D0',
      accent: '#059669',
      valueColor: '#047857',
    },
    {
      label: 'TOTAL PENGIRIMAN',
      value: `${payload.rows.length} baris`,
      sub: `Periode tahun ${payload.year}`,
      bg: '#EFF6FF',
      border: '#BFDBFE',
      accent: '#0040C0',
      valueColor: '#002B7F',
    },
  ];

  kpiCards.forEach((card, idx) => {
    const cx = PAD_X + idx * (kpiW + kpiGap);
    ctx.save();
    drawRoundedRect(ctx, cx, kpiY, kpiW, kpiH, 14);
    ctx.fillStyle = card.bg;
    ctx.fill();
    ctx.strokeStyle = card.border;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.clip();
    ctx.fillStyle = card.accent;
    ctx.fillRect(cx, kpiY, 8, kpiH);
    ctx.restore();

    const kScale = kpiH / 124;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#475569';
    ctx.font = `700 ${Math.max(12, Math.round(15 * kScale))}px ${SANS}`;
    ctx.fillText(card.label, cx + 24, kpiY + Math.round(18 * kScale));
    ctx.fillStyle = card.valueColor;
    ctx.font = `700 ${Math.max(22, Math.round(31 * kScale))}px ${MONO}`;
    ctx.fillText(card.value, cx + 24, kpiY + Math.round(46 * kScale));
    ctx.fillStyle = '#64748B';
    ctx.font = `500 ${Math.max(11.5, Math.round(14 * kScale))}px ${SANS}`;
    ctx.fillText(clipText(ctx, card.sub, kpiW - 40), cx + 24, kpiY + Math.round(90 * kScale));
  });

  // Table Geometry (auto-scaled to stay on 1 single A4 page)
  const colWidths = [74, 240, 500, 290, 250, 488, 320]; // sums to 2162
  const headers = ['No', 'Tanggal', 'Nama Perusahaan / Keterangan', 'Nominal Tagihan (Rp)', 'Status', 'Catatan', 'Update Terakhir'];

  ctx.save();
  drawRoundedRect(ctx, PAD_X, tableTop, CONTENT_W, tableH, 12);
  ctx.clip();

  ctx.fillStyle = palette.headerBg;
  ctx.fillRect(PAD_X, tableTop, CONTENT_W, headerH);
  ctx.fillStyle = palette.accentSoft;
  ctx.fillRect(PAD_X, tableTop + headerH - 3, CONTENT_W, 3);
  let hx = PAD_X;
  headers.forEach((h, i) => {
    if (i > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(hx, tableTop);
      ctx.lineTo(hx, tableTop + headerH);
      ctx.stroke();
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 ${isUltraDense ? 13.5 : 17}px ${SANS}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = i === 0 || i === 4 ? 'center' : i === 3 ? 'right' : 'left';
    const tx = i === 0 || i === 4 ? hx + colWidths[i] / 2 : i === 3 ? hx + colWidths[i] - 18 : hx + 18;
    ctx.fillText(h, tx, tableTop + headerH / 2);
    hx += colWidths[i];
  });

  if (payload.rows.length === 0) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(PAD_X, tableTop + headerH, CONTENT_W, rowH);
    ctx.fillStyle = '#94A3B8';
    ctx.font = `500 18px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Belum ada data pengiriman corporate untuk filter ini', PAD_X + CONTENT_W / 2, tableTop + headerH + rowH / 2);
  } else {
    const fSize = rowH < 28 ? Math.max(10, Math.round(rowH * 0.56)) : rowH < 44 ? 13.5 : 17.5;
    payload.rows.forEach((r, idx) => {
      const ry = tableTop + headerH + idx * rowH;
      ctx.fillStyle = r.isPaid ? '#ECFDF5' : idx % 2 === 0 ? '#FFFFFF' : '#FFFBEB';
      ctx.fillRect(PAD_X, ry, CONTENT_W, rowH);
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(PAD_X, ry + rowH);
      ctx.lineTo(PAD_X + CONTENT_W, ry + rowH);
      ctx.stroke();

      let rx = PAD_X;
      const midY = ry + rowH / 2;
      ctx.textBaseline = 'middle';
      for (let c = 0; c < colWidths.length; c += 1) {
        if (c > 0) {
          ctx.strokeStyle = '#E2E8F0';
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx, ry + rowH);
          ctx.stroke();
        }
        if (c === 0) {
          ctx.textAlign = 'center';
          ctx.fillStyle = '#475569';
          ctx.font = `700 ${fSize - 1}px ${MONO}`;
          ctx.fillText(String(r.no), rx + colWidths[c] / 2, midY);
        } else if (c === 1) {
          ctx.textAlign = 'left';
          ctx.fillStyle = '#334155';
          ctx.font = `600 ${fSize - 1}px ${SANS}`;
          ctx.fillText(clipText(ctx, r.dateLabel, colWidths[c] - 28), rx + 18, midY);
        } else if (c === 2) {
          ctx.textAlign = 'left';
          ctx.fillStyle = '#0F172A';
          ctx.font = `700 ${fSize}px ${SANS}`;
          ctx.fillText(clipText(ctx, r.description, colWidths[c] - 28), rx + 18, midY);
        } else if (c === 3) {
          ctx.fillStyle = r.isPaid ? '#047857' : '#B45309';
          ctx.font = `700 ${fSize}px ${MONO}`;
          ctx.textAlign = 'left';
          ctx.fillText('Rp', rx + 18, midY);
          ctx.textAlign = 'right';
          ctx.fillText(r.amount.toLocaleString('id-ID'), rx + colWidths[c] - 18, midY);
        } else if (c === 4) {
          ctx.textAlign = 'center';
          ctx.fillStyle = r.isPaid ? '#047857' : '#B45309';
          ctx.font = `700 ${fSize - 2}px ${SANS}`;
          ctx.fillText(r.isPaid ? 'Sudah Dibayar' : 'Belum Dibayar', rx + colWidths[c] / 2, midY);
        } else if (c === 5) {
          ctx.textAlign = 'left';
          ctx.fillStyle = r.notes ? '#334155' : '#94A3B8';
          ctx.font = `500 ${fSize - 1.5}px ${SANS}`;
          ctx.fillText(clipText(ctx, r.notes || '—', colWidths[c] - 28), rx + 18, midY);
        } else if (c === 6) {
          ctx.textAlign = 'left';
          ctx.fillStyle = '#475569';
          ctx.font = `500 ${fSize - 2}px ${SANS}`;
          ctx.fillText(clipText(ctx, r.updatedLabel, colWidths[c] - 28), rx + 18, midY);
        }
        rx += colWidths[c];
      }
    });
  }

  // Footer
  const fy = tableTop + headerH + rowCount * rowH;
  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(PAD_X, fy, CONTENT_W, footerH);
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(PAD_X, fy);
  ctx.lineTo(PAD_X + CONTENT_W, fy);
  ctx.stroke();

  const labelSpanW = colWidths[0] + colWidths[1] + colWidths[2];
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#334155';
  ctx.font = `800 18px ${SANS}`;
  ctx.fillText(`TOTAL TAGIHAN CORPORATE (${payload.year})`, PAD_X + labelSpanW - 20, fy + footerH / 2);

  const amtX = PAD_X + labelSpanW;
  ctx.fillStyle = '#B45309';
  ctx.font = `800 21px ${MONO}`;
  ctx.textAlign = 'left';
  ctx.fillText('Rp', amtX + 18, fy + footerH / 2);
  ctx.textAlign = 'right';
  ctx.fillText(payload.totalAmount.toLocaleString('id-ID'), amtX + colWidths[3] - 18, fy + footerH / 2);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#047857';
  ctx.font = `700 16px ${SANS}`;
  ctx.fillText(`Lunas: ${formatRupiah(payload.paidAmount)}`, amtX + colWidths[3] + 24, fy + footerH * 0.36);
  ctx.fillStyle = '#DC2626';
  ctx.fillText(`Belum Dibayar: ${formatRupiah(payload.unpaidAmount)}`, amtX + colWidths[3] + 24, fy + footerH * 0.68);
  ctx.restore();

  ctx.save();
  drawRoundedRect(ctx, PAD_X, tableTop, CONTENT_W, tableH, 12);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  // Bottom Document Footer
  drawThemedReportFooter({
    ctx,
    pageW: PAGE_W,
    pageH: PAGE_H,
    padX: PAD_X,
    palette,
    downloadedAtLabel: formatNowLocalTz(),
  });

  const fileName = `PENGIRIMAN_CORPORATE_${payload.year}.jpg`;
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.94));
  if (!blob) throw new Error('Gagal membuat file JPG');
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return fileName;
}

export interface SubAgenSummaryJpgRow {
  name: string;
  count: number;
  total: number;
  pct: number;
  lastDateLabel: string;
}

export interface SubAgenDetailJpgRow {
  dateLabel: string;
  subAgenName: string;
  description: string;
  notes: string;
  amount: number;
}

export interface SubAgenReportJpgPayload {
  fileName: string;
  periodLabel: string;
  filterLabel: string;
  summaryRows: SubAgenSummaryJpgRow[];
  detailRows: SubAgenDetailJpgRow[];
  totalAmount: number;
  totalTransactions: number;
  activeSubAgenCount: number;
  totalSubAgenCount: number;
  topSubAgenName: string;
  topSubAgenTotal: number;
  latestUpdateLabel: string;
  latestUpdatedBy: string;
  themeDateISO?: string;
}

export async function downloadSubAgenReportAsJpg(
  payload: SubAgenReportJpgPayload
): Promise<string> {
  if (document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Fallback system fonts
    }
  }

  const palette = resolveReportCanvasPalette(payload.themeDateISO, 'sub_agen');
  const { logoImg, mascotImg, isTransparentLogo } = await loadReportAssets(palette);

  const SANS = REPORT_SANS;
  const MONO = REPORT_MONO;

  // Dynamic single-page A4 scaling — NEVER drop/truncate rows unless impossible!
  const sumRowCount = Math.max(1, payload.summaryRows.length);
  const detRowCount = Math.max(1, payload.detailRows.length);
  const maxRows = Math.max(sumRowCount, detRowCount);
  const isDense = maxRows > 20;
  const isUltraDense = maxRows > 36;

  const headerStripH = isUltraDense ? 198 : isDense ? 216 : 236;
  const kpiY = headerStripH + (isUltraDense ? 18 : 26);
  const kpiH = isUltraDense ? 98 : isDense ? 110 : 122;
  const panelTop = kpiY + kpiH + (isUltraDense ? 18 : 26);
  const titleH = isUltraDense ? 32 : 40;
  const headerH = isUltraDense ? 42 : isDense ? 48 : 56;
  const sumFootH = isUltraDense ? 44 : 54;
  const bottomReserve = 74;

  const MIN_ROW_H = 18;
  const baseAvailRowsH = BASE_PAGE_H - panelTop - titleH - headerH - sumFootH - bottomReserve;
  const lRowH = Math.max(MIN_ROW_H, Math.min(52, Math.floor(baseAvailRowsH / sumRowCount)));
  const rRowH = Math.max(MIN_ROW_H, Math.min(54, Math.floor(baseAvailRowsH / detRowCount)));
  const lTableH = headerH + sumRowCount * lRowH + sumFootH;
  const rTableH = headerH + detRowCount * rRowH + sumFootH;
  const neededPageH = panelTop + titleH + Math.max(lTableH, rTableH) + bottomReserve;
  const PAGE_H = neededPageH > BASE_PAGE_H ? neededPageH : BASE_PAGE_H;

  const canvas = document.createElement('canvas');
  canvas.width = PAGE_W;
  canvas.height = PAGE_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);

  const updateText = payload.latestUpdateLabel
    ? `Update terakhir: ${payload.latestUpdateLabel} · oleh ${payload.latestUpdatedBy}`
    : 'Otomatis dari Laporan Keuangan Harian';
  drawThemedReportHeader({
    ctx,
    pageW: PAGE_W,
    padX: PAD_X,
    headerH: headerStripH,
    palette,
    logoImg,
    mascotImg,
    isTransparentLogo,
    docBadge: 'REKAPITULASI PENGELUARAN SUB AGEN',
    titleText: payload.periodLabel,
    updateText,
    metaText: `${payload.filterLabel} · ${payload.totalTransactions} transaksi`,
  });

  // 4 KPI Cards
  const kpiGap = 20;
  const kpiW = (CONTENT_W - kpiGap * 3) / 4;
  const kpiCards = [
    {
      label: 'TOTAL PENGELUARAN SUB AGEN',
      value: formatRupiah(payload.totalAmount),
      sub: `Periode ${payload.periodLabel}`,
      bg: '#FEF2F2',
      border: '#FECACA',
      accent: '#DC2626',
      valueColor: '#DC2626',
    },
    {
      label: 'TOTAL TRANSAKSI',
      value: `${payload.totalTransactions} transaksi`,
      sub: 'Otomatis terbaca dari input harian',
      bg: '#EFF6FF',
      border: '#BFDBFE',
      accent: '#0040C0',
      valueColor: '#002B7F',
    },
    {
      label: 'SUB AGEN TERTINGGI',
      value: payload.topSubAgenName || '—',
      sub: payload.topSubAgenTotal > 0 ? formatRupiah(payload.topSubAgenTotal) : 'Belum ada data',
      bg: '#F8FAFC',
      border: '#CBD5E1',
      accent: '#0F766E',
      valueColor: '#0F172A',
    },
    {
      label: 'SUB AGEN AKTIF',
      value: `${payload.activeSubAgenCount} / ${payload.totalSubAgenCount}`,
      sub: 'Resmi & tambahan / otomatis',
      bg: '#ECFDF5',
      border: '#A7F3D0',
      accent: '#059669',
      valueColor: '#047857',
    },
  ];

  kpiCards.forEach((card, idx) => {
    const cx = PAD_X + idx * (kpiW + kpiGap);
    ctx.save();
    drawRoundedRect(ctx, cx, kpiY, kpiW, kpiH, 14);
    ctx.fillStyle = card.bg;
    ctx.fill();
    ctx.strokeStyle = card.border;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.clip();
    ctx.fillStyle = card.accent;
    ctx.fillRect(cx, kpiY, 8, kpiH);
    ctx.restore();

    const skScale = kpiH / 122;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#475569';
    ctx.font = `700 ${Math.max(11.5, Math.round(14 * skScale))}px ${SANS}`;
    ctx.fillText(card.label, cx + 22, kpiY + Math.round(18 * skScale));
    ctx.fillStyle = card.valueColor;
    ctx.font = `700 ${Math.max(20, Math.round(28 * skScale))}px ${MONO}`;
    ctx.fillText(clipText(ctx, card.value, kpiW - 36), cx + 22, kpiY + Math.round(46 * skScale));
    ctx.fillStyle = '#64748B';
    ctx.font = `500 ${Math.max(11.5, Math.round(14 * skScale))}px ${SANS}`;
    ctx.fillText(clipText(ctx, card.sub, kpiW - 36), cx + 22, kpiY + Math.round(88 * skScale));
  });

  // Two side-by-side tables (ALL rows rendered via adaptive font sizing)
  const colGap = 28;
  const leftW = Math.floor(CONTENT_W * 0.44);
  const rightW = CONTENT_W - leftW - colGap;
  const leftX = PAD_X;
  const rightX = PAD_X + leftW + colGap;

  // LEFT TABLE: Ringkasan per Sub Agen
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = palette.headerBg;
  ctx.font = `800 ${isUltraDense ? 16 : 20}px ${SANS}`;
  ctx.fillText(`RINGKASAN SUB AGEN (${payload.summaryRows.length})`, leftX, panelTop + titleH * 0.46);

  const lTableTop = panelTop + titleH;
  const shownSumRows = payload.summaryRows;
  const lCols = [
    Math.round(leftW * 0.40),
    Math.round(leftW * 0.14),
    Math.round(leftW * 0.16),
    leftW - Math.round(leftW * 0.40) - Math.round(leftW * 0.14) - Math.round(leftW * 0.16),
  ];

  ctx.save();
  drawRoundedRect(ctx, leftX, lTableTop, leftW, lTableH, 12);
  ctx.clip();
  ctx.fillStyle = palette.headerBg;
  ctx.fillRect(leftX, lTableTop, leftW, headerH);
  ctx.fillStyle = palette.accentSoft;
  ctx.fillRect(leftX, lTableTop + headerH - 3, leftW, 3);
  const lHeaders = ['Sub Agen', 'Jml', 'Porsi', 'Total Keluar (Rp)'];
  const lAligns: CanvasTextAlign[] = ['left', 'center', 'right', 'right'];
  let lhx = leftX;
  lHeaders.forEach((h, i) => {
    const cw = lCols[i];
    if (i > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(lhx, lTableTop);
      ctx.lineTo(lhx, lTableTop + headerH);
      ctx.stroke();
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 ${isUltraDense ? 12.5 : 15}px ${SANS}`;
    ctx.textAlign = lAligns[i];
    ctx.fillText(
      h,
      lAligns[i] === 'center' ? lhx + cw / 2 : lAligns[i] === 'right' ? lhx + cw - 14 : lhx + 16,
      lTableTop + headerH / 2
    );
    lhx += cw;
  });

  let lry = lTableTop + headerH;
  const lFont = lRowH < 26 ? Math.max(9.5, Math.round(lRowH * 0.56)) : lRowH <= 34 ? 12.5 : 15;
  shownSumRows.forEach((r, idx) => {
    ctx.fillStyle = idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
    ctx.fillRect(leftX, lry, leftW, lRowH);
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(leftX, lry + lRowH);
    ctx.lineTo(leftX + leftW, lry + lRowH);
    ctx.stroke();

    const midY = lry + lRowH / 2;
    let cx = leftX;
    // Dot + name
    ctx.fillStyle = r.total > 0 ? EXPENSE_PIE_COLORS[idx % EXPENSE_PIE_COLORS.length] : '#CBD5E1';
    ctx.fillRect(cx + 14, midY - 5, 10, 10);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0F172A';
    ctx.font = `600 ${lFont}px ${SANS}`;
    ctx.fillText(clipText(ctx, r.name, lCols[0] - 40), cx + 32, midY);
    cx += lCols[0];

    ctx.textAlign = 'center';
    ctx.fillStyle = '#475569';
    ctx.font = `600 ${lFont}px ${MONO}`;
    ctx.fillText(r.count > 0 ? `${r.count}x` : '—', cx + lCols[1] / 2, midY);
    cx += lCols[1];

    ctx.textAlign = 'right';
    ctx.fillStyle = '#334155';
    ctx.font = `600 ${lFont}px ${MONO}`;
    ctx.fillText(r.total > 0 ? `${r.pct.toFixed(1)}%` : '—', cx + lCols[2] - 14, midY);
    cx += lCols[2];

    ctx.fillStyle = r.total > 0 ? '#DC2626' : '#94A3B8';
    ctx.font = `700 ${lFont}px ${MONO}`;
    ctx.fillText(r.total > 0 ? formatRupiah(r.total) : '—', cx + lCols[3] - 14, midY);
    lry += lRowH;
  });

  // Summary footer
  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(leftX, lry, leftW, sumFootH);
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(leftX, lry);
  ctx.lineTo(leftX + leftW, lry);
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#334155';
  ctx.font = `800 15px ${SANS}`;
  ctx.fillText('TOTAL KESELURUHAN', leftX + 16, lry + sumFootH / 2);
  ctx.textAlign = 'center';
  ctx.font = `700 15px ${MONO}`;
  ctx.fillText(`${payload.totalTransactions}x`, leftX + lCols[0] + lCols[1] / 2, lry + sumFootH / 2);
  ctx.textAlign = 'right';
  ctx.fillText(payload.totalAmount > 0 ? '100%' : '0%', leftX + lCols[0] + lCols[1] + lCols[2] - 14, lry + sumFootH / 2);
  ctx.fillStyle = '#DC2626';
  ctx.font = `800 16px ${MONO}`;
  ctx.fillText(formatRupiah(payload.totalAmount), leftX + leftW - 14, lry + sumFootH / 2);
  ctx.restore();

  ctx.save();
  drawRoundedRect(ctx, leftX, lTableTop, leftW, lTableH, 12);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  // RIGHT TABLE: Rincian Transaksi Sub Agen (ALL rows shown — auto-scaled font to stay on 1 A4 page)
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = palette.headerBg;
  ctx.font = `800 ${isUltraDense ? 16 : 20}px ${SANS}`;
  ctx.fillText('RINCIAN PENGELUARAN SUB AGEN', rightX, panelTop + titleH * 0.46);

  const rTableTop = panelTop + titleH;
  const rCols = [
    Math.round(rightW * 0.17),
    Math.round(rightW * 0.19),
    Math.round(rightW * 0.42),
    rightW - Math.round(rightW * 0.17) - Math.round(rightW * 0.19) - Math.round(rightW * 0.42),
  ];
  const shownDetails = payload.detailRows;
  const extraCount = 0;

  ctx.save();
  drawRoundedRect(ctx, rightX, rTableTop, rightW, rTableH, 12);
  ctx.clip();
  ctx.fillStyle = palette.headerBg;
  ctx.fillRect(rightX, rTableTop, rightW, headerH);
  ctx.fillStyle = palette.accentSoft;
  ctx.fillRect(rightX, rTableTop + headerH - 3, rightW, 3);
  const rHeaders = ['Tanggal', 'Sub Agen', 'Keterangan / Catatan', 'Nominal (Rp)'];
  const rAligns: CanvasTextAlign[] = ['left', 'left', 'left', 'right'];
  let rhx = rightX;
  rHeaders.forEach((h, i) => {
    const cw = rCols[i];
    if (i > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(rhx, rTableTop);
      ctx.lineTo(rhx, rTableTop + headerH);
      ctx.stroke();
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 ${isUltraDense ? 12.5 : 15}px ${SANS}`;
    ctx.textAlign = rAligns[i];
    ctx.fillText(h, rAligns[i] === 'right' ? rhx + cw - 14 : rhx + 14, rTableTop + headerH / 2);
    rhx += cw;
  });

  let rry = rTableTop + headerH;
  const rFont = rRowH < 26 ? Math.max(9.5, Math.round(rRowH * 0.56)) : rRowH <= 36 ? 12.5 : 14.5;
  if (shownDetails.length === 0) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(rightX, rry, rightW, rRowH);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#64748B';
    ctx.font = `500 15px ${SANS}`;
    ctx.fillText('Belum ada transaksi pengeluaran Sub Agen pada periode ini.', rightX + rightW / 2, rry + rRowH / 2);
    rry += rRowH;
  } else {
    shownDetails.forEach((d, idx) => {
      ctx.fillStyle = idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
      ctx.fillRect(rightX, rry, rightW, rRowH);
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(rightX, rry + rRowH);
      ctx.lineTo(rightX + rightW, rry + rRowH);
      ctx.stroke();

      const midY = rry + rRowH / 2;
      let cx = rightX;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#334155';
      ctx.font = `600 ${rFont}px ${SANS}`;
      ctx.fillText(clipText(ctx, d.dateLabel, rCols[0] - 20), cx + 14, midY);
      cx += rCols[0];

      ctx.fillStyle = '#002B7F';
      ctx.font = `700 ${rFont}px ${SANS}`;
      ctx.fillText(clipText(ctx, d.subAgenName, rCols[1] - 20), cx + 14, midY);
      cx += rCols[1];

      ctx.fillStyle = '#0F172A';
      ctx.font = `500 ${rFont}px ${SANS}`;
      const descCombined = d.notes ? `${d.description} · ${d.notes}` : d.description;
      ctx.fillText(clipText(ctx, descCombined, rCols[2] - 24), cx + 14, midY);
      cx += rCols[2];

      ctx.textAlign = 'right';
      ctx.fillStyle = '#DC2626';
      ctx.font = `700 ${rFont}px ${MONO}`;
      ctx.fillText(formatRupiah(d.amount), cx + rCols[3] - 14, midY);
      rry += rRowH;
    });

    if (extraCount > 0) {
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(rightX, rry, rightW, rRowH);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#64748B';
      ctx.font = `italic 600 13.5px ${SANS}`;
      ctx.fillText(`+ ${extraCount} transaksi lainnya (lihat aplikasi untuk rincian lengkap)`, rightX + rightW / 2, rry + rRowH / 2);
      rry += rRowH;
    }
  }

  // Detail footer
  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(rightX, rry, rightW, sumFootH);
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(rightX, rry);
  ctx.lineTo(rightX + rightW, rry);
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#334155';
  ctx.font = `800 15px ${SANS}`;
  ctx.fillText(`TOTAL RINCIAN (${payload.detailRows.length} TRANSAKSI)`, rightX + 16, rry + sumFootH / 2);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#DC2626';
  ctx.font = `800 17px ${MONO}`;
  ctx.fillText(formatRupiah(payload.detailRows.reduce((s, r) => s + r.amount, 0)), rightX + rightW - 14, rry + sumFootH / 2);
  ctx.restore();

  ctx.save();
  drawRoundedRect(ctx, rightX, rTableTop, rightW, rTableH, 12);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  // Bottom Document Footer
  drawThemedReportFooter({
    ctx,
    pageW: PAGE_W,
    pageH: PAGE_H,
    padX: PAD_X,
    palette,
    downloadedAtLabel: formatNowLocalTz(),
  });

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.94));
  if (!blob) throw new Error('Gagal membuat file JPG');
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = payload.fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return payload.fileName;
}


