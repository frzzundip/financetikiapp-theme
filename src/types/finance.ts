import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'direktur' | 'admin' | 'karyawan';

export type AccountStatus = 'pending' | 'approved' | 'rejected' | 'revoked';

export type LockableMenuRoute = 'dashboard' | 'sub_agen' | 'khusus' | 'monthly' | 'annual';

export const LOCKABLE_MENU_ITEMS: Array<{ route: LockableMenuRoute; label: string; shortLabel: string }> = [
  { route: 'dashboard', label: 'Dasbor Keuangan', shortLabel: 'Dasbor' },
  { route: 'sub_agen', label: 'Rekap Sub Agen', shortLabel: 'Sub Agen' },
  { route: 'khusus', label: 'Keuangan Khusus', shortLabel: 'Keu. Khusus' },
  { route: 'monthly', label: 'Rekapitulasi Bulanan', shortLabel: 'Bulanan' },
  { route: 'annual', label: 'Rekapitulasi Tahunan', shortLabel: 'Tahunan' },
];

export interface MenuAccessRequest {
  route: LockableMenuRoute;
  status: 'pending' | 'approved' | 'rejected';
  requestedAt: string;
  reason?: string;
  decidedAt?: string;
  decidedBy?: string;
}

export interface AccountPreferences {
  defaultPaymentMethod?: PaymentMethod;
  autoSyncCorporateNotes?: boolean;
  weatherThemeEnabled?: boolean;
}

