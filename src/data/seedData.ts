import {
  DAILY_ALL_CATEGORIES,
  DAILY_MENU_ID,
  DEFAULT_BRANCH,
  type MenuFinanceType,
  type PaymentMethod,
  type TransactionStatus,
  type TransactionType,
} from '../types/finance';

export interface SeedMenuDefinition {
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
}

export const DAILY_MENU_DEFINITION: SeedMenuDefinition = {
  id: DAILY_MENU_ID,
  name: 'Laporan Harian',
  slug: 'laporan-harian',
  description: 'Lembar input spreadsheet harian live update untuk PT. TIKI IRHANA BERKAH Cabang Utama Kota Palu.',
  type: 'keduanya',
  icon: 'FileSpreadsheet',
  color: '#0040C0',
  order: 0,
  isActive: true,
  includeInDashboard: true,
  categories: [...DAILY_ALL_CATEGORIES],
};

// Only the primary Laporan Harian menu is seeded in Firestore
export const DEFAULT_TIKI_MENUS: SeedMenuDefinition[] = [DAILY_MENU_DEFINITION];

export interface SeedTransactionDraft {
  id: string;
  menuId: string;
  type: TransactionType;
  date: string;
  year: number;
  month: number;
  referenceNo: string;
  category: string;
  description: string;
  amount: number;
  branch: string;
  paymentMethod: PaymentMethod;
  status: TransactionStatus;
  notes: string;
}

/**
 * Generates sample daily report records for PT. TIKI IRHANA BERKAH Cabang Utama Kota Palu.
 */
export function buildSampleTikiTransactions(year: number): SeedTransactionDraft[] {
  const pad = (m: number) => String(m).padStart(2, '0');
  return [
    {
      id: `demo_${year}_01`,
      menuId: DAILY_MENU_ID,
      type: 'pemasukan',
      date: `${year}-${pad(1)}-18`,
      year,
      month: 1,
      referenceNo: `TIKI-PLW-${year}-0101`,
      category: 'Pemasukan Tikiku',
      description: 'TIKIKU',
      amount: 14850000,
      branch: DEFAULT_BRANCH,
      paymentMethod: 'Tunai / Kas',
      status: 'terverifikasi',
      notes: 'Rekap setoran aplikasi TIKIKU cabang Palu.',
    },
    {
      id: `demo_${year}_02`,
      menuId: DAILY_MENU_ID,
      type: 'pengeluaran',
      date: `${year}-${pad(2)}-10`,
      year,
      month: 2,
      referenceNo: `TIKI-PLW-${year}-0204`,
      category: 'Bensin',
      description: 'BBM Operasional Kurir Kota Palu',
      amount: 2400000,
      branch: DEFAULT_BRANCH,
      paymentMethod: 'Tunai / Kas',
      status: 'terverifikasi',
      notes: 'Pengisian BBM armada pengantaran harian.',
    },
    {
      id: `demo_${year}_03`,
      menuId: DAILY_MENU_ID,
      type: 'pemasukan',
      date: `${year}-${pad(3)}-22`,
      year,
      month: 3,
      referenceNo: `TIKI-PLW-${year}-0312`,
      category: 'Pemasukan Pengiriman Corporate',
      description: 'PENGIRIMAN CORPORATE',
      amount: 21500000,
      branch: DEFAULT_BRANCH,
      paymentMethod: 'Transfer Bank',
      status: 'terverifikasi',
      notes: 'Pelunasan invoice pengiriman korporat.',
    },
    {
      id: `demo_${year}_04`,
      menuId: DAILY_MENU_ID,
      type: 'pengeluaran',
      date: `${year}-${pad(4)}-14`,
      year,
      month: 4,
      referenceNo: `TIKI-PLW-${year}-0407`,
      category: 'Pengiriman Outgo',
      description: 'Biaya Pengiriman Outgo Bandara',
      amount: 6420000,
      branch: DEFAULT_BRANCH,
      paymentMethod: 'Transfer Bank',
      status: 'terverifikasi',
      notes: 'Manifest keluar kargo udara.',
    },
    {
      id: `demo_${year}_05`,
      menuId: DAILY_MENU_ID,
      type: 'pemasukan',
      date: `${year}-${pad(5)}-27`,
      year,
      month: 5,
      referenceNo: `TIKI-PLW-${year}-0519`,
      category: 'Modal',
      description: 'MODAL',
      amount: 10000000,
      branch: DEFAULT_BRANCH,
      paymentMethod: 'Tunai / Kas',
      status: 'terverifikasi',
      notes: 'Modal kas awal operasional.',
    },
    {
      id: `demo_${year}_06`,
      menuId: DAILY_MENU_ID,
      type: 'pengeluaran',
      date: `${year}-${pad(6)}-12`,
      year,
      month: 6,
      referenceNo: `TIKI-PLW-${year}-0605`,
      category: 'Sub Agen',
      description: 'Komisi Sub Agen Palu Selatan',
      amount: 3500000,
      branch: DEFAULT_BRANCH,
      paymentMethod: 'Transfer Bank',
      status: 'tercatat',
      notes: 'Pembagian komisi pengiriman sub agen.',
    },
    {
      id: `demo_${year}_07`,
      menuId: DAILY_MENU_ID,
      type: 'pengeluaran',
      date: `${year}-${pad(7)}-19`,
      year,
      month: 7,
      referenceNo: `TIKI-PLW-${year}-0711`,
      category: 'Penerusan Langsung',
      description: 'Biaya Penerusan Langsung Luar Kota',
      amount: 4250000,
      branch: DEFAULT_BRANCH,
      paymentMethod: 'Tunai / Kas',
      status: 'tercatat',
      notes: 'Penerusan paket rute Sulawesi Tengah.',
    },
    {
      id: `demo_${year}_08`,
      menuId: DAILY_MENU_ID,
      type: 'pengeluaran',
      date: `${year}-${pad(8)}-21`,
      year,
      month: 8,
      referenceNo: `TIKI-PLW-${year}-0815`,
      category: 'Uang Makan',
      description: 'UANG MAKAN',
      amount: 1800000,
      branch: DEFAULT_BRANCH,
      paymentMethod: 'Tunai / Kas',
      status: 'tercatat',
      notes: 'Uang makan tim operasional cabang.',
    },
    {
      id: `demo_${year}_09`,
      menuId: DAILY_MENU_ID,
      type: 'pengeluaran',
      date: `${year}-${pad(9)}-24`,
      year,
      month: 9,
      referenceNo: `TIKI-PLW-${year}-0920`,
      category: 'Sedekah',
      description: 'SEDEKAH',
      amount: 750000,
      branch: DEFAULT_BRANCH,
      paymentMethod: 'Tunai / Kas',
      status: 'terverifikasi',
      notes: 'Sedekah rutin cabang.',
    },
    {
      id: `demo_${year}_10`,
      menuId: DAILY_MENU_ID,
      type: 'pengeluaran',
      date: `${year}-${pad(10)}-16`,
      year,
      month: 10,
      referenceNo: `TIKI-PLW-${year}-1008`,
      category: 'Lain-lain',
      description: 'ATK & Perlengkapan Packing Cabang',
      amount: 1350000,
      branch: DEFAULT_BRANCH,
      paymentMethod: 'Tunai / Kas',
      status: 'pending',
      notes: 'Lakban, kertas thermal, dan plastik resi.',
    },
  ];
}
