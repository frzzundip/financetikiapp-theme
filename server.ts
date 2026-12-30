import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import nodemailer from 'nodemailer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';
const IS_PROD = process.env.NODE_ENV === 'production';

const COOKIE_NAME = 'tiki_plw_session';
const SESSION_IDLE_MS = 6 * 60 * 60 * 1000; // 6 hours
const TRASH_RETENTION_MS = 5 * 24 * 60 * 60 * 1000; // 5 days

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(__dirname, '.data');
const ACCOUNTS_FILE = path.join(DATA_DIR, 'accounts.json');
const SESSIONS_FILE = path.join(DATA_DIR, 'sessions.json');
const FINANCE_FILE = path.join(DATA_DIR, 'finance.json');
const FIREBASE_CONFIG_FILE = path.join(__dirname, 'firebase-applet-config.json');

type Role = 'direktur' | 'admin' | 'karyawan';
type AccountStatus = 'pending' | 'approved' | 'rejected' | 'revoked';
const LOCKABLE_MENUS = ['dashboard', 'sub_agen', 'khusus', 'monthly', 'annual'] as const;
type LockableMenuRoute = (typeof LOCKABLE_MENUS)[number];

interface MenuAccessRequest {
  route: LockableMenuRoute;
  status: 'pending' | 'approved' | 'rejected';
  requestedAt: string;
  reason?: string;
  decidedAt?: string;
  decidedBy?: string;
}

interface FinanceStore {
  transactions: Record<string, Record<string, unknown>>;
  corporateCompanies: Record<string, Record<string, unknown>>;
  dailyNotes: Record<string, Record<string, unknown>>;
  customDailyCategories: string[];
  customKhususCategories: string[];
  customSubAgens: string[];
  debts: Record<string, Record<string, unknown>>;
  trashItems: Record<string, Record<string, unknown>>;
  updatedAt: number;
}

interface AccountPreferences {
  defaultPaymentMethod?: 'Transfer Bank' | 'Tunai / Kas' | 'QRIS' | 'Giro / Cek' | 'Tempo Korporat';
  autoSyncCorporateNotes?: boolean;
  weatherThemeEnabled?: boolean;
}

interface AccountRecord {
  id: string;
  username: string; // lowercase canonical
  displayName: string;
  role: Role;
  status: AccountStatus;
  passwordHash: string; // salt:scryptHex
  googleUid?: string;
  googleEmail?: string;
  googleAvatarUrl?: string;
  avatarUrl?: string;
  branch: string;
  department: string;
  createdAt: string;
  updatedAt: string;
  approvedAt?: string;
  approvedBy?: string;
  rejectedReason?: string;
  isBuiltIn?: boolean;
  allowedMenus?: LockableMenuRoute[];
  menuRequests?: MenuAccessRequest[];
  preferences?: AccountPreferences;
}

interface SessionRecord {
  tokenHash: string;
  accountId: string;
  username: string;
  role: Role;
  createdAt: number;
  lastActiveAt: number;
}

interface PublicAccount {
  id: string;
  username: string;
  displayName: string;
  role: Role;
  status: AccountStatus;
  googleUid?: string;
  googleEmail?: string;
  googleAvatarUrl?: string;
  avatarUrl?: string;
  branch: string;
  department: string;
  createdAt: string;
  updatedAt: string;
  approvedAt?: string;
  approvedBy?: string;
  rejectedReason?: string;
  isBuiltIn?: boolean;
  allowedMenus?: LockableMenuRoute[];
  menuRequests?: MenuAccessRequest[];
  preferences?: AccountPreferences;
}

// Precomputed salted scrypt hashes (salt:hex) so plaintext passwords never appear in source.
const BUILT_IN_DIREKTUR_HASH =
  '2d07a96014ce8dbfe2aad851818d73ee:33fa6fd9a5d767c507d3abb4b8737edb6f86d4b8cfeb5fa7cc9b4fa4b27bbc5412f94cac7e19bf564e49e6b75d111a53765d9229e13ad891c34f50f5b90fd445';
const BUILT_IN_NAIM_HASH =
  'dded5c9052cc8a71b7b2a09423fa0820:1994c5b1f035336be30119f59d87d2a98f8d2a84a6a15d52564c695c6ed4d58ef240a1efb1c3648f099a0f845db544709d121bea3f97eb1401611466bc4018a4';

let firebaseApiKey = '';
try {
  const cfg = JSON.parse(fs.readFileSync(FIREBASE_CONFIG_FILE, 'utf-8')) as { apiKey?: string };
  firebaseApiKey = String(cfg.apiKey || '');
} catch {
  console.warn('[auth] Could not read firebase-applet-config.json');
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derived = crypto.scryptSync(password, salt, keyBuf.length);
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  } catch {
    return false;
  }
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function writeJsonAtomic(filePath: string, data: unknown) {
  ensureDataDir();
  const tmpPath = `${filePath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmpPath, filePath);
}

function loadJson<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const nowIso = () => new Date().toISOString();

function getBuiltInAccounts(): AccountRecord[] {
  const direkturEnvPw = (process.env.DIREKTUR_PASSWORD || '').trim();
  const naimEnvPw = (process.env.NAIM_PASSWORD || '').trim();
  const ts = nowIso();
  return [
    {
      id: 'builtin_direktur',
      username: 'plw.direktur',
      displayName: 'Direktur TIKI PLW',
      role: 'direktur',
      status: 'approved',
      passwordHash: direkturEnvPw ? hashPassword(direkturEnvPw) : BUILT_IN_DIREKTUR_HASH,
      branch: 'Agen Utama Kota Palu',
      department: 'Direksi',
      createdAt: ts,
      updatedAt: ts,
      approvedAt: ts,
      approvedBy: 'system',
      isBuiltIn: true,
    },
    {
      id: 'builtin_naim',
      username: 'plw.naim',
      displayName: 'Naim (Admin Penuh)',
      role: 'admin',
      status: 'approved',
      passwordHash: naimEnvPw ? hashPassword(naimEnvPw) : BUILT_IN_NAIM_HASH,
      branch: 'Agen Utama Kota Palu',
      department: 'Manajemen Keuangan',
      createdAt: ts,
      updatedAt: ts,
      approvedAt: ts,
      approvedBy: 'plw.direktur',
      isBuiltIn: true,
    },
  ];
}

let accounts: AccountRecord[] = [];
let sessions: Record<string, SessionRecord> = {};

function initStore() {
  ensureDataDir();
  const loadedAccounts = loadJson<AccountRecord[]>(ACCOUNTS_FILE, []);
  const direkturEnvPw = (process.env.DIREKTUR_PASSWORD || '').trim();
  const naimEnvPw = (process.env.NAIM_PASSWORD || '').trim();
  const builtIns = getBuiltInAccounts().map((bi) => {
    const saved = loadedAccounts.find((a) => a.id === bi.id || a.username === bi.username);
    if (!saved) return bi;
    const hasEnvOverride =
      (bi.id === 'builtin_direktur' && Boolean(direkturEnvPw)) ||
      (bi.id === 'builtin_naim' && Boolean(naimEnvPw));
    return {
      ...bi,
      username: typeof saved.username === 'string' && saved.username.trim() ? saved.username.trim().toLowerCase() : bi.username,
      displayName: typeof saved.displayName === 'string' && saved.displayName.trim() ? saved.displayName.trim().slice(0, 100) : bi.displayName,
      passwordHash: hasEnvOverride
        ? bi.passwordHash
        : typeof saved.passwordHash === 'string' && saved.passwordHash.includes(':')
          ? saved.passwordHash
          : bi.passwordHash,
      branch: typeof saved.branch === 'string' && saved.branch.trim() ? saved.branch.trim().slice(0, 80) : bi.branch,
      department: typeof saved.department === 'string' && saved.department.trim() ? saved.department.trim().slice(0, 80) : bi.department,
      avatarUrl: typeof saved.avatarUrl === 'string' ? saved.avatarUrl : bi.avatarUrl,
      googleUid: saved.googleUid || bi.googleUid,
      googleEmail: saved.googleEmail || bi.googleEmail,
      googleAvatarUrl:
        typeof saved.googleAvatarUrl === 'string' ? saved.googleAvatarUrl : bi.googleAvatarUrl,
      preferences: saved.preferences && typeof saved.preferences === 'object' ? saved.preferences : bi.preferences,
      createdAt: saved.createdAt || bi.createdAt,
      updatedAt: saved.updatedAt || bi.updatedAt,
    };
  });
  const registered = loadedAccounts.filter((a) => !a.isBuiltIn);
  accounts = [...builtIns, ...registered];
  writeJsonAtomic(ACCOUNTS_FILE, accounts);

  const loadedSessions = loadJson<Record<string, SessionRecord>>(SESSIONS_FILE, {});
  const now = Date.now();
  const activeSessions: Record<string, SessionRecord> = {};
  for (const [key, sess] of Object.entries(loadedSessions)) {
    if (now - sess.lastActiveAt <= SESSION_IDLE_MS) {
      activeSessions[key] = sess;
    }
  }
  sessions = activeSessions;
  writeJsonAtomic(SESSIONS_FILE, sessions);
}

function saveAccounts() {
  writeJsonAtomic(ACCOUNTS_FILE, accounts);
}

function saveSessions() {
  writeJsonAtomic(SESSIONS_FILE, sessions);
}

function toPublicAccount(acc: AccountRecord): PublicAccount {
  return {
    id: acc.id,
    username: acc.username,
    displayName: acc.displayName,
    role: acc.role,
    status: acc.status,
    googleUid: acc.googleUid,
    googleEmail: acc.googleEmail,
    googleAvatarUrl: acc.googleAvatarUrl,
    avatarUrl: acc.avatarUrl,
    branch:
      typeof acc.branch === 'string' &&
      acc.branch.trim().toLowerCase() === 'cabang utama kota palu'
        ? 'Agen Utama Kota Palu'
        : acc.branch,
    department: acc.department,
    createdAt: acc.createdAt,
    updatedAt: acc.updatedAt,
    approvedAt: acc.approvedAt,
    approvedBy: acc.approvedBy,
    rejectedReason: acc.rejectedReason,
    isBuiltIn: acc.isBuiltIn,
    allowedMenus: Array.isArray(acc.allowedMenus) ? acc.allowedMenus : [],
    menuRequests: Array.isArray(acc.menuRequests) ? acc.menuRequests : [],
    preferences: acc.preferences && typeof acc.preferences === 'object' ? acc.preferences : undefined,
  };
}

function countPendingAccounts(): number {
  return accounts.filter((a) => !a.isBuiltIn && a.status === 'pending').length;
}

function countPendingMenuRequests(): number {
  let count = 0;
  for (const a of accounts) {
    if (a.isBuiltIn || a.status !== 'approved' || !Array.isArray(a.menuRequests)) continue;
    for (const r of a.menuRequests) {
      if (r.status === 'pending') count += 1;
    }
  }
  return count;
}

function countPendingTotal(): number {
  return countPendingAccounts() + countPendingMenuRequests();
}

function isLockableMenu(val: unknown): val is LockableMenuRoute {
  return typeof val === 'string' && (LOCKABLE_MENUS as readonly string[]).includes(val);
}

function canUserAccessRoute(acc: AccountRecord, route: string): boolean {
  if (acc.role === 'direktur' || acc.role === 'admin') return true;
  if (
    route === 'daily' ||
    route === 'corporate' ||
    route === 'utang' ||
    route === 'settings' ||
    route === 'guide'
  ) {
    return true;
  }
  return Array.isArray(acc.allowedMenus) && acc.allowedMenus.includes(route as LockableMenuRoute);
}

// Persistent server-side finance datastore (automatic sync fallback when Google Cloud Auth isn't linked on this domain)
let financeStore: FinanceStore = {
  transactions: {},
  corporateCompanies: {},
  dailyNotes: {},
  customDailyCategories: [],
  customKhususCategories: [],
  customSubAgens: [],
  debts: {},
  trashItems: {},
  updatedAt: Date.now(),
};

function sanitizeStringList(raw: unknown, maxItems = 120, maxLen = 60): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const cleaned = item.trim().slice(0, maxLen);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
    if (out.length >= maxItems) break;
  }
  return out;
}

function getRequestTzMeta(req: Request): { updatedTzId: string; updatedTz: string } {
  const rawId = typeof req.headers['x-user-timezone'] === 'string' ? req.headers['x-user-timezone'].trim() : '';
  const rawLabel =
    typeof req.headers['x-user-timezone-label'] === 'string'
      ? req.headers['x-user-timezone-label'].trim()
      : '';
  const validId = /^[A-Za-z0-9_+\-/]{2,64}$/.test(rawId) ? rawId : 'Asia/Makassar';
  const validLabel = /^[A-Za-z0-9+\-: ]{2,16}$/.test(rawLabel)
    ? rawLabel
    : validId === 'Asia/Jakarta' || validId === 'Asia/Pontianak'
      ? 'WIB'
      : validId === 'Asia/Jayapura'
        ? 'WIT'
        : 'WITA';
  return { updatedTzId: validId, updatedTz: validLabel };
}

function isFutureDateBeyondTolerance(dateStr: string): boolean {
  // Allow up to UTC+14 (tomorrow relative to UTC) so WITA/WIT users never hit false rejections
  const maxAllowed = new Date(Date.now() + 14 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return dateStr > maxAllowed;
}

const LEGACY_CORP_NOTE_START = '--- Pengiriman Corporate (Otomatis) ---';
const LEGACY_CORP_NOTE_END = '--- Akhir Pengiriman Corporate ---';
const CORP_NOTE_LINE_REGEX = /^Pengiriman Corporate\s+(Perusahaan\s+.+?)\s+Resi\s+(.+?)\s+(?:sebesar\s+)?(Rp\s+[\d.]+)$/i;
const COD_NOTE_LINE_REGEX = /^Pengiriman COD\s+((?:Tujuan|Penerima)\s+.+?)\s+Resi\s+(.+?)\s+(?:sebesar\s+)?(Rp\s+[\d.]+)$/i;

function isServerCorporateShipmentTx(tx: Record<string, unknown>): boolean {
  const idLower = String(tx.id || '').toLowerCase();
  if (idLower.startsWith('daily_pin_') && idLower.endsWith('_pengiriman_corporate')) {
    return false;
  }
  const catLower = String(tx.category || '').trim().toLowerCase();
  if (catLower === 'pengiriman corporate' || catLower === 'pemasukan pengiriman corporate') {
    return true;
  }
  const descLower = String(tx.description || '').trim().toLowerCase();
  return descLower === 'pengiriman corporate' || descLower === 'pemasukan pengiriman corporate';
}

function isServerCodShipmentTx(tx: Record<string, unknown>): boolean {
  const idLower = String(tx.id || '').toLowerCase();
  if (idLower.startsWith('daily_pin_') && idLower.endsWith('_pengiriman_cod')) {
    return false;
  }
  const catLower = String(tx.category || '').trim().toLowerCase();
  if (catLower === 'pengiriman cod' || catLower === 'pemasukan pengiriman cod') {
    return true;
  }
  const descLower = String(tx.description || '').trim().toLowerCase();
  return descLower === 'pengiriman cod' || descLower === 'pemasukan pengiriman cod';
}

function resolveCorporateCompanyLabel(tx: Record<string, unknown>): string {
  const companyId = typeof tx.companyId === 'string' ? tx.companyId.trim() : '';
  const companyDoc = companyId ? financeStore.corporateCompanies[companyId] : undefined;
  const rawName = String(companyDoc?.name || tx.description || '').trim();
  const cleaned = rawName
    .replace(/^pengiriman\s+corporate\s*/i, '')
    .replace(/^perusahaan\s+/i, '')
    .trim();
  return cleaned ? `Perusahaan ${cleaned}` : 'Perusahaan -';
}

function resolveCodRecipientLabel(tx: Record<string, unknown>): string {
  const rawName = String(tx.destination || tx.description || tx.recipient || '').trim();
  const cleaned = rawName
    .replace(/^pengiriman\s+cod\s*/i, '')
    .replace(/^(?:tujuan|penerima)\s+/i, '')
    .trim();
  return cleaned ? `Tujuan ${cleaned}` : 'Tujuan -';
}

function buildCorporateNoteLines(dateISO: string): string[] {
  const items = Object.values(financeStore.transactions)
    .filter((tx) => String(tx.date || '') === dateISO && isServerCorporateShipmentTx(tx))
    .sort((a, b) => Number(a.createdAtMs || 0) - Number(b.createdAtMs || 0));
  return items.map((tx) => {
    const companyPart = resolveCorporateCompanyLabel(tx);
    const resiPart = String(tx.resi || tx.referenceNo || '').trim() || '-';
    const amt = Math.max(0, Math.round(Number(tx.amount || 0)));
    return `Pengiriman Corporate ${companyPart} Resi ${resiPart} sebesar Rp ${amt.toLocaleString('id-ID')}`;
  });
}

function buildCodNoteLines(dateISO: string): string[] {
  const items = Object.values(financeStore.transactions)
    .filter((tx) => String(tx.date || '') === dateISO && isServerCodShipmentTx(tx))
    .sort((a, b) => Number(a.createdAtMs || 0) - Number(b.createdAtMs || 0));
  return items.map((tx) => {
    const recipientPart = resolveCodRecipientLabel(tx);
    const resiPart = String(tx.resi || tx.referenceNo || '').trim() || '-';
    const amt = Math.max(0, Math.round(Number(tx.amount || 0)));
    return `Pengiriman COD ${recipientPart} Resi ${resiPart} sebesar Rp ${amt.toLocaleString('id-ID')}`;
  });
}

function stripCorporateNoteLines(content: string): string {
  const escapedStart = LEGACY_CORP_NOTE_START.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const escapedEnd = LEGACY_CORP_NOTE_END.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const withoutLegacy = content.replace(
    new RegExp(`\\n?${escapedStart}[\\s\\S]*?${escapedEnd}\\n?`, 'g'),
    '\n'
  );
  const manualLines = withoutLegacy
    .split(/\r?\n/)
    .filter(
      (line) =>
        !CORP_NOTE_LINE_REGEX.test(line.trim()) && !COD_NOTE_LINE_REGEX.test(line.trim())
    );
  while (manualLines.length > 0 && manualLines[0].trim() === '') manualLines.shift();
  while (manualLines.length > 0 && manualLines[manualLines.length - 1].trim() === '') manualLines.pop();
  return manualLines.join('\n').trim();
}

function mergeManualNoteWithCorporate(manualContent: string, dateISO: string): string {
  const manualClean = stripCorporateNoteLines(manualContent);
  const lockedLines = [...buildCorporateNoteLines(dateISO), ...buildCodNoteLines(dateISO)];
  if (lockedLines.length === 0) return manualClean.slice(0, 5000);
  const block = lockedLines.join('\n');
  if (!manualClean) return block.slice(0, 5000);
  const maxManual = Math.max(0, 5000 - block.length - 1);
  return `${block}\n${manualClean.slice(0, maxManual)}`;
}

function syncCorporateToDailyNote(
  dateISO: string,
  actor?: { id: string; googleUid?: string; displayName: string },
  tzMeta?: { updatedTz: string; updatedTzId: string },
  broadcast = true
): Record<string, unknown> | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateISO)) return null;
  const existing = financeStore.dailyNotes[dateISO] as Record<string, unknown> | undefined;
  const currentContent = typeof existing?.content === 'string' ? existing.content : '';
  const merged = mergeManualNoteWithCorporate(currentContent, dateISO);
  if (merged === currentContent) return null;

  if (!merged && !existing) return null;

  const note: Record<string, unknown> = {
    date: dateISO,
    content: merged,
    updatedBy: actor ? actor.googleUid || actor.id : String(existing?.updatedBy || 'system'),
    updatedByName: actor ? actor.displayName : String(existing?.updatedByName || 'Sistem Corporate'),
    updatedTz: tzMeta?.updatedTz || String(existing?.updatedTz || 'WITA'),
    updatedTzId: tzMeta?.updatedTzId || String(existing?.updatedTzId || 'Asia/Makassar'),
    updatedAtMs: Date.now(),
  };
  financeStore.dailyNotes[dateISO] = note;
  saveFinanceStore();

  if (broadcast) {
    broadcastLiveEvent('note:updated', {
      note,
      actorId: actor?.id || 'system',
      actorName: actor?.displayName || 'Sistem Corporate',
      updatedAt: financeStore.updatedAt,
    });
  }
  return note;
}

function initFinanceStore() {
  ensureDataDir();
  const loaded = loadJson<Partial<FinanceStore>>(FINANCE_FILE, {});
  financeStore = {
    transactions:
      loaded.transactions && typeof loaded.transactions === 'object' ? loaded.transactions : {},
    corporateCompanies:
      loaded.corporateCompanies && typeof loaded.corporateCompanies === 'object'
        ? loaded.corporateCompanies
        : {},
    dailyNotes: loaded.dailyNotes && typeof loaded.dailyNotes === 'object' ? loaded.dailyNotes : {},
    customDailyCategories: sanitizeStringList(loaded.customDailyCategories),
    customKhususCategories: sanitizeStringList(loaded.customKhususCategories),
    customSubAgens: sanitizeStringList(loaded.customSubAgens),
    debts: loaded.debts && typeof loaded.debts === 'object' ? loaded.debts : {},
    trashItems:
      loaded.trashItems && typeof loaded.trashItems === 'object' ? loaded.trashItems : {},
    updatedAt: typeof loaded.updatedAt === 'number' ? loaded.updatedAt : Date.now(),
  };
  // Ensure existing corporate shipment dates are synced cleanly into dailyNotes
  const corpDates = new Set<string>();
  for (const tx of Object.values(financeStore.transactions)) {
    if (
      (isServerCorporateShipmentTx(tx) || isServerCodShipmentTx(tx)) &&
      typeof tx.date === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(tx.date)
    ) {
      corpDates.add(tx.date);
    }
  }
  for (const d of corpDates) {
    const existing = financeStore.dailyNotes[d] as Record<string, unknown> | undefined;
    const cur = typeof existing?.content === 'string' ? existing.content : '';
    const merged = mergeManualNoteWithCorporate(cur, d);
    if (merged !== cur) {
      financeStore.dailyNotes[d] = {
        date: d,
        content: merged,
        updatedBy: String(existing?.updatedBy || 'system'),
        updatedByName: String(existing?.updatedByName || 'Sistem Corporate'),
        updatedTz: String(existing?.updatedTz || 'WITA'),
        updatedTzId: String(existing?.updatedTzId || 'Asia/Makassar'),
        updatedAtMs: Date.now(),
      };
    }
  }
  purgeExpiredTrashItems(false);
  writeJsonAtomic(FINANCE_FILE, financeStore);
}

function purgeExpiredTrashItems(shouldBroadcast = false): number {
  if (!financeStore?.trashItems) return 0;
  const now = Date.now();
  let removed = 0;
  for (const [id, item] of Object.entries(financeStore.trashItems)) {
    const deletedAtMs = Number(item?.deletedAtMs || 0);
    // Only auto-purge un-restored or all expired trash items older than 5 days
    if (deletedAtMs > 0 && now - deletedAtMs >= TRASH_RETENTION_MS) {
      delete financeStore.trashItems[id];
      removed += 1;
    }
  }
  if (removed > 0) {
    saveFinanceStore();
    if (shouldBroadcast) {
      broadcastLiveEvent('trash:updated', {
        actorId: 'system',
        actorName: 'Sistem',
        updatedAt: financeStore.updatedAt,
      });
    }
  }
  return removed;
}

function saveFinanceStore() {
  financeStore.updatedAt = Date.now();
  writeJsonAtomic(FINANCE_FILE, financeStore);
}

function sanitizeSafeId(raw: string, fallbackPrefix = 'id'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || `${fallbackPrefix}_${Date.now().toString(36)}`;
}

function revokeSessionsForAccount(accountId: string) {
  let changed = false;
  for (const [tokenHash, sess] of Object.entries(sessions)) {
    if (sess.accountId === accountId) {
      delete sessions[tokenHash];
      changed = true;
    }
  }
  if (changed) saveSessions();
}

function pruneExpiredSessions() {
  const now = Date.now();
  let changed = false;
  for (const [tokenHash, sess] of Object.entries(sessions)) {
    if (now - sess.lastActiveAt > SESSION_IDLE_MS) {
      delete sessions[tokenHash];
      changed = true;
    }
  }
  if (changed) saveSessions();
}

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function isHttpsRequest(req: Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return req.secure || proto === 'https';
}

function setSessionCookie(req: Request, res: Response, rawToken: string) {
  const maxAgeSec = Math.floor(SESSION_IDLE_MS / 1000);
  const secure = isHttpsRequest(req);
  const attrs = [
    `${COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSec}`,
    secure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (secure) {
    attrs.push('Secure', 'Partitioned');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(req: Request, res: Response) {
  const secure = isHttpsRequest(req);
  const attrs = [
    `${COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    secure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (secure) {
    attrs.push('Secure', 'Partitioned');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function getActiveSession(req: Request): { session: SessionRecord; account: AccountRecord; expired?: boolean } | null {
  const cookies = parseCookies(req);
  const rawToken = cookies[COOKIE_NAME];
  if (!rawToken) return null;
  const tokenHash = hashToken(rawToken);
  const sess = sessions[tokenHash];
  if (!sess) return null;
  const now = Date.now();
  if (now - sess.lastActiveAt > SESSION_IDLE_MS) {
    delete sessions[tokenHash];
    saveSessions();
    return { session: sess, account: null as unknown as AccountRecord, expired: true };
  }
  const account = accounts.find((a) => a.id === sess.accountId);
  if (!account || account.status !== 'approved') {
    delete sessions[tokenHash];
    saveSessions();
    return null;
  }
  return { session: sess, account };
}

function checkCsrf(req: Request, res: Response, next: NextFunction) {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }
  const xrw = String(req.headers['x-requested-with'] || '');
  if (xrw === 'XMLHttpRequest') {
    next();
    return;
  }
  const origin = String(req.headers.origin || '');
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) {
        next();
        return;
      }
    } catch {
      // fall through to deny
    }
  }
  res.status(403).json({ error: 'Permintaan tidak diizinkan (CSRF check gagal).' });
}