export interface AppSessionUser {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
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

export type MenuFinanceType = 'pemasukan' | 'pengeluaran' | 'keduanya';

export type TransactionType = 'pemasukan' | 'pengeluaran';

export type PaymentMethod =
  | 'Transfer Bank'
  | 'Tunai / Kas'
  | 'QRIS'
  | 'Giro / Cek'
  | 'Tempo Korporat'
  | 'COD (Bayar di Tujuan)';

export type TransactionStatus = 'tercatat' | 'terverifikasi' | 'pending';

export interface UserProfile {
  uid: string;
  displayName: string;
  role: UserRole;
  branch: string;
  department: string;
  avatarUrl?: string;
  isActive: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  updatedTz?: string;
  updatedTzId?: string;
}

export type DebtScope = 'daily' | 'khusus';
export type DebtStatus = 'belum_terbayar' | 'sebagian' | 'sudah_terbayar';

export interface DebtPaymentRecord {
  id: string;
  amount: number;
  paidDate: string; // YYYY-MM-DD
  paymentMethod: PaymentMethod;
  txId: string;
  notes?: string;
  createdBy: string;
  createdByName: string;
  createdAtMs: number;
  updatedTz?: string;
  updatedTzId?: string;
}

export interface DebtRecord {
  id: string;
  scope: DebtScope;
  lenderName: string;
  amount: number;
  borrowDate: string; // YYYY-MM-DD
  paymentMethod: PaymentMethod;
  status: DebtStatus;
  notes?: string;
  borrowTxId: string;
  repayTxId?: string;
  paidDate?: string;
  payments?: DebtPaymentRecord[];
  createdBy: string;
  createdByName: string;
  createdAtMs: number;
  updatedBy?: string;
  updatedByName?: string;
  updatedAtMs: number;
  updatedTz?: string;
  updatedTzId?: string;
  restoredBy?: string;
  restoredByName?: string;
  restoredAtMs?: number;
  restoredTz?: string;
  restoredTzId?: string;
}

/**
 * Returns installment payments for a debt, including a synthesized entry
 * for legacy fully-paid debt records that only stored `repayTxId`.
 */
export function getDebtPayments(debt: DebtRecord): DebtPaymentRecord[] {
  if (Array.isArray(debt.payments) && debt.payments.length > 0) {
    return debt.payments;
  }
  if (debt.status === 'sudah_terbayar' && debt.repayTxId) {
    return [
      {
        id: 'legacy_full',
        amount: Math.max(0, Math.round(Number(debt.amount || 0))),
        paidDate: debt.paidDate || debt.borrowDate,
        paymentMethod: debt.paymentMethod || 'Tunai / Kas',
        txId: debt.repayTxId,
        notes: debt.notes,
        createdBy: debt.updatedBy || debt.createdBy,
        createdByName: debt.updatedByName || debt.createdByName,
        createdAtMs: debt.updatedAtMs || debt.createdAtMs,
        updatedTz: debt.updatedTz,
        updatedTzId: debt.updatedTzId,
      },
    ];
  }
  return [];
}

export function getDebtPaidAmount(debt: DebtRecord): number {
  const total = Math.max(0, Math.round(Number(debt.amount || 0)));
  const payments = getDebtPayments(debt);
  if (payments.length > 0) {
    const sum = payments.reduce((s, p) => s + Math.max(0, Math.round(Number(p.amount || 0))), 0);
    return Math.min(total, sum);
  }
  return debt.status === 'sudah_terbayar' ? total : 0;
}

export function getDebtRemainingAmount(debt: DebtRecord): number {
  const total = Math.max(0, Math.round(Number(debt.amount || 0)));
  return Math.max(0, total - getDebtPaidAmount(debt));
}

export function computeDebtStatus(amount: number, paidAmount: number): DebtStatus {
  const total = Math.max(0, Math.round(Number(amount || 0)));
  const paid = Math.max(0, Math.round(Number(paidAmount || 0)));
  if (paid <= 0) return 'belum_terbayar';
  if (paid >= total) return 'sudah_terbayar';
  return 'sebagian';
}

export const DEBT_DAILY_TX_PREFIX = 'daily_debt_';
export const DEBT_KHUSUS_TX_PREFIX = 'monthly_dir_debt_';

export function isDebtTransaction(tx: { id?: string; category?: string }): boolean {
  const id = tx.id || '';
  if (id.startsWith(DEBT_DAILY_TX_PREFIX) || id.startsWith(DEBT_KHUSUS_TX_PREFIX)) {
    return true;
  }
  const cat = (tx.category || '').trim().toLowerCase();
  return cat === 'pinjaman / utang' || cat === 'pembayaran utang';
}

export function isDebtBorrowTransaction(tx: {
  id?: string;
  type?: string;
  category?: string;
}): boolean {
  const id = tx.id || '';
  const cat = (tx.category || '').trim().toLowerCase();
  if (cat === 'pinjaman / utang') return true;
  if (
    (id.startsWith(DEBT_DAILY_TX_PREFIX) || id.startsWith(DEBT_KHUSUS_TX_PREFIX)) &&
    !id.includes('_debt_pay_') &&
    tx.type !== 'pengeluaran'
  ) {
    return true;
  }
  return false;
}

export function isDebtRepayTransaction(tx: {
  id?: string;
  type?: string;
  category?: string;
}): boolean {
  const id = tx.id || '';
  const cat = (tx.category || '').trim().toLowerCase();
  if (cat === 'pembayaran utang') return true;
  if (
    (id.startsWith(DEBT_DAILY_TX_PREFIX) || id.startsWith(DEBT_KHUSUS_TX_PREFIX)) &&
    (id.includes('_debt_pay_') || tx.type === 'pengeluaran')
  ) {
    return true;
  }
  return false;
}

export interface UserWithPrivate extends UserProfile {
  email?: string;
}

export interface FinanceMenu {
  id: string;
  name: string;
  slug: string;
  description: string;
  type: MenuFinanceType;
  icon: string;
  color: string;
  order: number;
  isActive: boolean;
  includeInDashboard: boolean;
  categories: string[];
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface FinancialTransaction {
  id: string;
  menuId: string;
  type: TransactionType;
  date: string; // YYYY-MM-DD
  year: number;
  month: number; // 1-12
  referenceNo: string;
  category: string;
  description: string;
  amount: number;
  branch: string;
  paymentMethod: PaymentMethod;
  status: TransactionStatus;
  notes: string;
  companyId?: string;
  resi?: string;
  refNo?: string;
  puNo?: string;
  recipient?: string;
  destination?: string;
  serviceType?: string;
  weightKg?: number;
  pcs?: number;
  grossCost?: number;
  surcharge?: number;
  packing?: number;
  insurance?: number;
  disc5?: number;
  disc10?: number;
  createdBy: string;
  createdByName: string;
  updatedBy?: string;
  updatedByName?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  updatedTz?: string;
  updatedTzId?: string;
  restoredBy?: string;
  restoredByName?: string;
  restoredAtMs?: number;
  restoredTz?: string;
  restoredTzId?: string;
}

export type TrashSourceMenu = 'daily' | 'corporate' | 'cod' | 'khusus' | 'utang';

export interface TrashItem {
  id: string;
  entityType: 'transaction' | 'debt';
  sourceMenu: TrashSourceMenu;
  sourceLabel: string;
  entityId: string;
  dateISO: string;
  title: string;
  category?: string;
  amount: number;
  txType?: TransactionType;
  paymentMethod?: string;
  notes?: string;
  resi?: string;
  snapshot: Record<string, unknown>;
  relatedSnapshots?: Record<string, unknown>[];
  deletedBy: string;
  deletedByName: string;
  deletedAtMs: number;
  deletedTz?: string;
  deletedTzId?: string;
  restoredBy?: string;
  restoredByName?: string;
  restoredAtMs?: number;
  restoredTz?: string;
  restoredTzId?: string;
}

export type CorporateDiscRate = 'none' | '5' | '10';

export interface CorporateCompany {
  id: string;
  name: string;
  customerId: string;
  address: string;
  province: string;
  phone: string;
  contractNo: string;
  defaultDiscRate: CorporateDiscRate;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export const TIKI_SERVICE_OPTIONS = ['REG', 'ONS', 'SDS', 'ECO', 'TRC', 'HDS'] as const;

export interface AppConfigMeta {
  companyName: string;
  seededMenus: boolean;
  seededDemoData: boolean;
  updatedAt?: Timestamp;
}

export interface DailyNote {
  date: string; // YYYY-MM-DD
  content: string;
  updatedBy: string;
  updatedByName: string;
  updatedAt?: Timestamp;
  updatedTz?: string;
  updatedTzId?: string;
}

export const DEFAULT_BRANCH = 'Agen Utama Kota Palu';

export const TIKI_BRANCHES = [DEFAULT_BRANCH] as const;

export const PAYMENT_METHODS: PaymentMethod[] = [
  'Transfer Bank',
  'Tunai / Kas',
  'QRIS',
  'Giro / Cek',
  'Tempo Korporat',
  'COD (Bayar di Tujuan)',
];

export const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

export const MONTH_SHORT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

export const AVAILABLE_MENU_COLORS = [
  { label: 'Biru TIKI', value: '#0040C0' },
  { label: 'Biru Navy', value: '#1E3A8A' },
  { label: 'Merah TIKI', value: '#DC2626' },
  { label: 'Merah Tua', value: '#991B1B' },
  { label: 'Teal Operasional', value: '#0F766E' },
  { label: 'Hijau Arus Kas', value: '#15803D' },
  { label: 'Amber / Emas', value: '#B45309' },
  { label: 'Slate Korporat', value: '#334155' },
] as const;

export interface PinnedDailyItem {
  key: string;
  label: string;
  category: string;
  defaultType: TransactionType;
  aliases: string[];
}

/**
 * 6 permanent default rows displayed every day at the top of Laporan Keuangan Harian.
 * Karyawan can only edit Pemasukan, Pengeluaran, and Keterangan on these rows.
 */
export const PINNED_DAILY_ITEMS: PinnedDailyItem[] = [
  {
    key: 'modal',
    label: 'MODAL',
    category: 'Modal',
    defaultType: 'pemasukan',
    aliases: ['modal'],
  },
  {
    key: 'tikiku',
    label: 'TIKIKU',
    category: 'Tikiku',
    defaultType: 'pemasukan',
    aliases: ['tikiku', 'pemasukan tikiku'],
  },
  {
    key: 'pengiriman_corporate',
    label: 'PENGIRIMAN CORPORATE',
    category: 'Pengiriman Corporate',
    defaultType: 'pemasukan',
    aliases: ['pengiriman corporate', 'pemasukan pengiriman corporate'],
  },
  {
    key: 'pengiriman_cod',
    label: 'PENGIRIMAN COD',
    category: 'Pengiriman COD',
    defaultType: 'pemasukan',
    aliases: ['pengiriman cod', 'pemasukan pengiriman cod'],
  },
  {
    key: 'uang_makan',
    label: 'UANG MAKAN',
    category: 'Uang Makan',
    defaultType: 'pengeluaran',
    aliases: ['uang makan'],
  },
  {
    key: 'income_sn',
    label: 'INCOME SN',
    category: 'Income SN',
    defaultType: 'pengeluaran',
    aliases: ['income sn', 'pembayaran income sn'],
  },
  {
    key: 'sedekah',
    label: 'SEDEKAH',
    category: 'Sedekah',
    defaultType: 'pengeluaran',
    aliases: ['sedekah'],
  },
];

/**
 * Dropdown categories for additional (non-pinned) daily rows.
 * The 6 pinned items are intentionally excluded from this dropdown.
 */
export const DAILY_EXTRA_CATEGORIES = [
  'Pengiriman Outgo',
  'Sub Agen',
  'Penerusan Langsung',
  'Bensin',
  'ATK',
  'Lain-lain',
] as const;

export const DAILY_CATEGORY_SORT_ORDER = new Map<string, number>(
  DAILY_EXTRA_CATEGORIES.map((cat, idx) => [cat.toLowerCase(), idx])
);

export function getCategorySortRank(category: string): number {
  const lower = (category || '').trim().toLowerCase();
  if (DAILY_CATEGORY_SORT_ORDER.has(lower)) {
    return DAILY_CATEGORY_SORT_ORDER.get(lower)!;
  }
  if (lower === 'pinjaman / utang') {
    return DAILY_EXTRA_CATEGORIES.length + 1;
  }
  if (lower === 'pembayaran utang') {
    return DAILY_EXTRA_CATEGORIES.length + 2;
  }
  // Place unknown custom categories before 'Lain-lain'
  return DAILY_EXTRA_CATEGORIES.length - 1.5;
}

export const PINNED_CATEGORY_ALIASES = new Set<string>(
  PINNED_DAILY_ITEMS.flatMap((item) => [
    item.label.toLowerCase(),
    item.category.toLowerCase(),
    ...item.aliases.map((a) => a.toLowerCase()),
  ])
);

export function normalizeDisplayCategory(raw: string): string {
  const lower = (raw || '').trim().toLowerCase();
  const matched = PINNED_DAILY_ITEMS.find(
    (item) =>
      item.category.toLowerCase() === lower ||
      item.label.toLowerCase() === lower ||
      item.aliases.includes(lower)
  );
  return matched ? matched.category : raw || 'Lain-lain';
}

export const DAILY_ALL_CATEGORIES = [...DAILY_EXTRA_CATEGORIES] as const;

export const DAILY_MENU_ID = 'laporan-harian';

export const MONTHLY_DIRECTOR_PREFIX = 'monthly_dir_';

export const MONTHLY_DIRECTOR_CATEGORIES = [
  'Gaji Karyawan',
  'BPJS',
  'Listrik',
  'Indihome / Internet',
  'Belanja Inventaris',
  'Sewa / Kontrak',
  'Pajak & Administrasi',
  'Pemasukan Khusus',
] as const;

export function isMonthlyDirectorTransaction(tx: { id?: string }): boolean {
  return Boolean(tx.id && tx.id.startsWith(MONTHLY_DIRECTOR_PREFIX));
}

export const EXPENSE_PIE_COLORS = [
  '#DC2626',
  '#0040C0',
  '#0F766E',
  '#D97706',
  '#002B7F',
  '#6D28D9',
  '#991B1B',
  '#475569',
  '#059669',
  '#BE123C',
] as const;
