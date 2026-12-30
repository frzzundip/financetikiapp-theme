import { EXPENSE_PIE_COLORS, getCategorySortRank } from '../types/finance';
import { formatRupiah, getLocalTimeZoneId, getLocalTimezoneLabel } from './formatters';
import type { HolidayRouteKey } from './holidayTheme';
import {
  createHdCanvas,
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
  totalKasMasuk?: number;
  tunaiIn?: number;
  tunaiOut?: number;
  nonTunaiTransfer?: number;
  nonTunaiQris?: number;
  nonTunaiOut?: number;
  tikikuTransfer: number;
  tikikuQris: number;
  corporateTotal: number;
  corporatePaid?: number;
  corporateUnpaid?: number;
  codPaid?: number;
  codUnpaid?: number;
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

/**
 * Wraps text strictly inside maxWidth with ZERO ellipsis truncation.
 * Breaks single extra-long tokens cleanly by character so nothing overflows.
 */
function wrapTextFull(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const safeMaxW = Math.max(24, maxWidth);
  const rawParagraphs = text.split(/\r?\n/);
  const result: string[] = [];

  for (const raw of rawParagraphs) {
    const clean = raw.trim();
    if (!clean) {
      if (rawParagraphs.length === 1) return [''];
      continue;
    }
    const words = clean.split(/\s+/);
    let current = '';

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= safeMaxW) {
        current = candidate;
        continue;
      }
      if (current) {
        result.push(current);
        current = '';
      }
      if (ctx.measureText(word).width <= safeMaxW) {
        current = word;
      } else {
        let chunk = '';
        for (const ch of word) {
          const next = chunk + ch;
          if (chunk && ctx.measureText(next).width > safeMaxW) {
            result.push(chunk);
            chunk = ch;
          } else {
            chunk = next;
          }
        }
        if (chunk) current = chunk;
      }
    }
    if (current) result.push(current);
  }

  return result.length > 0 ? result : [''];
}

