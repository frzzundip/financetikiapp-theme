import type { Timestamp } from 'firebase/firestore';
import type {
  CorporateCompany,
  DailyNote,
  DebtPaymentRecord,
  DebtRecord,
  DebtScope,
  DebtStatus,
  FinancialTransaction,
  TransactionStatus,
  TrashItem,
} from '../types/finance';
import type {
  CorporateCompanyPayload,
  TransactionInputPayload,
} from './firestoreService';
import { getLocalTimeZoneId, getLocalTimezoneLabel } from './formatters';

function buildJsonHeaders(): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    'X-User-Timezone': getLocalTimeZoneId(),
    'X-User-Timezone-Label': getLocalTimezoneLabel(),
  };
}

function makeTimestampCompat(ms?: unknown): Timestamp | undefined {
  const n = typeof ms === 'number' && Number.isFinite(ms) ? ms : 0;
  if (!n) return undefined;
  return {
    seconds: Math.floor(n / 1000),
    nanoseconds: (n % 1000) * 1_000_000,
    toMillis: () => n,
    toDate: () => new Date(n),
    isEqual: (other: Timestamp) => other.toMillis() === n,
    toJSON: () => ({ seconds: Math.floor(n / 1000), nanoseconds: (n % 1000) * 1_000_000 }),
    valueOf: () => String(n),
  } as unknown as Timestamp;
}

export function hydrateTransaction(raw: Record<string, unknown>): FinancialTransaction {
  return {
    ...(raw as unknown as FinancialTransaction),
    createdAt: makeTimestampCompat(raw.createdAtMs),
    updatedAt: makeTimestampCompat(raw.updatedAtMs),
  };
}

export function hydrateCompany(raw: Record<string, unknown>): CorporateCompany {
  return {
    ...(raw as unknown as CorporateCompany),
    createdAt: makeTimestampCompat(raw.createdAtMs),
    updatedAt: makeTimestampCompat(raw.updatedAtMs),
  };
}

export function hydrateNote(raw: Record<string, unknown>): DailyNote {
  return {
    ...(raw as unknown as DailyNote),
    updatedAt: makeTimestampCompat(raw.updatedAtMs),
  };
}

export function hydrateDebt(raw: Record<string, unknown>): DebtRecord {
  return raw as unknown as DebtRecord;
}

async function parseError(resp: Response, fallback: string): Promise<string> {
  try {
    const data = (await resp.json()) as { error?: string };
    return data.error || fallback;
  } catch {
    return fallback;
  }
}

export interface LiveAvatarEvent {
  id: string;
  googleUid?: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
  updatedAt?: number;
}

export interface LiveAccountsEvent {
  kind: 'pending' | 'account' | 'menu';
  targetAccountId?: string;
  pendingCount?: number;
  updatedAt?: number;
}

export interface LiveStreamHandlers {
  onReady?: (info: { updatedAt?: number; isReconnect: boolean }) => void;
  onTxUpsert?: (tx: FinancialTransaction, meta: { actorId?: string; actorName?: string; kind: 'created' | 'updated' }) => void;
  onTxDelete?: (payload: { id: string; year?: number; actorId?: string; actorName?: string }) => void;
  onCompanyUpsert?: (company: CorporateCompany, meta: { actorId?: string; actorName?: string; kind: 'created' | 'updated' }) => void;
  onCompanyDelete?: (payload: { id: string; actorId?: string; actorName?: string }) => void;
  onNoteUpdate?: (note: DailyNote, meta: { actorId?: string; actorName?: string }) => void;
  onCategoriesUpdate?: (payload: { scope: 'daily' | 'khusus'; categories: string[]; actorId?: string; actorName?: string }) => void;
  onSubAgensUpdate?: (payload: { subAgens: string[]; actorId?: string; actorName?: string }) => void;
  onDebtUpsert?: (debt: DebtRecord, meta: { actorId?: string; actorName?: string; kind: 'created' | 'updated' }) => void;
  onDebtDelete?: (payload: { id: string; scope?: DebtScope; actorId?: string; actorName?: string }) => void;
  onTrashUpdate?: (payload: { trashId?: string; actorId?: string; actorName?: string }) => void;
  onAvatarUpdate?: (avatar: LiveAvatarEvent) => void;
  onAccountsUpdate?: (payload: LiveAccountsEvent) => void;
  onDataRestored?: () => void;
  onSessionRevoked?: (reason?: string) => void;
}

