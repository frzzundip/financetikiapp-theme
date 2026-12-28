import { getCategorySortRank } from '../types/finance';
import { formatDateID, formatRupiah, getLocalTimeZoneId, getLocalTimezoneLabel } from './formatters';
import {
  drawThemedReportFooter,
  drawThemedReportHeader,
  loadReportAssets,
  REPORT_MONO,
  REPORT_SANS,
  resolveReportCanvasPalette,
} from './reportCanvasTheme';

export interface DailyReportJpgRow {
  no: number;
  name: string;
  category: string;
  pemasukan: number;
  pengeluaran: number;
  notes: string;
  updatedTimeLabel: string;
  updatedByLabel: string;
  isPinned: boolean;
  isVerified: boolean;
  isCorporate?: boolean;
  isDebt?: boolean;
  debtKind?: 'borrow' | 'repay';
}

export interface DailyReportJpgPayload {
  dateISO: string;
  rows: DailyReportJpgRow[];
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
  latestUpdateLabel: string;
  latestUpdatedBy: string;
  dailyNote?: string;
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

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2
): string[] {
  const clean = text.trim();
  if (!clean) return [''];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (lines.length >= maxLines) {
        const lastIdx = lines.length - 1;
        let clipped = lines[lastIdx];
        while (clipped.length > 0 && ctx.measureText(`${clipped}…`).width > maxWidth) {
          clipped = clipped.slice(0, -1);
        }
        lines[lastIdx] = `${clipped}…`;
        return lines;
      }
      // Handle single very long word
      if (ctx.measureText(word).width > maxWidth) {
        let part = word;
        while (part.length > 0 && ctx.measureText(`${part}…`).width > maxWidth) {
          part = part.slice(0, -1);
        }
        current = `${part}…`;
      } else {
        current = word;
      }
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

function wrapMultilineNotes(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 6
): string[] {
  const rawLines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (rawLines.length === 0) return [];

  const result: string[] = [];
  for (const rawLine of rawLines) {
    if (result.length >= maxLines) break;
    const remaining = maxLines - result.length;
    const wrapped = wrapTextLines(ctx, rawLine, maxWidth, remaining);
    result.push(...wrapped);
  }
  return result.slice(0, maxLines);
}

function formatFilenameDate(dateISO: string): string {
  const parts = dateISO.split('-');
  if (parts.length === 3) {
    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  }
  return dateISO;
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

export async function downloadDailyReportAsJpg(
  payload: DailyReportJpgPayload
): Promise<string> {
  // Ensure web fonts (including holiday display fonts) are loaded when available
  if (document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed with fallback system fonts
    }
  }

  const palette = resolveReportCanvasPalette(payload.dateISO, 'daily');
  const { logoImg, mascotImg, isTransparentLogo } = await loadReportAssets(palette);

  const SANS = REPORT_SANS;
  const MONO = REPORT_MONO;

  // Prepare & group rows FIRST so we can accurately size A4 page layout & font scales
  const pinnedRows = payload.rows.filter((r) => r.isPinned);
  const sortedExtraRows = [...payload.rows.filter((r) => !r.isPinned)].sort((a, b) => {
    const ra = getCategorySortRank(a.category);
    const rb = getCategorySortRank(b.category);
    if (ra !== rb) return ra - rb;
    const catCmp = a.category.localeCompare(b.category, 'id');
    if (catCmp !== 0) return catCmp;
    return a.name.localeCompare(b.name, 'id');
  });

  type RenderEntry =
    | { kind: 'row'; row: DailyReportJpgRow; zebraIdx: number }
    | {
        kind: 'group';
        category: string;
        count: number;
        totalIn: number;
        totalOut: number;
      };

  const renderEntries: RenderEntry[] = [];
  let seqNo = 1;
  pinnedRows.forEach((r, idx) => {
    renderEntries.push({
      kind: 'row',
      row: { ...r, no: seqNo++ },
      zebraIdx: idx,
    });
  });

  const groupMap = new Map<string, DailyReportJpgRow[]>();
  for (const r of sortedExtraRows) {
    const key = r.category.trim() || 'Lain-lain';
    const arr = groupMap.get(key) || [];
    arr.push(r);
    groupMap.set(key, arr);
  }
  const groupCount = groupMap.size;
  for (const [category, items] of groupMap.entries()) {
    const totalIn = items.reduce((sum, item) => sum + item.pemasukan, 0);
    const totalOut = items.reduce((sum, item) => sum + item.pengeluaran, 0);
    renderEntries.push({
      kind: 'group',
      category,
      count: items.length,
      totalIn,
      totalOut,
    });
    items.forEach((item, idx) => {
      renderEntries.push({
        kind: 'row',
        row: { ...item, no: seqNo++ },
        zebraIdx: idx,
      });
    });
  }

  const dataRowCount = Math.max(1, pinnedRows.length + sortedExtraRows.length);
  const groupScale = 0.68;
  const totalUnits = dataRowCount + groupCount * groupScale;

  // Measure daily notes early with a scratch canvas
  const cleanDailyNote = (payload.dailyNote || '').trim();
  const scratchCtx = document.createElement('canvas').getContext('2d');
  let noteLines: string[] = [];
  if (cleanDailyNote && scratchCtx) {
    scratchCtx.font = `500 ${totalUnits > 22 ? 14 : 17}px ${SANS}`;
    noteLines = wrapMultilineNotes(scratchCtx, cleanDailyNote, CONTENT_W - 56, totalUnits > 28 ? 4 : 6);
  }

  // Adaptive chrome density so heavy days ALWAYS try hard to fit cleanly on 1 single A4 page
  const isDense = totalUnits > 16;
  const isUltraDense = totalUnits > 30;
  const headerStripH = isUltraDense ? 196 : isDense ? 216 : 236;
  const kpiGapY = isUltraDense ? 18 : 26;
  const kpiH = isUltraDense ? 98 : isDense ? 112 : 124;
  const tableGapY = isUltraDense ? 18 : 26;
  const tableHeaderH = isUltraDense ? 44 : isDense ? 54 : 64;
  const footerRowH = isUltraDense ? 74 : isDense ? 84 : 96;
  const noteLineH = isUltraDense ? 20 : isDense ? 22 : 26;
  const notesGap = noteLines.length > 0 ? (isUltraDense ? 12 : 18) : 0;
  const notesBoxH = noteLines.length > 0 ? (isUltraDense ? 34 : 44) + noteLines.length * noteLineH + (isUltraDense ? 12 : 16) : 0;
  const bottomFooterReserve = 74 + notesGap + notesBoxH;

  const kpiY = headerStripH + kpiGapY;
  const tableTop = kpiY + kpiH + tableGapY;
  const availableRowsHBase = BASE_PAGE_H - tableTop - bottomFooterReserve - tableHeaderH - footerRowH;

  // Minimum legible row height at 200 DPI A4 Landscape before overflowing is unavoidable
  const MIN_ROW_H = 19;
  const idealRowH = 72;
  const rawRowH = Math.floor(availableRowsHBase / Math.max(1, totalUnits));
  const rowH = Math.max(MIN_ROW_H, Math.min(idealRowH, rawRowH));
  const groupH = groupCount > 0 ? Math.max(17, Math.round(rowH * groupScale)) : 0;

  // Keep EXACTLY 1 A4 page unless mathematically impossible at MIN_ROW_H
  const tableTotalH = tableHeaderH + dataRowCount * rowH + groupCount * groupH + footerRowH;
  const neededPageH = tableTop + tableTotalH + bottomFooterReserve;
  const PAGE_H = neededPageH > BASE_PAGE_H ? neededPageH : BASE_PAGE_H;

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

  // Subtle themed A4 Header (transparent logo, holiday font when holiday, compact 3D mascot)
  const updateText = payload.latestUpdateLabel
    ? `Update terakhir: ${payload.latestUpdateLabel} · oleh ${payload.latestUpdatedBy}`
    : 'Belum ada pembaruan tersimpan pada tanggal ini';
  drawThemedReportHeader({
    ctx,
    pageW: PAGE_W,
    padX: PAD_X,
    headerH: headerStripH,
    palette,
    logoImg,
    mascotImg,
    isTransparentLogo,
    docBadge: 'LAPORAN KEUANGAN HARIAN',
    titleText: formatDateID(payload.dateISO),
    updateText,
    metaText: `Dokumen Keuangan Resmi · ${payload.rows.length} baris laporan`,
  });

  // 6 Colored KPI Summary Cards (with Tagihan Corporate & Saldo Utang separated cleanly)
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
      sub: loanIn > 0 ? `+ Pinjaman: ${formatRupiah(loanIn)}` : 'Tanpa corp & utang',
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
          ? `Termasuk bayar utang: ${formatRupiah(debtRepay)}`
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
      label: 'SALDO UTANG HARIAN',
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

    // Left colored stripe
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
    const fittedVal = wrapTextLines(ctx, card.value, kpiW - 30, 1)[0];
    ctx.fillText(fittedVal, cx + 18, kpiY + Math.round(48 * kpiScale));

    ctx.fillStyle = '#64748B';
    ctx.font = `500 ${Math.max(10.5, Math.round(12.5 * kpiScale))}px ${SANS}`;
    const subLines = wrapTextLines(ctx, card.sub, kpiW - 28, 1);
    ctx.fillText(subLines[0], cx + 18, kpiY + Math.round(90 * kpiScale));
  });

  // Adaptive table typography so even 40–65+ rows stay crisp & readable on 1 single A4 page
  const headerH = tableHeaderH;
  const compact = rowH < 50;
  const ultraCompact = rowH < 30;
  const fontBodySize = ultraCompact
    ? Math.max(10, Math.round(rowH * 0.56))
    : compact
      ? Math.max(12.5, Math.round(rowH * 0.42))
      : 19.5;
  const fontMoneySize = fontBodySize;
  const fontSmallSize = ultraCompact
    ? Math.max(9.5, fontBodySize - 1)
    : compact
      ? Math.max(11.5, fontBodySize - 1.5)
      : 16;
  const headerFontSize = ultraCompact ? 13 : compact ? 15.5 : 18;

  // 7 Columns summing exactly to CONTENT_W (2162px)
  const colWidths = [74, 410, 270, 270, 270, 568, 300];
  const colAligns: CanvasTextAlign[] = [
    'center',
    'left',
    'left',
    'right',
    'right',
    'left',
    'left',
  ];
  const headers = [
    'No',
    'Nama Pengeluaran / Pemasukan',
    'Kategori',
    'Pemasukan (Rp)',
    'Pengeluaran (Rp)',
    'Keterangan',
    'Jam & Pengupdate',
  ];

  // Outer table container rounded border clip
  ctx.save();
  drawRoundedRect(ctx, PAD_X, tableTop, CONTENT_W, tableTotalH, 12);
  ctx.clip();

  // Table Header Background (subtle themed dark header)
  ctx.fillStyle = palette.headerBg;
  ctx.fillRect(PAD_X, tableTop, CONTENT_W, headerH);

  // Thin themed accent underline under table header
  ctx.fillStyle = palette.accentSoft;
  ctx.fillRect(PAD_X, tableTop + headerH - 3, CONTENT_W, 3);

  // Header Labels & Vertical Borders
  let hx = PAD_X;
  headers.forEach((title, i) => {
    const cw = colWidths[i];
    if (i > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(hx, tableTop);
      ctx.lineTo(hx, tableTop + headerH);
      ctx.stroke();
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 ${headerFontSize}px ${SANS}`;
    ctx.textAlign = colAligns[i];
    ctx.textBaseline = 'middle';
    const tx =
      colAligns[i] === 'center'
        ? hx + cw / 2
        : colAligns[i] === 'right'
          ? hx + cw - 18
          : hx + 18;
    ctx.fillText(title, tx, tableTop + headerH / 2);
    hx += cw;
  });

  // Table Body Rows & Category Group Headers
  let cursorY = tableTop + headerH;
  const groupSpanLeftW = colWidths[0] + colWidths[1] + colWidths[2];
  const moneyInX = PAD_X + groupSpanLeftW;
  const moneyOutX = moneyInX + colWidths[3];

  renderEntries.forEach((entry, idx) => {
    if (entry.kind === 'group') {
      const gy = cursorY;
      ctx.fillStyle = palette.groupBg;
      ctx.fillRect(PAD_X, gy, CONTENT_W, groupH);

      // Left themed accent tick
      ctx.fillStyle = palette.accent;
      ctx.fillRect(PAD_X, gy, 6, groupH);

      // Top & bottom subtle borders
      ctx.strokeStyle = palette.groupBorder;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(PAD_X, gy);
      ctx.lineTo(PAD_X + CONTENT_W, gy);
      ctx.moveTo(PAD_X, gy + groupH);
      ctx.lineTo(PAD_X + CONTENT_W, gy + groupH);
      ctx.stroke();

      const midY = gy + groupH / 2;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = palette.headerBg;
      ctx.font = `800 ${Math.max(9.5, Math.min(16, Math.round(groupH * 0.56)))}px ${SANS}`;
      ctx.fillText(
        `KATEGORI: ${entry.category.toUpperCase()}  (${entry.count} baris)`,
        PAD_X + 20,
        midY
      );

      // Category Subtotals aligned with Pemasukan & Pengeluaran columns
      ctx.font = `700 ${Math.max(9.5, Math.min(15, Math.round(groupH * 0.52)))}px ${MONO}`;
      if (entry.totalIn > 0) {
        ctx.fillStyle = '#0040C0';
        ctx.textAlign = 'left';
        ctx.fillText('Rp', moneyInX + 18, midY);
        ctx.textAlign = 'right';
        ctx.fillText(entry.totalIn.toLocaleString('id-ID'), moneyInX + colWidths[3] - 18, midY);
      }
      if (entry.totalOut > 0) {
        ctx.fillStyle = '#DC2626';
        ctx.textAlign = 'left';
        ctx.fillText('Rp', moneyOutX + 18, midY);
        ctx.textAlign = 'right';
        ctx.fillText(entry.totalOut.toLocaleString('id-ID'), moneyOutX + colWidths[4] - 18, midY);
      }

      ctx.textAlign = 'left';
      ctx.fillStyle = '#64748B';
      ctx.font = `600 ${Math.max(11, Math.min(13, groupH - 14))}px ${SANS}`;
      ctx.fillText('Subtotal kategori', moneyOutX + colWidths[4] + 20, midY);

      cursorY += groupH;
      return;
    }

    const row = entry.row;
    const ry = cursorY;

    // Row fill color
    if (row.isCorporate && !row.isVerified) {
      ctx.fillStyle = '#FFFBEB';
    } else if (row.isDebt && row.debtKind === 'borrow') {
      ctx.fillStyle = '#FFF1F2';
    } else if (row.isDebt && row.debtKind === 'repay') {
      ctx.fillStyle = '#F0FDF4';
    } else if (row.isVerified) {
      ctx.fillStyle = '#ECFDF5';
    } else if (row.isPinned) {
      ctx.fillStyle = entry.zebraIdx % 2 === 0 ? '#F8FAFC' : '#F1F5F9';
    } else {
      ctx.fillStyle = entry.zebraIdx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
    }
    ctx.fillRect(PAD_X, ry, CONTENT_W, rowH);

    // Subtle bottom divider
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(PAD_X, ry + rowH);
    ctx.lineTo(PAD_X + CONTENT_W, ry + rowH);
    ctx.stroke();

    // Subtle separator line after 6 pinned rows if there are extra rows
    if (
      row.isPinned &&
      idx < renderEntries.length - 1 &&
      renderEntries[idx + 1].kind !== 'row'
    ) {
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(PAD_X, ry + rowH);
      ctx.lineTo(PAD_X + CONTENT_W, ry + rowH);
      ctx.stroke();
    }

    let rx = PAD_X;
    for (let c = 0; c < colWidths.length; c += 1) {
      const cw = colWidths[c];
      if (c > 0) {
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx, ry + rowH);
        ctx.stroke();
      }

      const midY = ry + rowH / 2;
      ctx.textBaseline = 'middle';

      if (c === 0) {
        ctx.textAlign = 'center';
        ctx.fillStyle = '#475569';
        ctx.font = `700 ${fontSmallSize}px ${MONO}`;
        ctx.fillText(String(row.no), rx + cw / 2, midY);
      } else if (c === 1) {
        ctx.textAlign = 'left';
        const padLeft = row.isPinned ? 36 : 20;
        if (row.isPinned) {
          ctx.fillStyle = '#0040C0';
          ctx.beginPath();
          ctx.arc(rx + 20, midY, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#0F172A';
        ctx.font = `${row.isPinned ? '700' : '600'} ${fontBodySize}px ${SANS}`;
        const lines = wrapTextLines(ctx, row.name, cw - padLeft - 16, compact ? 1 : 2);
        if (lines.length === 1) {
          ctx.fillText(lines[0], rx + padLeft, midY);
        } else {
          ctx.fillText(lines[0], rx + padLeft, midY - fontBodySize * 0.62);
          ctx.fillText(lines[1], rx + padLeft, midY + fontBodySize * 0.62);
        }
      } else if (c === 2) {
        ctx.textAlign = 'left';
        ctx.fillStyle = row.isCorporate
          ? '#B45309'
          : row.isDebt && row.debtKind === 'borrow'
            ? '#BE123C'
            : row.isDebt && row.debtKind === 'repay'
              ? '#047857'
              : row.isPinned
                ? '#64748B'
                : '#334155';
        ctx.font = `${row.isPinned ? 'italic 500' : '600'} ${fontSmallSize + 1}px ${SANS}`;
        const catLabel = row.isCorporate
          ? `${row.category} (Tempo)`
          : row.isDebt && row.debtKind === 'borrow'
            ? `${row.category} (Bukan Omzet)`
            : row.category;
        const lines = wrapTextLines(ctx, catLabel, cw - 34, 1);
        ctx.fillText(lines[0], rx + 20, midY);
      } else if (c === 3) {
        if (row.pemasukan > 0) {
          ctx.fillStyle = row.isCorporate
            ? '#B45309'
            : row.isDebt && row.debtKind === 'borrow'
              ? '#BE123C'
              : '#0040C0';
          ctx.font = `700 ${fontMoneySize}px ${MONO}`;
          ctx.textAlign = 'left';
          ctx.fillText('Rp', rx + 18, midY);
          ctx.textAlign = 'right';
          ctx.fillText(row.pemasukan.toLocaleString('id-ID'), rx + cw - 18, midY);
        } else {
          ctx.textAlign = 'right';
          ctx.fillStyle = '#CBD5E1';
          ctx.font = `500 ${fontMoneySize}px ${MONO}`;
          ctx.fillText('—', rx + cw - 18, midY);
        }
      } else if (c === 4) {
        if (row.pengeluaran > 0) {
          ctx.fillStyle = '#DC2626';
          ctx.font = `700 ${fontMoneySize}px ${MONO}`;
          ctx.textAlign = 'left';
          ctx.fillText('Rp', rx + 18, midY);
          ctx.textAlign = 'right';
          ctx.fillText(row.pengeluaran.toLocaleString('id-ID'), rx + cw - 18, midY);
        } else {
          ctx.textAlign = 'right';
          ctx.fillStyle = '#CBD5E1';
          ctx.font = `500 ${fontMoneySize}px ${MONO}`;
          ctx.fillText('—', rx + cw - 18, midY);
        }
      } else if (c === 5) {
        ctx.textAlign = 'left';
        ctx.fillStyle = row.notes ? '#334155' : '#94A3B8';
        const noteText = row.notes || '—';
        if (noteText.includes(' | ') && !compact) {
          const parts = noteText.split(' | ').slice(0, 3);
          const lineH = Math.min(20, Math.floor((rowH - 12) / parts.length));
          const startY = midY - ((parts.length - 1) * lineH) / 2;
          ctx.font = `600 ${Math.max(13, lineH - 4)}px ${SANS}`;
          parts.forEach((part, pIdx) => {
            const clipped = wrapTextLines(ctx, part, cw - 36, 1)[0];
            ctx.fillText(clipped, rx + 20, startY + pIdx * lineH);
          });
        } else {
          ctx.font = `500 ${fontSmallSize + 2}px ${SANS}`;
          const lines = wrapTextLines(ctx, noteText, cw - 36, compact ? 1 : 2);
          if (lines.length === 1) {
            ctx.fillText(lines[0], rx + 20, midY);
          } else {
            ctx.fillText(lines[0], rx + 20, midY - (fontSmallSize + 2) * 0.62);
            ctx.fillText(lines[1], rx + 20, midY + (fontSmallSize + 2) * 0.62);
          }
        }
      } else if (c === 6) {
        ctx.textAlign = 'left';
        if (row.updatedTimeLabel) {
          ctx.fillStyle = '#1E293B';
          ctx.font = `700 ${fontSmallSize}px ${MONO}`;
          ctx.fillText(row.updatedTimeLabel, rx + 18, compact ? midY : midY - 11);
          if (!compact && row.updatedByLabel) {
            ctx.fillStyle = '#64748B';
            ctx.font = `500 ${fontSmallSize - 1}px ${SANS}`;
            const byLines = wrapTextLines(ctx, row.updatedByLabel, cw - 34, 1);
            ctx.fillText(byLines[0], rx + 18, midY + 13);
          }
        } else {
          ctx.fillStyle = '#94A3B8';
          ctx.font = `500 ${fontSmallSize}px ${SANS}`;
          ctx.fillText('Belum diisi', rx + 18, midY);
        }
      }

      rx += cw;
    }

    cursorY += rowH;
  });

  // Table Footer Total Row
  const fy = cursorY;
  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(PAD_X, fy, CONTENT_W, footerRowH);

  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(PAD_X, fy);
  ctx.lineTo(PAD_X + CONTENT_W, fy);
  ctx.stroke();

  const labelSpanW = colWidths[0] + colWidths[1] + colWidths[2];
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#334155';
  ctx.font = `800 19px ${SANS}`;
  ctx.fillText(
    `TOTAL HARIAN (${formatDateID(payload.dateISO).toUpperCase()})`,
    PAD_X + labelSpanW - 22,
    fy + footerRowH / 2
  );

  // Vertical dividers in footer
  let fx = PAD_X + labelSpanW;
  const drawVLine = (xPos: number) => {
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(xPos, fy);
    ctx.lineTo(xPos, fy + footerRowH);
    ctx.stroke();
  };

  drawVLine(fx);
  ctx.fillStyle = '#0040C0';
  ctx.font = `700 22px ${MONO}`;
  ctx.textAlign = 'left';
  ctx.fillText('Rp', fx + 18, fy + footerRowH / 2);
  ctx.textAlign = 'right';
  ctx.fillText(payload.totalPemasukan.toLocaleString('id-ID'), fx + colWidths[3] - 18, fy + footerRowH / 2);

  fx += colWidths[3];
  drawVLine(fx);
  ctx.fillStyle = '#DC2626';
  ctx.font = `700 22px ${MONO}`;
  ctx.textAlign = 'left';
  ctx.fillText('Rp', fx + 18, fy + footerRowH / 2);
  ctx.textAlign = 'right';
  ctx.fillText(payload.totalPengeluaran.toLocaleString('id-ID'), fx + colWidths[4] - 18, fy + footerRowH / 2);

  fx += colWidths[4];
  drawVLine(fx);
  ctx.textAlign = 'left';
  const line1Y = fy + footerRowH * 0.24;
  const line2Y = fy + footerRowH * 0.52;
  const line3Y = fy + footerRowH * 0.8;

  ctx.fillStyle = '#475569';
  ctx.font = `700 15.5px ${SANS}`;
  ctx.fillText('Saldo Tunai:', fx + 20, line1Y);
  ctx.fillStyle = payload.saldoTunai >= 0 ? '#047857' : '#DC2626';
  ctx.font = `800 18.5px ${MONO}`;
  ctx.fillText(formatRupiah(payload.saldoTunai), fx + 152, line1Y);

  ctx.fillStyle = '#475569';
  ctx.font = `700 15.5px ${SANS}`;
  ctx.fillText('Saldo Non-Tunai:', fx + 20, line2Y);
  const nonTunaiText = formatRupiah(payload.saldoNonTunai);
  ctx.fillStyle = '#1E3A8A';
  ctx.font = `800 18.5px ${MONO}`;
  ctx.fillText(nonTunaiText, fx + 178, line2Y);
  const nonTunaiWidth = ctx.measureText(nonTunaiText).width;
  ctx.fillStyle = '#64748B';
  ctx.font = `500 13.5px ${SANS}`;
  ctx.fillText(
    (payload.corporatePaid ?? 0) > 0 ? '(Tf + QRIS + Corp)' : '(Tf + QRIS)',
    fx + 178 + nonTunaiWidth + 10,
    line2Y
  );

  ctx.fillStyle = '#92400E';
  ctx.font = `700 15px ${SANS}`;
  ctx.fillText(loanIn > 0 ? 'Pinjaman Masuk:' : 'Tagihan Corp:', fx + 20, line3Y);
  const line3Amount = loanIn > 0 ? loanIn : (payload.corporateUnpaid ?? payload.corporateTotal);
  const line3Text = formatRupiah(line3Amount);
  ctx.fillStyle = loanIn > 0 ? '#BE123C' : '#B45309';
  ctx.font = `800 17.5px ${MONO}`;
  ctx.fillText(line3Text, fx + 178, line3Y);
  const line3Width = ctx.measureText(line3Text).width;
  ctx.fillStyle = loanIn > 0 ? '#BE123C' : '#B45309';
  ctx.font = `500 12.5px ${SANS}`;
  ctx.fillText(
    loanIn > 0
      ? '(Bukan omzet)'
      : (payload.corporatePaid ?? 0) > 0
        ? `(Piutang · Lunas ${formatRupiah(payload.corporatePaid!)})`
        : '(Piutang)',
    fx + 178 + line3Width + 8,
    line3Y
  );

  ctx.restore();

  // Crisp outer border around the rounded table
  ctx.save();
  drawRoundedRect(ctx, PAD_X, tableTop, CONTENT_W, tableTotalH, 12);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  // Optional Catatan / Notes Harian Box (excluded from totals)
  if (noteLines.length > 0) {
    const noteY = tableTop + tableTotalH + notesGap;
    ctx.save();
    drawRoundedRect(ctx, PAD_X, noteY, CONTENT_W, notesBoxH, 12);
    ctx.fillStyle = '#FFFBEB';
    ctx.fill();
    ctx.strokeStyle = '#FDE68A';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.clip();
    ctx.fillStyle = '#D97706';
    ctx.fillRect(PAD_X, noteY, 8, notesBoxH);
    ctx.restore();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#92400E';
    ctx.font = `800 15px ${SANS}`;
    ctx.fillText('CATATAN / NOTES HARIAN', PAD_X + 26, noteY + 16);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#B45309';
    ctx.font = `500 14px ${SANS}`;
    ctx.fillText(
      'Hanya sebagai catatan — tidak masuk perhitungan rekapitulasi',
      PAD_X + CONTENT_W - 24,
      noteY + 16
    );

    ctx.textAlign = 'left';
    ctx.fillStyle = '#451A03';
    ctx.font = `500 ${isUltraDense ? 13.5 : isDense ? 15 : 17}px ${SANS}`;
    noteLines.forEach((line, idx) => {
      ctx.fillText(line, PAD_X + 26, noteY + (isUltraDense ? 34 : 44) + idx * noteLineH);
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

  // Convert to JPG & trigger automatic download
  const fileName = `KEUANGAN_${formatFilenameDate(payload.dateISO)}.jpg`;
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.94)
  );
  if (!blob) {
    throw new Error('Gagal membuat file JPG');
  }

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
