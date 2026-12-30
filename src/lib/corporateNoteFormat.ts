export const LEGACY_CORP_NOTE_START = '--- Pengiriman Corporate (Otomatis) ---';
export const LEGACY_CORP_NOTE_END = '--- Akhir Pengiriman Corporate ---';

export interface ParsedCorporateNoteLine {
  kind?: 'corporate' | 'cod';
  companyPart: string; // e.g. "Perusahaan PT. ABC" or "Penerima Budi"
  resiPart: string; // e.g. "60000392"
  amountPart: string; // e.g. "Rp 27.000"
  fullLine: string;
}

const CORP_LINE_REGEX = /^Pengiriman Corporate\s+(Perusahaan\s+.+?)\s+Resi\s+(.+?)\s+(?:sebesar\s+)?(Rp\s+[\d.]+)$/i;
const COD_LINE_REGEX = /^Pengiriman COD\s+((?:Tujuan|Penerima)\s+.+?)\s+Resi\s+(.+?)\s+(?:sebesar\s+)?(Rp\s+[\d.]+)$/i;

export function normalizeCompanyLabel(rawName: string): string {
  const cleaned = rawName
    .replace(/^pengiriman\s+corporate\s*/i, '')
    .replace(/^perusahaan\s+/i, '')
    .trim();
  if (!cleaned) return 'Perusahaan -';
  return `Perusahaan ${cleaned}`;
}

export function normalizeCodDestinationLabel(rawName: string): string {
  const cleaned = rawName
    .replace(/^pengiriman\s+cod\s*/i, '')
    .replace(/^tujuan\s+/i, '')
    .replace(/^penerima\s+/i, '')
    .trim();
  if (!cleaned) return 'Tujuan -';
  return `Tujuan ${cleaned}`;
}

export const normalizeCodRecipientLabel = normalizeCodDestinationLabel;

export function formatCorporateNoteLine(params: {
  companyName: string;
  resi: string;
  amount: number;
}): string {
  const companyPart = normalizeCompanyLabel(params.companyName);
  const resiPart = (params.resi || '').trim() || '-';
  const amt = Math.max(0, Math.round(Number(params.amount || 0)));
  const amountPart = `Rp ${amt.toLocaleString('id-ID')}`;
  return `Pengiriman Corporate ${companyPart} Resi ${resiPart} sebesar ${amountPart}`;
}

export function formatCodNoteLine(params: {
  recipientName?: string;
  destination?: string;
  resi: string;
  amount: number;
}): string {
  const destPart = normalizeCodDestinationLabel(params.destination || params.recipientName || '');
  const resiPart = (params.resi || '').trim() || '-';
  const amt = Math.max(0, Math.round(Number(params.amount || 0)));
  const amountPart = `Rp ${amt.toLocaleString('id-ID')}`;
  return `Pengiriman COD ${destPart} Resi ${resiPart} sebesar ${amountPart}`;
}

export function parseCorporateNoteLine(line: string): ParsedCorporateNoteLine | null {
  const trimmed = line.trim();
  const corpMatch = trimmed.match(CORP_LINE_REGEX);
  if (corpMatch) {
    return {
      kind: 'corporate',
      companyPart: corpMatch[1],
      resiPart: corpMatch[2],
      amountPart: corpMatch[3],
      fullLine: `Pengiriman Corporate ${corpMatch[1]} Resi ${corpMatch[2]} sebesar ${corpMatch[3]}`,
    };
  }
  const codMatch = trimmed.match(COD_LINE_REGEX);
  if (codMatch) {
    const destLabel = normalizeCodDestinationLabel(codMatch[1]);
    return {
      kind: 'cod',
      companyPart: destLabel,
      resiPart: codMatch[2],
      amountPart: codMatch[3],
      fullLine: `Pengiriman COD ${destLabel} Resi ${codMatch[2]} sebesar ${codMatch[3]}`,
    };
  }
  return null;
}

export function splitDailyNoteContent(content: string): {
  corporateLines: ParsedCorporateNoteLine[];
  codLines: ParsedCorporateNoteLine[];
  manualText: string;
} {
  const escapedStart = LEGACY_CORP_NOTE_START.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const escapedEnd = LEGACY_CORP_NOTE_END.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const withoutLegacy = (content || '').replace(
    new RegExp(`\\n?${escapedStart}[\\s\\S]*?${escapedEnd}\\n?`, 'g'),
    '\n'
  );

  const corporateLines: ParsedCorporateNoteLine[] = [];
  const codLines: ParsedCorporateNoteLine[] = [];
  const manualLines: string[] = [];

  for (const rawLine of withoutLegacy.split(/\r?\n/)) {
    const parsed = parseCorporateNoteLine(rawLine);
    if (parsed?.kind === 'cod') {
      codLines.push(parsed);
    } else if (parsed) {
      corporateLines.push(parsed);
    } else {
      manualLines.push(rawLine);
    }
  }

  // Trim only leading/trailing blank lines caused by stripped blocks
  while (manualLines.length > 0 && manualLines[0].trim() === '') manualLines.shift();
  while (manualLines.length > 0 && manualLines[manualLines.length - 1].trim() === '') manualLines.pop();

  return {
    corporateLines,
    codLines,
    manualText: manualLines.join('\n'),
  };
}

export function combineCorporateAndManualNotes(
  corporateLines: Array<string | ParsedCorporateNoteLine>,
  manualText: string,
  codLines: Array<string | ParsedCorporateNoteLine> = []
): string {
  const lockedStrings = [
    ...corporateLines.map((l) => (typeof l === 'string' ? l : l.fullLine)),
    ...codLines.map((l) => (typeof l === 'string' ? l : l.fullLine)),
  ];
  const cleanManual = splitDailyNoteContent(manualText).manualText;
  if (lockedStrings.length === 0) return cleanManual;
  if (!cleanManual) return lockedStrings.join('\n');
  return `${lockedStrings.join('\n')}\n${cleanManual}`;
}