/**
 * Connects to the server-authoritative SSE stream (/api/data/stream) so every
 * registered account sees live finance, company, daily note, avatar, and menu-permission
 * updates in real time. Automatically reconnects with capped exponential backoff and
 * signals `isReconnect: true` on `onReady` so the client can resync its full snapshot.
 */
export function connectLiveFinanceStream(handlers: LiveStreamHandlers): () => void {
  let closed = false;
  let source: EventSource | null = null;
  let reconnectTimer: number | null = null;
  let retryAttempt = 0;
  let hasConnectedOnce = false;

  const clearTimer = () => {
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  };

  const safeParse = (raw: string): Record<string, unknown> | null => {
    try {
      const parsed = JSON.parse(raw) as unknown;
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  };

  const scheduleReconnect = () => {
    if (closed) return;
    clearTimer();
    const delay = Math.min(15_000, 1_500 * Math.pow(1.6, retryAttempt));
    retryAttempt = Math.min(retryAttempt + 1, 6);
    reconnectTimer = window.setTimeout(() => {
      if (!closed) connect();
    }, delay);
  };

  const connect = () => {
    if (closed) return;
    if (source) {
      source.close();
      source = null;
    }
    const es = new EventSource('/api/data/stream', { withCredentials: true });
    source = es;

    es.addEventListener('ready', (evt) => {
      const data = safeParse((evt as MessageEvent<string>).data);
      const isReconnect = hasConnectedOnce;
      hasConnectedOnce = true;
      retryAttempt = 0;
      handlers.onReady?.({
        updatedAt: typeof data?.updatedAt === 'number' ? data.updatedAt : undefined,
        isReconnect,
      });
    });

    es.addEventListener('tx:created', (evt) => {
      const data = safeParse((evt as MessageEvent<string>).data);
      const rawTx = data?.transaction;
      if (rawTx && typeof rawTx === 'object') {
        handlers.onTxUpsert?.(hydrateTransaction(rawTx as Record<string, unknown>), {
          actorId: typeof data?.actorId === 'string' ? data.actorId : undefined,
          actorName: typeof data?.actorName === 'string' ? data.actorName : undefined,
          kind: 'created',
        });
      }
    });

    es.addEventListener('tx:updated', (evt) => {
      const data = safeParse((evt as MessageEvent<string>).data);
      const rawTx = data?.transaction;
      if (rawTx && typeof rawTx === 'object') {
        handlers.onTxUpsert?.(hydrateTransaction(rawTx as Record<string, unknown>), {
          actorId: typeof data?.actorId === 'string' ? data.actorId : undefined,
          actorName: typeof data?.actorName === 'string' ? data.actorName : undefined,
          kind: 'updated',
        });
      }
    });

    es.addEventListener('tx:deleted', (evt) => {
      const data = safeParse((evt as MessageEvent<string>).data);
      if (typeof data?.id === 'string' && data.id) {
        handlers.onTxDelete?.({
          id: data.id,
          year: typeof data.year === 'number' ? data.year : undefined,
          actorId: typeof data.actorId === 'string' ? data.actorId : undefined,
          actorName: typeof data.actorName === 'string' ? data.actorName : undefined,
        });
      }
    });

    es.addEventListener('company:created', (evt) => {
      const data = safeParse((evt as MessageEvent<string>).data);
      const raw = data?.company;
      if (raw && typeof raw === 'object') {
        handlers.onCompanyUpsert?.(hydrateCompany(raw as Record<string, unknown>), {
          actorId: typeof data?.actorId === 'string' ? data.actorId : undefined,
          actorName: typeof data?.actorName === 'string' ? data.actorName : undefined,
          kind: 'created',
        });
      }
    });

    es.addEventListener('company:updated', (evt) => {
      const data = safeParse((evt as MessageEvent<string>).data);
      const raw = data?.company;
      if (raw && typeof raw === 'object') {
        handlers.onCompanyUpsert?.(hydrateCompany(raw as Record<string, unknown>), {
          actorId: typeof data?.actorId === 'string' ? data.actorId : undefined,
          actorName: typeof data?.actorName === 'string' ? data.actorName : undefined,
          kind: 'updated',
        });
      }
    });

    es.addEventListener('company:deleted', (evt) => {
      const data = safeParse((evt as MessageEvent<string>).data);
      if (typeof data?.id === 'string' && data.id) {
        handlers.onCompanyDelete?.({
          id: data.id,
          actorId: typeof data.actorId === 'string' ? data.actorId : undefined,
          actorName: typeof data.actorName === 'string' ? data.actorName : undefined,
        });
      }
    });

    es.addEventListener('note:updated', (evt) => {
      const data = safeParse((evt as MessageEvent<string>).data);
      const raw = data?.note;
      if (raw && typeof raw === 'object') {
        handlers.onNoteUpdate?.(hydrateNote(raw as Record<string, unknown>), {
          actorId: typeof data?.actorId === 'string' ? data.actorId : undefined,
          actorName: typeof data?.actorName === 'string' ? data.actorName : undefined,
        });
      }
    });

    es.addEventListener('categories:updated', (evt) => {
      const data = safeParse((evt as MessageEvent<string>).data);
      const scope = data?.scope;
      const categories = data?.categories;
      if ((scope === 'daily' || scope === 'khusus') && Array.isArray(categories)) {
        handlers.onCategoriesUpdate?.({
          scope,
          categories: categories.filter((c): c is string => typeof c === 'string'),
          actorId: typeof data?.actorId === 'string' ? data.actorId : undefined,
          actorName: typeof data?.actorName === 'string' ? data.actorName : undefined,
        });
      }
    });

    es.addEventListener('sub_agens:updated', (evt) => {
      const data = safeParse((evt as MessageEvent<string>).data);
      const subAgens = data?.subAgens;
      if (Array.isArray(subAgens)) {
        handlers.onSubAgensUpdate?.({
          subAgens: subAgens.filter((s): s is string => typeof s === 'string'),
          actorId: typeof data?.actorId === 'string' ? data.actorId : undefined,
          actorName: typeof data?.actorName === 'string' ? data.actorName : undefined,
        });
      }
    });

    es.addEventListener('debt:created', (evt) => {
      const data = safeParse((evt as MessageEvent<string>).data);
      const raw = data?.debt;
      if (raw && typeof raw === 'object') {
        handlers.onDebtUpsert?.(hydrateDebt(raw as Record<string, unknown>), {
          actorId: typeof data?.actorId === 'string' ? data.actorId : undefined,
          actorName: typeof data?.actorName === 'string' ? data.actorName : undefined,
          kind: 'created',
        });
      }
    });

    es.addEventListener('debt:updated', (evt) => {
      const data = safeParse((evt as MessageEvent<string>).data);
      const raw = data?.debt;
      if (raw && typeof raw === 'object') {
        handlers.onDebtUpsert?.(hydrateDebt(raw as Record<string, unknown>), {
          actorId: typeof data?.actorId === 'string' ? data.actorId : undefined,
          actorName: typeof data?.actorName === 'string' ? data.actorName : undefined,
          kind: 'updated',
        });
      }
    });

    es.addEventListener('debt:deleted', (evt) => {
      const data = safeParse((evt as MessageEvent<string>).data);
      if (typeof data?.id === 'string' && data.id) {
        handlers.onDebtDelete?.({
          id: data.id,
          scope: data.scope === 'khusus' || data.scope === 'daily' ? data.scope : undefined,
          actorId: typeof data.actorId === 'string' ? data.actorId : undefined,
          actorName: typeof data.actorName === 'string' ? data.actorName : undefined,
        });
      }
    });

    es.addEventListener('trash:updated', (evt) => {
      const data = safeParse((evt as MessageEvent<string>).data);
      handlers.onTrashUpdate?.({
        trashId: typeof data?.trashId === 'string' ? data.trashId : undefined,
        actorId: typeof data?.actorId === 'string' ? data.actorId : undefined,
        actorName: typeof data?.actorName === 'string' ? data.actorName : undefined,
      });
    });

    es.addEventListener('data:restored', () => {
      handlers.onDataRestored?.();
    });

    es.addEventListener('avatar:updated', (evt) => {
      const data = safeParse((evt as MessageEvent<string>).data);
      if (typeof data?.id === 'string' && typeof data?.username === 'string') {
        handlers.onAvatarUpdate?.({
          id: data.id,
          googleUid: typeof data.googleUid === 'string' ? data.googleUid : undefined,
          username: data.username,
          displayName: typeof data.displayName === 'string' ? data.displayName : data.username,
          avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : undefined,
          updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : undefined,
        });
      }
    });

    es.addEventListener('accounts:updated', (evt) => {
      const data = safeParse((evt as MessageEvent<string>).data);
      const kind = data?.kind;
      if (kind === 'pending' || kind === 'account' || kind === 'menu') {
        handlers.onAccountsUpdate?.({
          kind,
          targetAccountId: typeof data?.targetAccountId === 'string' ? data.targetAccountId : undefined,
          pendingCount: typeof data?.pendingCount === 'number' ? data.pendingCount : undefined,
          updatedAt: typeof data?.updatedAt === 'number' ? data.updatedAt : undefined,
        });
      }
    });

    es.addEventListener('session:revoked', (evt) => {
      const data = safeParse((evt as MessageEvent<string>).data);
      closed = true;
      clearTimer();
      es.close();
      source = null;
      handlers.onSessionRevoked?.(typeof data?.reason === 'string' ? data.reason : undefined);
    });

    es.onerror = () => {
      if (closed) return;
      // Close and reconnect with controlled backoff so proxies aren't hammered
      es.close();
      if (source === es) source = null;
      scheduleReconnect();
    };
  };

  connect();

  return () => {
    closed = true;
    clearTimer();
    if (source) {
      source.close();
      source = null;
    }
  };
}

export interface ServerSnapshot {
  transactions: FinancialTransaction[];
  corporateCompanies: CorporateCompany[];
  dailyNotes: Record<string, DailyNote>;
  customDailyCategories: string[];
  customKhususCategories: string[];
  customSubAgens: string[];
  debts: DebtRecord[];
  updatedAt: number;
}

export async function fetchServerSnapshot(year: number): Promise<ServerSnapshot> {
  const resp = await fetch(`/api/data/snapshot?year=${encodeURIComponent(String(year))}`, {
    method: 'GET',
    credentials: 'include',
  });
  if (!resp.ok) {
    throw new Error(await parseError(resp, 'Gagal memuat data dari server.'));
  }
  const data = (await resp.json()) as {
    transactions?: Array<Record<string, unknown>>;
    corporateCompanies?: Array<Record<string, unknown>>;
    dailyNotes?: Record<string, Record<string, unknown>>;
    customDailyCategories?: string[];
    customKhususCategories?: string[];
    customSubAgens?: string[];
    debts?: Array<Record<string, unknown>>;
    updatedAt?: number;
  };
  const dailyNotes: Record<string, DailyNote> = {};
  if (data.dailyNotes && typeof data.dailyNotes === 'object') {
    for (const [k, v] of Object.entries(data.dailyNotes)) {
      if (v && typeof v === 'object') {
        dailyNotes[k] = hydrateNote(v);
      }
    }
  }
  return {
    transactions: (data.transactions || []).map(hydrateTransaction),
    corporateCompanies: (data.corporateCompanies || []).map(hydrateCompany),
    dailyNotes,
    customDailyCategories: Array.isArray(data.customDailyCategories) ? data.customDailyCategories : [],
    customKhususCategories: Array.isArray(data.customKhususCategories) ? data.customKhususCategories : [],
    customSubAgens: Array.isArray(data.customSubAgens) ? data.customSubAgens : [],
    debts: Array.isArray(data.debts) ? data.debts.map(hydrateDebt) : [],
    updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : Date.now(),
  };
}

export async function createTransactionServer(
  payload: TransactionInputPayload,
  customId?: string
): Promise<FinancialTransaction> {
  const resp = await fetch('/api/data/transactions', {
    method: 'POST',
    headers: buildJsonHeaders(),
    credentials: 'include',
    body: JSON.stringify({ ...payload, customId }),
  });
  if (!resp.ok) {
    throw new Error(await parseError(resp, 'Gagal menyimpan transaksi ke server.'));
  }
  const data = (await resp.json()) as { transaction: Record<string, unknown> };
  return hydrateTransaction(data.transaction);
}

export async function updateTransactionServer(
  txId: string,
  payload: TransactionInputPayload
): Promise<FinancialTransaction> {
  const resp = await fetch(`/api/data/transactions/${encodeURIComponent(txId)}`, {
    method: 'PATCH',
    headers: buildJsonHeaders(),
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  if (!resp.ok) {
    throw new Error(await parseError(resp, 'Gagal memperbarui transaksi di server.'));
  }
  const data = (await resp.json()) as { transaction: Record<string, unknown> };
  return hydrateTransaction(data.transaction);
}

export async function updateTransactionStatusServer(
  txId: string,
  status: TransactionStatus,
  paymentMethod?: string
): Promise<FinancialTransaction> {
  const resp = await fetch(
    `/api/data/transactions/${encodeURIComponent(txId)}/status`,
    {
      method: 'POST',
      headers: buildJsonHeaders(),
      credentials: 'include',
      body: JSON.stringify(paymentMethod ? { status, paymentMethod } : { status }),
    }
  );
  if (!resp.ok) {
    throw new Error(await parseError(resp, 'Gagal memperbarui status transaksi.'));
  }
  const data = (await resp.json()) as { transaction: Record<string, unknown> };
  return hydrateTransaction(data.transaction);
}

export async function deleteTransactionServer(txId: string): Promise<void> {
  const resp = await fetch(`/api/data/transactions/${encodeURIComponent(txId)}`, {
    method: 'DELETE',
    headers: buildJsonHeaders(),
    credentials: 'include',
  });
  if (!resp.ok) {
    throw new Error(await parseError(resp, 'Gagal menghapus transaksi di server.'));
  }
}

export async function createCorporateCompanyServer(
  payload: CorporateCompanyPayload
): Promise<CorporateCompany> {
  const resp = await fetch('/api/data/corporate-companies', {
    method: 'POST',
    headers: buildJsonHeaders(),
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  if (!resp.ok) {
    throw new Error(await parseError(resp, 'Gagal mendaftarkan perusahaan ke server.'));
  }
  const data = (await resp.json()) as { company: Record<string, unknown> };
  return hydrateCompany(data.company);
}

export async function updateCorporateCompanyServer(
  companyId: string,
  payload: CorporateCompanyPayload
): Promise<CorporateCompany> {
  const resp = await fetch(
    `/api/data/corporate-companies/${encodeURIComponent(companyId)}`,
    {
      method: 'PATCH',
      headers: buildJsonHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload),
    }
  );
  if (!resp.ok) {
    throw new Error(await parseError(resp, 'Gagal memperbarui perusahaan di server.'));
  }
  const data = (await resp.json()) as { company: Record<string, unknown> };
  return hydrateCompany(data.company);
}

export async function deleteCorporateCompanyServer(companyId: string): Promise<void> {
  const resp = await fetch(
    `/api/data/corporate-companies/${encodeURIComponent(companyId)}`,
    {
      method: 'DELETE',
      headers: buildJsonHeaders(),
      credentials: 'include',
    }
  );
  if (!resp.ok) {
    throw new Error(await parseError(resp, 'Gagal menghapus perusahaan di server.'));
  }
}

export async function saveDailyNoteServer(
  dateISO: string,
  content: string
): Promise<DailyNote> {
  const resp = await fetch(`/api/data/daily-notes/${encodeURIComponent(dateISO)}`, {
    method: 'PUT',
    headers: buildJsonHeaders(),
    credentials: 'include',
    body: JSON.stringify({ content }),
  });
  if (!resp.ok) {
    throw new Error(await parseError(resp, 'Gagal menyimpan catatan harian di server.'));
  }
  const data = (await resp.json()) as { note: Record<string, unknown> };
  return hydrateNote(data.note);
}

export async function addCustomCategoryServer(
  scope: 'daily' | 'khusus',
  name: string
): Promise<string[]> {
  const resp = await fetch('/api/data/categories', {
    method: 'POST',
    headers: buildJsonHeaders(),
    credentials: 'include',
    body: JSON.stringify({ scope, name }),
  });
  if (!resp.ok) {
    throw new Error(await parseError(resp, 'Gagal menambahkan kategori baru.'));
  }
  const data = (await resp.json()) as { categories: string[] };
  return Array.isArray(data.categories) ? data.categories : [];
}

export async function addCustomSubAgenServer(name: string): Promise<string[]> {
  const resp = await fetch('/api/data/sub-agens', {
    method: 'POST',
    headers: buildJsonHeaders(),
    credentials: 'include',
    body: JSON.stringify({ name }),
  });
  if (!resp.ok) {
    throw new Error(await parseError(resp, 'Gagal menambahkan Sub Agen baru.'));
  }
  const data = (await resp.json()) as { subAgens: string[] };
  return Array.isArray(data.subAgens) ? data.subAgens : [];
}

export async function deleteCustomSubAgenServer(name: string): Promise<string[]> {
  const resp = await fetch(`/api/data/sub-agens/${encodeURIComponent(name)}`, {
    method: 'DELETE',
    headers: buildJsonHeaders(),
    credentials: 'include',
  });
  if (!resp.ok) {
    throw new Error(await parseError(resp, 'Gagal menghapus Sub Agen.'));
  }
  const data = (await resp.json()) as { subAgens: string[] };
  return Array.isArray(data.subAgens) ? data.subAgens : [];
}

export interface CreateDebtPayload {
  scope: DebtScope;
  lenderName: string;
  amount: number;
  borrowDate: string;
  paymentMethod: string;
  notes?: string;
}

export async function createDebtServer(
  payload: CreateDebtPayload
): Promise<{ debt: DebtRecord; transaction: FinancialTransaction }> {
  const resp = await fetch('/api/data/debts', {
    method: 'POST',
    headers: buildJsonHeaders(),
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  if (!resp.ok) {
    throw new Error(await parseError(resp, 'Gagal mencatat pinjaman / utang.'));
  }
  const data = (await resp.json()) as {
    debt: Record<string, unknown>;
    transaction: Record<string, unknown>;
  };
  return {
    debt: hydrateDebt(data.debt),
    transaction: hydrateTransaction(data.transaction),
  };
}

export interface AddDebtPaymentPayload {
  amount: number;
  paidDate: string;
  paymentMethod: string;
  notes?: string;
}

export async function addDebtPaymentServer(
  debtId: string,
  payload: AddDebtPaymentPayload
): Promise<{
  debt: DebtRecord;
  payment: DebtPaymentRecord;
  createdTx: FinancialTransaction;
}> {
  const resp = await fetch(`/api/data/debts/${encodeURIComponent(debtId)}/payments`, {
    method: 'POST',
    headers: buildJsonHeaders(),
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  if (!resp.ok) {
    throw new Error(await parseError(resp, 'Gagal menyimpan cicilan / pembayaran utang.'));
  }
  const data = (await resp.json()) as {
    debt: Record<string, unknown>;
    payment: Record<string, unknown>;
    createdTx: Record<string, unknown>;
  };
  return {
    debt: hydrateDebt(data.debt),
    payment: data.payment as unknown as DebtPaymentRecord,
    createdTx: hydrateTransaction(data.createdTx),
  };
}

export async function deleteDebtPaymentServer(
  debtId: string,
  paymentId: string
): Promise<{ debt: DebtRecord; deletedTxId?: string }> {
  const resp = await fetch(
    `/api/data/debts/${encodeURIComponent(debtId)}/payments/${encodeURIComponent(paymentId)}`,
    {
      method: 'DELETE',
      headers: buildJsonHeaders(),
      credentials: 'include',
    }
  );
  if (!resp.ok) {
    throw new Error(await parseError(resp, 'Gagal membatalkan riwayat pembayaran utang.'));
  }
  const data = (await resp.json()) as {
    debt: Record<string, unknown>;
    deletedTxId?: string;
  };
  return {
    debt: hydrateDebt(data.debt),
    deletedTxId: data.deletedTxId,
  };
}

export async function updateDebtStatusServer(
  debtId: string,
  status: DebtStatus,
  paidDate?: string
): Promise<{
  debt: DebtRecord;
  createdTx?: FinancialTransaction;
  deletedTxId?: string;
  deletedTxIds?: string[];
}> {
  const resp = await fetch(`/api/data/debts/${encodeURIComponent(debtId)}/status`, {
    method: 'POST',
    headers: buildJsonHeaders(),
    credentials: 'include',
    body: JSON.stringify({ status, paidDate }),
  });
  if (!resp.ok) {
    throw new Error(await parseError(resp, 'Gagal memperbarui status utang.'));
  }
  const data = (await resp.json()) as {
    debt: Record<string, unknown>;
    createdTx?: Record<string, unknown>;
    deletedTxId?: string;
    deletedTxIds?: string[];
  };
  return {
    debt: hydrateDebt(data.debt),
    createdTx: data.createdTx ? hydrateTransaction(data.createdTx) : undefined,
    deletedTxId: data.deletedTxId,
    deletedTxIds: Array.isArray(data.deletedTxIds) ? data.deletedTxIds : undefined,
  };
}

export async function deleteDebtServer(debtId: string): Promise<string[]> {
  const resp = await fetch(`/api/data/debts/${encodeURIComponent(debtId)}`, {
    method: 'DELETE',
    headers: buildJsonHeaders(),
    credentials: 'include',
  });
  if (!resp.ok) {
    throw new Error(await parseError(resp, 'Gagal menghapus catatan utang.'));
  }
  const data = (await resp.json()) as { deletedTxIds?: string[] };
  return Array.isArray(data.deletedTxIds) ? data.deletedTxIds : [];
}

export async function fetchTrashServer(): Promise<TrashItem[]> {
  const resp = await fetch('/api/data/trash', {
    method: 'GET',
    headers: { 'X-Requested-With': 'XMLHttpRequest' },
    credentials: 'include',
  });
  if (!resp.ok) {
    throw new Error(await parseError(resp, 'Gagal memuat riwayat hapus.'));
  }
  const data = (await resp.json()) as { items?: TrashItem[] };
  return Array.isArray(data.items) ? data.items : [];
}

export async function restoreTrashItemServer(trashId: string): Promise<{
  item: TrashItem;
  restoredTx?: FinancialTransaction;
  restoredTxs?: FinancialTransaction[];
  restoredDebt?: DebtRecord;
}> {
  const resp = await fetch(`/api/data/trash/${encodeURIComponent(trashId)}/restore`, {
    method: 'POST',
    headers: buildJsonHeaders(),
    credentials: 'include',
  });
  if (!resp.ok) {
    throw new Error(await parseError(resp, 'Gagal memulihkan data.'));
  }
  const data = (await resp.json()) as {
    item: TrashItem;
    restoredTx?: Record<string, unknown>;
    restoredTxs?: Record<string, unknown>[];
    restoredDebt?: Record<string, unknown>;
  };
  return {
    item: data.item,
    restoredTx: data.restoredTx ? hydrateTransaction(data.restoredTx) : undefined,
    restoredTxs: Array.isArray(data.restoredTxs)
      ? data.restoredTxs.map((t) => hydrateTransaction(t))
      : undefined,
    restoredDebt: data.restoredDebt ? hydrateDebt(data.restoredDebt) : undefined,
  };
}

export async function deleteTrashPermanentServer(trashId: string): Promise<void> {
  const resp = await fetch(`/api/data/trash/${encodeURIComponent(trashId)}`, {
    method: 'DELETE',
    headers: buildJsonHeaders(),
    credentials: 'include',
  });
  if (!resp.ok) {
    throw new Error(await parseError(resp, 'Gagal menghapus permanen data.'));
  }
}

export async function emptyTrashServer(): Promise<number> {
  const resp = await fetch('/api/data/trash/empty', {
    method: 'POST',
    headers: buildJsonHeaders(),
    credentials: 'include',
  });
  if (!resp.ok) {
    throw new Error(await parseError(resp, 'Gagal mengosongkan tempat sampah.'));
  }
  const data = (await resp.json()) as { removed?: number };
  return Number(data.removed || 0);
}

export interface FullBackupPayload {
  version: number;
  exportedAt: string;
  exportedBy?: string;
  accounts: Record<string, unknown>[];
  financeStore: Record<string, unknown>;
}

export async function exportFullBackupServer(): Promise<FullBackupPayload> {
  const resp = await fetch('/api/data/backup/export', {
    method: 'GET',
    headers: { 'X-Requested-With': 'XMLHttpRequest' },
    credentials: 'include',
  });
  if (!resp.ok) {
    throw new Error(await parseError(resp, 'Gagal mengunduh cadangan data.'));
  }
  return (await resp.json()) as FullBackupPayload;
}

export async function restoreFullBackupServer(payload: FullBackupPayload): Promise<{
  ok: boolean;
  restoredAccounts: number;
  restoredTransactions: number;
  restoredDebts: number;
}> {
  const resp = await fetch('/api/data/backup/restore', {
    method: 'POST',
    headers: buildJsonHeaders(),
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  if (!resp.ok) {
    throw new Error(await parseError(resp, 'Gagal memulihkan cadangan data.'));
  }
  return (await resp.json()) as {
    ok: boolean;
    restoredAccounts: number;
    restoredTransactions: number;
    restoredDebts: number;
  };
}

