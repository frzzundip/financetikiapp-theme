import type { FinancialTransaction } from '../types/finance';

export interface SubAgenDefinition {
  id: string;
  name: string;
  aliases: string[];
}

/**
 * 11 official Sub Agen TIKI Palu.
 * Order matters for matching: "Morowali Utara" MUST appear before "Morowali".
 */
export const OFFICIAL_SUB_AGENS: SubAgenDefinition[] = [
  {
    id: 'morowali_utara',
    name: 'Morowali Utara',
    aliases: ['morowali utara', 'morut', 'm. utara', 'm.utara', 'morowali ut', 'kolonodale'],
  },
  {
    id: 'luwuk',
    name: 'Luwuk',
    aliases: ['luwuk', 'lwk', 'banggai'],
  },
  {
    id: 'buol',
    name: 'Buol',
    aliases: ['buol', 'buo'],
  },
  {
    id: 'donggala',
    name: 'Donggala',
    aliases: ['donggala', 'donggalla', 'dgl'],
  },
  {
    id: 'morowali',
    name: 'Morowali',
    aliases: ['morowali', 'bungku', 'mrwl'],
  },
  {
    id: 'parigi',
    name: 'Parigi',
    aliases: ['parigi', 'parimo', 'prgi'],
  },
  {
    id: 'poso',
    name: 'Poso',
    aliases: ['poso', 'pso'],
  },
  {
    id: 'ampana',
    name: 'Ampana',
    aliases: ['ampana', 'amp', 'tojo una', 'touna'],
  },
  {
    id: 'tolis',
    name: 'Tolis',
    aliases: ['tolis', 'toli-toli', 'tolitoli', 'toli toli', 'tli'],
  },
  {
    id: 'pasangkayu',
    name: 'Pasangkayu',
    aliases: ['pasangkayu', 'pasang kayu', 'pky', 'mamuju utara'],
  },
  {
    id: 'sigi',
    name: 'Sigi',
    aliases: ['sigi', 'biromaru'],
  },
];

// Display order requested by user
export const DISPLAY_SUB_AGEN_ORDER = [
  'Luwuk',
  'Buol',
  'Donggala',
  'Morowali',
  'Parigi',
  'Poso',
  'Ampana',
  'Tolis',
  'Pasangkayu',
  'Sigi',
  'Morowali Utara',
] as const;

export const OTHER_SUB_AGEN_NAME = 'Sub Agen Lainnya';

const SUB_AGEN_KEYWORD_RE = /\b(sa|sub[\s\-_]*agen)\b/i;

function normalizeText(input: string): string {
  return (input || '')
    .toLowerCase()
    .replace(/[_/\\]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function findOfficialSubAgen(normalizedText: string): string | null {
  for (const def of OFFICIAL_SUB_AGENS) {
    for (const alias of def.aliases) {
      // Match whole word or phrase boundary
      const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i');
      if (re.test(normalizedText)) {
        return def.name;
      }
    }
  }
  return null;
}

function toTitleCase(input: string): string {
  return input
    .trim()
    .split(/\s+/)
    .map((w) => (w.length <= 2 ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()))
    .join(' ');
}

function findCustomSubAgen(normalizedText: string, customSubAgens: string[]): string | null {
  // Match longer names first so specific names win over substrings
  const sorted = [...customSubAgens].filter(Boolean).sort((a, b) => b.length - a.length);
  for (const rawName of sorted) {
    const clean = normalizeText(rawName);
    if (!clean) continue;
    const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i');
    if (re.test(normalizedText)) {
      return rawName.trim();
    }
  }
  return null;
}

function extractAutoSubAgenName(rawText: string): string | null {
  const src = (rawText || '').trim();
  if (!src) return null;
  // Matches e.g. "SA Banggai", "Sub Agen Palu Timur", "sub-agen Tentena - ongkir", "SA. Moutong"
  const m = src.match(/(?:^|[\s,(])(?:sub[\s\-_]*agen|sa)\.?\s+([a-zA-Z][a-zA-Z0-9\s.'-]{1,36})/i);
  if (!m || !m[1]) return null;
  // Stop at common separators or expense noise words
  let candidate = m[1]
    .split(/\s*[-–—|/,:;()]\s*/)[0]
    .replace(/\b(ongkir|kirim|paket|bensin|bbm|transfer|tf|qris|tunai|kas|biaya|bayar|saldo|operasional|rp)\b.*$/i, '')
    .trim()
    .slice(0, 32);
  // Ignore pure short stop-words
  if (candidate.length < 3) return null;
  // Cap at 3 words for clean label
  const words = candidate.split(/\s+/).slice(0, 3);
  candidate = words.join(' ').trim();
  if (candidate.length < 3) return null;
  return toTitleCase(candidate);
}

/**
 * Returns the canonical Sub Agen name if this transaction is a Sub Agen expense,
 * otherwise returns null.
 *
 * Recognizes:
 * - 11 official Sub Agens + user-added customSubAgens
 * - Auto-extracts new Sub Agen names after "SA" / "Sub Agen" keywords
 */
export function detectSubAgenName(
  tx: FinancialTransaction,
  customSubAgens: string[] = []
): string | null {
  if (tx.type !== 'pengeluaran') return null;

  const catNorm = normalizeText(tx.category);
  const descNorm = normalizeText(tx.description);
  const notesNorm = normalizeText(tx.notes);
  const combined = `${catNorm} ${descNorm} ${notesNorm}`;

  const isCategorySubAgen =
    catNorm === 'sub agen' ||
    catNorm === 'sa' ||
    catNorm.includes('sub agen') ||
    SUB_AGEN_KEYWORD_RE.test(catNorm);

  const hasKeyword =
    isCategorySubAgen ||
    SUB_AGEN_KEYWORD_RE.test(descNorm) ||
    SUB_AGEN_KEYWORD_RE.test(notesNorm);

  if (!hasKeyword) return null;

  // Prefer matching official list first, then custom list, then auto-extracted name
  return (
    findOfficialSubAgen(descNorm) ||
    findOfficialSubAgen(notesNorm) ||
    findOfficialSubAgen(combined) ||
    findCustomSubAgen(descNorm, customSubAgens) ||
    findCustomSubAgen(notesNorm, customSubAgens) ||
    findCustomSubAgen(combined, customSubAgens) ||
    extractAutoSubAgenName(tx.description) ||
    extractAutoSubAgenName(tx.notes) ||
    OTHER_SUB_AGEN_NAME
  );
}

export interface SubAgenExpenseEntry {
  tx: FinancialTransaction;
  subAgenName: string;
}

export function extractSubAgenExpenses(
  transactions: FinancialTransaction[],
  customSubAgens: string[] = []
): SubAgenExpenseEntry[] {
  const result: SubAgenExpenseEntry[] = [];
  for (const tx of transactions) {
    const matched = detectSubAgenName(tx, customSubAgens);
    if (matched) {
      result.push({ tx, subAgenName: matched });
    }
  }
  return result.sort(
    (a, b) => b.tx.date.localeCompare(a.tx.date) || b.tx.id.localeCompare(a.tx.id)
  );
}