interface VerifiedGoogleUser {
  localId: string;
  email: string;
  emailVerified: boolean;
  displayName?: string;
  photoUrl?: string;
}

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedGoogleUser | null> {
  if (!firebaseApiKey || !idToken || idToken.length > 8192) return null;
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
        displayName?: string;
        photoUrl?: string;
      }>;
    };
    const u = data.users?.[0];
    if (!u || !u.localId || !u.email) return null;
    return {
      localId: u.localId,
      email: u.email,
      emailVerified: Boolean(u.emailVerified),
      displayName: u.displayName,
      photoUrl: u.photoUrl,
    };
  } catch {
    return null;
  }
}

function validateUsername(raw: string): { ok: boolean; value: string; error?: string } {
  const value = raw.trim().toLowerCase();
  if (value.length < 3 || value.length > 32) {
    return { ok: false, value, error: 'Username harus terdiri dari 3 hingga 32 karakter.' };
  }
  if (!/^[a-z0-9._-]+$/.test(value)) {
    return { ok: false, value, error: 'Username hanya boleh berisi huruf, angka, titik (.), garis bawah (_), atau strip (-).' };
  }
  return { ok: true, value };
}

// ---------- Initialize store ----------
initStore();
initFinanceStore();

// ---------- Real-Time Live Finance Hub (Authenticated Server-Sent Events) ----------
interface LiveSseClient {
  id: string;
  accountId: string;
  tokenHash: string;
  res: Response;
  connectedAt: number;
}

const liveClients = new Map<string, LiveSseClient>();

function writeSseEvent(res: Response, event: string, data: unknown): boolean {
  try {
    if (res.writableEnded || res.destroyed) return false;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    return true;
  } catch {
    return false;
  }
}

function getLiveAccount(client: LiveSseClient): AccountRecord | null {
  const session = sessions[client.tokenHash];
  if (!session) return null;
  if (Date.now() - session.lastActiveAt > SESSION_IDLE_MS) return null;
  const account = accounts.find((a) => a.id === session.accountId);
  if (!account) return null;
  if (!account.isBuiltIn && account.status !== 'approved') return null;
  return account;
}

function broadcastLiveEvent(
  event: string,
  payload: unknown,
  options?: {
    requireKhusus?: boolean;
    onlyManagersOrAccountId?: string;
  }
) {
  for (const [clientId, client] of liveClients.entries()) {
    const acc = getLiveAccount(client);
    if (!acc) {
      try {
        client.res.end();
      } catch {
        // ignore
      }
      liveClients.delete(clientId);
      continue;
    }
    if (options?.requireKhusus && !canUserAccessRoute(acc, 'khusus')) {
      continue;
    }
    if (options?.onlyManagersOrAccountId) {
      const isManager = acc.role === 'direktur' || acc.role === 'admin';
      if (!isManager && acc.id !== options.onlyManagersOrAccountId) {
        continue;
      }
    }
    const ok = writeSseEvent(client.res, event, payload);
    if (!ok) {
      liveClients.delete(clientId);
    }
  }
}

function closeStreamsForAccount(accountId: string, reason: string) {
  for (const [clientId, client] of liveClients.entries()) {
    if (client.accountId === accountId) {
      writeSseEvent(client.res, 'session:revoked', { reason });
      try {
        client.res.end();
      } catch {
        // ignore
      }
      liveClients.delete(clientId);
    }
  }
}

function broadcastAvatarUpdated(account: AccountRecord) {
  broadcastLiveEvent('avatar:updated', {
    id: account.id,
    googleUid: account.googleUid,
    username: account.username,
    displayName: account.displayName,
    avatarUrl: account.avatarUrl || account.googleAvatarUrl || undefined,
    updatedAt: Date.now(),
  });
}

function broadcastAccountsUpdated(kind: 'pending' | 'account' | 'menu', targetAccountId?: string) {
  broadcastLiveEvent(
    'accounts:updated',
    {
      kind,
      targetAccountId,
      pendingCount: countPendingTotal(),
      updatedAt: Date.now(),
    },
    { onlyManagersOrAccountId: targetAccountId }
  );
}

// Periodic keepalive ping so proxies never close idle SSE connections
setInterval(() => {
  for (const [clientId, client] of liveClients.entries()) {
    const acc = getLiveAccount(client);
    if (!acc) {
      writeSseEvent(client.res, 'session:revoked', { reason: 'Sesi berakhir.' });
      try {
        client.res.end();
      } catch {
        // ignore
      }
      liveClients.delete(clientId);
      continue;
    }
    try {
      if (client.res.writableEnded || client.res.destroyed) {
        liveClients.delete(clientId);
      } else {
        client.res.write(': ping\n\n');
      }
    } catch {
      liveClients.delete(clientId);
    }
  }
}, 25_000).unref();

const app = express();
app.set('trust proxy', 1);

// Profile photo update for any authenticated account (route-scoped body limit)
app.post(
  '/api/auth/avatar',
  express.json({ limit: '512kb' }),
  checkCsrf,
  (req, res) => {
    const active = getActiveSession(req);
    if (!active || active.expired) {
      clearSessionCookie(req, res);
      res.status(401).json({
        error: 'Sesi Anda telah berakhir. Silakan login kembali.',
        expired: true,
      });
      return;
    }

    const body = (req.body || {}) as { avatarDataUrl?: unknown };
    const raw = body.avatarDataUrl;

    if (raw === null || raw === '') {
      active.account.avatarUrl = undefined;
      active.account.updatedAt = nowIso();
      saveAccounts();
      broadcastAvatarUpdated(active.account);
      res.json({ ok: true, user: toPublicAccount(active.account) });
      return;
    }

    if (typeof raw !== 'string') {
      res.status(400).json({ error: 'Format foto profil tidak valid.' });
      return;
    }

    const trimmed = raw.trim();
    const isSafeImageDataUrl =
      /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed);
    if (!isSafeImageDataUrl) {
      res.status(400).json({
        error: 'Foto profil harus berupa gambar JPG, PNG, atau WebP.',
      });
      return;
    }

    if (trimmed.length > 350_000) {
      res.status(400).json({
        error: 'Ukuran foto terlalu besar. Gunakan foto yang lebih kecil.',
      });
      return;
    }

    active.account.avatarUrl = trimmed;
    active.account.updatedAt = nowIso();
    saveAccounts();
    broadcastAvatarUpdated(active.account);
    res.json({ ok: true, user: toPublicAccount(active.account) });
  }
);

// Public-to-authenticated-users avatar directory (no passwords, emails, or sensitive fields)
app.get('/api/accounts/avatars', (req, res) => {
  const active = getActiveSession(req);
  if (!active || active.expired) {
    clearSessionCookie(req, res);
    res.status(401).json({
      error: 'Sesi Anda telah berakhir. Silakan login kembali.',
      expired: true,
    });
    return;
  }
  const list = accounts
    .filter((a) => a.status === 'approved' || a.isBuiltIn)
    .map((a) => ({
      id: a.id,
      googleUid: a.googleUid,
      username: a.username,
      displayName: a.displayName,
      avatarUrl: a.avatarUrl || a.googleAvatarUrl || undefined,
    }));
  res.json({ ok: true, avatars: list });
});