/** Shrinks font size only if needed so single-line currency KPIs never clip. */
function fitSingleLineFontSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  fontWeight: string,
  fontFamily: string,
  preferredSize: number,
  minSize = 12
): number {
  let size = preferredSize;
  while (size > minSize) {
    ctx.font = `${fontWeight} ${size}px ${fontFamily}`;
    if (ctx.measureText(text).width <= maxWidth) return size;
    size -= 1;
  }
  return minSize;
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
  // Two-column geometry defined early so we can pre-measure exact wrapped row heights
  const colGap = 32;
  const leftW = Math.round(CONTENT_W * 0.56);
  const rightW = CONTENT_W - leftW - colGap;
  const rightX = PAD_X + leftW + colGap;

  const pCols = [
    Math.round(leftW * 0.28),
    Math.round(leftW * 0.24),
    Math.round(leftW * 0.24),
    leftW - Math.round(leftW * 0.28) - Math.round(leftW * 0.24) * 2,
  ];
  const cCols = [
    Math.round(rightW * 0.4),
    Math.round(rightW * 0.3),
    rightW - Math.round(rightW * 0.4) - Math.round(rightW * 0.3),
  ];

  const headerStripH = 236;
  const kpiY = headerStripH + 22;
  const kpiH = 122;
  const areaTop = kpiY + kpiH + 24;
  const bottomFooterReserve = 78;
  const sectionTitleH = 38;
  const tableHeaderH = 64;
  const tableFooterH = (payload.pinjamanMasuk || 0) > 0 ? 86 : 66;
  const baseMaxTableH = BASE_PAGE_H - areaTop - sectionTitleH - bottomFooterReserve;

  const pBaseRowH = Math.max(58, Math.min(68, Math.floor((baseMaxTableH - tableHeaderH - tableFooterH) / pCount)));
  const pFontSize = 21;
  const pLineH = Math.round(pFontSize * 1.32);

  const scratchCtx = document.createElement('canvas').getContext('2d');
  if (!scratchCtx) throw new Error('Canvas 2D context unavailable');

  // Measure left table rows with full wrap
  const pMeasured = pRows.map((r) => {
    const labelTxt = r.label;
    scratchCtx.font = `600 ${pFontSize}px ${SANS}`;
    const lines = wrapTextFull(scratchCtx, labelTxt, pCols[0] - 28);
    const height = Math.max(pBaseRowH, lines.length * pLineH + 22);
    return { lines, height };
  });
  const pBodyH = pRows.length === 0 ? pBaseRowH : pMeasured.reduce((s, m) => s + m.height, 0);
  const pTableH = tableHeaderH + pBodyH + tableFooterH;

  // Measure right category table rows with full wrap
  const expenseCats = sortedCategories
    .filter((c) => c.pengeluaran > 0)
    .sort((a, b) => b.pengeluaran - a.pengeluaran);
  const cFontSize = 20.5;
  const cLineH = Math.round(cFontSize * 1.32);
  const cBaseRowH = Math.max(58, Math.min(66, Math.floor((baseMaxTableH - tableHeaderH - tableFooterH) / Math.max(1, cCount + 4))));

  const cMeasured = sortedCategories.map((cat) => {
    const catLabel = cat.category;
    scratchCtx.font = `600 ${cFontSize}px ${SANS}`;
    const lines = wrapTextFull(scratchCtx, catLabel, cCols[0] - 28);
    const height = Math.max(cBaseRowH, lines.length * cLineH + 22);
    return { lines, height };
  });
  const cBodyH = sortedCategories.length === 0 ? cBaseRowH : cMeasured.reduce((s, m) => s + m.height, 0);
  const cTableH = tableHeaderH + cBodyH + tableFooterH;

  // Measure expense proportion bars with full wrapped category names (no hidden bars)
  const barMeasured = expenseCats.map((cat) => {
    scratchCtx.font = `600 18.5px ${SANS}`;
    const lines = wrapTextFull(scratchCtx, cat.category, 210);
    const height = Math.max(44, lines.length * 24 + 16);
    return { lines, height };
  });
  const barBoxH =
    expenseCats.length > 0 && payload.totalPengeluaran > 0
      ? 72 + barMeasured.reduce((s, m) => s + m.height, 0) + 20
      : 0;
  const rightTotalH = cTableH + (barBoxH > 0 ? 28 + barBoxH : 0);

  const neededPageH = areaTop + sectionTitleH + Math.max(pTableH, rightTotalH) + bottomFooterReserve;
  const PAGE_H = neededPageH > BASE_PAGE_H ? neededPageH : BASE_PAGE_H;

  const { canvas, ctx } = createHdCanvas(PAGE_W, PAGE_H, 2);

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
    metaText: 'Dokumen Keuangan Resmi',
  });

  // 6 KPI Cards matching the exact web reference model
  const kpiGap = 14;
  const kpiW = (CONTENT_W - kpiGap * 5) / 6;
  const loanIn = payload.pinjamanMasuk || 0;
  const debtRepay = payload.pembayaranUtang || 0;
  const debtBalance = payload.saldoUtang || 0;
  const debtCount = payload.unpaidDebtCount || 0;
  const totalKasMasuk = payload.totalKasMasuk ?? payload.totalPemasukan + loanIn;
  const nonTunaiTf = payload.nonTunaiTransfer ?? payload.tikikuTransfer;
  const nonTunaiQr = payload.nonTunaiQris ?? payload.tikikuQris;
  const nonTunaiOutVal = payload.nonTunaiOut ?? 0;

  const kpiCards = [
    {
      label: 'Pemasukan Usaha',
      value: formatRupiah(payload.totalPemasukan),
      sub:
        loanIn > 0
          ? `+ Pinj. ${formatRupiah(loanIn)} · Total ${formatRupiah(totalKasMasuk)}`
          : 'Tanpa piutang & utang',
      bg: '#FFFFFF',
      border: '#E2E8F0',
      labelColor: '#64748B',
      labelWeight: '500',
      valueColor: '#0040C0',
      subColor: '#94A3B8',
    },
    {
      label: 'Total Pengeluaran',
      value: formatRupiah(payload.totalPengeluaran),
      sub:
        debtRepay > 0
          ? `Utang ${formatRupiah(debtRepay)} · Kas ${formatRupiah(payload.saldoBersih)}`
          : `Saldo Kas: ${formatRupiah(payload.saldoBersih)}`,
      bg: '#FFFFFF',
      border: '#E2E8F0',
      labelColor: '#64748B',
      labelWeight: '500',
      valueColor: '#DC2626',
      subColor: '#94A3B8',
    },
    {
      label: 'Saldo Tunai',
      value: formatRupiah(payload.saldoTunai),
      sub:
        payload.tunaiIn !== undefined && payload.tunaiOut !== undefined
          ? `Masuk ${formatRupiah(payload.tunaiIn)} − Keluar ${formatRupiah(payload.tunaiOut)}`
          : 'Kas fisik di tangan',
      bg: '#FFFFFF',
      border: payload.saldoTunai >= 0 ? '#A7F3D0' : '#FECACA',
      labelColor: payload.saldoTunai >= 0 ? '#065F46' : '#991B1B',
      labelWeight: '500',
      valueColor: payload.saldoTunai >= 0 ? '#047857' : '#DC2626',
      subColor: '#64748B',
    },
    {
      label: 'Saldo Non-Tunai',
      value: formatRupiah(payload.saldoNonTunai),
      sub:
        nonTunaiOutVal > 0
          ? `Tf ${formatRupiah(nonTunaiTf)} · QRIS ${formatRupiah(nonTunaiQr)} − ${formatRupiah(nonTunaiOutVal)}`
          : `Tf: ${formatRupiah(nonTunaiTf)} · QRIS: ${formatRupiah(nonTunaiQr)}`,
      bg: '#FFFFFF',
      border: '#C7D2FE',
      labelColor: '#3730A3',
      labelWeight: '500',
      valueColor: '#312E81',
      subColor: '#64748B',
    },
    {
      label: 'Piutang',
      value: formatRupiah((payload.corporateUnpaid ?? payload.corporateTotal) + (payload.codUnpaid ?? 0)),
      sub: `Corp: ${formatRupiah(payload.corporateUnpaid ?? payload.corporateTotal)} · COD: ${formatRupiah(payload.codUnpaid ?? 0)}`,
      bg: '#FFFDF2',
      border: '#FDE68A',
      labelColor: '#92400E',
      labelWeight: '600',
      valueColor: '#B45309',
      subColor: '#A16207',
    },
    {
      label: 'Saldo Utang',
      value: formatRupiah(debtBalance),
      sub: debtCount > 0 ? `${debtCount} belum lunas` : 'Tidak ada utang aktif',
      bg: debtBalance > 0 ? '#FFF6F7' : '#FFFFFF',
      border: debtBalance > 0 ? '#FECDD3' : '#E2E8F0',
      labelColor: debtBalance > 0 ? '#9F1239' : '#64748B',
      labelWeight: debtBalance > 0 ? '600' : '500',
      valueColor: debtBalance > 0 ? '#BE123C' : '#475569',
      subColor: debtBalance > 0 ? '#B03A52' : '#94A3B8',
    },
  ];

  kpiCards.forEach((card, idx) => {
    const cx = PAD_X + idx * (kpiW + kpiGap);
    ctx.save();
    drawRoundedRect(ctx, cx, kpiY, kpiW, kpiH, 16);
    ctx.fillStyle = card.bg;
    ctx.fill();
    ctx.strokeStyle = card.border;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    const kpiScale = kpiH / 102;
    const padL = 16;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = card.labelColor;
    ctx.font = `${card.labelWeight} ${Math.max(11, Math.round(13 * kpiScale))}px ${SANS}`;
    ctx.fillText(card.label, cx + padL, kpiY + Math.round(13 * kpiScale));

    const valSz = fitSingleLineFontSize(
      ctx,
      card.value,
      kpiW - padL * 2,
      '700',
      MONO,
      Math.max(18, Math.round(23 * kpiScale)),
      13
    );
    ctx.fillStyle = card.valueColor;
    ctx.font = `700 ${valSz}px ${MONO}`;
    ctx.fillText(card.value, cx + padL, kpiY + Math.round(36 * kpiScale));

    if (card.sub) {
      const subSz = Math.max(10.5, Math.round(11.5 * kpiScale));
      ctx.fillStyle = card.subColor;
      ctx.font = `400 ${subSz}px ${SANS}`;
      const subLines = wrapTextFull(ctx, card.sub, kpiW - padL * 2);
      subLines.forEach((sl, sIdx) => {
        ctx.fillText(sl, cx + padL, kpiY + Math.round(68 * kpiScale) + sIdx * Math.round(subSz * 1.24));
      });
    }
  });

  // Section titles
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = palette.headerBg;
  ctx.font = `800 19px ${SANS}`;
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
  const pHeaders = [
    payload.periodColHeader,
    'Pemasukan',
    'Pengeluaran',
    'Saldo',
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

  let pCursorY = tableTop + tableHeaderH;
  if (pRows.length === 0) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(PAD_X, pCursorY, leftW, pBaseRowH);
    ctx.fillStyle = '#94A3B8';
    ctx.font = `500 16px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Belum ada data pada periode ini', PAD_X + leftW / 2, pCursorY + pBaseRowH / 2);
    pCursorY += pBaseRowH;
  } else {
    pRows.forEach((r, rIdx) => {
      const m = pMeasured[rIdx];
      const ry = pCursorY;
      const rh = m.height;
      ctx.fillStyle = rIdx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
      ctx.fillRect(PAD_X, ry, leftW, rh);

      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(PAD_X, ry + rh);
      ctx.lineTo(PAD_X + leftW, ry + rh);
      ctx.stroke();

      let cx = PAD_X;
      const midY = ry + rh / 2;
      ctx.textBaseline = 'middle';

      ctx.fillStyle = '#0F172A';
      ctx.font = `600 ${pFontSize}px ${SANS}`;
      ctx.textAlign = 'left';
      const startY = midY - ((m.lines.length - 1) * pLineH) / 2;
      m.lines.forEach((line, lIdx) => {
        ctx.fillText(line, cx + 16, startY + lIdx * pLineH);
      });
      cx += pCols[0];

      ctx.strokeStyle = '#E2E8F0';
      ctx.beginPath();
      ctx.moveTo(cx, ry);
      ctx.lineTo(cx, ry + rh);
      ctx.stroke();
      drawRpCell(cx, pCols[1], midY, r.pemasukan, '#0040C0', `700 ${pFontSize}px ${MONO}`, true);
      cx += pCols[1];

      ctx.strokeStyle = '#E2E8F0';
      ctx.beginPath();
      ctx.moveTo(cx, ry);
      ctx.lineTo(cx, ry + rh);
      ctx.stroke();
      drawRpCell(cx, pCols[2], midY, r.pengeluaran, '#DC2626', `700 ${pFontSize}px ${MONO}`, true);
      cx += pCols[2];

      ctx.strokeStyle = '#E2E8F0';
      ctx.beginPath();
      ctx.moveTo(cx, ry);
      ctx.lineTo(cx, ry + rh);
      ctx.stroke();
      const sColor = r.saldo > 0 ? '#047857' : r.saldo < 0 ? '#DC2626' : '#94A3B8';
      drawRpCell(cx, pCols[3], midY, r.saldo, sColor, `700 ${pFontSize}px ${MONO}`, true);

      pCursorY += rh;
    });
  }

  // Left Footer Total
  const pfy = pCursorY;
  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(PAD_X, pfy, leftW, tableFooterH);
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(PAD_X, pfy);
  ctx.lineTo(PAD_X + leftW, pfy);
  ctx.stroke();

  let pfx = PAD_X;
  const pfmY = loanIn > 0 ? pfy + tableFooterH / 2 - 14 : pfy + tableFooterH / 2;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#334155';
  ctx.font = `800 16px ${SANS}`;
  ctx.fillText('TOTAL', pfx + 18, pfy + tableFooterH / 2);
  pfx += pCols[0];

  drawRpCell(pfx, pCols[1], pfmY, payload.totalPemasukan, '#0040C0', `800 17px ${MONO}`);
  if (loanIn > 0) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#BE123C';
    ctx.font = `700 12px ${SANS}`;
    ctx.fillText(`+ Pinj. ${formatRupiah(loanIn)}`, pfx + pCols[1] - 16, pfmY + 20);
    ctx.fillStyle = '#0F172A';
    ctx.font = `800 12px ${SANS}`;
    ctx.fillText(`Total ${formatRupiah(totalKasMasuk)}`, pfx + pCols[1] - 16, pfmY + 35);
  }
  pfx += pCols[1];
  drawRpCell(pfx, pCols[2], pfy + tableFooterH / 2, payload.totalPengeluaran, '#DC2626', `800 17px ${MONO}`);
  pfx += pCols[2];
  drawRpCell(
    pfx,
    pCols[3],
    pfy + tableFooterH / 2,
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
  const cHeaders = ['Kategori', 'Pemasukan', 'Pengeluaran'];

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

  let cCursorY = tableTop + tableHeaderH;
  if (sortedCategories.length === 0) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(rightX, cCursorY, rightW, cBaseRowH);
    ctx.fillStyle = '#94A3B8';
    ctx.font = `500 16px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Belum ada kategori tercatat', rightX + rightW / 2, cCursorY + cBaseRowH / 2);
    cCursorY += cBaseRowH;
  } else {
    sortedCategories.forEach((cat, idx) => {
      const m = cMeasured[idx];
      const ry = cCursorY;
      const rh = m.height;
      const isCorpCat = cat.category.toLowerCase().includes('pengiriman corporate');
      const isCorpHasPaid = isCorpCat && cat.pemasukan > 0;
      ctx.fillStyle = isCorpCat
        ? isCorpHasPaid
          ? '#ECFDF5'
          : '#FFFBEB'
        : idx % 2 === 0
          ? '#FFFFFF'
          : '#F8FAFC';
      ctx.fillRect(rightX, ry, rightW, rh);

      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(rightX, ry + rh);
      ctx.lineTo(rightX + rightW, ry + rh);
      ctx.stroke();

      let rx = rightX;
      const midY = ry + rh / 2;
      ctx.textBaseline = 'middle';

      ctx.fillStyle = isCorpCat ? (isCorpHasPaid ? '#065F46' : '#92400E') : '#0F172A';
      ctx.font = `600 ${cFontSize}px ${SANS}`;
      ctx.textAlign = 'left';
      const startY = midY - ((m.lines.length - 1) * cLineH) / 2;
      m.lines.forEach((line, lIdx) => {
        ctx.fillText(line, rx + 16, startY + lIdx * cLineH);
      });
      rx += cCols[0];

      ctx.strokeStyle = '#E2E8F0';
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx, ry + rh);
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
      ctx.lineTo(rx, ry + rh);
      ctx.stroke();
      drawRpCell(rx, cCols[2], midY, cat.pengeluaran, '#DC2626', `700 ${cFontSize}px ${MONO}`, true);

      cCursorY += rh;
    });
  }

  // Right Table Footer
  const cfy = cCursorY;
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

  // --- RIGHT BOTTOM: Visual Expense Proportion Card (ALL categories, wrapped labels) ---
  if (barBoxH > 0) {
    const barBoxY = tableTop + cTableH + 28;
    ctx.save();
    drawRoundedRect(ctx, rightX, barBoxY, rightW, barBoxH, 16);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#475569';
    ctx.font = `600 16px ${SANS}`;
    ctx.fillText('Proporsi Pengeluaran per Kategori', rightX + 24, barBoxY + 20);

    let barY = barBoxY + 58;
    expenseCats.forEach((cat, idx) => {
      const bm = barMeasured[idx];
      const pct = (cat.pengeluaran / payload.totalPengeluaran) * 100;
      const color = EXPENSE_PIE_COLORS[idx % EXPENSE_PIE_COLORS.length];
      const bMidY = barY + bm.height / 2;

      ctx.fillStyle = color;
      ctx.fillRect(rightX + 24, bMidY - 6, 12, 12);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#1E293B';
      ctx.font = `600 14.5px ${SANS}`;
      const startY = bMidY - ((bm.lines.length - 1) * 19) / 2;
      bm.lines.forEach((line, lIdx) => {
        ctx.fillText(line, rightX + 46, startY + lIdx * 19);
      });

      const trackX = rightX + 266;
      const trackW = rightW - 266 - 208;
      ctx.fillStyle = '#E2E8F0';
      drawRoundedRect(ctx, trackX, bMidY - 7, trackW, 14, 7);
      ctx.fill();

      const fillW = Math.max(6, Math.round((pct / 100) * trackW));
      ctx.fillStyle = color;
      drawRoundedRect(ctx, trackX, bMidY - 7, fillW, 14, 7);
      ctx.fill();

      ctx.textAlign = 'right';
      ctx.fillStyle = '#0F172A';
      ctx.font = `700 13.5px ${MONO}`;
      ctx.fillText(`${pct.toFixed(1)}%`, rightX + rightW - 130, bMidY);

      ctx.fillStyle = '#DC2626';
      ctx.font = `600 13px ${MONO}`;
      ctx.fillText(formatRupiah(cat.pengeluaran), rightX + rightW - 22, bMidY);

      barY += bm.height;
    });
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
    canvas.toBlob(resolve, 'image/jpeg', 0.95)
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
  const headerStripH = 236;
  const kpiY = headerStripH + 26;
  const kpiH = 104;
  const tableTop = kpiY + kpiH + 22;
  const headerH = 60;
  const footerH = 74;
  const bottomReserve = 74;

  const colWidths = [74, 240, 500, 290, 250, 488, 320]; // sums to 2162
  const baseRowH = Math.max(
    64,
    Math.min(76, Math.floor((BASE_PAGE_H - tableTop - bottomReserve - headerH - footerH) / rowCount))
  );
  const fSize = 21.5;
  const lineH = Math.round(fSize * 1.32);

  const scratchCtx = document.createElement('canvas').getContext('2d');
  if (!scratchCtx) throw new Error('Canvas 2D context unavailable');

  const measuredCorp = payload.rows.map((r) => {
    scratchCtx.font = `600 ${fSize - 1}px ${SANS}`;
    const dateLines = wrapTextFull(scratchCtx, r.dateLabel, colWidths[1] - 32);
    scratchCtx.font = `700 ${fSize}px ${SANS}`;
    const descLines = wrapTextFull(scratchCtx, r.description, colWidths[2] - 32);
    scratchCtx.font = `500 ${fSize - 1}px ${SANS}`;
    const noteLines = wrapTextFull(scratchCtx, r.notes || '—', colWidths[5] - 32);
    scratchCtx.font = `500 ${fSize - 1.5}px ${SANS}`;
    const updLines = wrapTextFull(scratchCtx, r.updatedLabel, colWidths[6] - 32);
    const maxLines = Math.max(dateLines.length, descLines.length, noteLines.length, updLines.length);
    const height = Math.max(baseRowH, maxLines * lineH + 24);
    return { dateLines, descLines, noteLines, updLines, height };
  });

  const bodyH = payload.rows.length === 0 ? baseRowH : measuredCorp.reduce((s, m) => s + m.height, 0);
  const tableH = headerH + bodyH + footerH;
  const neededPageH = tableTop + tableH + bottomReserve;
  const PAGE_H = neededPageH > BASE_PAGE_H ? neededPageH : BASE_PAGE_H;

  const { canvas, ctx } = createHdCanvas(PAGE_W, PAGE_H, 2);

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
    metaText: `Filter: ${payload.filterLabel}`,
  });

  // 3 Clean KPI Cards (without redundant Sudah Dibayar card)
  const kpiGap = 24;
  const kpiW = (CONTENT_W - kpiGap * 2) / 3;
  const kpiCards = [
    {
      label: 'Total Piutang Corporate',
      value: formatRupiah(payload.totalAmount),
      sub: '',
      bg: '#FFFDF2',
      border: '#FDE68A',
      labelColor: '#92400E',
      labelWeight: '600',
      valueColor: '#B45309',
      subColor: '#A16207',
    },
    {
      label: 'Belum Dibayar (Piutang)',
      value: formatRupiah(payload.unpaidAmount),
      sub: 'Menunggu pelunasan invoice',
      bg: '#FFFFFF',
      border: '#FECACA',
      labelColor: '#991B1B',
      labelWeight: '500',
      valueColor: '#DC2626',
      subColor: '#64748B',
    },
    {
      label: 'Total Pengiriman',
      value: `${payload.rows.length} pengiriman`,
      sub: `Periode tahun ${payload.year}`,
      bg: '#FFFFFF',
      border: '#E2E8F0',
      labelColor: '#64748B',
      labelWeight: '500',
      valueColor: '#002B7F',
      subColor: '#94A3B8',
    },
  ];

  kpiCards.forEach((card, idx) => {
    const cx = PAD_X + idx * (kpiW + kpiGap);
    ctx.save();
    drawRoundedRect(ctx, cx, kpiY, kpiW, kpiH, 16);
    ctx.fillStyle = card.bg;
    ctx.fill();
    ctx.strokeStyle = card.border;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    const kScale = kpiH / 102;
    const padL = 20;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = card.labelColor;
    ctx.font = `${card.labelWeight} ${Math.max(11.5, Math.round(13.5 * kScale))}px ${SANS}`;
    ctx.fillText(card.label, cx + padL, kpiY + Math.round(13 * kScale));

    const valSz = fitSingleLineFontSize(
      ctx,
      card.value,
      kpiW - padL * 2,
      '700',
      MONO,
      Math.max(20, Math.round(26 * kScale)),
      14
    );
    ctx.fillStyle = card.valueColor;
    ctx.font = `700 ${valSz}px ${MONO}`;
    ctx.fillText(card.value, cx + padL, kpiY + Math.round(36 * kScale));

    if (card.sub) {
      const subSz = Math.max(11, Math.round(12 * kScale));
      ctx.fillStyle = card.subColor;
      ctx.font = `400 ${subSz}px ${SANS}`;
      const subLines = wrapTextFull(ctx, card.sub, kpiW - padL * 2);
      subLines.forEach((sl, sIdx) => {
        ctx.fillText(sl, cx + padL, kpiY + Math.round(68 * kScale) + sIdx * Math.round(subSz * 1.24));
      });
    }
  });

  // Table Geometry (auto-scaled heights so NOTHING wraps out or clips)
  const headers = ['No', 'Tanggal', 'Nama Perusahaan / Keterangan', 'Nominal Tagihan', 'Status', 'Catatan', 'Update Terakhir'];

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
    ctx.font = `700 17px ${SANS}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = i === 0 || i === 4 ? 'center' : i === 3 ? 'right' : 'left';
    const tx = i === 0 || i === 4 ? hx + colWidths[i] / 2 : i === 3 ? hx + colWidths[i] - 18 : hx + 18;
    ctx.fillText(h, tx, tableTop + headerH / 2);
    hx += colWidths[i];
  });

  let corpCursorY = tableTop + headerH;
  if (payload.rows.length === 0) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(PAD_X, corpCursorY, CONTENT_W, baseRowH);
    ctx.fillStyle = '#94A3B8';
    ctx.font = `500 18px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Belum ada data pengiriman corporate untuk filter ini', PAD_X + CONTENT_W / 2, corpCursorY + baseRowH / 2);
    corpCursorY += baseRowH;
  } else {
    payload.rows.forEach((r, idx) => {
      const m = measuredCorp[idx];
      const ry = corpCursorY;
      const rh = m.height;
      ctx.fillStyle = r.isPaid ? '#ECFDF5' : idx % 2 === 0 ? '#FFFFFF' : '#FFFBEB';
      ctx.fillRect(PAD_X, ry, CONTENT_W, rh);
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(PAD_X, ry + rh);
      ctx.lineTo(PAD_X + CONTENT_W, ry + rh);
      ctx.stroke();

      let rx = PAD_X;
      const midY = ry + rh / 2;
      ctx.textBaseline = 'middle';
      const drawLines = (lines: string[], xPos: number) => {
        const startY = midY - ((lines.length - 1) * lineH) / 2;
        lines.forEach((ln, lIdx) => ctx.fillText(ln, xPos, startY + lIdx * lineH));
      };

      for (let c = 0; c < colWidths.length; c += 1) {
        if (c > 0) {
          ctx.strokeStyle = '#E2E8F0';
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx, ry + rh);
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
          drawLines(m.dateLines, rx + 16);
        } else if (c === 2) {
          ctx.textAlign = 'left';
          ctx.fillStyle = '#0F172A';
          ctx.font = `700 ${fSize}px ${SANS}`;
          drawLines(m.descLines, rx + 16);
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
          ctx.font = `700 ${fSize - 1.5}px ${SANS}`;
          ctx.fillText(r.isPaid ? 'Sudah Dibayar' : 'Belum Dibayar', rx + colWidths[c] / 2, midY);
        } else if (c === 5) {
          ctx.textAlign = 'left';
          ctx.fillStyle = r.notes ? '#334155' : '#94A3B8';
          ctx.font = `500 ${fSize - 1}px ${SANS}`;
          drawLines(m.noteLines, rx + 16);
        } else if (c === 6) {
          ctx.textAlign = 'left';
          ctx.fillStyle = '#475569';
          ctx.font = `500 ${fSize - 1.5}px ${SANS}`;
          drawLines(m.updLines, rx + 16);
        }
        rx += colWidths[c];
      }
      corpCursorY += rh;
    });
  }

  // Footer
  const fy = corpCursorY;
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
  ctx.fillText(`TOTAL PIUTANG CORPORATE (${payload.year})`, PAD_X + labelSpanW - 20, fy + footerH / 2);

  const amtX = PAD_X + labelSpanW;
  ctx.fillStyle = '#B45309';
  ctx.font = `800 21px ${MONO}`;
  ctx.textAlign = 'left';
  ctx.fillText('Rp', amtX + 18, fy + footerH / 2);
  ctx.textAlign = 'right';
  ctx.fillText(payload.totalAmount.toLocaleString('id-ID'), amtX + colWidths[3] - 18, fy + footerH / 2);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#DC2626';
  ctx.font = `700 18.5px ${SANS}`;
  ctx.fillText(`Belum Dibayar: ${formatRupiah(payload.unpaidAmount)}`, amtX + colWidths[3] + 24, fy + footerH / 2);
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
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.95));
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

  // Dynamic wrapping heights — NEVER clip text with ellipsis!
  const sumRowCount = Math.max(1, payload.summaryRows.length);
  const detRowCount = Math.max(1, payload.detailRows.length);
  const colGap = 28;
  const leftW = Math.floor(CONTENT_W * 0.44);
  const rightW = CONTENT_W - leftW - colGap;
  const leftX = PAD_X;
  const rightX = PAD_X + leftW + colGap;

  const lCols = [
    Math.round(leftW * 0.40),
    Math.round(leftW * 0.14),
    Math.round(leftW * 0.16),
    leftW - Math.round(leftW * 0.40) - Math.round(leftW * 0.14) - Math.round(leftW * 0.16),
  ];
  const rCols = [
    Math.round(rightW * 0.17),
    Math.round(rightW * 0.19),
    Math.round(rightW * 0.42),
    rightW - Math.round(rightW * 0.17) - Math.round(rightW * 0.19) - Math.round(rightW * 0.42),
  ];

  const headerStripH = 236;
  const kpiY = headerStripH + 26;
  const kpiH = 104;
  const panelTop = kpiY + kpiH + 20;
  const titleH = 40;
  const headerH = 56;
  const sumFootH = 54;
  const bottomReserve = 74;

  const baseAvailRowsH = BASE_PAGE_H - panelTop - titleH - headerH - sumFootH - bottomReserve;
  const lBaseRowH = Math.max(46, Math.min(54, Math.floor(baseAvailRowsH / sumRowCount)));
  const rBaseRowH = Math.max(46, Math.min(54, Math.floor(baseAvailRowsH / detRowCount)));
  const lFont = 15.5;
  const rFont = 15.5;
  const lLineH = Math.round(lFont * 1.32);
  const rLineH = Math.round(rFont * 1.32);

  const scratchCtx = document.createElement('canvas').getContext('2d');
  if (!scratchCtx) throw new Error('Canvas 2D context unavailable');

  const lMeasured = payload.summaryRows.map((r) => {
    scratchCtx.font = `600 ${lFont}px ${SANS}`;
    const lines = wrapTextFull(scratchCtx, r.name, lCols[0] - 42);
    const height = Math.max(lBaseRowH, lines.length * lLineH + 20);
    return { lines, height };
  });
  const rMeasured = payload.detailRows.map((d) => {
    scratchCtx.font = `600 ${rFont}px ${SANS}`;
    const dateLines = wrapTextFull(scratchCtx, d.dateLabel, rCols[0] - 24);
    scratchCtx.font = `700 ${rFont}px ${SANS}`;
    const nameLines = wrapTextFull(scratchCtx, d.subAgenName, rCols[1] - 24);
    scratchCtx.font = `500 ${rFont}px ${SANS}`;
    const descCombined = d.notes ? `${d.description} · ${d.notes}` : d.description;
    const descLines = wrapTextFull(scratchCtx, descCombined, rCols[2] - 26);
    const maxL = Math.max(dateLines.length, nameLines.length, descLines.length);
    const height = Math.max(rBaseRowH, maxL * rLineH + 20);
    return { dateLines, nameLines, descLines, height };
  });

  const lBodyH = payload.summaryRows.length === 0 ? lBaseRowH : lMeasured.reduce((s, m) => s + m.height, 0);
  const rBodyH = payload.detailRows.length === 0 ? rBaseRowH : rMeasured.reduce((s, m) => s + m.height, 0);
  const lTableH = headerH + lBodyH + sumFootH;
  const rTableH = headerH + rBodyH + sumFootH;
  const neededPageH = panelTop + titleH + Math.max(lTableH, rTableH) + bottomReserve;
  const PAGE_H = neededPageH > BASE_PAGE_H ? neededPageH : BASE_PAGE_H;

  const { canvas, ctx } = createHdCanvas(PAGE_W, PAGE_H, 2);

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);

  const updateText = payload.latestUpdateLabel
    ? `Update terakhir: ${payload.latestUpdateLabel} · oleh ${payload.latestUpdatedBy}`
    : 'Laporan Keuangan Harian';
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

  // 4 KPI Cards matching the exact web reference model
  const kpiGap = 20;
  const kpiW = (CONTENT_W - kpiGap * 3) / 4;
  const kpiCards = [
    {
      label: 'Total Pengeluaran Sub Agen',
      value: formatRupiah(payload.totalAmount),
      sub: `Periode ${payload.periodLabel}`,
      bg: '#FFFFFF',
      border: '#FECACA',
      labelColor: '#991B1B',
      labelWeight: '500',
      valueColor: '#DC2626',
      subColor: '#64748B',
    },
    {
      label: 'Total Transaksi',
      value: `${payload.totalTransactions} transaksi`,
      sub: '',
      bg: '#FFFFFF',
      border: '#E2E8F0',
      labelColor: '#64748B',
      labelWeight: '500',
      valueColor: '#002B7F',
      subColor: '#94A3B8',
    },
    {
      label: 'Sub Agen Tertinggi',
      value: payload.topSubAgenName || '—',
      sub: payload.topSubAgenTotal > 0 ? formatRupiah(payload.topSubAgenTotal) : 'Belum ada data',
      bg: '#FFFFFF',
      border: '#E2E8F0',
      labelColor: '#64748B',
      labelWeight: '500',
      valueColor: '#0F172A',
      subColor: payload.topSubAgenTotal > 0 ? '#DC2626' : '#94A3B8',
    },
    {
      label: 'Sub Agen Aktif',
      value: `${payload.activeSubAgenCount} / ${payload.totalSubAgenCount}`,
      sub: '',
      bg: '#FFFFFF',
      border: '#A7F3D0',
      labelColor: '#065F46',
      labelWeight: '500',
      valueColor: '#047857',
      subColor: '#64748B',
    },
  ];

  kpiCards.forEach((card, idx) => {
    const cx = PAD_X + idx * (kpiW + kpiGap);
    ctx.save();
    drawRoundedRect(ctx, cx, kpiY, kpiW, kpiH, 16);
    ctx.fillStyle = card.bg;
    ctx.fill();
    ctx.strokeStyle = card.border;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    const skScale = kpiH / 102;
    const padL = 20;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = card.labelColor;
    ctx.font = `${card.labelWeight} ${Math.max(11.5, Math.round(13.5 * skScale))}px ${SANS}`;
    ctx.fillText(card.label, cx + padL, kpiY + Math.round(13 * skScale));

    const valSz = fitSingleLineFontSize(
      ctx,
      card.value,
      kpiW - padL * 2,
      '700',
      MONO,
      Math.max(19, Math.round(25 * skScale)),
      14
    );
    ctx.fillStyle = card.valueColor;
    ctx.font = `700 ${valSz}px ${MONO}`;
    ctx.fillText(card.value, cx + padL, kpiY + Math.round(36 * skScale));

    if (card.sub) {
      const subSz = Math.max(10.5, Math.round(12 * skScale));
      ctx.fillStyle = card.subColor;
      ctx.font = `400 ${subSz}px ${SANS}`;
      const subLines = wrapTextFull(ctx, card.sub, kpiW - padL * 2);
      subLines.forEach((sl, sIdx) => {
        ctx.fillText(sl, cx + padL, kpiY + Math.round(68 * skScale) + sIdx * Math.round(subSz * 1.24));
      });
    }
  });

  // LEFT TABLE: Ringkasan per Sub Agen
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = palette.headerBg;
  ctx.font = `800 20px ${SANS}`;
  ctx.fillText(`RINGKASAN SUB AGEN (${payload.summaryRows.length})`, leftX, panelTop + titleH * 0.46);

  const lTableTop = panelTop + titleH;
  const shownSumRows = payload.summaryRows;

  ctx.save();
  drawRoundedRect(ctx, leftX, lTableTop, leftW, lTableH, 12);
  ctx.clip();
  ctx.fillStyle = palette.headerBg;
  ctx.fillRect(leftX, lTableTop, leftW, headerH);
  ctx.fillStyle = palette.accentSoft;
  ctx.fillRect(leftX, lTableTop + headerH - 3, leftW, 3);
  const lHeaders = ['Sub Agen', 'Jml', 'Porsi', 'Total Keluar'];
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
    ctx.font = `700 15.5px ${SANS}`;
    ctx.textAlign = lAligns[i];
    ctx.fillText(
      h,
      lAligns[i] === 'center' ? lhx + cw / 2 : lAligns[i] === 'right' ? lhx + cw - 14 : lhx + 16,
      lTableTop + headerH / 2
    );
    lhx += cw;
  });

  let lry = lTableTop + headerH;
  if (shownSumRows.length === 0) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(leftX, lry, leftW, lBaseRowH);
    lry += lBaseRowH;
  } else {
    shownSumRows.forEach((r, idx) => {
      const m = lMeasured[idx];
      const rh = m.height;
      ctx.fillStyle = idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
      ctx.fillRect(leftX, lry, leftW, rh);
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(leftX, lry + rh);
      ctx.lineTo(leftX + leftW, lry + rh);
      ctx.stroke();

      const midY = lry + rh / 2;
      let cx = leftX;
      ctx.fillStyle = r.total > 0 ? EXPENSE_PIE_COLORS[idx % EXPENSE_PIE_COLORS.length] : '#CBD5E1';
      ctx.fillRect(cx + 14, midY - 5, 10, 10);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#0F172A';
      ctx.font = `600 ${lFont}px ${SANS}`;
      const startY = midY - ((m.lines.length - 1) * lLineH) / 2;
      m.lines.forEach((ln, lIdx) => ctx.fillText(ln, cx + 32, startY + lIdx * lLineH));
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
      lry += rh;
    });
  }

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
  ctx.font = `800 20px ${SANS}`;
  ctx.fillText('RINCIAN PENGELUARAN SUB AGEN', rightX, panelTop + titleH * 0.46);

  const rTableTop = panelTop + titleH;
  const shownDetails = payload.detailRows;

  ctx.save();
  drawRoundedRect(ctx, rightX, rTableTop, rightW, rTableH, 12);
  ctx.clip();
  ctx.fillStyle = palette.headerBg;
  ctx.fillRect(rightX, rTableTop, rightW, headerH);
  ctx.fillStyle = palette.accentSoft;
  ctx.fillRect(rightX, rTableTop + headerH - 3, rightW, 3);
  const rHeaders = ['Tanggal', 'Sub Agen', 'Keterangan / Catatan', 'Nominal'];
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
    ctx.font = `700 15.5px ${SANS}`;
    ctx.textAlign = rAligns[i];
    ctx.fillText(h, rAligns[i] === 'right' ? rhx + cw - 14 : rhx + 14, rTableTop + headerH / 2);
    rhx += cw;
  });

  let rry = rTableTop + headerH;
  if (shownDetails.length === 0) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(rightX, rry, rightW, rBaseRowH);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#64748B';
    ctx.font = `500 15px ${SANS}`;
    ctx.fillText('Belum ada transaksi pengeluaran Sub Agen pada periode ini.', rightX + rightW / 2, rry + rBaseRowH / 2);
    rry += rBaseRowH;
  } else {
    shownDetails.forEach((d, idx) => {
      const m = rMeasured[idx];
      const rh = m.height;
      ctx.fillStyle = idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
      ctx.fillRect(rightX, rry, rightW, rh);
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(rightX, rry + rh);
      ctx.lineTo(rightX + rightW, rry + rh);
      ctx.stroke();

      const midY = rry + rh / 2;
      const drawLines = (lines: string[], xPos: number) => {
        const startY = midY - ((lines.length - 1) * rLineH) / 2;
        lines.forEach((ln, lIdx) => ctx.fillText(ln, xPos, startY + lIdx * rLineH));
      };
      let cx = rightX;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#334155';
      ctx.font = `600 ${rFont}px ${SANS}`;
      drawLines(m.dateLines, cx + 14);
      cx += rCols[0];

      ctx.fillStyle = '#002B7F';
      ctx.font = `700 ${rFont}px ${SANS}`;
      drawLines(m.nameLines, cx + 14);
      cx += rCols[1];

      ctx.fillStyle = '#0F172A';
      ctx.font = `500 ${rFont}px ${SANS}`;
      drawLines(m.descLines, cx + 14);
      cx += rCols[2];

      ctx.textAlign = 'right';
      ctx.fillStyle = '#DC2626';
      ctx.font = `700 ${rFont}px ${MONO}`;
      ctx.fillText(formatRupiah(d.amount), cx + rCols[3] - 14, midY);
      rry += rh;
    });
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

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.95));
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

