import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';
const IS_PROD = process.env.NODE_ENV === 'production';

const COOKIE_NAME = 'tiki_plw_session';
const SESSION_IDLE_MS = 3 * 60 * 60 * 1000; // 3 hours

const DATA_DIR = path.join(__dirname, '.data');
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
  updatedAt: number;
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
      branch: 'Cabang Utama Kota Palu',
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
      branch: 'Cabang Utama Kota Palu',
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
  const builtIns = getBuiltInAccounts().map((bi) => {
    const saved = loadedAccounts.find((a) => a.id === bi.id || a.username === bi.username);
    if (!saved) return bi;
    return {
      ...bi,
      avatarUrl: typeof saved.avatarUrl === 'string' ? saved.avatarUrl : bi.avatarUrl,
      googleUid: saved.googleUid || bi.googleUid,
      googleEmail: saved.googleEmail || bi.googleEmail,
      googleAvatarUrl:
        typeof saved.googleAvatarUrl === 'string' ? saved.googleAvatarUrl : bi.googleAvatarUrl,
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
    branch: acc.branch,
    department: acc.department,
    createdAt: acc.createdAt,
    updatedAt: acc.updatedAt,
    approvedAt: acc.approvedAt,
    approvedBy: acc.approvedBy,
    rejectedReason: acc.rejectedReason,
    isBuiltIn: acc.isBuiltIn,
    allowedMenus: Array.isArray(acc.allowedMenus) ? acc.allowedMenus : [],
    menuRequests: Array.isArray(acc.menuRequests) ? acc.menuRequests : [],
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
  if (route === 'daily' || route === 'corporate') return true;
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
    updatedAt: typeof loaded.updatedAt === 'number' ? loaded.updatedAt : Date.now(),
  };
  writeJsonAtomic(FINANCE_FILE, financeStore);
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

app.use(express.json({ limit: '64kb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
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
      error: 'Sesi Anda telah berakhir karena lebih dari 3 jam tidak aktif. Silakan login kembali.',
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
    branch: 'Cabang Utama Kota Palu',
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
    branch: String(b.branch || 'Cabang Utama Kota Palu').trim().slice(0, 80),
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
  const status = (req.body || {}).status;
  if (status !== 'tercatat' && status !== 'terverifikasi' && status !== 'pending') {
    res.status(400).json({ error: 'Status tidak valid.' });
    return;
  }
  const tzMeta = getRequestTzMeta(req);
  existing.status = status;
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
  res.json({ ok: true });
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
  const content = String((req.body || {}).content || '').slice(0, 5000);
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
    branch: 'Cabang Utama Kota Palu',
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
    branch: 'Cabang Utama Kota Palu',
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
      branch: 'Cabang Utama Kota Palu',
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
  for (const txId of txIdsToDelete) {
    if (financeStore.transactions[txId]) {
      delete financeStore.transactions[txId];
      deletedTxIds.push(txId);
    }
  }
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
  res.json({ ok: true, deletedTxIds });
});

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