// Full backup restore endpoint (route-scoped 20MB JSON body limit, Direktur/Admin only)
app.post(
  '/api/data/backup/restore',
  express.json({ limit: '20mb' }),
  checkCsrf,
  (req, res) => {
    const active = getActiveSession(req);
    if (!active || active.expired) {
      clearSessionCookie(req, res);
      res.status(401).json({
        error: 'Sesi Anda telah berakhir. Silakan login kembali.',
        expired: true,
      });
      return;
    }
    const actor = active.account;
    if (actor.status !== 'approved' || (actor.role !== 'direktur' && actor.role !== 'admin')) {
      res.status(403).json({
        error: 'Hanya Direktur atau Admin yang dapat memulihkan cadangan data.',
      });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const rawFinance = body.financeStore as Record<string, unknown> | undefined;
    const rawAccounts = Array.isArray(body.accounts) ? (body.accounts as Record<string, unknown>[]) : [];
    if (!rawFinance || typeof rawFinance !== 'object') {
      res.status(400).json({ error: 'Format berkas cadangan tidak valid (financeStore tidak ditemukan).' });
      return;
    }

    const isPlainObj = (v: unknown): v is Record<string, unknown> =>
      Boolean(v) && typeof v === 'object' && !Array.isArray(v);

    // Merge accounts safely (preserve built-in IDs/roles and never drop current session actor)
    let restoredAccounts = 0;
    if (rawAccounts.length > 0) {
      const nextById = new Map<string, AccountRecord>();
      for (const existing of accounts) {
        nextById.set(existing.id, existing);
      }
      for (const raw of rawAccounts) {
        if (!isPlainObj(raw)) continue;
        const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : '';
        const username = typeof raw.username === 'string' ? raw.username.trim().toLowerCase() : '';
        if (!id || !username) continue;
        const existing = nextById.get(id);
        if (existing?.isBuiltIn) {
          const usernameTakenByOther = Array.from(nextById.values()).some(
            (other) => other.id !== existing.id && other.username === username
          );
          nextById.set(id, {
            ...existing,
            username: usernameTakenByOther ? existing.username : username,
            displayName:
              typeof raw.displayName === 'string' && raw.displayName.trim()
                ? raw.displayName.trim().slice(0, 100)
                : existing.displayName,
            branch:
              typeof raw.branch === 'string' && raw.branch.trim()
                ? raw.branch.trim().slice(0, 80)
                : existing.branch,
            department:
              typeof raw.department === 'string' && raw.department.trim()
                ? raw.department.trim().slice(0, 80)
                : existing.department,
            avatarUrl: typeof raw.avatarUrl === 'string' ? raw.avatarUrl : existing.avatarUrl,
            googleEmail: typeof raw.googleEmail === 'string' ? raw.googleEmail : existing.googleEmail,
            googleUid: typeof raw.googleUid === 'string' ? raw.googleUid : existing.googleUid,
            preferences: isPlainObj(raw.preferences) ? (raw.preferences as AccountPreferences) : existing.preferences,
            passwordHash:
              typeof raw.passwordHash === 'string' && raw.passwordHash.includes(':')
                ? raw.passwordHash
                : existing.passwordHash,
            updatedAt: new Date().toISOString(),
          });
          restoredAccounts += 1;
        } else if (
          !existing &&
          ((typeof raw.passwordHash === 'string' && raw.passwordHash.includes(':')) ||
            (typeof raw.googleUid === 'string' && raw.googleUid.trim()))
        ) {
          nextById.set(id, raw as unknown as AccountRecord);
          restoredAccounts += 1;
        } else if (existing) {
          nextById.set(id, {
            ...existing,
            ...(raw as unknown as AccountRecord),
            id: existing.id,
            updatedAt: new Date().toISOString(),
          });
          restoredAccounts += 1;
        }
      }
      accounts = Array.from(nextById.values());
      saveAccounts();
    }

    const nextTx = isPlainObj(rawFinance.transactions)
      ? (rawFinance.transactions as Record<string, Record<string, unknown>>)
      : financeStore.transactions;
    const nextCompanies = isPlainObj(rawFinance.corporateCompanies)
      ? (rawFinance.corporateCompanies as Record<string, Record<string, unknown>>)
      : financeStore.corporateCompanies;
    const nextNotes = isPlainObj(rawFinance.dailyNotes)
      ? (rawFinance.dailyNotes as Record<string, Record<string, unknown>>)
      : financeStore.dailyNotes;
    const nextDebts = isPlainObj(rawFinance.debts)
      ? (rawFinance.debts as Record<string, Record<string, unknown>>)
      : financeStore.debts;
    const nextTrash = isPlainObj(rawFinance.trashItems)
      ? (rawFinance.trashItems as Record<string, Record<string, unknown>>)
      : financeStore.trashItems;

    financeStore = {
      transactions: { ...financeStore.transactions, ...nextTx },
      corporateCompanies: { ...financeStore.corporateCompanies, ...nextCompanies },
      dailyNotes: { ...financeStore.dailyNotes, ...nextNotes },
      customDailyCategories: Array.from(
        new Set([...financeStore.customDailyCategories, ...sanitizeStringList(rawFinance.customDailyCategories)])
      ),
      customKhususCategories: Array.from(
        new Set([...financeStore.customKhususCategories, ...sanitizeStringList(rawFinance.customKhususCategories)])
      ),
      customSubAgens: Array.from(
        new Set([...financeStore.customSubAgens, ...sanitizeStringList(rawFinance.customSubAgens)])
      ),
      debts: { ...financeStore.debts, ...nextDebts },
      trashItems: { ...financeStore.trashItems, ...nextTrash },
      updatedAt: Date.now(),
    };
    // Keep corporate shipment notes aligned with latest formatting rules
    const corpDates = new Set<string>();
    for (const tx of Object.values(financeStore.transactions)) {
      if (
        (isServerCorporateShipmentTx(tx) || isServerCodShipmentTx(tx)) &&
        typeof tx.date === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(tx.date)
      ) {
        corpDates.add(tx.date);
      }
    }
    for (const d of corpDates) {
      const existingNote = financeStore.dailyNotes[d] as Record<string, unknown> | undefined;
      const cur = typeof existingNote?.content === 'string' ? existingNote.content : '';
      const merged = mergeManualNoteWithCorporate(cur, d);
      if (merged !== cur) {
        financeStore.dailyNotes[d] = {
          date: d,
          content: merged,
          updatedBy: String(existingNote?.updatedBy || 'system'),
          updatedByName: String(existingNote?.updatedByName || 'Sistem Corporate'),
          updatedTz: String(existingNote?.updatedTz || 'WITA'),
          updatedTzId: String(existingNote?.updatedTzId || 'Asia/Makassar'),
          updatedAtMs: Date.now(),
        };
      }
    }
    purgeExpiredTrashItems(false);
    saveFinanceStore();

    // Notify connected clients
    broadcastLiveEvent('accounts:updated', {
      kind: 'account',
      pendingCount: countPendingAccounts() + countPendingMenuRequests(),
      updatedAt: Date.now(),
    });
    broadcastLiveEvent('trash:updated', {
      actorId: actor.id,
      actorName: actor.displayName,
      updatedAt: financeStore.updatedAt,
    });
    broadcastLiveEvent('data:restored', {
      actorId: actor.id,
      actorName: actor.displayName,
      updatedAt: financeStore.updatedAt,
    });

    res.json({
      ok: true,
      restoredAccounts,
      restoredTransactions: Object.keys(nextTx).length,
      restoredDebts: Object.keys(nextDebts).length,
    });
  }
);

app.use(express.json({ limit: '64kb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// Live location, server time & weather endpoint (Open-Meteo, no API key required)
interface GeoLocationResult {
  city: string;
  region: string;
  country: string;
  lat: number;
  lon: number;
  timezone: string;
  source: 'gps' | 'ip' | 'timezone' | 'default';
}

interface WeatherSnapshot {
  tempC: number;
  feelsLikeC: number;
  humidity: number;
  windKmh: number;
  cloudCover: number;
  precipitationMm: number;
  weatherCode: number;
  isDay: boolean;
  fetchedAtMs: number;
}

const DEFAULT_BRANCH_GEO: GeoLocationResult = {
  city: 'Kota Palu',
  region: 'Sulawesi Tengah',
  country: 'Indonesia',
  lat: -0.8917,
  lon: 119.8707,
  timezone: 'Asia/Makassar',
  source: 'default',
};

const TIMEZONE_CITY_FALLBACK = new Map<string, Omit<GeoLocationResult, 'source'>>([
  ['Asia/Jakarta', { city: 'Jakarta', region: 'DKI Jakarta', country: 'Indonesia', lat: -6.2088, lon: 106.8456, timezone: 'Asia/Jakarta' }],
  ['Asia/Pontianak', { city: 'Pontianak', region: 'Kalimantan Barat', country: 'Indonesia', lat: -0.0263, lon: 109.3425, timezone: 'Asia/Pontianak' }],
  ['Asia/Makassar', { city: 'Kota Palu', region: 'Sulawesi Tengah', country: 'Indonesia', lat: -0.8917, lon: 119.8707, timezone: 'Asia/Makassar' }],
  ['Asia/Jayapura', { city: 'Jayapura', region: 'Papua', country: 'Indonesia', lat: -2.5916, lon: 140.669, timezone: 'Asia/Jayapura' }],
  ['Asia/Singapore', { city: 'Singapura', region: 'Singapore', country: 'Singapura', lat: 1.3521, lon: 103.8198, timezone: 'Asia/Singapore' }],
  ['Asia/Kuala_Lumpur', { city: 'Kuala Lumpur', region: 'Kuala Lumpur', country: 'Malaysia', lat: 3.139, lon: 101.6869, timezone: 'Asia/Kuala_Lumpur' }],
  ['Asia/Tokyo', { city: 'Tokyo', region: 'Tokyo', country: 'Jepang', lat: 35.6762, lon: 139.6503, timezone: 'Asia/Tokyo' }],
]);

const ipGeoCache = new Map<string, { data: GeoLocationResult; expiresAt: number }>();
const weatherCache = new Map<string, { data: WeatherSnapshot; expiresAt: number }>();
const reverseGeoCache = new Map<string, { city: string; region: string; country: string; expiresAt: number }>();

function isValidTimeZone(tz: string): boolean {
  if (!tz || tz.length > 64) return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function sanitizeGeoText(raw: unknown, fallback = ''): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 60);
  return cleaned || fallback;
}

function extractPublicClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  const raw = Array.isArray(fwd) ? fwd[0] : typeof fwd === 'string' ? fwd.split(',')[0] : req.ip || '';
  const ip = raw.trim().replace(/^::ffff:/, '');
  if (!ip) return '';
  if (
    ip === '127.0.0.1' ||
    ip === '::1' ||
    ip.startsWith('10.') ||
    ip.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(ip) ||
    ip.startsWith('fc') ||
    ip.startsWith('fd')
  ) {
    return '';
  }
  return ip;
}

async function resolveIpLocation(publicIp: string): Promise<GeoLocationResult | null> {
  const cacheKey = publicIp || '__self__';
  const cached = ipGeoCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }
  try {
    const endpoint = publicIp
      ? `https://ipwho.is/${encodeURIComponent(publicIp)}`
      : 'https://ipwho.is/';
    const resp = await fetch(endpoint, { signal: AbortSignal.timeout(4000) });
    if (!resp.ok) return null;
    const json = (await resp.json()) as {
      success?: boolean;
      city?: string;
      region?: string;
      country?: string;
      latitude?: number;
      longitude?: number;
      timezone?: { id?: string } | string;
    };
    if (json.success === false) return null;
    const lat = Number(json.latitude);
    const lon = Number(json.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      return null;
    }
    const rawTz = typeof json.timezone === 'string' ? json.timezone : json.timezone?.id || '';
    const tz = isValidTimeZone(rawTz) ? rawTz : DEFAULT_BRANCH_GEO.timezone;
    const data: GeoLocationResult = {
      city: sanitizeGeoText(json.city, DEFAULT_BRANCH_GEO.city),
      region: sanitizeGeoText(json.region, ''),
      country: sanitizeGeoText(json.country, ''),
      lat,
      lon,
      timezone: tz,
      source: 'ip',
    };
    if (ipGeoCache.size >= 500) {
      const firstKey = ipGeoCache.keys().next().value;
      if (firstKey) ipGeoCache.delete(firstKey);
    }
    ipGeoCache.set(cacheKey, { data, expiresAt: Date.now() + 30 * 60 * 1000 });
    return data;
  } catch {
    return null;
  }
}

async function resolveReverseCity(
  lat: number,
  lon: number
): Promise<{ city: string; region: string; country: string } | null> {
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  const cached = reverseGeoCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return { city: cached.city, region: cached.region, country: cached.country };
  }
  try {
    const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(String(lat))}&longitude=${encodeURIComponent(String(lon))}&localityLanguage=id`;
    const resp = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!resp.ok) return null;
    const json = (await resp.json()) as {
      city?: string;
      locality?: string;
      principalSubdivision?: string;
      countryName?: string;
    };
    const city = sanitizeGeoText(json.city || json.locality, '');
    if (!city) return null;
    const data = {
      city,
      region: sanitizeGeoText(json.principalSubdivision, ''),
      country: sanitizeGeoText(json.countryName, ''),
    };
    if (reverseGeoCache.size >= 300) {
      const firstKey = reverseGeoCache.keys().next().value;
      if (firstKey) reverseGeoCache.delete(firstKey);
    }
    reverseGeoCache.set(key, { ...data, expiresAt: Date.now() + 6 * 60 * 60 * 1000 });
    return data;
  } catch {
    return null;
  }
}

async function fetchOpenMeteoWeather(
  lat: number,
  lon: number
): Promise<{ weather: WeatherSnapshot | null; apiTimezone?: string }> {
  const cacheKey = `${lat.toFixed(1)},${lon.toFixed(1)}`;
  const cached = weatherCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { weather: cached.data };
  }
  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(String(lat))}` +
      `&longitude=${encodeURIComponent(String(lon))}` +
      `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,rain,showers,weather_code,cloud_cover,wind_speed_10m` +
      `&timezone=auto`;
    const resp = await fetch(url, { signal: AbortSignal.timeout(4500) });
    if (!resp.ok) return { weather: null };
    const json = (await resp.json()) as {
      timezone?: string;
      current?: {
        temperature_2m?: number;
        relative_humidity_2m?: number;
        apparent_temperature?: number;
        is_day?: number;
        precipitation?: number;
        rain?: number;
        showers?: number;
        weather_code?: number;
        cloud_cover?: number;
        wind_speed_10m?: number;
      };
    };
    const cur = json.current;
    if (!cur || !Number.isFinite(Number(cur.temperature_2m))) {
      return { weather: null };
    }
    const precip =
      (Number(cur.precipitation) || 0) + (Number(cur.rain) || 0) + (Number(cur.showers) || 0);
    const snapshot: WeatherSnapshot = {
      tempC: Math.round(Number(cur.temperature_2m)),
      feelsLikeC: Math.round(Number(cur.apparent_temperature ?? cur.temperature_2m)),
      humidity: Math.round(Number(cur.relative_humidity_2m ?? 0)),
      windKmh: Math.round(Number(cur.wind_speed_10m ?? 0)),
      cloudCover: Math.round(Number(cur.cloud_cover ?? 0)),
      precipitationMm: Math.round(precip * 10) / 10,
      weatherCode: Math.round(Number(cur.weather_code ?? 0)),
      isDay: Number(cur.is_day ?? 1) === 1,
      fetchedAtMs: Date.now(),
    };
    if (weatherCache.size >= 300) {
      const firstKey = weatherCache.keys().next().value;
      if (firstKey) weatherCache.delete(firstKey);
    }
    weatherCache.set(cacheKey, { data: snapshot, expiresAt: Date.now() + 10 * 60 * 1000 });
    return {
      weather: snapshot,
      apiTimezone: json.timezone && isValidTimeZone(json.timezone) ? json.timezone : undefined,
    };
  } catch {
    return { weather: null };
  }
}

app.get('/api/weather', async (req, res) => {
  try {
    const rawLat = req.query.lat !== undefined ? Number(req.query.lat) : NaN;
    const rawLon = req.query.lon !== undefined ? Number(req.query.lon) : NaN;
    const rawTz = typeof req.query.tz === 'string' ? req.query.tz.trim() : '';
    const clientTz = isValidTimeZone(rawTz) ? rawTz : '';

    let location: GeoLocationResult | null = null;

    if (
      Number.isFinite(rawLat) &&
      Number.isFinite(rawLon) &&
      rawLat >= -90 &&
      rawLat <= 90 &&
      rawLon >= -180 &&
      rawLon <= 180
    ) {
      const rev = await resolveReverseCity(rawLat, rawLon);
      location = {
        city: rev?.city || 'Lokasi Anda',
        region: rev?.region || '',
        country: rev?.country || '',
        lat: rawLat,
        lon: rawLon,
        timezone: clientTz || DEFAULT_BRANCH_GEO.timezone,
        source: 'gps',
      };
    } else {
      const publicIp = extractPublicClientIp(req);
      const ipGeo = await resolveIpLocation(publicIp);
      if (ipGeo) {
        location = ipGeo;
      } else if (clientTz) {
        const mapped = TIMEZONE_CITY_FALLBACK.get(clientTz);
        if (mapped) {
          location = { ...mapped, source: 'timezone' };
        } else {
          location = { ...DEFAULT_BRANCH_GEO, timezone: clientTz, source: 'timezone' };
        }
      } else {
        location = DEFAULT_BRANCH_GEO;
      }
    }

    const { weather, apiTimezone } = await fetchOpenMeteoWeather(location.lat, location.lon);
    if (location.source === 'gps' && apiTimezone) {
      location = { ...location, timezone: apiTimezone };
    }

    res.json({
      ok: true,
      serverTimeMs: Date.now(),
      location,
      weather,
    });
  } catch {
    res.json({
      ok: true,
      serverTimeMs: Date.now(),
      location: DEFAULT_BRANCH_GEO,
      weather: null,
    });
  }
});

// Auth endpoints
app.get('/api/auth/session', (req, res) => {
  pruneExpiredSessions();
  const active = getActiveSession(req);
  if (!active) {
    res.json({ authenticated: false, expired: false, user: null, pendingCount: 0 });
    return;
  }
  if (active.expired) {
    clearSessionCookie(req, res);
    res.json({ authenticated: false, expired: true, user: null, pendingCount: 0 });
    return;
  }
  const { account, session } = active;
  res.json({
    authenticated: true,
    expired: false,
    user: toPublicAccount(account),
    lastActiveAt: session.lastActiveAt,
    pendingCount:
      account.role === 'direktur' || account.role === 'admin' ? countPendingTotal() : 0,
  });
});

app.post('/api/auth/login', checkCsrf, (req, res) => {
  const body = (req.body || {}) as { username?: unknown; password?: unknown };
  const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!username || !password) {
    res.status(400).json({ error: 'Username dan password wajib diisi.' });
    return;
  }

  const account = accounts.find((a) => a.username === username);
  if (!account || !verifyPassword(password, account.passwordHash)) {
    res.status(401).json({ error: 'Username atau password salah. Silakan periksa kembali.' });
    return;
  }

  if (account.status === 'pending') {
    res.status(403).json({
      code: 'PENDING_APPROVAL',
      error: 'Akun Anda masih menunggu izin akses dari DIREKTUR TIKI PLW.',
    });
    return;
  }

  if (account.status === 'rejected') {
    res.status(403).json({
      code: 'REJECTED',
      error: 'Permintaan akses akun Anda ditolak oleh DIREKTUR TIKI PLW.',
    });
    return;
  }

  if (account.status === 'revoked') {
    res.status(403).json({
      code: 'REVOKED',
      error: 'Akses akun Anda telah dinonaktifkan oleh DIREKTUR TIKI PLW.',
    });
    return;
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const now = Date.now();
  sessions[tokenHash] = {
    tokenHash,
    accountId: account.id,
    username: account.username,
    role: account.role,
    createdAt: now,
    lastActiveAt: now,
  };
  saveSessions();
  setSessionCookie(req, res, rawToken);

  res.json({
    authenticated: true,
    user: toPublicAccount(account),
    lastActiveAt: now,
    pendingCount:
      account.role === 'direktur' || account.role === 'admin' ? countPendingTotal() : 0,
  });
});