export interface DebtReportJpgRow {
  scope: 'Harian' | 'Khusus';
  borrowDate: string;
  lenderName: string;
  notes?: string;
  paymentMethod: string;
  originalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  statusLabel: 'Lunas' | 'Cicilan' | 'Belum Terbayar';
  updatedLabel: string;
  updatedBy: string;
  restoredLabel?: string;
}

export interface DebtReportJpgPayload {
  fileName: string;
  periodLabel: string;
  dailyUnpaid: number;
  dailyCount: number;
  khususUnpaid: number;
  khususCount: number;
  showKhusus: boolean;
  totalUnpaid: number;
  totalPaid: number;
  rows: DebtReportJpgRow[];
  latestUpdateLabel: string;
  latestUpdatedBy: string;
  themeDateISO?: string;
}

export async function downloadDebtReportAsJpg(payload: DebtReportJpgPayload): Promise<string> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // continue
    }
  }
  const palette = resolveReportCanvasPalette(payload.themeDateISO, 'utang');
  const SANS = REPORT_SANS;
  const MONO = REPORT_MONO;
  const { logoImg, mascotImg, isTransparentLogo } = await loadReportAssets(palette);

  const headerH = 216;
  const kpiGapY = 18;
  const kpiH = 92;
  const tableGapY = 20;
  const tableHeaderH = 54;
  const footerRowH = 68;
  const bottomReserve = 82;

  // 7 Columns summing exactly to CONTENT_W (2162px)
  const colWidths = [70, 128, 178, 520, 210, 326, 250, 480];
  // adjust slightly if needed to sum to 2162
  const sumW = colWidths.reduce((a, b) => a + b, 0);
  if (sumW !== CONTENT_W) colWidths[3] += CONTENT_W - sumW;
  const headers = ['No', 'Jenis', 'Tgl Pinjam', 'Nama / Sumber Pinjaman', 'Metode Awal', 'Pinjaman / Sisa', 'Status', 'Diperbarui'];
  const aligns: CanvasTextAlign[] = ['center', 'center', 'left', 'left', 'left', 'right', 'center', 'left'];

  const scratch = document.createElement('canvas').getContext('2d');
  if (!scratch) throw new Error('Canvas 2D context unavailable');

  const rowPadY = 12;
  const bodyLH = 23;
  const smallLH = 19;

  interface MeasuredDebt {
    nameLines: string[];
    noteLines: string[];
    metaLines: string[];
    restoredLines: string[];
    height: number;
  }

  const measured: MeasuredDebt[] = payload.rows.map((r) => {
    scratch.font = `700 16px ${SANS}`;
    const nameLines = wrapTextFull(scratch, r.lenderName, colWidths[3] - 32);
    scratch.font = `500 13.5px ${SANS}`;
    const noteLines = r.notes ? wrapTextFull(scratch, r.notes, colWidths[3] - 32) : [];
    const metaText = r.updatedBy ? `${r.updatedBy}${r.updatedLabel ? ` · ${r.updatedLabel}` : ''}` : r.updatedLabel || '—';
    scratch.font = `500 13.5px ${SANS}`;
    const metaLines = wrapTextFull(scratch, metaText, colWidths[7] - 28);
    scratch.font = `600 12.5px ${SANS}`;
    const restoredLines = r.restoredLabel ? wrapTextFull(scratch, r.restoredLabel, colWidths[7] - 28) : [];

    const col3H = nameLines.length * bodyLH + (noteLines.length > 0 ? 4 + noteLines.length * smallLH : 0);
    const col7H = metaLines.length * smallLH + (restoredLines.length > 0 ? 4 + restoredLines.length * 18 : 0);
    const h = Math.max(58, Math.max(col3H, col7H) + rowPadY * 2);
    return { nameLines, noteLines, metaLines, restoredLines, height: h };
  });

  const bodyH = payload.rows.length > 0 ? measured.reduce((s, m) => s + m.height, 0) : 92;
  const tableTop = headerH + kpiGapY + kpiH + tableGapY;
  const neededH = tableTop + tableHeaderH + bodyH + footerRowH + bottomReserve;
  const PAGE_H = Math.max(BASE_PAGE_H, neededH);

  const { canvas, ctx } = createHdCanvas(PAGE_W, PAGE_H, 2);

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);

  drawThemedReportHeader({
    ctx,
    pageW: PAGE_W,
    padX: PAD_X,
    headerH,
    palette,
    logoImg,
    mascotImg,
    isTransparentLogo,
    docBadge: 'LAPORAN UTANG & CICILAN',
    titleText: `Saldo Utang · ${payload.periodLabel}`,
    updateText: payload.latestUpdateLabel
      ? `Update terakhir: ${payload.latestUpdateLabel} · oleh ${payload.latestUpdatedBy}`
      : 'Ringkasan pinjaman & pelunasan cabang',
    metaText: 'Dokumen Keuangan Resmi',
  });

  // 3 Clean KPI Cards (without redundant Total Sudah Dibayar card)
  const kpiY = headerH + kpiGapY;
  const kpiGap = 20;
  const kpiW = (CONTENT_W - kpiGap * 2) / 3;
  const kpis = [
    {
      label: 'Utang Harian Belum Dibayar',
      value: formatRupiah(payload.dailyUnpaid),
      sub: `${payload.dailyCount} pinjaman aktif`,
      border: '#FCD34D',
      bg: '#FFFBEB',
      valColor: '#B45309',
    },
    {
      label: 'Utang Khusus Belum Dibayar',
      value: payload.showKhusus ? formatRupiah(payload.khususUnpaid) : 'Akses Terbatas',
      sub: payload.showKhusus ? `${payload.khususCount} pinjaman aktif` : 'Perlu izin khusus',
      border: '#C7D2FE',
      bg: '#EEF2FF',
      valColor: '#3730A3',
    },
    {
      label: 'Total Sisa Utang',
      value: formatRupiah(payload.totalUnpaid),
      sub: payload.periodLabel,
      border: '#FECDD3',
      bg: '#FFF1F2',
      valColor: '#BE123C',
    },
  ];
  kpis.forEach((k, i) => {
    const x = PAD_X + i * (kpiW + kpiGap);
    ctx.save();
    drawRoundedRect(ctx, x, kpiY, kpiW, kpiH, 12);
    ctx.fillStyle = k.bg;
    ctx.fill();
    ctx.strokeStyle = k.border;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#475569';
    ctx.font = `700 13.5px ${SANS}`;
    ctx.fillText(k.label, x + 20, kpiY + 14);

    ctx.fillStyle = k.valColor;
    ctx.font = `800 26px ${MONO}`;
    ctx.fillText(k.value, x + 20, kpiY + 37);

    ctx.fillStyle = '#64748B';
    ctx.font = `500 12.5px ${SANS}`;
    ctx.fillText(k.sub, x + 20, kpiY + 69);
  });

  // Table header
  ctx.fillStyle = palette.headerBg;
  ctx.fillRect(PAD_X, tableTop, CONTENT_W, tableHeaderH);
  ctx.fillStyle = palette.accentSoft;
  ctx.fillRect(PAD_X, tableTop + tableHeaderH - 3, CONTENT_W, 3);

  ctx.textBaseline = 'middle';
  let hx = PAD_X;
  headers.forEach((h, i) => {
    const cw = colWidths[i];
    if (i > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hx, tableTop);
      ctx.lineTo(hx, tableTop + tableHeaderH);
      ctx.stroke();
    }
    ctx.textAlign = aligns[i];
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 15px ${SANS}`;
    const tx = aligns[i] === 'right' ? hx + cw - 16 : aligns[i] === 'center' ? hx + cw / 2 : hx + 16;
    ctx.fillText(h, tx, tableTop + tableHeaderH / 2);
    hx += cw;
  });

  let cy = tableTop + tableHeaderH;
  if (payload.rows.length === 0) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(PAD_X, cy, CONTENT_W, bodyH);
    ctx.fillStyle = '#64748B';
    ctx.font = `500 16px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Tidak ada data utang pada filter periode ini.', PAD_X + CONTENT_W / 2, cy + bodyH / 2);
    cy += bodyH;
  } else {
    payload.rows.forEach((r, idx) => {
      const m = measured[idx];
      const rh = m.height;
      ctx.fillStyle = idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
      ctx.fillRect(PAD_X, cy, CONTENT_W, rh);
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(PAD_X, cy + rh);
      ctx.lineTo(PAD_X + CONTENT_W, cy + rh);
      ctx.stroke();

      let rx = PAD_X;
      colWidths.forEach((cw, ci) => {
        if (ci > 0) {
          ctx.strokeStyle = '#E2E8F0';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(rx, cy);
          ctx.lineTo(rx, cy + rh);
          ctx.stroke();
        }
        const midY = cy + rh / 2;
        ctx.textBaseline = 'middle';
        if (ci === 0) {
          ctx.textAlign = 'center';
          ctx.fillStyle = '#475569';
          ctx.font = `700 14px ${MONO}`;
          ctx.fillText(String(idx + 1), rx + cw / 2, midY);
        } else if (ci === 1) {
          ctx.textAlign = 'center';
          ctx.fillStyle = r.scope === 'Khusus' ? '#3730A3' : '#B45309';
          ctx.font = `700 13.5px ${SANS}`;
          ctx.fillText(r.scope, rx + cw / 2, midY);
        } else if (ci === 2) {
          ctx.textAlign = 'left';
          ctx.fillStyle = '#334155';
          ctx.font = `600 14px ${SANS}`;
          ctx.fillText(r.borrowDate, rx + 14, midY);
        } else if (ci === 3) {
          ctx.textAlign = 'left';
          const blockH = m.nameLines.length * bodyLH + (m.noteLines.length > 0 ? 4 + m.noteLines.length * smallLH : 0);
          let ty = cy + (rh - blockH) / 2 + bodyLH / 2;
          ctx.fillStyle = '#0F172A';
          ctx.font = `700 16px ${SANS}`;
          m.nameLines.forEach((line) => {
            ctx.fillText(line, rx + 16, ty);
            ty += bodyLH;
          });
          if (m.noteLines.length > 0) {
            ty += 4 - (bodyLH - smallLH) / 2;
            ctx.fillStyle = '#64748B';
            ctx.font = `500 13.5px ${SANS}`;
            m.noteLines.forEach((line) => {
              ctx.fillText(line, rx + 16, ty);
              ty += smallLH;
            });
          }
        } else if (ci === 4) {
          ctx.textAlign = 'left';
          ctx.fillStyle = '#334155';
          ctx.font = `600 13.5px ${SANS}`;
          ctx.fillText(r.paymentMethod, rx + 14, midY);
        } else if (ci === 5) {
          ctx.textAlign = 'right';
          if (r.remainingAmount > 0 && r.paidAmount > 0) {
            ctx.fillStyle = '#BE123C';
            ctx.font = `800 15.5px ${MONO}`;
            ctx.fillText(`Sisa ${formatRupiah(r.remainingAmount)}`, rx + cw - 16, midY - 11);
            ctx.fillStyle = '#64748B';
            ctx.font = `500 12.5px ${MONO}`;
            ctx.fillText(`Awal ${formatRupiah(r.originalAmount)} · Bayar ${formatRupiah(r.paidAmount)}`, rx + cw - 16, midY + 12);
          } else if (r.remainingAmount === 0) {
            ctx.fillStyle = '#047857';
            ctx.font = `800 15.5px ${MONO}`;
            ctx.fillText(formatRupiah(r.originalAmount), rx + cw - 16, midY - 10);
            ctx.font = `600 12.5px ${SANS}`;
            ctx.fillText('Terbayar penuh', rx + cw - 16, midY + 12);
          } else {
            ctx.fillStyle = '#BE123C';
            ctx.font = `800 16px ${MONO}`;
            ctx.fillText(formatRupiah(r.originalAmount), rx + cw - 16, midY);
          }
        } else if (ci === 6) {
          ctx.textAlign = 'center';
          const badgeColor =
            r.statusLabel === 'Lunas'
              ? { bg: '#DCFCE7', fg: '#166534' }
              : r.statusLabel === 'Cicilan'
                ? { bg: '#FEF3C7', fg: '#92400E' }
                : { bg: '#FEE2E2', fg: '#B91C1C' };
          ctx.save();
          drawRoundedRect(ctx, rx + cw / 2 - 74, midY - 15, 148, 30, 15);
          ctx.fillStyle = badgeColor.bg;
          ctx.fill();
          ctx.restore();
          ctx.fillStyle = badgeColor.fg;
          ctx.font = `700 13px ${SANS}`;
          ctx.fillText(r.statusLabel, rx + cw / 2, midY);
        } else if (ci === 7) {
          ctx.textAlign = 'left';
          const blockH = m.metaLines.length * smallLH + (m.restoredLines.length > 0 ? 4 + m.restoredLines.length * 18 : 0);
          let ty = cy + (rh - blockH) / 2 + smallLH / 2;
          ctx.fillStyle = '#475569';
          ctx.font = `500 13.5px ${SANS}`;
          m.metaLines.forEach((line) => {
            ctx.fillText(line, rx + 14, ty);
            ty += smallLH;
          });
          if (m.restoredLines.length > 0) {
            ty += 3;
            ctx.fillStyle = '#047857';
            ctx.font = `600 12.5px ${SANS}`;
            m.restoredLines.forEach((line) => {
              ctx.fillText(line, rx + 14, ty);
              ty += 18;
            });
          }
        }
        rx += cw;
      });
      cy += rh;
    });
  }

  // Summary footer row
  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(PAD_X, cy, CONTENT_W, footerRowH);
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(PAD_X, cy);
  ctx.lineTo(PAD_X + CONTENT_W, cy);
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#1E293B';
  ctx.font = `800 15.5px ${SANS}`;
  ctx.fillText(`TOTAL (${payload.rows.length} CATATAN UTANG)`, PAD_X + 20, cy + footerRowH / 2);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#BE123C';
  ctx.font = `800 17px ${MONO}`;
  ctx.fillText(`Sisa: ${formatRupiah(payload.totalUnpaid)}`, PAD_X + CONTENT_W - 280, cy + footerRowH / 2);
  ctx.fillStyle = '#047857';
  ctx.fillText(`Dibayar: ${formatRupiah(payload.totalPaid)}`, PAD_X + CONTENT_W - 20, cy + footerRowH / 2);

  // Outer border
  ctx.save();
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.strokeRect(PAD_X, tableTop, CONTENT_W, tableHeaderH + bodyH + footerRowH);
  ctx.restore();

  drawThemedReportFooter({
    ctx,
    pageW: PAGE_W,
    pageH: PAGE_H,
    padX: PAD_X,
    palette,
    downloadedAtLabel: formatNowLocalTz(),
  });

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.95));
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

