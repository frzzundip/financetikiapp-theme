import { MONTH_NAMES_ID } from '../types/finance';

export function formatRupiah(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatRupiahCompact(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}Rp ${(abs / 1_000_000_000).toFixed(1).replace('.', ',')} M`;
  }
  if (abs >= 1_000_000) {
    return `${sign}Rp ${(abs / 1_000_000).toFixed(1).replace('.', ',')} jt`;
  }
  if (abs >= 1_000) {
    return `${sign}Rp ${(abs / 1_000).toFixed(0)} rb`;
  }
  return `${sign}Rp ${Math.round(abs)}`;
}

export function formatDateID(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  const monthName = MONTH_NAMES_ID[m - 1] ?? '';
  return `${d} ${monthName} ${y}`;
}

export function getLocalTimeZoneId(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Makassar';
  } catch {
    return 'Asia/Makassar';
  }
}

export function getTimezoneAbbrFromId(tzId?: string, date: Date = new Date()): string {
  const id = (tzId || '').trim();
  if (id === 'Asia/Jakarta' || id === 'Asia/Pontianak') return 'WIB';
  if (
    id === 'Asia/Makassar' ||
    id === 'Asia/Ujung_Pandang' ||
    id === 'Asia/Bali' ||
    id === 'Asia/Balikpapan' ||
    id === 'Asia/Samarinda' ||
    id === 'Asia/Manado'
  ) {
    return 'WITA';
  }
  if (id === 'Asia/Jayapura') return 'WIT';

  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: id || undefined,
      timeZoneName: 'shortOffset',
    }).formatToParts(date);
    const offsetStr = parts.find((p) => p.type === 'timeZoneName')?.value || '';
    if (offsetStr === 'GMT+7') return 'WIB';
    if (offsetStr === 'GMT+8') return 'WITA';
    if (offsetStr === 'GMT+9') return 'WIT';
    if (offsetStr) return offsetStr;
  } catch {
    // ignore invalid tzId
  }

  const offsetHours = -Math.round(date.getTimezoneOffset() / 60);
  if (offsetHours === 7) return 'WIB';
  if (offsetHours === 8) return 'WITA';
  if (offsetHours === 9) return 'WIT';
  return `GMT${offsetHours >= 0 ? `+${offsetHours}` : offsetHours}`;
}

export function getLocalTimezoneLabel(date: Date = new Date()): string {
  return getTimezoneAbbrFromId(getLocalTimeZoneId(), date);
}

function toValidDate(ts?: { toDate?: () => Date } | Date | number | null): Date | null {
  if (!ts) return null;
  const date =
    typeof ts === 'number'
      ? new Date(ts)
      : typeof (ts as { toDate?: () => Date }).toDate === 'function'
        ? (ts as { toDate: () => Date }).toDate()
        : ts instanceof Date
          ? ts
          : null;
  if (!date || Number.isNaN(date.getTime())) return null;
  return date;
}

export function formatTimeOnlyID(
  ts?: { toDate?: () => Date } | Date | number | null,
  tzId?: string
): string {
  const date = toValidDate(ts);
  if (!date) return '—';
  if (tzId) {
    try {
      const parts = new Intl.DateTimeFormat('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: tzId,
      }).formatToParts(date);
      const hh = parts.find((p) => p.type === 'hour')?.value || '00';
      const mm = parts.find((p) => p.type === 'minute')?.value || '00';
      return `${hh}:${mm}`;
    } catch {
      // fallback to local
    }
  }
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatTimeWithTzID(
  ts?: { toDate?: () => Date } | Date | number | null,
  tzId?: string,
  tzLabel?: string
): string {
  const date = toValidDate(ts);
  if (!date) return '—';
  const timeStr = formatTimeOnlyID(date, tzId);
  const label = (tzLabel || '').trim() || getTimezoneAbbrFromId(tzId || getLocalTimeZoneId(), date);
  return `${timeStr} ${label}`;
}

export function formatDateTimeID(
  ts?: { toDate?: () => Date } | Date | number | null,
  tzId?: string
): string {
  const date = toValidDate(ts);
  if (!date) return 'Belum ada pembaruan';
  if (tzId) {
    try {
      const parts = new Intl.DateTimeFormat('en-GB', {
        day: 'numeric',
        month: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: tzId,
      }).formatToParts(date);
      const d = Number(parts.find((p) => p.type === 'day')?.value || date.getDate());
      const mIdx = Number(parts.find((p) => p.type === 'month')?.value || date.getMonth() + 1) - 1;
      const m = (MONTH_NAMES_ID[mIdx] ?? '').slice(0, 3);
      const hh = parts.find((p) => p.type === 'hour')?.value || '00';
      const mm = parts.find((p) => p.type === 'minute')?.value || '00';
      return `${d} ${m}, ${hh}:${mm}`;
    } catch {
      // fallback to local
    }
  }
  const d = date.getDate();
  const m = (MONTH_NAMES_ID[date.getMonth()] ?? '').slice(0, 3);
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${d} ${m}, ${hh}:${mm}`;
}

export function formatDateTimeWithTzID(
  ts?: { toDate?: () => Date } | Date | number | null,
  tzId?: string,
  tzLabel?: string
): string {
  const date = toValidDate(ts);
  if (!date) return 'Belum ada pembaruan';
  const label = (tzLabel || '').trim() || getTimezoneAbbrFromId(tzId || getLocalTimeZoneId(), date);
  return `${formatDateTimeID(date, tzId)} ${label}`;
}

export function formatRestoredBadgeID(item: {
  restoredByName?: string;
  restoredAtMs?: number;
  restoredTzId?: string;
  restoredTz?: string;
}): string | null {
  if (!item.restoredAtMs) return null;
  const date = toValidDate(item.restoredAtMs);
  if (!date) return null;
  const timeStr = formatTimeWithTzID(date, item.restoredTzId, item.restoredTz);
  let dateStr = '';
  try {
    dateStr = new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: item.restoredTzId || undefined,
    }).format(date);
  } catch {
    dateStr = `${date.getDate()} ${(MONTH_NAMES_ID[date.getMonth()] || '').slice(0, 3)} ${date.getFullYear()}`;
  }
  const actor = (item.restoredByName || '').trim() || 'Akun';
  return `Dipulihkan oleh ${actor} · ${timeStr} · ${dateStr}`;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
}

export function sanitizeId(input: string): string {
  const clean = input
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 100);
  return clean || `item_${Date.now()}`;
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function downloadCSV(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ].join('\n');

  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