app.post('/api/auth/heartbeat', checkCsrf, (req, res) => {
  const active = getActiveSession(req);
  if (!active || active.expired) {
    clearSessionCookie(req, res);
    res.status(401).json({
      error: 'Sesi Anda telah berakhir karena lebih dari 6 jam tidak aktif. Silakan login kembali.',
      expired: true,
    });
    return;
  }
  const now = Date.now();
  active.session.lastActiveAt = now;
  saveSessions();
  res.json({
    ok: true,
    lastActiveAt: now,
    user: toPublicAccount(active.account),
    pendingCount:
      active.account.role === 'direktur' || active.account.role === 'admin'
        ? countPendingTotal()
        : 0,
  });
});

app.post('/api/auth/logout', checkCsrf, (req, res) => {
  const cookies = parseCookies(req);
  const rawToken = cookies[COOKIE_NAME];
  if (rawToken) {
    const tokenHash = hashToken(rawToken);
    if (sessions[tokenHash]) {
      delete sessions[tokenHash];
      saveSessions();
    }
  }
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

// ---------- SMTP OTP Verification & Account Management ----------
interface OtpEntry {
  codeHash: string;
  email: string;
  purpose: 'change_password' | 'reset_password';
  expiresAt: number;
  lastSentAt: number;
  attempts: number;
}

const otpStore = new Map<string, OtpEntry>();
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_COOLDOWN_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;

function isSmtpConfigured(): boolean {
  return Boolean(
    (process.env.SMTP_HOST || '').trim() &&
      (process.env.SMTP_USER || '').trim() &&
      (process.env.SMTP_PASS || '').trim()
  );
}

function createSmtpTransport() {
  const host = (process.env.SMTP_HOST || '').trim();
  const port = Number((process.env.SMTP_PORT || '587').trim()) || 587;
  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').trim();
  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });
}

async function sendOtpEmail(toEmail: string, displayName: string, code: string, purpose: 'change_password' | 'reset_password'): Promise<void> {
  const from = (process.env.SMTP_FROM || process.env.SMTP_USER || '').trim();
  const subject =
    purpose === 'reset_password'
      ? 'Kode Verifikasi Lupa Password — TIKI FinanceHub PLW'
      : 'Kode Verifikasi Ganti Password — TIKI FinanceHub PLW';
  const heading = purpose === 'reset_password' ? 'Pemulihan Kata Sandi Akun' : 'Konfirmasi Penggantian Kata Sandi';
  const text = [
    `Halo ${displayName},`,
    '',
    `${heading} pada aplikasi TIKI FinanceHub — PT. TIKI IRHANA BERKAH (Agen Utama Kota Palu).`,
    `Kode verifikasi Anda: ${code}`,
    '',
    'Kode ini berlaku selama 10 menit dan hanya boleh digunakan satu kali.',
    'Jika Anda tidak meminta tindakan ini, abaikan email ini dan segera hubungi Direktur/Admin.',
  ].join('\n');

  const transport = createSmtpTransport();
  await transport.sendMail({
    from,
    to: toEmail,
    subject,
    text,
  });
}

function issueOtp(accountId: string, email: string, purpose: 'change_password' | 'reset_password'): { ok: boolean; code?: string; retryAfterSec?: number } {
  const key = `${accountId}:${purpose}`;
  const existing = otpStore.get(key);
  const now = Date.now();
  if (existing && now - existing.lastSentAt < OTP_COOLDOWN_MS) {
    return {
      ok: false,
      retryAfterSec: Math.ceil((OTP_COOLDOWN_MS - (now - existing.lastSentAt)) / 1000),
    };
  }
  const code = String(crypto.randomInt(100000, 1000000));
  otpStore.set(key, {
    codeHash: hashToken(`${accountId}:${purpose}:${code}`),
    email: email.toLowerCase(),
    purpose,
    expiresAt: now + OTP_TTL_MS,
    lastSentAt: now,
    attempts: 0,
  });
  return { ok: true, code };
}

function consumeOtp(accountId: string, purpose: 'change_password' | 'reset_password', codeInput: string): { ok: boolean; error?: string } {
  const key = `${accountId}:${purpose}`;
  const entry = otpStore.get(key);
  if (!entry) {
    return { ok: false, error: 'Kode verifikasi tidak ditemukan. Silakan kirim ulang kode ke Gmail.' };
  }
  if (Date.now() > entry.expiresAt) {
    otpStore.delete(key);
    return { ok: false, error: 'Kode verifikasi sudah kedaluwarsa (10 menit). Silakan kirim ulang kode.' };
  }
  if (entry.attempts >= OTP_MAX_ATTEMPTS) {
    otpStore.delete(key);
    return { ok: false, error: 'Terlalu banyak percobaan kode salah. Silakan kirim ulang kode baru.' };
  }
  const cleanCode = codeInput.replace(/\D/g, '').slice(0, 6);
  const candidateHash = hashToken(`${accountId}:${purpose}:${cleanCode}`);
  const match =
    candidateHash.length === entry.codeHash.length &&
    crypto.timingSafeEqual(Buffer.from(candidateHash, 'hex'), Buffer.from(entry.codeHash, 'hex'));
  if (!match) {
    entry.attempts += 1;
    otpStore.set(key, entry);
    return { ok: false, error: `Kode verifikasi tidak cocok. Sisa percobaan: ${Math.max(0, OTP_MAX_ATTEMPTS - entry.attempts)}.` };
  }
  otpStore.delete(key);
  return { ok: true };
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

app.get('/api/auth/capabilities', (_req, res) => {
  res.json({
    smtpConfigured: isSmtpConfigured(),
    googleAuthAvailable: Boolean(firebaseApiKey),
    sessionIdleHours: Math.round(SESSION_IDLE_MS / (60 * 60 * 1000)),
  });
});

app.patch('/api/auth/profile', checkCsrf, (req, res) => {
  const active = getActiveSession(req);
  if (!active || active.expired) {
    clearSessionCookie(req, res);
    res.status(401).json({ error: 'Sesi Anda telah berakhir. Silakan login kembali.', expired: true });
    return;
  }
  const b = (req.body || {}) as {
    displayName?: unknown;
    branch?: unknown;
    department?: unknown;
    preferences?: unknown;
  };
  const acc = active.account;
  if (typeof b.displayName === 'string') {
    const clean = b.displayName.trim().slice(0, 100);
    if (clean.length < 2) {
      res.status(400).json({ error: 'Nama tampilan minimal 2 karakter.' });
      return;
    }
    acc.displayName = clean;
  }
  if (typeof b.branch === 'string') {
    const clean = b.branch.trim().slice(0, 80);
    if (clean.length >= 2) acc.branch = clean;
  }
  if (typeof b.department === 'string') {
    const clean = b.department.trim().slice(0, 80);
    if (clean.length >= 2) acc.department = clean;
  }
  if (b.preferences && typeof b.preferences === 'object') {
    const p = b.preferences as Record<string, unknown>;
    const validMethods = new Set(['Transfer Bank', 'Tunai / Kas', 'QRIS', 'Giro / Cek', 'Tempo Korporat']);
    const nextPrefs: AccountPreferences = { ...(acc.preferences || {}) };
    if (typeof p.defaultPaymentMethod === 'string' && validMethods.has(p.defaultPaymentMethod)) {
      nextPrefs.defaultPaymentMethod = p.defaultPaymentMethod as AccountPreferences['defaultPaymentMethod'];
    }
    if (typeof p.autoSyncCorporateNotes === 'boolean') {
      nextPrefs.autoSyncCorporateNotes = p.autoSyncCorporateNotes;
    }
    if (typeof p.weatherThemeEnabled === 'boolean') {
      nextPrefs.weatherThemeEnabled = p.weatherThemeEnabled;
    }
    acc.preferences = nextPrefs;
  }
  acc.updatedAt = nowIso();
  saveAccounts();
  broadcastAvatarUpdated(acc);
  broadcastAccountsUpdated('account', acc.id);
  res.json({ ok: true, user: toPublicAccount(acc) });
});

app.post('/api/auth/username', checkCsrf, (req, res) => {
  const active = getActiveSession(req);
  if (!active || active.expired) {
    clearSessionCookie(req, res);
    res.status(401).json({ error: 'Sesi Anda telah berakhir. Silakan login kembali.', expired: true });
    return;
  }
  const b = (req.body || {}) as { newUsername?: unknown; currentPassword?: unknown };
  const rawNew = typeof b.newUsername === 'string' ? b.newUsername : '';
  const currentPassword = typeof b.currentPassword === 'string' ? b.currentPassword : '';
  if (!currentPassword || !verifyPassword(currentPassword, active.account.passwordHash)) {
    res.status(401).json({ error: 'Password saat ini tidak sesuai.' });
    return;
  }
  const uCheck = validateUsername(rawNew);
  if (!uCheck.ok) {
    res.status(400).json({ error: uCheck.error });
    return;
  }
  if (uCheck.value === active.account.username) {
    res.json({ ok: true, user: toPublicAccount(active.account) });
    return;
  }
  const clash = accounts.find((a) => a.id !== active.account.id && a.username === uCheck.value);
  if (clash) {
    res.status(409).json({ error: `Username "${uCheck.value}" sudah digunakan akun lain.` });
    return;
  }
  active.account.username = uCheck.value;
  active.account.updatedAt = nowIso();
  for (const sess of Object.values(sessions)) {
    if (sess.accountId === active.account.id) {
      sess.username = uCheck.value;
    }
  }
  saveAccounts();
  saveSessions();
  broadcastAvatarUpdated(active.account);
  broadcastAccountsUpdated('account', active.account.id);
  res.json({ ok: true, user: toPublicAccount(active.account) });
});

app.post('/api/auth/email/link-google', checkCsrf, async (req, res) => {
  const active = getActiveSession(req);
  if (!active || active.expired) {
    clearSessionCookie(req, res);
    res.status(401).json({ error: 'Sesi Anda telah berakhir. Silakan login kembali.', expired: true });
    return;
  }
  const idToken = typeof (req.body || {}).idToken === 'string' ? (req.body as { idToken: string }).idToken : '';
  const googleUser = await verifyFirebaseIdToken(idToken);
  if (!googleUser || !googleUser.emailVerified) {
    res.status(401).json({ error: 'Verifikasi akun Google gagal atau email belum terverifikasi.' });
    return;
  }
  const clash = accounts.find(
    (a) =>
      a.id !== active.account.id &&
      (a.googleUid === googleUser.localId ||
        (a.googleEmail && a.googleEmail.toLowerCase() === googleUser.email.toLowerCase()))
  );
  if (clash) {
    res.status(409).json({ error: 'Akun Google ini sudah terhubung dengan akun pengguna lain.' });
    return;
  }
  active.account.googleUid = googleUser.localId;
  active.account.googleEmail = googleUser.email.slice(0, 160);
  if (googleUser.photoUrl && /^https:\/\//.test(googleUser.photoUrl) && googleUser.photoUrl.length <= 500) {
    active.account.googleAvatarUrl = googleUser.photoUrl;
  }
  active.account.updatedAt = nowIso();
  saveAccounts();
  broadcastAvatarUpdated(active.account);
  res.json({ ok: true, user: toPublicAccount(active.account) });
});

app.post('/api/auth/email/send-verification', checkCsrf, async (req, res) => {
  const active = getActiveSession(req);
  if (!active || active.expired) {
    clearSessionCookie(req, res);
    res.status(401).json({ error: 'Sesi Anda telah berakhir. Silakan login kembali.', expired: true });
    return;
  }
  const email = (active.account.googleEmail || '').trim();
  if (!email) {
    res.status(400).json({ error: 'Akun Anda belum memiliki alamat Gmail terhubung. Hubungkan Gmail terlebih dahulu.' });
    return;
  }
  if (!isSmtpConfigured()) {
    res.status(503).json({
      smtpConfigured: false,
      error: 'Pengiriman email OTP otomatis belum dikonfigurasi pada server (variabel SMTP_HOST, SMTP_USER, SMTP_PASS belum diisi). Gunakan opsi Verifikasi Akun Google di bawah.',
    });
    return;
  }
  const issued = issueOtp(active.account.id, email, 'change_password');
  if (!issued.ok || !issued.code) {
    res.status(429).json({ error: `Tunggu ${issued.retryAfterSec} detik sebelum mengirim ulang kode verifikasi.` });
    return;
  }
  try {
    await sendOtpEmail(email, active.account.displayName, issued.code, 'change_password');
    res.json({ ok: true, maskedEmail: maskEmail(email), expiresInMinutes: 10 });
  } catch (err) {
    console.error('[smtp] send change_password OTP failed:', err);
    res.status(502).json({ error: 'Gagal mengirim email verifikasi melalui SMTP. Periksa konfigurasi SMTP server atau gunakan Verifikasi Akun Google.' });
  }
});

app.post('/api/auth/password/change', checkCsrf, async (req, res) => {
  const active = getActiveSession(req);
  if (!active || active.expired) {
    clearSessionCookie(req, res);
    res.status(401).json({ error: 'Sesi Anda telah berakhir. Silakan login kembali.', expired: true });
    return;
  }
  const b = (req.body || {}) as {
    newPassword?: unknown;
    currentPassword?: unknown;
    otpCode?: unknown;
    googleIdToken?: unknown;
  };
  const newPassword = typeof b.newPassword === 'string' ? b.newPassword : '';
  if (newPassword.length < 6 || newPassword.length > 100) {
    res.status(400).json({ error: 'Password baru minimal 6 karakter dan maksimal 100 karakter.' });
    return;
  }

  let verified = false;
  if (typeof b.googleIdToken === 'string' && b.googleIdToken.trim()) {
    const gu = await verifyFirebaseIdToken(b.googleIdToken.trim());
    if (!gu || !gu.emailVerified) {
      res.status(401).json({ error: 'Verifikasi akun Google gagal.' });
      return;
    }
    const matchesUid = active.account.googleUid && active.account.googleUid === gu.localId;
    const matchesEmail =
      active.account.googleEmail && active.account.googleEmail.toLowerCase() === gu.email.toLowerCase();
    if (!matchesUid && !matchesEmail) {
      res.status(403).json({ error: 'Akun Google yang dipilih tidak cocok dengan Gmail akun ini.' });
      return;
    }
    verified = true;
  } else if (typeof b.otpCode === 'string' && b.otpCode.trim()) {
    const check = consumeOtp(active.account.id, 'change_password', b.otpCode.trim());
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }
    verified = true;
  } else if (typeof b.currentPassword === 'string' && b.currentPassword) {
    if (!verifyPassword(b.currentPassword, active.account.passwordHash)) {
      res.status(401).json({ error: 'Password saat ini salah.' });
      return;
    }
    verified = true;
  }

  if (!verified) {
    res.status(400).json({
      error: 'Masukkan password saat ini, kode OTP Gmail, atau lakukan verifikasi Akun Google.',
    });
    return;
  }

  active.account.passwordHash = hashPassword(newPassword);
  active.account.updatedAt = nowIso();
  saveAccounts();

  // Revoke all other sessions for this account while preserving the active one
  const currentTokenHash = active.session.tokenHash;
  let removedOthers = false;
  for (const [tokenHash, sess] of Object.entries(sessions)) {
    if (sess.accountId === active.account.id && tokenHash !== currentTokenHash) {
      delete sessions[tokenHash];
      removedOthers = true;
    }
  }
  if (removedOthers) saveSessions();

  res.json({ ok: true, message: 'Password berhasil diperbarui.' });
});

app.post('/api/auth/forgot-password/request', checkCsrf, async (req, res) => {
  const b = (req.body || {}) as { identifier?: unknown };
  const identifier = typeof b.identifier === 'string' ? b.identifier.trim().toLowerCase() : '';
  if (!identifier || identifier.length < 3) {
    res.status(400).json({ error: 'Masukkan username atau alamat Gmail yang terdaftar.' });
    return;
  }

  if (!isSmtpConfigured()) {
    res.status(503).json({
      smtpConfigured: false,
      error: 'Pengiriman email OTP reset otomatis belum aktif di server (SMTP belum dikonfigurasi). Silakan gunakan tombol "Verifikasi dengan Akun Google" untuk mengatur ulang password.',
    });
    return;
  }

  // Generic response to prevent account enumeration
  const genericResponse = {
    ok: true,
    smtpConfigured: true,
    message: 'Jika akun dan alamat Gmail terdaftar ditemukan, kode verifikasi 6 digit telah dikirim ke Gmail Anda.',
  };

  const account = accounts.find(
    (a) =>
      a.username === identifier ||
      (a.googleEmail && a.googleEmail.toLowerCase() === identifier)
  );
  if (!account || !account.googleEmail) {
    res.json(genericResponse);
    return;
  }

  const issued = issueOtp(account.id, account.googleEmail, 'reset_password');
  if (!issued.ok || !issued.code) {
    res.status(429).json({
      error: `Tunggu ${issued.retryAfterSec} detik sebelum meminta kode verifikasi baru.`,
    });
    return;
  }

  try {
    await sendOtpEmail(account.googleEmail, account.displayName, issued.code, 'reset_password');
  } catch (err) {
    console.error('[smtp] send reset_password OTP failed:', err);
    res.status(502).json({
      error: 'Gagal mengirim email reset password melalui SMTP. Silakan gunakan opsi Verifikasi dengan Akun Google.',
    });
    return;
  }

  res.json(genericResponse);
});