export interface CodReportJpgRow {
  no: number;
  dateLabel: string;
  recipient: string;
  resi: string;
  destination: string;
  ongkir: number;
  codGoods: number;
  totalAmount: number;
  isPaid: boolean;
  paymentMethod: string;
  notes: string;
  updatedLabel: string;
  restoredLabel?: string;
}

export interface CodReportJpgPayload {
  year: number;
  filterLabel: string;
  rows: CodReportJpgRow[];
  totalAmount: number;
  paidAmount: number;
  unpaidAmount: number;
  latestUpdateLabel: string;
  latestUpdatedBy: string;
  themeDateISO?: string;
}

export async function downloadCodReportAsJpg(payload: CodReportJpgPayload): Promise<string> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // continue
    }
  }
  const palette = resolveReportCanvasPalette(payload.themeDateISO, 'cod');
  const SANS = REPORT_SANS;
  const MONO = REPORT_MONO;
  const { logoImg, mascotImg, isTransparentLogo } = await loadReportAssets(palette);

  const headerStripH = 236;
  const kpiY = headerStripH + 26;
  const kpiH = 104;
  const tableTop = kpiY + kpiH + 22;
  const headerH = 60;
  const footerH = 74;
  const bottomReserve = 74;

  // 8 columns summing to CONTENT_W (2162px)
  const colWidths = [70, 178, 380, 210, 190, 260, 274, 600];
  const sumW = colWidths.reduce((a, b) => a + b, 0);
  if (sumW !== CONTENT_W) colWidths[7] += CONTENT_W - sumW;
  const headers = ['No', 'Tanggal', 'Tujuan', 'No. Resi', 'Status', 'Biaya COD', 'Metode Bayar', 'Catatan / Update'];
  const aligns: CanvasTextAlign[] = ['center', 'left', 'left', 'left', 'center', 'right', 'left', 'left'];

  const fSize = 21;
  const lineH = Math.round(fSize * 1.32);

  const scratchCtx = document.createElement('canvas').getContext('2d');
  if (!scratchCtx) throw new Error('Canvas 2D context unavailable');

  const measuredRows = payload.rows.map((r) => {
    const destText = (r.destination || r.recipient || '—').trim();
    scratchCtx.font = `700 ${fSize}px ${SANS}`;
    const recLines = wrapTextFull(scratchCtx, destText, colWidths[2] - 28);
    scratchCtx.font = `500 ${fSize - 1}px ${SANS}`;
    const metaText = [r.notes, r.updatedLabel, r.restoredLabel].filter(Boolean).join(' · ') || '—';
    const metaLines = wrapTextFull(scratchCtx, metaText, colWidths[7] - 28);
    const maxLines = Math.max(recLines.length, metaLines.length);
    return {
      recLines,
      metaLines,
      height: Math.max(54, maxLines * lineH + 24),
    };
  });

  const bodyH = payload.rows.length === 0 ? 72 : measuredRows.reduce((s, m) => s + m.height, 0);
  const tableH = headerH + bodyH + footerH;
  const PAGE_H = Math.max(BASE_PAGE_H, tableTop + tableH + bottomReserve);

  const { canvas, ctx } = createHdCanvas(PAGE_W, PAGE_H, 2);

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);

  drawThemedReportHeader({
    ctx,
    pageW: PAGE_W,
    padX: PAD_X,
    headerH: headerStripH,
    palette,
    logoImg,
    mascotImg,
    isTransparentLogo,
    docBadge: 'REKAPITULASI PENGIRIMAN COD',
    titleText: `Cash on Delivery · ${payload.year}`,
    updateText: payload.latestUpdateLabel
      ? `Update terakhir: ${payload.latestUpdateLabel} · oleh ${payload.latestUpdatedBy}`
      : 'Belum ada pengiriman COD tersimpan',
    metaText: `Filter: ${payload.filterLabel}`,
  });

  const kpiGap = 24;
  const kpiW = (CONTENT_W - kpiGap * 2) / 3;
  const kpiCards = [
    {
      label: 'Total Biaya COD',
      value: formatRupiah(payload.totalAmount),
      sub: `${payload.rows.length} paket COD`,
      bg: '#F0FDFA',
      border: '#99F6E4',
      labelColor: '#115E59',
      valueColor: '#0F766E',
    },
    {
      label: 'Menunggu Sampai (Piutang)',
      value: formatRupiah(payload.unpaidAmount),
      sub: 'Dibayar saat paket tiba',
      bg: '#FFFFFF',
      border: '#FECACA',
      labelColor: '#991B1B',
      valueColor: '#DC2626',
    },
    {
      label: 'Total Pengiriman',
      value: `${payload.rows.length} paket`,
      sub: payload.filterLabel,
      bg: '#FFFFFF',
      border: '#E2E8F0',
      labelColor: '#475569',
      valueColor: '#002B7F',
    },
  ];

  kpiCards.forEach((card, idx) => {
    const cx = PAD_X + idx * (kpiW + kpiGap);
    ctx.save();
    drawRoundedRect(ctx, cx, kpiY, kpiW, kpiH, 16);
    ctx.fillStyle = card.bg;
    ctx.fill();
    ctx.strokeStyle = card.border;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = card.labelColor;
    ctx.font = `700 13.5px ${SANS}`;
    ctx.fillText(card.label, cx + 20, kpiY + 13);

    ctx.fillStyle = card.valueColor;
    ctx.font = `800 26px ${MONO}`;
    ctx.fillText(card.value, cx + 20, kpiY + 36);

    ctx.fillStyle = '#64748B';
    ctx.font = `500 12.5px ${SANS}`;
    ctx.fillText(card.sub, cx + 20, kpiY + 69);
  });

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
    ctx.font = `700 16.5px ${SANS}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = aligns[i];
    const tx = aligns[i] === 'center' ? hx + colWidths[i] / 2 : aligns[i] === 'right' ? hx + colWidths[i] - 16 : hx + 16;
    ctx.fillText(h, tx, tableTop + headerH / 2);
    hx += colWidths[i];
  });

  let cy = tableTop + headerH;
  if (payload.rows.length === 0) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(PAD_X, cy, CONTENT_W, bodyH);
    ctx.fillStyle = '#94A3B8';
    ctx.font = `500 17px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Belum ada data pengiriman COD untuk filter ini', PAD_X + CONTENT_W / 2, cy + bodyH / 2);
    cy += bodyH;
  } else {
    payload.rows.forEach((r, idx) => {
      const m = measuredRows[idx];
      const rh = m.height;
      ctx.fillStyle = r.isPaid ? '#ECFDF5' : idx % 2 === 0 ? '#FFFFFF' : '#F0FDFA';
      ctx.fillRect(PAD_X, cy, CONTENT_W, rh);
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(PAD_X, cy + rh);
      ctx.lineTo(PAD_X + CONTENT_W, cy + rh);
      ctx.stroke();

      let rx = PAD_X;
      const midY = cy + rh / 2;
      const drawLines = (lines: string[], xPos: number) => {
        const startY = midY - ((lines.length - 1) * lineH) / 2;
        lines.forEach((ln, li) => ctx.fillText(ln, xPos, startY + li * lineH));
      };
      ctx.textBaseline = 'middle';

      colWidths.forEach((cw, ci) => {
        if (ci > 0) {
          ctx.strokeStyle = '#E2E8F0';
          ctx.beginPath();
          ctx.moveTo(rx, cy);
          ctx.lineTo(rx, cy + rh);
          ctx.stroke();
        }
        if (ci === 0) {
          ctx.textAlign = 'center';
          ctx.fillStyle = '#475569';
          ctx.font = `700 ${fSize - 1}px ${MONO}`;
          ctx.fillText(String(r.no), rx + cw / 2, midY);
        } else if (ci === 1) {
          ctx.textAlign = 'left';
          ctx.fillStyle = '#334155';
          ctx.font = `600 ${fSize - 1}px ${SANS}`;
          ctx.fillText(r.dateLabel, rx + 14, midY);
        } else if (ci === 2) {
          ctx.textAlign = 'left';
          ctx.fillStyle = '#0F172A';
          ctx.font = `700 ${fSize}px ${SANS}`;
          drawLines(m.recLines, rx + 14);
        } else if (ci === 3) {
          ctx.textAlign = 'left';
          ctx.fillStyle = '#0F766E';
          ctx.font = `700 ${fSize - 1}px ${MONO}`;
          ctx.fillText(r.resi || '—', rx + 14, midY);
        } else if (ci === 4) {
          ctx.textAlign = 'center';
          ctx.fillStyle = r.isPaid ? '#047857' : '#0F766E';
          ctx.font = `700 ${fSize - 1.5}px ${SANS}`;
          ctx.fillText(r.isPaid ? 'Lunas' : 'Menunggu', rx + cw / 2, midY);
        } else if (ci === 5) {
          ctx.fillStyle = r.isPaid ? '#047857' : '#0F766E';
          ctx.font = `800 ${fSize}px ${MONO}`;
          ctx.textAlign = 'right';
          ctx.fillText(formatRupiah(r.totalAmount), rx + cw - 16, midY);
        } else if (ci === 6) {
          ctx.textAlign = 'left';
          ctx.fillStyle = '#334155';
          ctx.font = `600 ${fSize - 1.5}px ${SANS}`;
          ctx.fillText(r.paymentMethod, rx + 14, midY);
        } else if (ci === 7) {
          ctx.textAlign = 'left';
          ctx.fillStyle = '#475569';
          ctx.font = `500 ${fSize - 1.5}px ${SANS}`;
          drawLines(m.metaLines, rx + 14);
        }
        rx += cw;
      });
      cy += rh;
    });
  }

  // Table Footer
  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(PAD_X, cy, CONTENT_W, footerH);
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(PAD_X, cy);
  ctx.lineTo(PAD_X + CONTENT_W, cy);
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#1E293B';
  ctx.font = `800 17px ${SANS}`;
  ctx.fillText(`TOTAL PENGIRIMAN COD (${payload.year})`, PAD_X + 20, cy + footerH / 2);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#0F766E';
  ctx.font = `800 22px ${MONO}`;
  ctx.fillText(`Total: ${formatRupiah(payload.totalAmount)}`, PAD_X + CONTENT_W - 24, cy + footerH / 2);
  ctx.restore();

  drawThemedReportFooter({
    ctx,
    pageW: PAGE_W,
    pageH: PAGE_H,
    padX: PAD_X,
    palette,
    downloadedAtLabel: formatNowLocalTz(),
  });

  const safeFilter = payload.filterLabel.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').toUpperCase();
  const fileName = `COD_${safeFilter || payload.year}.jpg`;
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.95));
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

