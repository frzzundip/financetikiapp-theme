import type { CorporateDiscRate, FinancialTransaction } from '../types/finance';

export interface CorpExtraFields {
  refNo: string;
  puNo: string;
  surcharge: number;
  packing: number;
  insurance: number;
}

const CORP_EXTRA_MARKER = '||CORP:';

export function encodeCorpExtraNotes(
  baseNotes: string,
  extra: Partial<CorpExtraFields>
): string {
  const cleanBase = stripCorpExtraMarker(baseNotes).slice(0, 160);
  const refNo = (extra.refNo || '').trim().slice(0, 40);
  const puNo = (extra.puNo || '').trim().slice(0, 40);
  const surcharge = Math.max(0, Math.round(extra.surcharge || 0));
  const packing = Math.max(0, Math.round(extra.packing || 0));
  const insurance = Math.max(0, Math.round(extra.insurance || 0));

  if (!refNo && !puNo && !surcharge && !packing && !insurance) {
    return cleanBase;
  }

  const payload = JSON.stringify({ r: refNo, p: puNo, s: surcharge, k: packing, i: insurance });
  const encoded = `${CORP_EXTRA_MARKER}${payload}||`;
  if (!cleanBase) return encoded.slice(0, 400);
  return `${cleanBase} ${encoded}`.slice(0, 400);
}

export function stripCorpExtraMarker(notes?: string): string {
  if (!notes) return '';
  const idx = notes.indexOf(CORP_EXTRA_MARKER);
  if (idx === -1) return notes.trim();
  const endIdx = notes.indexOf('||', idx + CORP_EXTRA_MARKER.length);
  if (endIdx === -1) return notes.slice(0, idx).trim();
  return `${notes.slice(0, idx)} ${notes.slice(endIdx + 2)}`.trim();
}

export function extractCorpExtra(tx: Partial<FinancialTransaction>): CorpExtraFields {
  let refNo = (tx.refNo || '').trim();
  let puNo = (tx.puNo || '').trim();
  let surcharge = Math.max(0, Math.round(tx.surcharge || 0));
  let packing = Math.max(0, Math.round(tx.packing || 0));
  let insurance = Math.max(0, Math.round(tx.insurance || 0));

  if (tx.notes && tx.notes.includes(CORP_EXTRA_MARKER)) {
    const start = tx.notes.indexOf(CORP_EXTRA_MARKER) + CORP_EXTRA_MARKER.length;
    const end = tx.notes.indexOf('||', start);
    if (end > start) {
      try {
        const parsed = JSON.parse(tx.notes.slice(start, end)) as {
          r?: string;
          p?: string;
          s?: number;
          k?: number;
          i?: number;
        };
        if (!refNo && typeof parsed.r === 'string') refNo = parsed.r.trim();
        if (!puNo && typeof parsed.p === 'string') puNo = parsed.p.trim();
        if (!surcharge && typeof parsed.s === 'number' && Number.isFinite(parsed.s)) {
          surcharge = Math.max(0, Math.round(parsed.s));
        }
        if (!packing && typeof parsed.k === 'number' && Number.isFinite(parsed.k)) {
          packing = Math.max(0, Math.round(parsed.k));
        }
        if (!insurance && typeof parsed.i === 'number' && Number.isFinite(parsed.i)) {
          insurance = Math.max(0, Math.round(parsed.i));
        }
      } catch {
        // Ignore malformed marker gracefully
      }
    }
  }

  return { refNo, puNo, surcharge, packing, insurance };
}

/**
 * Computes corporate billing totals matching the official TIKI Invoice Attachment formula:
 * (A) Shipment, (B) Surcharge, (C) Packing, (D) Insurance
 * (E) Freight Charge = A + B + C
 * (F) Nominal Discount = (A + B) x Disc %
 * (G) Net Charge = E - F
 * (J) Total Charge = D + G  (VAT = 0, Stamp = 0)
 */
export function computeCorpCharge(params: {
  shipment: number;
  surcharge: number;
  packing: number;
  insurance: number;
  discRate: CorporateDiscRate;
}) {
  const shipment = Math.max(0, Math.round(params.shipment || 0));
  const surcharge = Math.max(0, Math.round(params.surcharge || 0));
  const packing = Math.max(0, Math.round(params.packing || 0));
  const insurance = Math.max(0, Math.round(params.insurance || 0));
  const freightCharge = shipment + surcharge + packing;
  const discBase = shipment + surcharge;
  const disc5 = params.discRate === '5' ? Math.round(discBase * 0.05) : 0;
  const disc10 = params.discRate === '10' ? Math.round(discBase * 0.1) : 0;
  const netCharge = Math.max(0, freightCharge - disc5 - disc10);
  const totalCharge = netCharge + insurance;
  return {
    shipment,
    surcharge,
    packing,
    insurance,
    freightCharge,
    disc5,
    disc10,
    discTotal: disc5 + disc10,
    netCharge,
    totalCharge,
  };
}

const ROMAN_MONTHS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

function seqStorageKey(year: number, month: number): string {
  const yy = String(year).slice(-2);
  const mm = String(month).padStart(2, '0');
  return `tiki_plw_corp_doc_seq_${yy}${mm}`;
}

export function getSuggestedDocSeq(printDate: Date): number {
  const key = seqStorageKey(printDate.getFullYear(), printDate.getMonth() + 1);
  try {
    const raw = window.localStorage.getItem(key);
    const lastUsed = raw ? Number(raw) : 0;
    if (Number.isFinite(lastUsed) && lastUsed >= 1 && lastUsed < 9999) {
      return lastUsed + 1;
    }
  } catch {
    // ignore storage errors
  }
  return 1;
}

export function recordUsedDocSeq(printDate: Date, usedSeq: number): number {
  const clean = Math.max(1, Math.min(9999, Math.round(usedSeq)));
  const key = seqStorageKey(printDate.getFullYear(), printDate.getMonth() + 1);
  try {
    const raw = window.localStorage.getItem(key);
    const prev = raw ? Number(raw) : 0;
    if (!Number.isFinite(prev) || clean > prev) {
      window.localStorage.setItem(key, String(clean));
    }
  } catch {
    // ignore storage errors
  }
  return clean;
}

export function formatCorpDocNumbers(printDate: Date, seq: number, billingMonth?: number) {
  const year = printDate.getFullYear();
  const month = printDate.getMonth() + 1;
  const yy = String(year).slice(-2);
  const mm = String(month).padStart(2, '0');
  const seq4 = String(Math.max(1, Math.min(9999, Math.round(seq || 1)))).padStart(4, '0');
  const letterSeq = seq4.slice(-3);
  const roman = ROMAN_MONTHS[(billingMonth ? billingMonth : month) - 1] || ROMAN_MONTHS[0];
  return {
    seqNum: Math.max(1, Math.min(9999, Math.round(seq || 1))),
    seq4,
    invNo: `INVPLW01D${yy}${mm}${seq4}`,
    recNo: `RECPLW01D${yy}${mm}${seq4}`,
    letterSeq,
    letterNo: `${letterSeq}/TIKI.PLW.01.00/ACC/${roman}/${year}`,
  };
}