app.post('/api/auth/forgot-password/confirm', checkCsrf, (req, res) => {
  const b = (req.body || {}) as { identifier?: unknown; code?: unknown; newPassword?: unknown };
  const identifier = typeof b.identifier === 'string' ? b.identifier.trim().toLowerCase() : '';
  const code = typeof b.code === 'string' ? b.code.trim() : '';
  const newPassword = typeof b.newPassword === 'string' ? b.newPassword : '';

  if (!identifier || !code) {
    res.status(400).json({ error: 'Username/Gmail dan kode verifikasi wajib diisi.' });
    return;
  }
  if (newPassword.length < 6 || newPassword.length > 100) {
    res.status(400).json({ error: 'Password baru minimal 6 karakter dan maksimal 100 karakter.' });
    return;
  }

  const account = accounts.find(
    (a) =>
      a.username === identifier ||
      (a.googleEmail && a.googleEmail.toLowerCase() === identifier)
  );
  if (!account) {
    res.status(400).json({ error: 'Kode verifikasi tidak valid atau sudah kedaluwarsa.' });
    return;
  }

  const check = consumeOtp(account.id, 'reset_password', code);
  if (!check.ok) {
    res.status(400).json({ error: check.error });
    return;
  }

  account.passwordHash = hashPassword(newPassword);
  account.updatedAt = nowIso();
  saveAccounts();
  revokeSessionsForAccount(account.id);
  closeStreamsForAccount(account.id, 'Password telah direset. Silakan login kembali.');

  res.json({ ok: true, username: account.username, message: 'Password berhasil direset. Silakan masuk dengan password baru Anda.' });
});

app.post('/api/auth/forgot-password/google-reset', checkCsrf, async (req, res) => {
  const b = (req.body || {}) as { idToken?: unknown; newPassword?: unknown };
  const idToken = typeof b.idToken === 'string' ? b.idToken.trim() : '';
  const newPassword = typeof b.newPassword === 'string' ? b.newPassword : '';

  if (!idToken) {
    res.status(400).json({ error: 'Token verifikasi Google wajib disertakan.' });
    return;
  }
  if (newPassword.length < 6 || newPassword.length > 100) {
    res.status(400).json({ error: 'Password baru minimal 6 karakter dan maksimal 100 karakter.' });
    return;
  }

  const googleUser = await verifyFirebaseIdToken(idToken);
  if (!googleUser || !googleUser.emailVerified) {
    res.status(401).json({ error: 'Verifikasi akun Google gagal atau email belum terverifikasi.' });
    return;
  }

  const account = accounts.find(
    (a) =>
      a.googleUid === googleUser.localId ||
      (a.googleEmail && a.googleEmail.toLowerCase() === googleUser.email.toLowerCase())
  );
  if (!account) {
    res.status(404).json({
      error: `Akun Gmail "${googleUser.email}" belum terhubung dengan akun TIKI FinanceHub mana pun.`,
    });
    return;
  }

  account.passwordHash = hashPassword(newPassword);
  account.updatedAt = nowIso();
  saveAccounts();
  revokeSessionsForAccount(account.id);
  closeStreamsForAccount(account.id, 'Password telah direset. Silakan login kembali.');

  res.json({
    ok: true,
    username: account.username,
    message: `Password untuk akun @${account.username} berhasil direset. Silakan login kembali.`,
  });
});

// Check registration status for a verified Google account
app.post('/api/accounts/status', checkCsrf, async (req, res) => {
  const body = (req.body || {}) as { idToken?: unknown };
  const idToken = typeof body.idToken === 'string' ? body.idToken : '';
  const googleUser = await verifyFirebaseIdToken(idToken);
  if (!googleUser || !googleUser.emailVerified) {
    res.status(401).json({ error: 'Verifikasi akun Google gagal atau email belum terverifikasi.' });
    return;
  }
  const existing = accounts.find((a) => !a.isBuiltIn && a.googleUid === googleUser.localId);
  if (!existing) {
    res.json({ registered: false, account: null });
    return;
  }
  res.json({ registered: true, account: toPublicAccount(existing) });
});

// Register a new employee account (requires verified Google ID token + username + password)
app.post('/api/accounts/register', checkCsrf, async (req, res) => {
  const body = (req.body || {}) as {
    idToken?: unknown;
    username?: unknown;
    password?: unknown;
    displayName?: unknown;
  };
  const idToken = typeof body.idToken === 'string' ? body.idToken : '';
  const rawUsername = typeof body.username === 'string' ? body.username : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const rawDisplayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';

  const googleUser = await verifyFirebaseIdToken(idToken);
  if (!googleUser || !googleUser.emailVerified) {
    res.status(401).json({
      error: 'Anda harus memverifikasi akun Google terlebih dahulu sebelum mendaftar.',
    });
    return;
  }

  const uCheck = validateUsername(rawUsername);
  if (!uCheck.ok) {
    res.status(400).json({ error: uCheck.error });
    return;
  }

  if (password.length < 6 || password.length > 100) {
    res.status(400).json({ error: 'Password minimal 6 karakter dan maksimal 100 karakter.' });
    return;
  }

  const existingByGoogle = accounts.find((a) => !a.isBuiltIn && a.googleUid === googleUser.localId);
  if (existingByGoogle) {
    res.status(409).json({
      code: 'GOOGLE_ALREADY_REGISTERED',
      account: toPublicAccount(existingByGoogle),
      error:
        existingByGoogle.status === 'pending'
          ? 'Akun Google ini sudah terdaftar dan masih menunggu izin akses dari DIREKTUR TIKI PLW.'
          : existingByGoogle.status === 'approved'
            ? `Akun Google ini sudah terdaftar dengan username "${existingByGoogle.username}". Silakan langsung login.`
            : 'Akun Google ini sudah pernah didaftarkan sebelumnya. Hubungi DIREKTUR TIKI PLW.',
    });
    return;
  }

  const existingByUsername = accounts.find((a) => a.username === uCheck.value);
  if (existingByUsername) {
    res.status(409).json({
      error: `Username "${uCheck.value}" sudah digunakan. Silakan pilih username lain.`,
    });
    return;
  }

  const ts = nowIso();
  const displayName = (rawDisplayName || googleUser.displayName || googleUser.email.split('@')[0] || 'Karyawan TIKI').slice(0, 100);
  const newAcc: AccountRecord = {
    id: `acc_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`,
    username: uCheck.value,
    displayName,
    role: 'karyawan',
    status: 'pending',
    passwordHash: hashPassword(password),
    googleUid: googleUser.localId,
    googleEmail: googleUser.email.slice(0, 160),
    googleAvatarUrl:
      googleUser.photoUrl && googleUser.photoUrl.length <= 500 && /^https:\/\//.test(googleUser.photoUrl)
        ? googleUser.photoUrl
        : undefined,
    branch: 'Agen Utama Kota Palu',
    department: 'Operasional Cabang',
    createdAt: ts,
    updatedAt: ts,
    isBuiltIn: false,
  };

  accounts.push(newAcc);
  saveAccounts();
  broadcastAccountsUpdated('pending', newAcc.id);

  res.status(201).json({
    ok: true,
    account: toPublicAccount(newAcc),
    message:
      'Pendaftaran berhasil dikirim. Status akun Anda saat ini menunggu izin akses dari DIREKTUR TIKI PLW.',
  });
});

// Middleware: Direktur & Admin (plw.direktur & plw.naim)
function requireDirekturOrAdmin(req: Request, res: Response): AccountRecord | null {
  const active = getActiveSession(req);
  if (!active || active.expired) {
    clearSessionCookie(req, res);
    res.status(401).json({ error: 'Sesi telah berakhir. Silakan login kembali.', expired: true });
    return null;
  }
  if (active.account.role !== 'direktur' && active.account.role !== 'admin') {
    res.status(403).json({
      error: 'Akses ditolak. Hanya akun plw.direktur dan plw.naim yang dapat mengelola izin akun.',
    });
    return null;
  }
  return active.account;
}

app.get('/api/accounts', (req, res) => {
  const manager = requireDirekturOrAdmin(req, res);
  if (!manager) return;
  const list = [...accounts]
    .sort((a, b) => {
      if (a.status === 'pending' && b.status !== 'pending') return -1;
      if (b.status === 'pending' && a.status !== 'pending') return 1;
      if (a.isBuiltIn && !b.isBuiltIn) return -1;
      if (b.isBuiltIn && !a.isBuiltIn) return 1;
      return b.createdAt.localeCompare(a.createdAt);
    })
    .map(toPublicAccount);

  res.json({
    accounts: list,
    pendingCount: countPendingTotal(),
  });
});

app.post('/api/accounts/:id/approve', checkCsrf, (req, res) => {
  const manager = requireDirekturOrAdmin(req, res);
  if (!manager) return;
  const target = accounts.find((a) => a.id === req.params.id && !a.isBuiltIn);
  if (!target) {
    res.status(404).json({ error: 'Akun tidak ditemukan.' });
    return;
  }
  const ts = nowIso();
  target.status = 'approved';
  target.approvedAt = ts;
  target.approvedBy = manager.username;
  target.rejectedReason = undefined;
  target.updatedAt = ts;
  saveAccounts();
  broadcastAccountsUpdated('account', target.id);
  broadcastAvatarUpdated(target);
  res.json({ ok: true, account: toPublicAccount(target), pendingCount: countPendingTotal() });
});

app.post('/api/accounts/:id/reject', checkCsrf, (req, res) => {
  const manager = requireDirekturOrAdmin(req, res);
  if (!manager) return;
  const target = accounts.find((a) => a.id === req.params.id && !a.isBuiltIn);
  if (!target) {
    res.status(404).json({ error: 'Akun tidak ditemukan.' });
    return;
  }
  const reason =
    typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 200) : '';
  target.status = 'rejected';
  target.rejectedReason = reason || undefined;
  target.updatedAt = nowIso();
  revokeSessionsForAccount(target.id);
  closeStreamsForAccount(target.id, 'Akses akun ditolak.');
  saveAccounts();
  broadcastAccountsUpdated('account', target.id);
  res.json({ ok: true, account: toPublicAccount(target), pendingCount: countPendingTotal() });
});

app.post('/api/accounts/:id/revoke', checkCsrf, (req, res) => {
  const manager = requireDirekturOrAdmin(req, res);
  if (!manager) return;
  const target = accounts.find((a) => a.id === req.params.id && !a.isBuiltIn);
  if (!target) {
    res.status(404).json({ error: 'Akun tidak ditemukan.' });
    return;
  }
  target.status = 'revoked';
  target.updatedAt = nowIso();
  revokeSessionsForAccount(target.id);
  closeStreamsForAccount(target.id, 'Akses akun dinonaktifkan.');
  saveAccounts();
  broadcastAccountsUpdated('account', target.id);
  res.json({ ok: true, account: toPublicAccount(target), pendingCount: countPendingTotal() });
});

app.post('/api/accounts/:id/delete', checkCsrf, (req, res) => {
  const manager = requireDirekturOrAdmin(req, res);
  if (!manager) return;
  const idx = accounts.findIndex((a) => a.id === req.params.id && !a.isBuiltIn);
  if (idx === -1) {
    res.status(404).json({ error: 'Akun tidak ditemukan.' });
    return;
  }
  const [removed] = accounts.splice(idx, 1);
  revokeSessionsForAccount(removed.id);
  closeStreamsForAccount(removed.id, 'Akun telah dihapus.');
  saveAccounts();
  broadcastAccountsUpdated('account', removed.id);
  res.json({ ok: true, pendingCount: countPendingTotal() });
});

// Employee requests access to a locked menu
app.post('/api/menu-requests', checkCsrf, (req, res) => {
  const active = getActiveSession(req);
  if (!active || active.expired) {
    clearSessionCookie(req, res);
    res.status(401).json({ error: 'Sesi telah berakhir. Silakan login kembali.', expired: true });
    return;
  }
  const body = (req.body || {}) as { route?: unknown; reason?: unknown };
  if (!isLockableMenu(body.route)) {
    res.status(400).json({ error: 'Menu yang diajukan tidak valid.' });
    return;
  }
  const route = body.route;
  if (canUserAccessRoute(active.account, route)) {
    res.json({
      ok: true,
      alreadyAllowed: true,
      user: toPublicAccount(active.account),
    });
    return;
  }
  const reason =
    typeof body.reason === 'string' ? body.reason.trim().slice(0, 200) : '';
  const ts = nowIso();
  const list = Array.isArray(active.account.menuRequests) ? [...active.account.menuRequests] : [];
  const idx = list.findIndex((r) => r.route === route);
  const nextReq: MenuAccessRequest = {
    route,
    status: 'pending',
    requestedAt: ts,
    reason: reason || undefined,
  };
  if (idx >= 0) {
    list[idx] = nextReq;
  } else {
    list.push(nextReq);
  }
  active.account.menuRequests = list;
  active.account.updatedAt = ts;
  saveAccounts();
  broadcastAccountsUpdated('menu', active.account.id);
  res.json({ ok: true, user: toPublicAccount(active.account) });
});

app.post('/api/menu-requests/:route/cancel', checkCsrf, (req, res) => {
  const active = getActiveSession(req);
  if (!active || active.expired) {
    clearSessionCookie(req, res);
    res.status(401).json({ error: 'Sesi telah berakhir. Silakan login kembali.', expired: true });
    return;
  }
  if (!isLockableMenu(req.params.route)) {
    res.status(400).json({ error: 'Menu tidak valid.' });
    return;
  }
  const route = req.params.route;
  if (Array.isArray(active.account.menuRequests)) {
    active.account.menuRequests = active.account.menuRequests.filter(
      (r) => !(r.route === route && r.status === 'pending')
    );
    active.account.updatedAt = nowIso();
    saveAccounts();
    broadcastAccountsUpdated('menu', active.account.id);
  }
  res.json({ ok: true, user: toPublicAccount(active.account) });
});

// Direktur & Admin grant/revoke per-menu access for any employee account
app.post('/api/accounts/:id/menus', checkCsrf, (req, res) => {
  const manager = requireDirekturOrAdmin(req, res);
  if (!manager) return;
  const target = accounts.find((a) => a.id === req.params.id && !a.isBuiltIn);
  if (!target) {
    res.status(404).json({ error: 'Akun tidak ditemukan.' });
    return;
  }
  const body = (req.body || {}) as { route?: unknown; allow?: unknown };
  if (!isLockableMenu(body.route) || typeof body.allow !== 'boolean') {
    res.status(400).json({ error: 'Parameter menu atau izin tidak valid.' });
    return;
  }
  const route = body.route;
  const allow = body.allow;
  const ts = nowIso();

  const allowed = new Set<LockableMenuRoute>(
    Array.isArray(target.allowedMenus) ? target.allowedMenus : []
  );
  if (allow) {
    allowed.add(route);
  } else {
    allowed.delete(route);
  }
  target.allowedMenus = Array.from(allowed);

  const reqs = Array.isArray(target.menuRequests) ? [...target.menuRequests] : [];
  const idx = reqs.findIndex((r) => r.route === route);
  if (idx >= 0) {
    reqs[idx] = {
      ...reqs[idx],
      status: allow ? 'approved' : 'rejected',
      decidedAt: ts,
      decidedBy: manager.username,
    };
    target.menuRequests = reqs;
  }
  target.updatedAt = ts;
  saveAccounts();
  broadcastAccountsUpdated('menu', target.id);
  res.json({ ok: true, account: toPublicAccount(target), pendingCount: countPendingTotal() });
});

// ---------- Server-side Finance Data Sync API (auto fallback when Google Cloud Auth isn't linked) ----------
function requireApprovedSession(req: Request, res: Response): AccountRecord | null {
  const active = getActiveSession(req);
  if (!active || active.expired) {
    clearSessionCookie(req, res);
    res.status(401).json({ error: 'Sesi telah berakhir. Silakan login kembali.', expired: true });
    return null;
  }
  return active.account;
}