export interface DetailReportJpgRow {
  no: number;
  dateLabel: string;
  description: string;
  pemasukan: number;
  pengeluaran: number;
  notes: string;
  updatedLabel: string;
  isPiutang?: boolean;
  isBorrow?: boolean;
}

export interface DetailReportJpgPayload {
  title: string;
  periodLabel: string;
  rows: DetailReportJpgRow[];
  totalPemasukan: number;
  totalPiutang: number;
  totalPinjaman: number;
  totalPengeluaran: number;
  routeKey?: HolidayRouteKey;
}

/**
 * Exports a clean, HD, large-font JPG for any Category / Donut Chart Detail modal.
 */
export async function downloadDetailReportAsJpg(
  payload: DetailReportJpgPayload
): Promise<string> {
  const palette = resolveReportCanvasPalette(undefined, payload.routeKey || 'monthly');
  const { logoImg, mascotImg, isTransparentLogo } = await loadReportAssets(palette);

  const headerStripH = 236;
  const kpiY = headerStripH + 22;
  const kpiH = 122;
  const tableTop = kpiY + kpiH + 22;
  const headerH = 66;
  const footerH = 74;
  const bottomReserve = 78;

  // 7 columns summing to CONTENT_W (2162px)
  const colWidths = [74, 210, 480, 260, 260, 520, 358];
  const headers = ['No', 'Tanggal', 'Nama Pengeluaran / Pemasukan', 'Pemasukan', 'Pengeluaran', 'Keterangan', 'Jam & Pengupdate'];
  const aligns: CanvasTextAlign[] = ['center', 'left', 'left', 'right', 'right', 'left', 'left'];

  const fSize = 22;
  const lineH = Math.round(fSize * 1.32);

  const scratchCtx = document.createElement('canvas').getContext('2d');
  if (!scratchCtx) throw new Error('Canvas 2D context unavailable');

  const measured = payload.rows.map((r) => {
    scratchCtx.font = `600 ${fSize - 1}px ${REPORT_SANS}`;
    const dateLines = wrapTextFull(scratchCtx, r.dateLabel, colWidths[1] - 28);
    scratchCtx.font = `700 ${fSize}px ${REPORT_SANS}`;
    const descLines = wrapTextFull(scratchCtx, r.description, colWidths[2] - 28);
    scratchCtx.font = `500 ${fSize - 1}px ${REPORT_SANS}`;
    const noteLines = wrapTextFull(scratchCtx, r.notes || '—', colWidths[5] - 28);
    scratchCtx.font = `500 ${fSize - 2}px ${REPORT_SANS}`;
    const updLines = wrapTextFull(scratchCtx, r.updatedLabel || '—', colWidths[6] - 28);
    const maxLines = Math.max(dateLines.length, descLines.length, noteLines.length, updLines.length);
    return {
      dateLines,
      descLines,
      noteLines,
      updLines,
      height: Math.max(66, maxLines * lineH + 26),
    };
  });

  const bodyH = payload.rows.length === 0 ? 84 : measured.reduce((s, m) => s + m.height, 0);
  const tableH = headerH + bodyH + footerH;
  const PAGE_H = Math.max(BASE_PAGE_H, tableTop + tableH + bottomReserve);

  const { canvas, ctx } = createHdCanvas(PAGE_W, PAGE_H, 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);

  drawThemedReportHeader({
    ctx,
    pageW: PAGE_W,
    padX: PAD_X,
    headerH: headerStripH,
    palette,
    logoImg,
    mascotImg,
    isTransparentLogo,
    docBadge: 'RINCIAN TRANSAKSI',
    titleText: payload.title,
    updateText: `Periode: ${payload.periodLabel} · ${payload.rows.length} transaksi`,
    metaText: 'Dokumen Keuangan Resmi',
  });

  const kpiCards: Array<{ label: string; value: string; bg: string; border: string; color: string }> = [
    {
      label: 'Total Pemasukan',
      value: formatRupiah(payload.totalPemasukan),
      bg: '#FFFFFF',
      border: '#CBD5E1',
      color: '#0040C0',
    },
    {
      label: 'Total Pengeluaran',
      value: formatRupiah(payload.totalPengeluaran),
      bg: '#FFFFFF',
      border: '#FECACA',
      color: '#DC2626',
    },
  ];
  if (payload.totalPiutang > 0) {
    kpiCards.push({
      label: 'Piutang Belum Lunas',
      value: formatRupiah(payload.totalPiutang),
      bg: '#FFFDF2',
      border: '#FDE68A',
      color: '#B45309',
    });
  } else if (payload.totalPinjaman > 0) {
    kpiCards.push({
      label: 'Pinjaman Masuk',
      value: formatRupiah(payload.totalPinjaman),
      bg: '#FFF1F2',
      border: '#FECDD3',
      color: '#BE123C',
    });
  } else {
    kpiCards.push({
      label: 'Jumlah Transaksi',
      value: `${payload.rows.length} baris`,
      bg: '#F8FAFC',
      border: '#CBD5E1',
      color: '#002B7F',
    });
  }

  const kpiGap = 24;
  const kpiW = (CONTENT_W - kpiGap * (kpiCards.length - 1)) / kpiCards.length;
  kpiCards.forEach((card, idx) => {
    const cx = PAD_X + idx * (kpiW + kpiGap);
    ctx.save();
    drawRoundedRect(ctx, cx, kpiY, kpiW, kpiH, 16);
    ctx.fillStyle = card.bg;
    ctx.fill();
    ctx.strokeStyle = card.border;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#475569';
    ctx.font = `700 17px ${REPORT_SANS}`;
    ctx.fillText(card.label, cx + 22, kpiY + 20);

    const valSz = fitSingleLineFontSize(ctx, card.value, kpiW - 44, '800', REPORT_MONO, 34, 18);
    ctx.fillStyle = card.color;
    ctx.font = `800 ${valSz}px ${REPORT_MONO}`;
    ctx.fillText(card.value, cx + 22, kpiY + 54);
  });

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
      ctx.strokeStyle = 'rgba(255,255,255,0.2)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(hx, tableTop);
      ctx.lineTo(hx, tableTop + headerH);
      ctx.stroke();
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 20px ${REPORT_SANS}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = aligns[i];
    const tx = aligns[i] === 'center' ? hx + colWidths[i] / 2 : aligns[i] === 'right' ? hx + colWidths[i] - 16 : hx + 16;
    ctx.fillText(h, tx, tableTop + headerH / 2);
    hx += colWidths[i];
  });

  let cy = tableTop + headerH;
  if (payload.rows.length === 0) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(PAD_X, cy, CONTENT_W, bodyH);
    ctx.fillStyle = '#94A3B8';
    ctx.font = `500 20px ${REPORT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Tidak ada rincian transaksi.', PAD_X + CONTENT_W / 2, cy + bodyH / 2);
    cy += bodyH;
  } else {
    payload.rows.forEach((r, idx) => {
      const m = measured[idx];
      const rh = m.height;
      ctx.fillStyle = r.isPiutang ? '#FFFBEB' : r.isBorrow ? '#FFF1F2' : idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
      ctx.fillRect(PAD_X, cy, CONTENT_W, rh);
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(PAD_X, cy + rh);
      ctx.lineTo(PAD_X + CONTENT_W, cy + rh);
      ctx.stroke();

      let rx = PAD_X;
      const midY = cy + rh / 2;
      const drawLines = (lines: string[], xPos: number) => {
        const startY = midY - ((lines.length - 1) * lineH) / 2;
        lines.forEach((ln, li) => ctx.fillText(ln, xPos, startY + li * lineH));
      };
      ctx.textBaseline = 'middle';

      colWidths.forEach((cw, ci) => {
        if (ci > 0) {
          ctx.strokeStyle = '#E2E8F0';
          ctx.beginPath();
          ctx.moveTo(rx, cy);
          ctx.lineTo(rx, cy + rh);
          ctx.stroke();
        }
        if (ci === 0) {
          ctx.textAlign = 'center';
          ctx.fillStyle = '#475569';
          ctx.font = `700 ${fSize - 1}px ${REPORT_MONO}`;
          ctx.fillText(String(r.no), rx + cw / 2, midY);
        } else if (ci === 1) {
          ctx.textAlign = 'left';
          ctx.fillStyle = '#334155';
          ctx.font = `600 ${fSize - 1}px ${REPORT_SANS}`;
          drawLines(m.dateLines, rx + 14);
        } else if (ci === 2) {
          ctx.textAlign = 'left';
          ctx.fillStyle = '#0F172A';
          ctx.font = `700 ${fSize}px ${REPORT_SANS}`;
          drawLines(m.descLines, rx + 14);
        } else if (ci === 3) {
          if (r.pemasukan > 0) {
            ctx.fillStyle = r.isPiutang ? '#B45309' : r.isBorrow ? '#BE123C' : '#0040C0';
            ctx.font = `700 ${fSize}px ${REPORT_MONO}`;
            ctx.textAlign = 'left';
            ctx.fillText('Rp', rx + 14, midY);
            ctx.textAlign = 'right';
            ctx.fillText(r.pemasukan.toLocaleString('id-ID'), rx + cw - 14, midY);
          } else {
            ctx.textAlign = 'right';
            ctx.fillStyle = '#CBD5E1';
            ctx.font = `500 ${fSize}px ${REPORT_MONO}`;
            ctx.fillText('—', rx + cw - 14, midY);
          }
        } else if (ci === 4) {
          if (r.pengeluaran > 0) {
            ctx.fillStyle = '#DC2626';
            ctx.font = `700 ${fSize}px ${REPORT_MONO}`;
            ctx.textAlign = 'left';
            ctx.fillText('Rp', rx + 14, midY);
            ctx.textAlign = 'right';
            ctx.fillText(r.pengeluaran.toLocaleString('id-ID'), rx + cw - 14, midY);
          } else {
            ctx.textAlign = 'right';
            ctx.fillStyle = '#CBD5E1';
            ctx.font = `500 ${fSize}px ${REPORT_MONO}`;
            ctx.fillText('—', rx + cw - 14, midY);
          }
        } else if (ci === 5) {
          ctx.textAlign = 'left';
          ctx.fillStyle = r.notes ? '#334155' : '#94A3B8';
          ctx.font = `500 ${fSize - 1}px ${REPORT_SANS}`;
          drawLines(m.noteLines, rx + 14);
        } else if (ci === 6) {
          ctx.textAlign = 'left';
          ctx.fillStyle = '#475569';
          ctx.font = `500 ${fSize - 2}px ${REPORT_SANS}`;
          drawLines(m.updLines, rx + 14);
        }
        rx += cw;
      });
      cy += rh;
    });
  }

  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(PAD_X, cy, CONTENT_W, footerH);
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(PAD_X, cy);
  ctx.lineTo(PAD_X + CONTENT_W, cy);
  ctx.stroke();

  const labelSpanW = colWidths[0] + colWidths[1] + colWidths[2];
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#1E293B';
  ctx.font = `800 20px ${REPORT_SANS}`;
  ctx.fillText(`TOTAL ${payload.title.toUpperCase()}`, PAD_X + labelSpanW - 20, cy + footerH / 2);

  let fx = PAD_X + labelSpanW;
  ctx.fillStyle = '#0040C0';
  ctx.font = `800 22px ${REPORT_MONO}`;
  ctx.textAlign = 'left';
  ctx.fillText('Rp', fx + 14, cy + footerH / 2);
  ctx.textAlign = 'right';
  ctx.fillText((payload.totalPemasukan + payload.totalPinjaman).toLocaleString('id-ID'), fx + colWidths[3] - 14, cy + footerH / 2);

  fx += colWidths[3];
  ctx.fillStyle = '#DC2626';
  ctx.textAlign = 'left';
  ctx.fillText('Rp', fx + 14, cy + footerH / 2);
  ctx.textAlign = 'right';
  ctx.fillText(payload.totalPengeluaran.toLocaleString('id-ID'), fx + colWidths[4] - 14, cy + footerH / 2);
  ctx.restore();

  ctx.save();
  drawRoundedRect(ctx, PAD_X, tableTop, CONTENT_W, tableH, 12);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  drawThemedReportFooter({
    ctx,
    pageW: PAGE_W,
    pageH: PAGE_H,
    padX: PAD_X,
    palette,
    downloadedAtLabel: formatNowLocalTz(),
  });

  const safeTitle = payload.title.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').toUpperCase();
  const safePeriod = payload.periodLabel.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').toUpperCase();
  const fileName = `RINCIAN_${safeTitle || 'DETAIL'}_${safePeriod || 'TIKI'}.jpg`;
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.95));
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