app.get('/api/data/stream', (req, res) => {
  const active = getActiveSession(req);
  if (!active || active.expired) {
    clearSessionCookie(req, res);
    res.status(401).json({ error: 'Sesi telah berakhir. Silakan login kembali.', expired: true });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const clientId = `${active.account.id}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
  liveClients.set(clientId, {
    id: clientId,
    accountId: active.account.id,
    tokenHash: active.session.tokenHash,
    res,
    connectedAt: Date.now(),
  });

  writeSseEvent(res, 'ready', {
    updatedAt: financeStore.updatedAt,
    serverTime: Date.now(),
  });

  const cleanup = () => {
    liveClients.delete(clientId);
  };
  req.on('close', cleanup);
  req.on('error', cleanup);
});

app.get('/api/data/snapshot', (req, res) => {
  const user = requireApprovedSession(req, res);
  if (!user) return;
  const yearParam = Number(req.query.year || 0);
  const canSeeKhusus = canUserAccessRoute(user, 'khusus');
  const transactions = Object.values(financeStore.transactions).filter((tx) => {
    const id = String(tx.id || '');
    if (!canSeeKhusus && id.startsWith('monthly_dir_')) return false;
    if (yearParam >= 2000 && yearParam <= 2100 && Number(tx.year) !== yearParam) return false;
    return true;
  });
  const corporateCompanies = Object.values(financeStore.corporateCompanies);
  const debts = Object.values(financeStore.debts).filter((d) => {
    if (!canSeeKhusus && d.scope === 'khusus') return false;
    return true;
  });
  res.json({
    transactions,
    corporateCompanies,
    dailyNotes: financeStore.dailyNotes,
    customDailyCategories: financeStore.customDailyCategories,
    customKhususCategories: canSeeKhusus ? financeStore.customKhususCategories : [],
    customSubAgens: financeStore.customSubAgens,
    debts,
    updatedAt: financeStore.updatedAt,
  });
});

app.post('/api/data/transactions', checkCsrf, (req, res) => {
  const user = requireApprovedSession(req, res);
  if (!user) return;
  const b = (req.body || {}) as Record<string, unknown>;
  const id = sanitizeSafeId(
    typeof b.customId === 'string' && b.customId.trim()
      ? b.customId.trim()
      : `tx_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    'tx'
  );
  if (id.startsWith('monthly_dir_') && !canUserAccessRoute(user, 'khusus')) {
    res.status(403).json({ error: 'Anda tidak memiliki akses ke Keuangan Khusus.' });
    return;
  }
  const dateStr = typeof b.date === 'string' ? b.date.trim() : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    res.status(400).json({ error: 'Format tanggal tidak valid.' });
    return;
  }
  const [y, m] = dateStr.split('-').map(Number);
  const amount = Math.round(Number(b.amount));
  if (!Number.isFinite(amount) || amount <= 0 || amount > 999_999_999_999) {
    res.status(400).json({ error: 'Nominal harus lebih dari 0.' });
    return;
  }
  const type = b.type === 'pemasukan' ? 'pemasukan' : 'pengeluaran';
  const isManager = user.role === 'direktur' || user.role === 'admin';
  const requestedStatus =
    b.status === 'terverifikasi' || b.status === 'pending' || b.status === 'tercatat'
      ? b.status
      : 'tercatat';
  const status = isManager
    ? requestedStatus
    : requestedStatus === 'terverifikasi'
      ? 'tercatat'
      : requestedStatus;
  const nowMs = Date.now();
  const tzMeta = getRequestTzMeta(req);
  const doc: Record<string, unknown> = {
    id,
    menuId: typeof b.menuId === 'string' && b.menuId.trim() ? b.menuId.trim() : 'laporan-harian',
    type,
    date: dateStr,
    year: y,
    month: m,
    referenceNo: String(b.referenceNo || '').trim().slice(0, 60),
    category: String(b.category || 'Lain-lain').trim().slice(0, 80) || 'Lain-lain',
    description: String(b.description || '').trim().slice(0, 240),
    amount,
    branch: String(b.branch || 'Agen Utama Kota Palu').trim().slice(0, 80),
    paymentMethod: String(b.paymentMethod || 'Tunai / Kas').slice(0, 40),
    status,
    notes: String(b.notes || '').trim().slice(0, 400),
    createdBy: user.googleUid || user.id,
    createdByName: user.displayName,
    updatedBy: user.googleUid || user.id,
    updatedByName: user.displayName,
    updatedTz: tzMeta.updatedTz,
    updatedTzId: tzMeta.updatedTzId,
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  };
  for (const key of ['companyId', 'resi', 'refNo', 'puNo', 'recipient', 'destination', 'serviceType'] as const) {
    if (typeof b[key] === 'string') doc[key] = b[key].trim().slice(0, 160);
  }
  for (const key of ['weightKg', 'pcs', 'grossCost', 'surcharge', 'packing', 'insurance', 'disc5', 'disc10'] as const) {
    if (typeof b[key] === 'number' && Number.isFinite(b[key])) doc[key] = Math.max(0, b[key]);
  }
  financeStore.transactions[id] = doc;
  saveFinanceStore();
  broadcastLiveEvent(
    'tx:created',
    {
      transaction: doc,
      actorId: user.id,
      actorName: user.displayName,
      updatedAt: financeStore.updatedAt,
    },
    { requireKhusus: id.startsWith('monthly_dir_') }
  );
  if (isServerCorporateShipmentTx(doc) || isServerCodShipmentTx(doc)) {
    syncCorporateToDailyNote(dateStr, user, tzMeta, true);
  }
  res.status(201).json({ ok: true, id, transaction: doc });
});

app.patch('/api/data/transactions/:id', checkCsrf, (req, res) => {
  const user = requireApprovedSession(req, res);
  if (!user) return;
  const id = req.params.id;
  const existing = financeStore.transactions[id];
  if (!existing) {
    res.status(404).json({ error: 'Transaksi tidak ditemukan.' });
    return;
  }
  if (id.startsWith('monthly_dir_') && !canUserAccessRoute(user, 'khusus')) {
    res.status(403).json({ error: 'Anda tidak memiliki akses ke Keuangan Khusus.' });
    return;
  }
  const isManager = user.role === 'direktur' || user.role === 'admin';
  if (!isManager && existing.status === 'terverifikasi') {
    res.status(403).json({ error: 'Transaksi yang sudah terverifikasi terkunci.' });
    return;
  }
  const b = (req.body || {}) as Record<string, unknown>;
  const dateStr = typeof b.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.date) ? b.date : String(existing.date);
  const [y, m] = dateStr.split('-').map(Number);
  const amount = b.amount !== undefined ? Math.round(Number(b.amount)) : Number(existing.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 999_999_999_999) {
    res.status(400).json({ error: 'Nominal tidak valid.' });
    return;
  }
  const requestedStatus =
    b.status === 'terverifikasi' || b.status === 'pending' || b.status === 'tercatat'
      ? b.status
      : existing.status;
  const status = isManager
    ? requestedStatus
    : requestedStatus === 'terverifikasi'
      ? 'tercatat'
      : requestedStatus;
  const tzMeta = getRequestTzMeta(req);
  const updated: Record<string, unknown> = {
    ...existing,
    type: b.type === 'pemasukan' || b.type === 'pengeluaran' ? b.type : existing.type,
    date: dateStr,
    year: y,
    month: m,
    referenceNo: b.referenceNo !== undefined ? String(b.referenceNo).trim().slice(0, 60) : existing.referenceNo,
    category: b.category !== undefined ? String(b.category).trim().slice(0, 80) : existing.category,
    description: b.description !== undefined ? String(b.description).trim().slice(0, 240) : existing.description,
    amount,
    branch: b.branch !== undefined ? String(b.branch).trim().slice(0, 80) : existing.branch,
    paymentMethod: b.paymentMethod !== undefined ? String(b.paymentMethod).slice(0, 40) : existing.paymentMethod,
    status,
    notes: b.notes !== undefined ? String(b.notes).trim().slice(0, 400) : existing.notes,
    updatedBy: user.googleUid || user.id,
    updatedByName: user.displayName,
    updatedTz: tzMeta.updatedTz,
    updatedTzId: tzMeta.updatedTzId,
    updatedAtMs: Date.now(),
  };
  for (const key of ['companyId', 'resi', 'refNo', 'puNo', 'recipient', 'destination', 'serviceType'] as const) {
    if (typeof b[key] === 'string') updated[key] = b[key].trim().slice(0, 160);
  }
  for (const key of ['weightKg', 'pcs', 'grossCost', 'surcharge', 'packing', 'insurance', 'disc5', 'disc10'] as const) {
    if (typeof b[key] === 'number' && Number.isFinite(b[key])) updated[key] = Math.max(0, b[key]);
  }
  const wasCorporate = isServerCorporateShipmentTx(existing) || isServerCodShipmentTx(existing);
  const oldDate = String(existing.date || '');
  financeStore.transactions[id] = updated;
  saveFinanceStore();
  broadcastLiveEvent(
    'tx:updated',
    {
      transaction: updated,
      actorId: user.id,
      actorName: user.displayName,
      updatedAt: financeStore.updatedAt,
    },
    { requireKhusus: id.startsWith('monthly_dir_') }
  );
  const isNowCorporate = isServerCorporateShipmentTx(updated) || isServerCodShipmentTx(updated);
  if (wasCorporate || isNowCorporate) {
    if (oldDate && oldDate !== dateStr) {
      syncCorporateToDailyNote(oldDate, user, tzMeta, true);
    }
    syncCorporateToDailyNote(dateStr, user, tzMeta, true);
  }
  res.json({ ok: true, transaction: updated });
});

app.post('/api/data/transactions/:id/status', checkCsrf, (req, res) => {
  const user = requireApprovedSession(req, res);
  if (!user) return;
  if (user.role !== 'direktur' && user.role !== 'admin') {
    res.status(403).json({ error: 'Hanya Direktur & Admin yang dapat mengubah status verifikasi.' });
    return;
  }
  const existing = financeStore.transactions[req.params.id];
  if (!existing) {
    res.status(404).json({ error: 'Transaksi tidak ditemukan.' });
    return;
  }
  const body = (req.body || {}) as Record<string, unknown>;
  const status = body.status;
  if (status !== 'tercatat' && status !== 'terverifikasi' && status !== 'pending') {
    res.status(400).json({ error: 'Status tidak valid.' });
    return;
  }
  const tzMeta = getRequestTzMeta(req);
  existing.status = status;
  if (typeof body.paymentMethod === 'string' && body.paymentMethod.trim()) {
    existing.paymentMethod = body.paymentMethod.trim().slice(0, 40);
  }
  existing.updatedBy = user.googleUid || user.id;
  existing.updatedByName = user.displayName;
  existing.updatedTz = tzMeta.updatedTz;
  existing.updatedTzId = tzMeta.updatedTzId;
  existing.updatedAtMs = Date.now();
  saveFinanceStore();
  broadcastLiveEvent(
    'tx:updated',
    {
      transaction: existing,
      actorId: user.id,
      actorName: user.displayName,
      updatedAt: financeStore.updatedAt,
    },
    { requireKhusus: req.params.id.startsWith('monthly_dir_') }
  );
  res.json({ ok: true, transaction: existing });
});

app.delete('/api/data/transactions/:id', checkCsrf, (req, res) => {
  const user = requireApprovedSession(req, res);
  if (!user) return;
  const id = req.params.id;
  const existing = financeStore.transactions[id];
  if (!existing) {
    res.json({ ok: true });
    return;
  }
  if (id.startsWith('monthly_dir_') && !canUserAccessRoute(user, 'khusus')) {
    res.status(403).json({ error: 'Anda tidak memiliki akses ke Keuangan Khusus.' });
    return;
  }
  const isManager = user.role === 'direktur' || user.role === 'admin';
  const isOwner = existing.createdBy === (user.googleUid || user.id);
  if (!isManager && (existing.status === 'terverifikasi' || !isOwner)) {
    res.status(403).json({ error: 'Tidak memiliki izin untuk menghapus transaksi ini.' });
    return;
  }
  const wasCorporate = isServerCorporateShipmentTx(existing);
  const wasCod = isServerCodShipmentTx(existing);
  const oldDate = String(existing.date || '');
  const tzMeta = getRequestTzMeta(req);
  const nowMs = Date.now();
  const sourceMenu = wasCorporate
    ? 'corporate'
    : wasCod
      ? 'cod'
      : id.startsWith('monthly_dir_')
        ? 'khusus'
        : 'daily';
  const sourceLabel = wasCorporate
    ? 'Pengiriman Corporate'
    : wasCod
      ? 'Pengiriman COD'
      : id.startsWith('monthly_dir_')
        ? 'Keuangan Khusus'
        : 'Laporan Harian';
  const trashId = `trash_${nowMs.toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
  financeStore.trashItems[trashId] = {
    id: trashId,
    entityType: 'transaction',
    sourceMenu,
    sourceLabel,
    entityId: id,
    dateISO: oldDate,
    title: String(existing.description || existing.category || 'Transaksi'),
    category: String(existing.category || ''),
    amount: Math.max(0, Math.round(Number(existing.amount || 0))),
    txType: existing.type === 'pemasukan' ? 'pemasukan' : 'pengeluaran',
    paymentMethod: String(existing.paymentMethod || ''),
    notes: String(existing.notes || ''),
    resi: typeof existing.resi === 'string' ? existing.resi : undefined,
    snapshot: { ...existing },
    deletedBy: user.id,
    deletedByName: user.displayName,
    deletedAtMs: nowMs,
    deletedTz: tzMeta.updatedTz,
    deletedTzId: tzMeta.updatedTzId,
  };
  delete financeStore.transactions[id];
  saveFinanceStore();
  broadcastLiveEvent(
    'tx:deleted',
    {
      id,
      year: existing.year,
      actorId: user.id,
      actorName: user.displayName,
      updatedAt: financeStore.updatedAt,
    },
    { requireKhusus: id.startsWith('monthly_dir_') }
  );
  broadcastLiveEvent(
    'trash:updated',
    {
      trashId,
      actorId: user.id,
      actorName: user.displayName,
      updatedAt: financeStore.updatedAt,
    },
    { requireKhusus: id.startsWith('monthly_dir_') }
  );
  if ((wasCorporate || wasCod) && oldDate) {
    syncCorporateToDailyNote(oldDate, user, tzMeta, true);
  }
  res.json({ ok: true, trashId });
});

app.post('/api/data/corporate-companies', checkCsrf, (req, res) => {
  const user = requireApprovedSession(req, res);
  if (!user) return;
  const b = (req.body || {}) as Record<string, unknown>;
  const name = String(b.name || '').trim().slice(0, 160);
  if (name.length < 2) {
    res.status(400).json({ error: 'Nama perusahaan minimal 2 karakter.' });
    return;
  }
  const id = sanitizeSafeId(`corp_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`, 'corp');
  const nowMs = Date.now();
  const doc = {
    id,
    name,
    customerId: String(b.customerId || '').trim().slice(0, 60),
    address: String(b.address || '').trim().slice(0, 240),
    province: String(b.province || '').trim().slice(0, 80),
    phone: String(b.phone || '').trim().slice(0, 40),
    contractNo: String(b.contractNo || '').trim().slice(0, 80),
    defaultDiscRate: b.defaultDiscRate === '5' || b.defaultDiscRate === '10' ? b.defaultDiscRate : 'none',
    createdBy: user.googleUid || user.id,
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  };
  financeStore.corporateCompanies[id] = doc;
  saveFinanceStore();
  broadcastLiveEvent('company:created', {
    company: doc,
    actorId: user.id,
    actorName: user.displayName,
    updatedAt: financeStore.updatedAt,
  });
  res.status(201).json({ ok: true, company: doc });
});

app.patch('/api/data/corporate-companies/:id', checkCsrf, (req, res) => {
  const user = requireApprovedSession(req, res);
  if (!user) return;
  const existing = financeStore.corporateCompanies[req.params.id];
  if (!existing) {
    res.status(404).json({ error: 'Perusahaan tidak ditemukan.' });
    return;
  }
  const b = (req.body || {}) as Record<string, unknown>;
  const updated = {
    ...existing,
    name: b.name !== undefined ? String(b.name).trim().slice(0, 160) : existing.name,
    customerId: b.customerId !== undefined ? String(b.customerId).trim().slice(0, 60) : existing.customerId,
    address: b.address !== undefined ? String(b.address).trim().slice(0, 240) : existing.address,
    province: b.province !== undefined ? String(b.province).trim().slice(0, 80) : existing.province,
    phone: b.phone !== undefined ? String(b.phone).trim().slice(0, 40) : existing.phone,
    contractNo: b.contractNo !== undefined ? String(b.contractNo).trim().slice(0, 80) : existing.contractNo,
    defaultDiscRate:
      b.defaultDiscRate === '5' || b.defaultDiscRate === '10' || b.defaultDiscRate === 'none'
        ? b.defaultDiscRate
        : existing.defaultDiscRate,
    updatedAtMs: Date.now(),
  };
  financeStore.corporateCompanies[req.params.id] = updated;
  saveFinanceStore();
  broadcastLiveEvent('company:updated', {
    company: updated,
    actorId: user.id,
    actorName: user.displayName,
    updatedAt: financeStore.updatedAt,
  });
  res.json({ ok: true, company: updated });
});

app.delete('/api/data/corporate-companies/:id', checkCsrf, (req, res) => {
  const manager = requireDirekturOrAdmin(req, res);
  if (!manager) return;
  delete financeStore.corporateCompanies[req.params.id];
  saveFinanceStore();
  broadcastLiveEvent('company:deleted', {
    id: req.params.id,
    actorId: manager.id,
    actorName: manager.displayName,
    updatedAt: financeStore.updatedAt,
  });
  res.json({ ok: true });
});

app.put('/api/data/daily-notes/:date', checkCsrf, (req, res) => {
  const user = requireApprovedSession(req, res);
  if (!user) return;
  const dateISO = req.params.date;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateISO)) {
    res.status(400).json({ error: 'Tanggal tidak valid.' });
    return;
  }
  const rawContent = String((req.body || {}).content || '').slice(0, 5000);
  const content = mergeManualNoteWithCorporate(rawContent, dateISO);
  const tzMeta = getRequestTzMeta(req);
  const note = {
    date: dateISO,
    content,
    updatedBy: user.googleUid || user.id,
    updatedByName: user.displayName,
    updatedTz: tzMeta.updatedTz,
    updatedTzId: tzMeta.updatedTzId,
    updatedAtMs: Date.now(),
  };
  financeStore.dailyNotes[dateISO] = note;
  saveFinanceStore();
  broadcastLiveEvent('note:updated', {
    note,
    actorId: user.id,
    actorName: user.displayName,
    updatedAt: financeStore.updatedAt,
  });
  res.json({ ok: true, note });
});

// Shared custom categories (synced across all registered accounts)
app.post('/api/data/categories', checkCsrf, (req, res) => {
  const user = requireApprovedSession(req, res);
  if (!user) return;
  const b = (req.body || {}) as { scope?: unknown; name?: unknown };
  const scope = b.scope === 'khusus' ? 'khusus' : b.scope === 'daily' ? 'daily' : null;
  if (!scope) {
    res.status(400).json({ error: 'Scope kategori tidak valid.' });
    return;
  }
  if (scope === 'khusus' && !canUserAccessRoute(user, 'khusus')) {
    res.status(403).json({ error: 'Anda tidak memiliki akses ke Keuangan Khusus.' });
    return;
  }
  const name = typeof b.name === 'string' ? b.name.trim().slice(0, 60) : '';
  if (name.length < 2) {
    res.status(400).json({ error: 'Nama kategori minimal 2 karakter.' });
    return;
  }
  const list =
    scope === 'khusus' ? financeStore.customKhususCategories : financeStore.customDailyCategories;
  const exists = list.some((c) => c.toLowerCase() === name.toLowerCase());
  if (!exists) {
    list.push(name);
    if (scope === 'khusus') {
      financeStore.customKhususCategories = list.slice(0, 120);
    } else {
      financeStore.customDailyCategories = list.slice(0, 120);
    }
    saveFinanceStore();
    broadcastLiveEvent(
      'categories:updated',
      {
        scope,
        categories: scope === 'khusus' ? financeStore.customKhususCategories : financeStore.customDailyCategories,
        actorId: user.id,
        actorName: user.displayName,
        updatedAt: financeStore.updatedAt,
      },
      { requireKhusus: scope === 'khusus' }
    );
  }
  res.json({
    ok: true,
    scope,
    categories: scope === 'khusus' ? financeStore.customKhususCategories : financeStore.customDailyCategories,
  });
});

// Shared custom Sub Agens (synced across all registered accounts)
app.post('/api/data/sub-agens', checkCsrf, (req, res) => {
  const user = requireApprovedSession(req, res);
  if (!user) return;
  const b = (req.body || {}) as { name?: unknown };
  const name = typeof b.name === 'string' ? b.name.trim().slice(0, 60) : '';
  if (name.length < 2) {
    res.status(400).json({ error: 'Nama Sub Agen minimal 2 karakter.' });
    return;
  }
  const exists = financeStore.customSubAgens.some((s) => s.toLowerCase() === name.toLowerCase());
  if (!exists) {
    financeStore.customSubAgens = [...financeStore.customSubAgens, name].slice(0, 120);
    saveFinanceStore();
    broadcastLiveEvent('sub_agens:updated', {
      subAgens: financeStore.customSubAgens,
      actorId: user.id,
      actorName: user.displayName,
      updatedAt: financeStore.updatedAt,
    });
  }
  res.json({ ok: true, subAgens: financeStore.customSubAgens });
});

app.delete('/api/data/sub-agens/:name', checkCsrf, (req, res) => {
  const manager = requireDirekturOrAdmin(req, res);
  if (!manager) return;
  const target = decodeURIComponent(req.params.name || '').trim().toLowerCase();
  const next = financeStore.customSubAgens.filter((s) => s.toLowerCase() !== target);
  if (next.length !== financeStore.customSubAgens.length) {
    financeStore.customSubAgens = next;
    saveFinanceStore();
    broadcastLiveEvent('sub_agens:updated', {
      subAgens: financeStore.customSubAgens,
      actorId: manager.id,
      actorName: manager.displayName,
      updatedAt: financeStore.updatedAt,
    });
  }
  res.json({ ok: true, subAgens: financeStore.customSubAgens });
});

// Unified Debt / Pinjam Uang tracking (daily + khusus)
app.post('/api/data/debts', checkCsrf, (req, res) => {
  const user = requireApprovedSession(req, res);
  if (!user) return;
  const b = (req.body || {}) as Record<string, unknown>;
  const scope = b.scope === 'khusus' ? 'khusus' : b.scope === 'daily' ? 'daily' : null;
  if (!scope) {
    res.status(400).json({ error: 'Scope utang tidak valid.' });
    return;
  }
  if (scope === 'khusus' && !canUserAccessRoute(user, 'khusus')) {
    res.status(403).json({ error: 'Anda tidak memiliki akses ke Utang Keuangan Khusus.' });
    return;
  }
  const lenderName = String(b.lenderName || '').trim().slice(0, 120);
  if (lenderName.length < 2) {
    res.status(400).json({ error: 'Nama pemberi pinjaman wajib diisi.' });
    return;
  }
  const amount = Math.round(Number(b.amount));
  if (!Number.isFinite(amount) || amount <= 0 || amount > 999_999_999_999) {
    res.status(400).json({ error: 'Nominal pinjaman harus lebih dari 0.' });
    return;
  }
  const borrowDate = typeof b.borrowDate === 'string' ? b.borrowDate.trim() : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(borrowDate)) {
    res.status(400).json({ error: 'Format tanggal pinjam tidak valid.' });
    return;
  }
  if (isFutureDateBeyondTolerance(borrowDate)) {
    res.status(400).json({ error: 'Tanggal pinjam tidak boleh melebihi hari ini.' });
    return;
  }
  const paymentMethod = String(b.paymentMethod || 'Tunai / Kas').trim().slice(0, 40) || 'Tunai / Kas';
  const notes = String(b.notes || '').trim().slice(0, 300);
  const nowMs = Date.now();
  const tzMeta = getRequestTzMeta(req);
  const suffix = `${nowMs.toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
  const debtId = sanitizeSafeId(`debt_${scope}_${suffix}`, 'debt');
  const borrowTxId =
    scope === 'khusus' ? `monthly_dir_debt_${suffix}` : `daily_debt_${suffix}`;
  const [y, m] = borrowDate.split('-').map(Number);

  const borrowTx: Record<string, unknown> = {
    id: borrowTxId,
    menuId: scope === 'khusus' ? 'keuangan-khusus' : 'laporan-harian',
    type: 'pemasukan',
    date: borrowDate,
    year: y,
    month: m,
    referenceNo: debtId,
    category: 'Pinjaman / Utang',
    description: `Pinjaman dari ${lenderName}`,
    amount,
    branch: 'Agen Utama Kota Palu',
    paymentMethod,
    status: user.role === 'direktur' || user.role === 'admin' ? 'terverifikasi' : 'tercatat',
    notes,
    createdBy: user.googleUid || user.id,
    createdByName: user.displayName,
    updatedBy: user.googleUid || user.id,
    updatedByName: user.displayName,
    updatedTz: tzMeta.updatedTz,
    updatedTzId: tzMeta.updatedTzId,
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  };

  const debt: Record<string, unknown> = {
    id: debtId,
    scope,
    lenderName,
    amount,
    borrowDate,
    paymentMethod,
    notes,
    status: 'belum_terbayar',
    borrowTxId,
    payments: [],
    createdBy: user.googleUid || user.id,
    createdByName: user.displayName,
    updatedBy: user.googleUid || user.id,
    updatedByName: user.displayName,
    updatedTz: tzMeta.updatedTz,
    updatedTzId: tzMeta.updatedTzId,
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  };

  financeStore.transactions[borrowTxId] = borrowTx;
  financeStore.debts[debtId] = debt;
  saveFinanceStore();

  const requireKhusus = scope === 'khusus';
  broadcastLiveEvent(
    'tx:created',
    {
      transaction: borrowTx,
      actorId: user.id,
      actorName: user.displayName,
      updatedAt: financeStore.updatedAt,
    },
    { requireKhusus }
  );
  broadcastLiveEvent(
    'debt:created',
    {
      debt,
      actorId: user.id,
      actorName: user.displayName,
      updatedAt: financeStore.updatedAt,
    },
    { requireKhusus }
  );
  res.status(201).json({ ok: true, debt, transaction: borrowTx });
});

function getServerDebtPayments(debt: Record<string, unknown>): Array<Record<string, unknown>> {
  if (Array.isArray(debt.payments) && debt.payments.length > 0) {
    return debt.payments.filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'));
  }
  if (debt.status === 'sudah_terbayar' && typeof debt.repayTxId === 'string' && debt.repayTxId) {
    return [
      {
        id: 'legacy_full',
        amount: Math.max(0, Math.round(Number(debt.amount || 0))),
        paidDate: typeof debt.paidDate === 'string' && debt.paidDate ? debt.paidDate : String(debt.borrowDate || ''),
        paymentMethod: String(debt.paymentMethod || 'Tunai / Kas'),
        txId: debt.repayTxId,
        notes: String(debt.notes || ''),
        createdBy: String(debt.updatedBy || debt.createdBy || ''),
        createdByName: String(debt.updatedByName || debt.createdByName || ''),
        createdAtMs: Number(debt.updatedAtMs || debt.createdAtMs || Date.now()),
        updatedTz: typeof debt.updatedTz === 'string' ? debt.updatedTz : undefined,
        updatedTzId: typeof debt.updatedTzId === 'string' ? debt.updatedTzId : undefined,
      },
    ];
  }
  return [];
}

function getServerDebtPaidAmount(debt: Record<string, unknown>): number {
  const total = Math.max(0, Math.round(Number(debt.amount || 0)));
  const payments = getServerDebtPayments(debt);
  if (payments.length > 0) {
    const sum = payments.reduce((s, p) => s + Math.max(0, Math.round(Number(p.amount || 0))), 0);
    return Math.min(total, sum);
  }
  return debt.status === 'sudah_terbayar' ? total : 0;
}

function computeServerDebtStatus(amount: number, paidAmount: number): 'belum_terbayar' | 'sebagian' | 'sudah_terbayar' {
  const total = Math.max(0, Math.round(Number(amount || 0)));
  const paid = Math.max(0, Math.round(Number(paidAmount || 0)));
  if (paid <= 0) return 'belum_terbayar';
  if (paid >= total) return 'sudah_terbayar';
  return 'sebagian';
}

const VALID_DEBT_METHODS = new Set([
  'Tunai / Kas',
  'Transfer Bank',
  'QRIS',
  'Giro / Cek',
  'Tempo Korporat',
]);

function formatRpPlain(val: number): string {
  return `Rp ${Math.max(0, Math.round(val)).toLocaleString('id-ID')}`;
}

app.post('/api/data/debts/:id/payments', checkCsrf, (req, res) => {
  const user = requireApprovedSession(req, res);
  if (!user) return;
  const debtId = req.params.id;
  const existing = financeStore.debts[debtId];
  if (!existing) {
    res.status(404).json({ error: 'Data utang tidak ditemukan.' });
    return;
  }
  const scope = existing.scope === 'khusus' ? 'khusus' : 'daily';
  if (scope === 'khusus' && !canUserAccessRoute(user, 'khusus')) {
    res.status(403).json({ error: 'Anda tidak memiliki akses ke Utang Keuangan Khusus.' });
    return;
  }

  const totalAmount = Math.max(0, Math.round(Number(existing.amount || 0)));
  const currentPayments = getServerDebtPayments(existing);
  const alreadyPaid = getServerDebtPaidAmount(existing);
  const remaining = Math.max(0, totalAmount - alreadyPaid);
  if (remaining <= 0) {
    res.status(400).json({ error: 'Utang ini sudah lunas.' });
    return;
  }

  const b = (req.body || {}) as {
    amount?: unknown;
    paidDate?: unknown;
    paymentMethod?: unknown;
    notes?: unknown;
  };
  const payAmount = Math.round(Number(b.amount || 0));
  if (!Number.isFinite(payAmount) || payAmount <= 0) {
    res.status(400).json({ error: 'Nominal pembayaran harus lebih dari Rp 0.' });
    return;
  }
  if (payAmount > remaining) {
    res.status(400).json({
      error: `Nominal cicilan melebihi sisa utang (${formatRpPlain(remaining)}).`,
    });
    return;
  }

  const nowMs = Date.now();
  const tzMeta = getRequestTzMeta(req);
  const rawPaid = typeof b.paidDate === 'string' ? b.paidDate.trim() : '';
  const todayFallback = new Date(nowMs).toISOString().slice(0, 10);
  const paidDate =
    /^\d{4}-\d{2}-\d{2}$/.test(rawPaid) && !isFutureDateBeyondTolerance(rawPaid)
      ? rawPaid
      : todayFallback;

  const rawMethod = typeof b.paymentMethod === 'string' ? b.paymentMethod.trim() : '';
  const paymentMethod = VALID_DEBT_METHODS.has(rawMethod)
    ? rawMethod
    : String(existing.paymentMethod || 'Tunai / Kas');
  const payNotes = typeof b.notes === 'string' ? b.notes.trim().slice(0, 300) : '';

  const [y, m] = paidDate.split('-').map(Number);
  const suffix = `${nowMs.toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
  const paymentId = `pay_${suffix}`;
  const repayTxId =
    scope === 'khusus' ? `monthly_dir_debt_pay_${suffix}` : `daily_debt_pay_${suffix}`;

  const newPaidTotal = alreadyPaid + payAmount;
  const newRemaining = Math.max(0, totalAmount - newPaidTotal);
  const lender = String(existing.lenderName || '');
  const description =
    newRemaining <= 0
      ? `Pelunasan utang ke ${lender}`
      : `Cicilan utang ke ${lender} (sisa ${formatRpPlain(newRemaining)})`;

  const repayTx: Record<string, unknown> = {
    id: repayTxId,
    menuId: scope === 'khusus' ? 'keuangan-khusus' : 'laporan-harian',
    type: 'pengeluaran',
    date: paidDate,
    year: y,
    month: m,
    referenceNo: debtId,
    category: 'Pembayaran Utang',
    description,
    amount: payAmount,
    branch: 'Agen Utama Kota Palu',
    paymentMethod,
    status: user.role === 'direktur' || user.role === 'admin' ? 'terverifikasi' : 'tercatat',
    notes: payNotes || String(existing.notes || ''),
    createdBy: user.googleUid || user.id,
    createdByName: user.displayName,
    updatedBy: user.googleUid || user.id,
    updatedByName: user.displayName,
    updatedTz: tzMeta.updatedTz,
    updatedTzId: tzMeta.updatedTzId,
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  };

  const paymentRecord: Record<string, unknown> = {
    id: paymentId,
    amount: payAmount,
    paidDate,
    paymentMethod,
    txId: repayTxId,
    notes: payNotes,
    createdBy: user.googleUid || user.id,
    createdByName: user.displayName,
    createdAtMs: nowMs,
    updatedTz: tzMeta.updatedTz,
    updatedTzId: tzMeta.updatedTzId,
  };

  const nextPayments = [...currentPayments, paymentRecord];
  const nextStatus = computeServerDebtStatus(totalAmount, newPaidTotal);

  financeStore.transactions[repayTxId] = repayTx;
  existing.payments = nextPayments;
  existing.status = nextStatus;
  if (nextStatus === 'sudah_terbayar') {
    existing.paidDate = paidDate;
    existing.repayTxId = repayTxId;
  } else {
    delete existing.paidDate;
  }
  existing.updatedBy = user.googleUid || user.id;
  existing.updatedByName = user.displayName;
  existing.updatedTz = tzMeta.updatedTz;
  existing.updatedTzId = tzMeta.updatedTzId;
  existing.updatedAtMs = nowMs;
  financeStore.debts[debtId] = existing;
  saveFinanceStore();

  const requireKhusus = scope === 'khusus';
  broadcastLiveEvent(
    'tx:created',
    {
      transaction: repayTx,
      actorId: user.id,
      actorName: user.displayName,
      updatedAt: financeStore.updatedAt,
    },
    { requireKhusus }
  );
  broadcastLiveEvent(
    'debt:updated',
    {
      debt: existing,
      actorId: user.id,
      actorName: user.displayName,
      updatedAt: financeStore.updatedAt,
    },
    { requireKhusus }
  );
  res.status(201).json({ ok: true, debt: existing, payment: paymentRecord, createdTx: repayTx });
});

app.delete('/api/data/debts/:id/payments/:paymentId', checkCsrf, (req, res) => {
  const user = requireApprovedSession(req, res);
  if (!user) return;
  const debtId = req.params.id;
  const paymentId = req.params.paymentId;
  const existing = financeStore.debts[debtId];
  if (!existing) {
    res.status(404).json({ error: 'Data utang tidak ditemukan.' });
    return;
  }
  const scope = existing.scope === 'khusus' ? 'khusus' : 'daily';
  if (scope === 'khusus' && !canUserAccessRoute(user, 'khusus')) {
    res.status(403).json({ error: 'Anda tidak memiliki akses ke Utang Keuangan Khusus.' });
    return;
  }

  const currentPayments = getServerDebtPayments(existing);
  const target = currentPayments.find((p) => String(p.id || '') === paymentId);
  if (!target) {
    res.status(404).json({ error: 'Riwayat pembayaran tidak ditemukan.' });
    return;
  }
  const isManager = user.role === 'direktur' || user.role === 'admin';
  const uid = user.googleUid || user.id;
  const isOwner = target.createdBy === uid || existing.createdBy === uid;
  if (!isManager && !isOwner) {
    res.status(403).json({ error: 'Hanya penginput atau Direktur/Admin yang dapat membatalkan cicilan ini.' });
    return;
  }

  const nextPayments = currentPayments.filter((p) => String(p.id || '') !== paymentId);
  const txId = typeof target.txId === 'string' ? target.txId : '';
  let deletedTxId: string | undefined;
  if (txId && financeStore.transactions[txId]) {
    deletedTxId = txId;
    delete financeStore.transactions[txId];
  }
  if (existing.repayTxId === txId) {
    delete existing.repayTxId;
  }

  const totalAmount = Math.max(0, Math.round(Number(existing.amount || 0)));
  const newPaid = nextPayments.reduce((s, p) => s + Math.max(0, Math.round(Number(p.amount || 0))), 0);
  const nextStatus = computeServerDebtStatus(totalAmount, newPaid);
  const nowMs = Date.now();
  const tzMeta = getRequestTzMeta(req);

  existing.payments = nextPayments;
  existing.status = nextStatus;
  if (nextStatus === 'sudah_terbayar' && nextPayments.length > 0) {
    existing.paidDate = String(nextPayments[nextPayments.length - 1].paidDate || '');
  } else {
    delete existing.paidDate;
  }
  existing.updatedBy = uid;
  existing.updatedByName = user.displayName;
  existing.updatedTz = tzMeta.updatedTz;
  existing.updatedTzId = tzMeta.updatedTzId;
  existing.updatedAtMs = nowMs;
  financeStore.debts[debtId] = existing;
  saveFinanceStore();

  const requireKhusus = scope === 'khusus';
  if (deletedTxId) {
    broadcastLiveEvent(
      'tx:deleted',
      {
        id: deletedTxId,
        actorId: user.id,
        actorName: user.displayName,
        updatedAt: financeStore.updatedAt,
      },
      { requireKhusus }
    );
  }
  broadcastLiveEvent(
    'debt:updated',
    {
      debt: existing,
      actorId: user.id,
      actorName: user.displayName,
      updatedAt: financeStore.updatedAt,
    },
    { requireKhusus }
  );
  res.json({ ok: true, debt: existing, deletedTxId });
});

app.post('/api/data/debts/:id/status', checkCsrf, (req, res) => {
  const user = requireApprovedSession(req, res);
  if (!user) return;
  const debtId = req.params.id;
  const existing = financeStore.debts[debtId];
  if (!existing) {
    res.status(404).json({ error: 'Data utang tidak ditemukan.' });
    return;
  }
  const scope = existing.scope === 'khusus' ? 'khusus' : 'daily';
  if (scope === 'khusus' && !canUserAccessRoute(user, 'khusus')) {
    res.status(403).json({ error: 'Anda tidak memiliki akses ke Utang Keuangan Khusus.' });
    return;
  }
  const b = (req.body || {}) as { status?: unknown; paidDate?: unknown };
  const nextStatus =
    b.status === 'sudah_terbayar' || b.status === 'belum_terbayar' ? b.status : null;
  if (!nextStatus) {
    res.status(400).json({ error: 'Status utang tidak valid.' });
    return;
  }
  const nowMs = Date.now();
  const tzMeta = getRequestTzMeta(req);
  const requireKhusus = scope === 'khusus';
  let createdTx: Record<string, unknown> | undefined;
  const deletedTxIds: string[] = [];
  const totalAmount = Math.max(0, Math.round(Number(existing.amount || 0)));
  const currentPayments = getServerDebtPayments(existing);
  const alreadyPaid = getServerDebtPaidAmount(existing);
  const remaining = Math.max(0, totalAmount - alreadyPaid);

  if (nextStatus === 'sudah_terbayar' && remaining > 0) {
    const rawPaid = typeof b.paidDate === 'string' ? b.paidDate.trim() : '';
    const todayFallback = new Date(nowMs).toISOString().slice(0, 10);
    const paidDate =
      /^\d{4}-\d{2}-\d{2}$/.test(rawPaid) && !isFutureDateBeyondTolerance(rawPaid)
        ? rawPaid
        : todayFallback;
    const [y, m] = paidDate.split('-').map(Number);
    const suffix = `${nowMs.toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
    const repayTxId =
      scope === 'khusus' ? `monthly_dir_debt_pay_${suffix}` : `daily_debt_pay_${suffix}`;
    const paymentMethod = String(existing.paymentMethod || 'Tunai / Kas');
    const repayTx: Record<string, unknown> = {
      id: repayTxId,
      menuId: scope === 'khusus' ? 'keuangan-khusus' : 'laporan-harian',
      type: 'pengeluaran',
      date: paidDate,
      year: y,
      month: m,
      referenceNo: debtId,
      category: 'Pembayaran Utang',
      description: `Pelunasan utang ke ${String(existing.lenderName || '')}`,
      amount: remaining,
      branch: 'Agen Utama Kota Palu',
      paymentMethod,
      status: user.role === 'direktur' || user.role === 'admin' ? 'terverifikasi' : 'tercatat',
      notes: String(existing.notes || ''),
      createdBy: user.googleUid || user.id,
      createdByName: user.displayName,
      updatedBy: user.googleUid || user.id,
      updatedByName: user.displayName,
      updatedTz: tzMeta.updatedTz,
      updatedTzId: tzMeta.updatedTzId,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    };
    const paymentRecord: Record<string, unknown> = {
      id: `pay_${suffix}`,
      amount: remaining,
      paidDate,
      paymentMethod,
      txId: repayTxId,
      notes: alreadyPaid > 0 ? 'Pelunasan sisa cicilan' : String(existing.notes || ''),
      createdBy: user.googleUid || user.id,
      createdByName: user.displayName,
      createdAtMs: nowMs,
      updatedTz: tzMeta.updatedTz,
      updatedTzId: tzMeta.updatedTzId,
    };
    financeStore.transactions[repayTxId] = repayTx;
    existing.payments = [...currentPayments, paymentRecord];
    existing.repayTxId = repayTxId;
    existing.paidDate = paidDate;
    createdTx = repayTx;
  } else if (nextStatus === 'belum_terbayar') {
    const toRemove = new Set<string>();
    if (typeof existing.repayTxId === 'string' && existing.repayTxId) {
      toRemove.add(existing.repayTxId);
    }
    for (const p of currentPayments) {
      if (typeof p.txId === 'string' && p.txId) toRemove.add(p.txId);
    }
    for (const oldId of toRemove) {
      if (financeStore.transactions[oldId]) {
        delete financeStore.transactions[oldId];
        deletedTxIds.push(oldId);
      }
    }
    existing.payments = [];
    delete existing.repayTxId;
    delete existing.paidDate;
  }

  existing.status = nextStatus;
  existing.updatedBy = user.googleUid || user.id;
  existing.updatedByName = user.displayName;
  existing.updatedTz = tzMeta.updatedTz;
  existing.updatedTzId = tzMeta.updatedTzId;
  existing.updatedAtMs = nowMs;
  financeStore.debts[debtId] = existing;
  saveFinanceStore();

  if (createdTx) {
    broadcastLiveEvent(
      'tx:created',
      {
        transaction: createdTx,
        actorId: user.id,
        actorName: user.displayName,
        updatedAt: financeStore.updatedAt,
      },
      { requireKhusus }
    );
  }
  for (const oldId of deletedTxIds) {
    broadcastLiveEvent(
      'tx:deleted',
      {
        id: oldId,
        actorId: user.id,
        actorName: user.displayName,
        updatedAt: financeStore.updatedAt,
      },
      { requireKhusus }
    );
  }
  broadcastLiveEvent(
    'debt:updated',
    {
      debt: existing,
      actorId: user.id,
      actorName: user.displayName,
      updatedAt: financeStore.updatedAt,
    },
    { requireKhusus }
  );
  res.json({
    ok: true,
    debt: existing,
    createdTx,
    deletedTxId: deletedTxIds[0],
    deletedTxIds,
  });
});

app.delete('/api/data/debts/:id', checkCsrf, (req, res) => {
  const user = requireApprovedSession(req, res);
  if (!user) return;
  const debtId = req.params.id;
  const existing = financeStore.debts[debtId];
  if (!existing) {
    res.json({ ok: true });
    return;
  }
  const scope = existing.scope === 'khusus' ? 'khusus' : 'daily';
  if (scope === 'khusus' && !canUserAccessRoute(user, 'khusus')) {
    res.status(403).json({ error: 'Anda tidak memiliki akses ke Utang Keuangan Khusus.' });
    return;
  }
  const isManager = user.role === 'direktur' || user.role === 'admin';
  const isOwner = existing.createdBy === (user.googleUid || user.id);
  if (!isManager && !isOwner) {
    res.status(403).json({ error: 'Hanya pembuat atau Direktur/Admin yang dapat menghapus utang ini.' });
    return;
  }
  const requireKhusus = scope === 'khusus';
  const txIdsToDelete = new Set<string>();
  for (const key of ['borrowTxId', 'repayTxId'] as const) {
    const txId = typeof existing[key] === 'string' ? existing[key] : '';
    if (txId) txIdsToDelete.add(txId);
  }
  for (const p of getServerDebtPayments(existing)) {
    const txId = typeof p.txId === 'string' ? p.txId : '';
    if (txId) txIdsToDelete.add(txId);
  }
  const deletedTxIds: string[] = [];
  const relatedSnapshots: Record<string, unknown>[] = [];
  for (const txId of txIdsToDelete) {
    if (financeStore.transactions[txId]) {
      relatedSnapshots.push({ ...financeStore.transactions[txId] });
      delete financeStore.transactions[txId];
      deletedTxIds.push(txId);
    }
  }
  const tzMeta = getRequestTzMeta(req);
  const nowMs = Date.now();
  const trashId = `trash_${nowMs.toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
  financeStore.trashItems[trashId] = {
    id: trashId,
    entityType: 'debt',
    sourceMenu: 'utang',
    sourceLabel: scope === 'khusus' ? 'Utang Keuangan Khusus' : 'Utang Harian',
    entityId: debtId,
    dateISO: String(existing.borrowDate || ''),
    title: String(existing.lenderName || 'Pinjaman / Utang'),
    category: scope === 'khusus' ? 'Utang Khusus' : 'Utang Harian',
    amount: Math.max(0, Math.round(Number(existing.amount || 0))),
    txType: 'pemasukan',
    paymentMethod: String(existing.paymentMethod || ''),
    notes: String(existing.notes || ''),
    snapshot: { ...existing },
    relatedSnapshots,
    deletedBy: user.id,
    deletedByName: user.displayName,
    deletedAtMs: nowMs,
    deletedTz: tzMeta.updatedTz,
    deletedTzId: tzMeta.updatedTzId,
  };
  delete financeStore.debts[debtId];
  saveFinanceStore();

  for (const txId of deletedTxIds) {
    broadcastLiveEvent(
      'tx:deleted',
      {
        id: txId,
        actorId: user.id,
        actorName: user.displayName,
        updatedAt: financeStore.updatedAt,
      },
      { requireKhusus }
    );
  }
  broadcastLiveEvent(
    'debt:deleted',
    {
      id: debtId,
      scope,
      actorId: user.id,
      actorName: user.displayName,
      updatedAt: financeStore.updatedAt,
    },
    { requireKhusus }
  );
  broadcastLiveEvent(
    'trash:updated',
    {
      trashId,
      actorId: user.id,
      actorName: user.displayName,
      updatedAt: financeStore.updatedAt,
    },
    { requireKhusus }
  );
  res.json({ ok: true, deletedTxIds, trashId });
});

app.get('/api/data/trash', (req, res) => {
  const user = requireApprovedSession(req, res);
  if (!user) return;
  purgeExpiredTrashItems(false);
  const canSeeKhusus = canUserAccessRoute(user, 'khusus');
  const items = Object.values(financeStore.trashItems)
    .filter((item) => {
      if (!canSeeKhusus) {
        if (item.sourceMenu === 'khusus') return false;
        const snap = item.snapshot as Record<string, unknown> | undefined;
        if (item.entityType === 'debt' && snap?.scope === 'khusus') return false;
        if (String(item.entityId || '').startsWith('monthly_dir_')) return false;
      }
      return true;
    })
    .sort((a, b) => Number(b.deletedAtMs || 0) - Number(a.deletedAtMs || 0));
  res.json({ items, updatedAt: financeStore.updatedAt });
});

app.post('/api/data/trash/:id/restore', checkCsrf, (req, res) => {
  const user = requireApprovedSession(req, res);
  if (!user) return;
  const trashId = req.params.id;
  const item = financeStore.trashItems[trashId];
  if (!item) {
    res.status(404).json({ error: 'Data riwayat hapus tidak ditemukan.' });
    return;
  }
  if (item.restoredAtMs) {
    res.status(409).json({ error: 'Data ini sudah pernah dipulihkan sebelumnya.' });
    return;
  }
  const snap = (item.snapshot || {}) as Record<string, unknown>;
  const isKhusus =
    item.sourceMenu === 'khusus' ||
    (item.entityType === 'debt' && snap.scope === 'khusus') ||
    String(item.entityId || '').startsWith('monthly_dir_');
  if (isKhusus && !canUserAccessRoute(user, 'khusus')) {
    res.status(403).json({ error: 'Anda tidak memiliki akses untuk memulihkan data Keuangan Khusus.' });
    return;
  }

  const tzMeta = getRequestTzMeta(req);
  const nowMs = Date.now();
  const restoreAudit = {
    restoredBy: user.id,
    restoredByName: user.displayName,
    restoredAtMs: nowMs,
    restoredTz: tzMeta.updatedTz,
    restoredTzId: tzMeta.updatedTzId,
  };

  if (item.entityType === 'debt') {
    const debtId = String(item.entityId || snap.id || '');
    if (!debtId) {
      res.status(400).json({ error: 'ID data utang tidak valid.' });
      return;
    }
    const restoredDebt: Record<string, unknown> = {
      ...snap,
      ...restoreAudit,
    };
    financeStore.debts[debtId] = restoredDebt;
    const related = Array.isArray(item.relatedSnapshots)
      ? (item.relatedSnapshots as Record<string, unknown>[])
      : [];
    const restoredTxs: Record<string, unknown>[] = [];
    for (const rSnap of related) {
      const rId = String(rSnap.id || '');
      if (!rId) continue;
      const restoredTx: Record<string, unknown> = {
        ...rSnap,
        ...restoreAudit,
      };
      financeStore.transactions[rId] = restoredTx;
      restoredTxs.push(restoredTx);
    }
    Object.assign(item, restoreAudit);
    saveFinanceStore();

    for (const rTx of restoredTxs) {
      broadcastLiveEvent(
        'tx:created',
        {
          transaction: rTx,
          actorId: user.id,
          actorName: user.displayName,
          updatedAt: financeStore.updatedAt,
        },
        { requireKhusus: isKhusus }
      );
    }
    broadcastLiveEvent(
      'debt:created',
      {
        debt: restoredDebt,
        actorId: user.id,
        actorName: user.displayName,
        updatedAt: financeStore.updatedAt,
      },
      { requireKhusus: isKhusus }
    );
    broadcastLiveEvent(
      'trash:updated',
      {
        trashId,
        actorId: user.id,
        actorName: user.displayName,
        updatedAt: financeStore.updatedAt,
      },
      { requireKhusus: isKhusus }
    );
    res.json({ ok: true, item, restoredDebt, restoredTxs });
    return;
  }

  const txId = String(item.entityId || snap.id || '');
  if (!txId) {
    res.status(400).json({ error: 'ID transaksi tidak valid.' });
    return;
  }
  const restoredTx: Record<string, unknown> = {
    ...snap,
    ...restoreAudit,
  };
  financeStore.transactions[txId] = restoredTx;
  Object.assign(item, restoreAudit);
  saveFinanceStore();

  broadcastLiveEvent(
    'tx:created',
    {
      transaction: restoredTx,
      actorId: user.id,
      actorName: user.displayName,
      updatedAt: financeStore.updatedAt,
    },
    { requireKhusus: isKhusus }
  );
  broadcastLiveEvent(
    'trash:updated',
    {
      trashId,
      actorId: user.id,
      actorName: user.displayName,
      updatedAt: financeStore.updatedAt,
    },
    { requireKhusus: isKhusus }
  );
  if (
    (isServerCorporateShipmentTx(restoredTx) || isServerCodShipmentTx(restoredTx)) &&
    typeof restoredTx.date === 'string'
  ) {
    syncCorporateToDailyNote(restoredTx.date, user, tzMeta, true);
  }
  res.json({ ok: true, item, restoredTx });
});

app.delete('/api/data/trash/:id', checkCsrf, (req, res) => {
  const user = requireApprovedSession(req, res);
  if (!user) return;
  if (user.role !== 'direktur' && user.role !== 'admin') {
    res.status(403).json({ error: 'Hanya Direktur atau Admin yang dapat menghapus permanen riwayat hapus.' });
    return;
  }
  const trashId = req.params.id;
  if (financeStore.trashItems[trashId]) {
    delete financeStore.trashItems[trashId];
    saveFinanceStore();
    broadcastLiveEvent('trash:updated', {
      trashId,
      actorId: user.id,
      actorName: user.displayName,
      updatedAt: financeStore.updatedAt,
    });
  }
  res.json({ ok: true });
});

app.post('/api/data/trash/empty', checkCsrf, (req, res) => {
  const user = requireApprovedSession(req, res);
  if (!user) return;
  if (user.role !== 'direktur' && user.role !== 'admin') {
    res.status(403).json({ error: 'Hanya Direktur atau Admin yang dapat mengosongkan tempat sampah.' });
    return;
  }
  let removed = 0;
  for (const [id, item] of Object.entries(financeStore.trashItems)) {
    if (!item.restoredAtMs) {
      delete financeStore.trashItems[id];
      removed += 1;
    }
  }
  if (removed > 0) {
    saveFinanceStore();
    broadcastLiveEvent('trash:updated', {
      actorId: user.id,
      actorName: user.displayName,
      updatedAt: financeStore.updatedAt,
    });
  }
  res.json({ ok: true, removed });
});

// Export full backup (Direktur / Admin only)
app.get('/api/data/backup/export', (req, res) => {
  const user = requireApprovedSession(req, res);
  if (!user) return;
  if (user.role !== 'direktur' && user.role !== 'admin') {
    res.status(403).json({ error: 'Hanya Direktur atau Admin yang dapat mengunduh cadangan data.' });
    return;
  }
  purgeExpiredTrashItems(false);
  res.json({
    version: 1,
    exportedAt: new Date().toISOString(),
    exportedBy: user.displayName,
    accounts,
    financeStore,
  });
});

// Periodically auto-purge expired trash entries (> 5 days)
setInterval(() => {
  purgeExpiredTrashItems(true);
}, 30 * 60 * 1000).unref();

// Mount Vite in dev, serve dist in prod
async function start() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`TIKI FinanceHub server running at http://${HOST}:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
