import { Fragment, useEffect, useMemo, useState, type KeyboardEvent } from 'react';
import {
  Building2,
  Plus,
  Download,
  Printer,
  Search,
  CheckCircle2,
  Clock,
  Trash2,
  Lock,
  Loader2,
  Check,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  CalendarDays,
  CalendarRange,
  ListOrdered,
  FileSpreadsheet,
  FileText,
  ArrowRight,
  PackageCheck,
  ScanBarcode,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  DAILY_MENU_ID,
  DEFAULT_BRANCH,
  MONTH_NAMES_ID,
  TIKI_SERVICE_OPTIONS,
  type CorporateCompany,
  type CorporateDiscRate,
  type FinancialTransaction,
  type TransactionStatus,
} from '../types/finance';
import {
  formatDateID,
  formatDateTimeWithTzID,
  formatRupiah,
  getTodayISO,
} from '../lib/formatters';
import { isCorporateTransaction } from '../lib/tikikuBreakdown';
import { downloadCorporateReportAsJpg } from '../lib/summaryReportJpg';
import {
  downloadAllCorporateBillingDocs,
  downloadInvoiceCorporateXlsx,
  downloadSuratTagihanDocx,
} from '../lib/corporateDocs';
import type {
  CorporateCompanyPayload,
  TransactionInputPayload,
} from '../lib/firestoreService';
import {
  computeCorpCharge,
  extractCorpExtra,
  formatCorpDocNumbers,
  getSuggestedDocSeq,
  recordUsedDocSeq,
} from '../lib/corpExtra';
import { CorporateCompaniesModal } from './CorporateCompaniesModal';
import { BarcodeSvg } from './BarcodeSvg';
import { RupiahCell } from './RupiahCell';
import { getActiveHolidayTheme } from '../lib/holidayTheme';
import { getHolidayTitleFontClass } from '../lib/mascotAssets';

interface CorporateViewProps {
  selectedYear: number;
  selectedMonth: number;
  selectedDate: string;
  onChangeDate: (isoDate: string) => void;
  onOpenDailyReport: () => void;
  transactions: FinancialTransaction[];
  companies: CorporateCompany[];
  currentUserId: string;
  defaultBranch: string;
  isAdmin: boolean;
  onCreateCompany: (payload: CorporateCompanyPayload) => Promise<CorporateCompany>;
  onUpdateCompany: (companyId: string, payload: CorporateCompanyPayload) => Promise<void>;
  onDeleteCompany: (companyId: string) => Promise<void>;
  onCreateRow: (payload: TransactionInputPayload, customId?: string) => Promise<void>;
  onUpdateRow: (txId: string, payload: TransactionInputPayload) => Promise<void>;
  onDeleteRow: (tx: FinancialTransaction) => Promise<void>;
  onUpdateStatus: (txId: string, status: TransactionStatus) => Promise<void>;
}

type ViewMode = 'daily' | 'company' | 'monthly' | 'all';
type StatusFilter = 'all' | 'unpaid' | 'paid';

interface CorpDraft {
  date: string;
  description: string;
  companyId: string;
  resi: string;
  refNo: string;
  puNo: string;
  recipient: string;
  destination: string;
  serviceType: string;
  weightKg: string;
  pcs: string;
  grossCost: string;
  surcharge: string;
  packing: string;
  insurance: string;
  discRate: CorporateDiscRate;
}

function shiftDateISO(iso: string, deltaDays: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + deltaDays);
  const ny = dt.getFullYear();
  const nm = String(dt.getMonth() + 1).padStart(2, '0');
  const nd = String(dt.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

function parseDigits(str: string): number {
  const cleaned = str.replace(/[^\d]/g, '');
  return cleaned ? Number(cleaned) : 0;
}

function parseWeight(str: string): number {
  const normalized = str.replace(',', '.').replace(/[^\d.]/g, '');
  const n = Number(normalized);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

function formatInputDigits(str: string): string {
  const num = parseDigits(str);
  return num > 0 ? num.toLocaleString('id-ID') : '';
}

function formatSlashShort(iso: string): string {
  if (!iso || iso.length < 10) return iso;
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

function parsePrintDate(iso: string): Date {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return new Date();
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function inferDiscRate(tx: FinancialTransaction): CorporateDiscRate {
  if ((tx.disc10 || 0) > 0) return '10';
  if ((tx.disc5 || 0) > 0) return '5';
  return 'none';
}

function toDraft(tx: FinancialTransaction): CorpDraft {
  const extra = extractCorpExtra(tx);
  const gross =
    tx.grossCost !== undefined && tx.grossCost > 0
      ? tx.grossCost
      : Math.max(
          0,
          tx.amount + (tx.disc5 || 0) + (tx.disc10 || 0) - extra.surcharge - extra.packing - extra.insurance
        );
  return {
    date: tx.date,
    description: tx.description,
    companyId: tx.companyId || '',
    resi: tx.resi || tx.referenceNo || '',
    refNo: extra.refNo,
    puNo: extra.puNo,
    recipient: tx.recipient || '',
    destination: tx.destination || '',
    serviceType: tx.serviceType || 'REG',
    weightKg: tx.weightKg !== undefined && tx.weightKg > 0 ? String(tx.weightKg) : '1',
    pcs: tx.pcs !== undefined && tx.pcs > 0 ? String(tx.pcs) : '1',
    grossCost: String(Math.round(gross)),
    surcharge: extra.surcharge > 0 ? String(extra.surcharge) : '',
    packing: extra.packing > 0 ? String(extra.packing) : '',
    insurance: extra.insurance > 0 ? String(extra.insurance) : '',
    discRate: inferDiscRate(tx),
  };
}

export function CorporateView({
  selectedYear,
  selectedMonth,
  selectedDate,
  onChangeDate,
  onOpenDailyReport,
  transactions,
  companies,
  currentUserId,
  defaultBranch,
  isAdmin,
  onCreateCompany,
  onUpdateCompany,
  onDeleteCompany,
  onCreateRow,
  onUpdateRow,
  onDeleteRow,
  onUpdateStatus,
}: CorporateViewProps) {
  const holidayTheme = useMemo(() => getActiveHolidayTheme(), []);
  const titleFontClass = getHolidayTitleFontClass(holidayTheme);
  const [viewMode, setViewMode] = useState<ViewMode>('daily');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [monthFilter, setMonthFilter] = useState<number>(0); // 0 = all months
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedCompanyKey, setExpandedCompanyKey] = useState<string | null>(null);

  // Registered company modal
  const [companyModalOpen, setCompanyModalOpen] = useState(false);
  const [companyModalMode, setCompanyModalMode] = useState<'list' | 'new'>('list');

  // Billing export panel state (with date/sequence template & real Code 128 barcode preview)
  const [billingCompanyKey, setBillingCompanyKey] = useState<string>('');
  const [billingMonth, setBillingMonth] = useState<number>(selectedMonth);
  const [docPrintDateISO, setDocPrintDateISO] = useState<string>(getTodayISO());
  const [docSeq, setDocSeq] = useState<number>(() => getSuggestedDocSeq(new Date()));
  const [customInvNo, setCustomInvNo] = useState<string>('');
  const [customRecNo, setCustomRecNo] = useState<string>('');
  const [customLetterNo, setCustomLetterNo] = useState<string>('');
  const [showBarcodePreview, setShowBarcodePreview] = useState(true);
  const [barcodePrintModalOpen, setBarcodePrintModalOpen] = useState(false);
  const [exportingDoc, setExportingDoc] = useState<'all' | 'surat' | 'invoice' | 'jpg' | null>(null);

  // Draft editing state
  const [drafts, setDrafts] = useState<Record<string, CorpDraft>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [confirmDeleteTx, setConfirmDeleteTx] = useState<FinancialTransaction | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Add new corporate shipment row (Per Hari — fields needed for Surat Tagihan & Invoice)
  const [newCompanyName, setNewCompanyName] = useState('');
  const [newCompanyId, setNewCompanyId] = useState('');
  const [newResi, setNewResi] = useState('');
  const [newRefNo, setNewRefNo] = useState('');
  const [newPuNo, setNewPuNo] = useState('');
  const [newRecipient, setNewRecipient] = useState('');
  const [newDestination, setNewDestination] = useState('PLW01.00');
  const [newServiceType, setNewServiceType] = useState<string>('REG');
  const [newWeightKg, setNewWeightKg] = useState('1');
  const [newPcs, setNewPcs] = useState('1');
  const [newGrossCost, setNewGrossCost] = useState('');
  const [newSurcharge, setNewSurcharge] = useState('');
  const [newPacking, setNewPacking] = useState('');
  const [newInsurance, setNewInsurance] = useState('');
  const [newDiscRate, setNewDiscRate] = useState<CorporateDiscRate>('none');
  const [addingNew, setAddingNew] = useState(false);

  useEffect(() => {
    setBillingMonth(selectedMonth);
  }, [selectedMonth]);

  // Refresh suggested sequence when print date month/year changes
  useEffect(() => {
    const dt = parsePrintDate(docPrintDateISO);
    setDocSeq(getSuggestedDocSeq(dt));
    setCustomInvNo('');
    setCustomRecNo('');
    setCustomLetterNo('');
  }, [docPrintDateISO.slice(0, 7)]);

  const activeDocNumbers = useMemo(() => {
    const dt = parsePrintDate(docPrintDateISO);
    const base = formatCorpDocNumbers(dt, docSeq, billingMonth);
    return {
      invNo: customInvNo.trim() || base.invNo,
      recNo: customRecNo.trim() || base.recNo,
      letterNo: customLetterNo.trim() || base.letterNo,
      base,
    };
  }, [docPrintDateISO, docSeq, billingMonth, customInvNo, customRecNo, customLetterNo]);

  const yearCorporateTxs = useMemo(() => {
    return transactions
      .filter((tx) => tx.year === selectedYear && isCorporateTransaction(tx))
      .sort(
        (a, b) =>
          b.date.localeCompare(a.date) ||
          (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0)
      );
  }, [transactions, selectedYear]);

  // Unified list of selectable company options (registered companies + legacy names)
  const companyOptionNames = useMemo(() => {
    const map = new Map<string, { key: string; name: string; company?: CorporateCompany }>();
    for (const c of companies) {
      map.set(c.name.trim().toLowerCase(), {
        key: c.name.trim().toLowerCase(),
        name: c.name,
        company: c,
      });
    }
    for (const tx of yearCorporateTxs) {
      const k = tx.description.trim().toLowerCase();
      if (!k) continue;
      if (!map.has(k)) {
        map.set(k, { key: k, name: tx.description.trim().toUpperCase() });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'id'));
  }, [companies, yearCorporateTxs]);

  // Auto-select first company for billing panel & daily input if empty
  useEffect(() => {
    if (!billingCompanyKey && companyOptionNames.length > 0) {
      setBillingCompanyKey(companyOptionNames[0].key);
    }
  }, [billingCompanyKey, companyOptionNames]);

  useEffect(() => {
    if (!newCompanyName && companies.length > 0) {
      setNewCompanyName(companies[0].name);
      setNewCompanyId(companies[0].id);
      setNewDiscRate(companies[0].defaultDiscRate || 'none');
    }
  }, [newCompanyName, companies]);

  useEffect(() => {
    setDrafts((prev) => {
      const next: Record<string, CorpDraft> = {};
      for (const tx of yearCorporateTxs) {
        next[tx.id] = savingId === tx.id && prev[tx.id] ? prev[tx.id] : toDraft(tx);
      }
      return next;
    });
  }, [yearCorporateTxs, savingId]);

  const showNotice = (msg: string) => {
    setNoticeMsg(msg);
    window.setTimeout(() => {
      setNoticeMsg((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  // Overall annual stats
  const yearSummary = useMemo(() => {
    let total = 0;
    let paid = 0;
    let unpaid = 0;
    let paidCount = 0;
    let unpaidCount = 0;
    let latestTx: FinancialTransaction | null = null;
    let latestMs = 0;

    for (const tx of yearCorporateTxs) {
      total += tx.amount;
      if (tx.status === 'terverifikasi') {
        paid += tx.amount;
        paidCount += 1;
      } else {
        unpaid += tx.amount;
        unpaidCount += 1;
      }
      const ms = tx.updatedAt?.toMillis?.() ?? tx.createdAt?.toMillis?.() ?? 0;
      if (ms >= latestMs) {
        latestMs = ms;
        latestTx = tx;
      }
    }

    return {
      total,
      paid,
      unpaid,
      paidCount,
      unpaidCount,
      count: yearCorporateTxs.length,
      latestTx,
    };
  }, [yearCorporateTxs]);

  // Daily filtered rows
  const dailyTxs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return yearCorporateTxs.filter((tx) => {
      if (tx.date !== selectedDate) return false;
      if (statusFilter === 'paid' && tx.status !== 'terverifikasi') return false;
      if (statusFilter === 'unpaid' && tx.status === 'terverifikasi') return false;
      if (!q) return true;
      return (
        tx.description.toLowerCase().includes(q) ||
        (tx.resi || tx.referenceNo || '').toLowerCase().includes(q) ||
        (tx.recipient || '').toLowerCase().includes(q) ||
        (tx.destination || '').toLowerCase().includes(q)
      );
    });
  }, [yearCorporateTxs, selectedDate, statusFilter, searchQuery]);

  const dailyTotals = useMemo(() => {
    let total = 0;
    let paid = 0;
    let unpaid = 0;
    let count = 0;
    let pcs = 0;
    let weightKg = 0;
    let shipment = 0;
    let surcharge = 0;
    let packing = 0;
    let insurance = 0;
    let disc = 0;
    for (const tx of yearCorporateTxs) {
      if (tx.date !== selectedDate) continue;
      const extra = extractCorpExtra(tx);
      const txDisc = (tx.disc5 || 0) + (tx.disc10 || 0);
      const txShipment =
        tx.grossCost !== undefined && tx.grossCost > 0
          ? tx.grossCost
          : Math.max(0, tx.amount + txDisc - extra.surcharge - extra.packing - extra.insurance);
      total += tx.amount;
      count += 1;
      pcs += tx.pcs !== undefined && tx.pcs > 0 ? tx.pcs : 1;
      weightKg += tx.weightKg !== undefined && tx.weightKg > 0 ? tx.weightKg : 1;
      shipment += txShipment;
      surcharge += extra.surcharge;
      packing += extra.packing;
      insurance += extra.insurance;
      disc += txDisc;
      if (tx.status === 'terverifikasi') paid += tx.amount;
      else unpaid += tx.amount;
    }
    return { total, paid, unpaid, count, pcs, weightKg, shipment, surcharge, packing, insurance, disc };
  }, [yearCorporateTxs, selectedDate]);

  const allFilteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return yearCorporateTxs.filter((tx) => {
      if (monthFilter > 0 && tx.month !== monthFilter) return false;
      if (statusFilter === 'paid' && tx.status !== 'terverifikasi') return false;
      if (statusFilter === 'unpaid' && tx.status === 'terverifikasi') return false;
      if (!q) return true;
      return (
        tx.description.toLowerCase().includes(q) ||
        (tx.resi || tx.referenceNo || '').toLowerCase().includes(q) ||
        (tx.recipient || '').toLowerCase().includes(q) ||
        (tx.destination || '').toLowerCase().includes(q) ||
        formatDateID(tx.date).toLowerCase().includes(q)
      );
    });
  }, [yearCorporateTxs, monthFilter, statusFilter, searchQuery]);

  const companyGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const map = new Map<
      string,
      {
        key: string;
        companyName: string;
        companyMeta?: CorporateCompany;
        total: number;
        paid: number;
        unpaid: number;
        count: number;
        pcs: number;
        lastDate: string;
        items: FinancialTransaction[];
      }
    >();

    for (const tx of yearCorporateTxs) {
      if (statusFilter === 'paid' && tx.status !== 'terverifikasi') continue;
      if (statusFilter === 'unpaid' && tx.status === 'terverifikasi') continue;
      if (
        q &&
        !tx.description.toLowerCase().includes(q) &&
        !(tx.resi || tx.referenceNo || '').toLowerCase().includes(q) &&
        !(tx.recipient || '').toLowerCase().includes(q)
      ) {
        continue;
      }
      const key = tx.description.trim().toLowerCase();
      const companyMeta = companies.find((c) => c.name.trim().toLowerCase() === key);
      const existing = map.get(key);
      const isPaid = tx.status === 'terverifikasi';
      const txPcs = tx.pcs !== undefined && tx.pcs > 0 ? tx.pcs : 1;
      if (!existing) {
        map.set(key, {
          key,
          companyName: companyMeta?.name || tx.description.trim().toUpperCase(),
          companyMeta,
          total: tx.amount,
          paid: isPaid ? tx.amount : 0,
          unpaid: isPaid ? 0 : tx.amount,
          count: 1,
          pcs: txPcs,
          lastDate: tx.date,
          items: [tx],
        });
      } else {
        existing.total += tx.amount;
        if (isPaid) existing.paid += tx.amount;
        else existing.unpaid += tx.amount;
        existing.count += 1;
        existing.pcs += txPcs;
        if (tx.date > existing.lastDate) existing.lastDate = tx.date;
        existing.items.push(tx);
      }
    }

    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [yearCorporateTxs, companies, statusFilter, searchQuery]);

  const monthlyGroups = useMemo(() => {
    const rows = MONTH_NAMES_ID.map((name, i) => ({
      monthIndex: i + 1,
      monthName: name,
      total: 0,
      paid: 0,
      unpaid: 0,
      count: 0,
      pcs: 0,
    }));
    for (const tx of yearCorporateTxs) {
      if (statusFilter === 'paid' && tx.status !== 'terverifikasi') continue;
      if (statusFilter === 'unpaid' && tx.status === 'terverifikasi') continue;
      const idx = tx.month - 1;
      if (idx >= 0 && idx < 12) {
        rows[idx].total += tx.amount;
        rows[idx].count += 1;
        rows[idx].pcs += tx.pcs !== undefined && tx.pcs > 0 ? tx.pcs : 1;
        if (tx.status === 'terverifikasi') rows[idx].paid += tx.amount;
        else rows[idx].unpaid += tx.amount;
      }
    }
    return rows;
  }, [yearCorporateTxs, statusFilter]);

  // Billing panel target company & month transactions
  const billingTarget = useMemo(() => {
    const option = companyOptionNames.find((o) => o.key === billingCompanyKey);
    const txs = option
      ? yearCorporateTxs.filter(
          (tx) =>
            tx.month === billingMonth &&
            tx.description.trim().toLowerCase() === option.key
        )
      : [];
    const total = txs.reduce((s, tx) => s + tx.amount, 0);
    const pcs = txs.reduce((s, tx) => s + (tx.pcs && tx.pcs > 0 ? tx.pcs : 1), 0);
    const gross = txs.reduce((s, tx) => {
      const extra = extractCorpExtra(tx);
      const txDisc = (tx.disc5 || 0) + (tx.disc10 || 0);
      const baseShipment =
        tx.grossCost && tx.grossCost > 0
          ? tx.grossCost
          : Math.max(0, tx.amount + txDisc - extra.surcharge - extra.packing - extra.insurance);
      return s + baseShipment + extra.surcharge + extra.packing + extra.insurance;
    }, 0);
    const disc = txs.reduce((s, tx) => s + (tx.disc5 || 0) + (tx.disc10 || 0), 0);
    return {
      option,
      txs,
      total,
      pcs,
      gross,
      disc,
    };
  }, [companyOptionNames, billingCompanyKey, billingMonth, yearCorporateTxs]);

  const handleSelectNewCompany = (value: string) => {
    if (value === '__REGISTER_NEW__') {
      setCompanyModalMode('new');
      setCompanyModalOpen(true);
      return;
    }
    const found = companies.find((c) => c.name === value);
    setNewCompanyName(value);
    setNewCompanyId(found?.id || '');
    if (found) {
      setNewDiscRate(found.defaultDiscRate || 'none');
    }
  };

  const handleAddShipment = async () => {
    const cleanCompany = newCompanyName.trim().toUpperCase();
    const shipmentVal = parseDigits(newGrossCost);
    const surchargeVal = parseDigits(newSurcharge);
    const packingVal = parseDigits(newPacking);
    const insuranceVal = parseDigits(newInsurance);
    if (!cleanCompany) {
      setErrorMsg('Pilih atau daftarkan nama perusahaan terlebih dahulu.');
      return;
    }
    if (shipmentVal <= 0 && surchargeVal <= 0 && packingVal <= 0 && insuranceVal <= 0) {
      setErrorMsg('Isi nominal Shipment (Rp) lebih dari 0.');
      return;
    }

    const calc = computeCorpCharge({
      shipment: shipmentVal,
      surcharge: surchargeVal,
      packing: packingVal,
      insurance: insuranceVal,
      discRate: newDiscRate,
    });
    if (calc.totalCharge <= 0) {
      setErrorMsg('Total Charge harus lebih dari 0.');
      return;
    }

    setAddingNew(true);
    setErrorMsg(null);
    try {
      const cleanResi = newResi.trim();
      const cleanRefNo = newRefNo.trim();
      const cleanPuNo = newPuNo.trim();
      const cleanRecipient = newRecipient.trim().toUpperCase();
      await onCreateRow({
        menuId: DAILY_MENU_ID,
        type: 'pemasukan',
        date: selectedDate,
        referenceNo: cleanResi,
        category: 'Pengiriman Corporate',
        description: cleanCompany,
        amount: calc.totalCharge,
        branch: defaultBranch || DEFAULT_BRANCH,
        paymentMethod: 'Tempo Korporat',
        status: 'pending',
        notes: cleanRecipient,
        companyId: newCompanyId,
        resi: cleanResi,
        refNo: cleanRefNo,
        puNo: cleanPuNo,
        recipient: cleanRecipient,
        destination: newDestination.trim().toUpperCase(),
        serviceType: newServiceType.toUpperCase(),
        weightKg: parseWeight(newWeightKg),
        pcs: Math.max(1, parseDigits(newPcs) || 1),
        grossCost: calc.shipment,
        surcharge: calc.surcharge,
        packing: calc.packing,
        insurance: calc.insurance,
        disc5: calc.disc5,
        disc10: calc.disc10,
      });
      setNewResi('');
      setNewRefNo('');
      setNewPuNo('');
      setNewRecipient('');
      setNewWeightKg('1');
      setNewPcs('1');
      setNewGrossCost('');
      setNewSurcharge('');
      setNewPacking('');
      setNewInsurance('');
    } catch {
      setErrorMsg('Gagal menyimpan pengiriman corporate. Periksa koneksi Anda.');
    } finally {
      setAddingNew(false);
    }
  };

  const updateDraft = (txId: string, patch: Partial<CorpDraft>) => {
    setDrafts((prev) => {
      const base = prev[txId];
      if (!base) return prev;
      return { ...prev, [txId]: { ...base, ...patch } };
    });
  };

  const commitRow = async (tx: FinancialTransaction, override?: Partial<CorpDraft>) => {
    const canEdit = isAdmin || tx.status !== 'terverifikasi';
    if (!canEdit) return;
    const base = drafts[tx.id] || toDraft(tx);
    const d = override ? { ...base, ...override } : base;

    const cleanCompany = d.description.trim().toUpperCase();
    const shipmentVal = parseDigits(d.grossCost);
    const surchargeVal = parseDigits(d.surcharge);
    const packingVal = parseDigits(d.packing);
    const insuranceVal = parseDigits(d.insurance);
    if (!cleanCompany || (shipmentVal <= 0 && surchargeVal <= 0 && packingVal <= 0 && insuranceVal <= 0)) {
      return;
    }

    const calc = computeCorpCharge({
      shipment: shipmentVal,
      surcharge: surchargeVal,
      packing: packingVal,
      insurance: insuranceVal,
      discRate: d.discRate,
    });
    const weightVal = parseWeight(d.weightKg);
    const pcsVal = Math.max(1, parseDigits(d.pcs) || 1);
    const cleanResi = d.resi.trim();
    const cleanRefNo = d.refNo.trim();
    const cleanPuNo = d.puNo.trim();
    const cleanRecipient = d.recipient.trim().toUpperCase();
    const cleanDest = d.destination.trim().toUpperCase();
    const cleanSvc = d.serviceType.trim().toUpperCase();

    const prevExtra = extractCorpExtra(tx);
    const unchanged =
      d.date === tx.date &&
      cleanCompany === tx.description.trim().toUpperCase() &&
      calc.totalCharge === tx.amount &&
      cleanResi === (tx.resi || tx.referenceNo || '') &&
      cleanRefNo === prevExtra.refNo &&
      cleanPuNo === prevExtra.puNo &&
      cleanRecipient === (tx.recipient || '') &&
      cleanDest === (tx.destination || '') &&
      cleanSvc === (tx.serviceType || 'REG') &&
      weightVal === (tx.weightKg ?? 1) &&
      pcsVal === (tx.pcs ?? 1) &&
      calc.surcharge === prevExtra.surcharge &&
      calc.packing === prevExtra.packing &&
      calc.insurance === prevExtra.insurance &&
      calc.disc5 === (tx.disc5 ?? 0) &&
      calc.disc10 === (tx.disc10 ?? 0);

    if (unchanged) return;

    setSavingId(tx.id);
    setErrorMsg(null);
    try {
      await onUpdateRow(tx.id, {
        menuId: tx.menuId || DAILY_MENU_ID,
        type: 'pemasukan',
        date: d.date,
        referenceNo: cleanResi,
        category: 'Pengiriman Corporate',
        description: cleanCompany,
        amount: calc.totalCharge,
        branch: tx.branch || defaultBranch || DEFAULT_BRANCH,
        paymentMethod: 'Tempo Korporat',
        status: tx.status,
        notes: cleanRecipient,
        companyId: d.companyId || tx.companyId || '',
        resi: cleanResi,
        refNo: cleanRefNo,
        puNo: cleanPuNo,
        recipient: cleanRecipient,
        destination: cleanDest,
        serviceType: cleanSvc,
        weightKg: weightVal,
        pcs: pcsVal,
        grossCost: calc.shipment,
        surcharge: calc.surcharge,
        packing: calc.packing,
        insurance: calc.insurance,
        disc5: calc.disc5,
        disc10: calc.disc10,
      });
      setSavedId(tx.id);
      window.setTimeout(() => {
        setSavedId((prev) => (prev === tx.id ? null : prev));
      }, 1500);
    } catch {
      setErrorMsg('Gagal memperbarui baris pengiriman corporate.');
    } finally {
      setSavingId(null);
    }
  };

  const handleTogglePaid = async (tx: FinancialTransaction) => {
    if (!isAdmin) return;
    const nextStatus: TransactionStatus =
      tx.status === 'terverifikasi' ? 'pending' : 'terverifikasi';
    setSavingId(tx.id);
    setErrorMsg(null);
    try {
      await onUpdateStatus(tx.id, nextStatus);
    } catch {
      setErrorMsg('Gagal mengubah status pembayaran.');
    } finally {
      setSavingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteTx) return;
    setDeletingId(confirmDeleteTx.id);
    setErrorMsg(null);
    try {
      await onDeleteRow(confirmDeleteTx);
      setConfirmDeleteTx(null);
    } catch {
      setErrorMsg('Gagal menghapus baris pengiriman.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleExportBillingDoc = async (
    kind: 'all' | 'surat' | 'invoice',
    overrideCompanyKey?: string
  ) => {
    const key = overrideCompanyKey || billingCompanyKey;
    const opt = companyOptionNames.find((o) => o.key === key);
    if (!opt) {
      setErrorMsg('Pilih perusahaan terlebih dahulu untuk mengunduh dokumen tagihan.');
      return;
    }

    const companyTxs = yearCorporateTxs.filter(
      (tx) =>
        tx.month === billingMonth && tx.description.trim().toLowerCase() === opt.key
    );
    const companyInfo = opt.company || {
      name: opt.name,
      customerId: '-',
      address: '-',
      province: 'SULAWESI TENGAH',
      phone: '-',
      contractNo: '-',
    };

    const printDate = parsePrintDate(docPrintDateISO);
    const payload = {
      company: companyInfo,
      year: selectedYear,
      month: billingMonth,
      transactions: companyTxs,
      letterDate: printDate,
      docSeq,
      customInvNo: activeDocNumbers.invNo,
      customRecNo: activeDocNumbers.recNo,
      customLetterNo: activeDocNumbers.letterNo,
    };

    setExportingDoc(kind);
    setErrorMsg(null);
    try {
      if (kind === 'all') {
        await downloadAllCorporateBillingDocs(payload);
        showNotice(
          `2 file tagihan (${activeDocNumbers.invNo} · ${opt.name}) berhasil diunduh dengan barcode scannable.`
        );
      } else if (kind === 'surat') {
        const f = await downloadSuratTagihanDocx(payload);
        showNotice(`Word berhasil diunduh: ${f}`);
      } else {
        const f = await downloadInvoiceCorporateXlsx(payload);
        showNotice(`Excel Invoice (${activeDocNumbers.invNo}) berhasil diunduh.`);
      }
      // Auto-advance sequence counter after successful billing export
      if (!customInvNo.trim() && !customRecNo.trim()) {
        recordUsedDocSeq(printDate, docSeq);
        setDocSeq((prev) => Math.min(9999, prev + 1));
      }
    } catch {
      setErrorMsg('Gagal membuat dokumen tagihan. Silakan coba lagi.');
    } finally {
      setExportingDoc(null);
    }
  };

  const handleExportJPG = async () => {
    setExportingDoc('jpg');
    setErrorMsg(null);
    try {
      const targetRows = viewMode === 'daily' ? dailyTxs : allFilteredRows;
      const nowD = new Date();
      const themeDateISO =
        viewMode === 'daily'
          ? selectedDate
          : monthFilter > 0 &&
              !(selectedYear === nowD.getFullYear() && monthFilter === nowD.getMonth() + 1)
            ? `${selectedYear}-${String(monthFilter).padStart(2, '0')}-15`
            : selectedYear !== nowD.getFullYear()
              ? `${selectedYear}-06-15`
              : undefined;
      await downloadCorporateReportAsJpg({
        year: selectedYear,
        themeDateISO,
        filterLabel:
          viewMode === 'daily'
            ? `Harian (${formatDateID(selectedDate)})`
            : `${monthFilter > 0 ? MONTH_NAMES_ID[monthFilter - 1] : 'Semua Bulan'} ${selectedYear}`,
        rows: targetRows.map((tx, idx) => ({
          no: idx + 1,
          dateLabel: formatDateID(tx.date),
          description: `${tx.description}${tx.resi ? ` · ${tx.resi}` : ''}`,
          amount: tx.amount,
          isPaid: tx.status === 'terverifikasi',
          notes: tx.notes || '',
          updatedLabel: formatDateTimeWithTzID(
            tx.updatedAt || tx.createdAt,
            tx.updatedTzId,
            tx.updatedTz
          ),
        })),
        totalAmount: targetRows.reduce((s, r) => s + r.amount, 0),
        paidAmount: targetRows
          .filter((r) => r.status === 'terverifikasi')
          .reduce((s, r) => s + r.amount, 0),
        unpaidAmount: targetRows
          .filter((r) => r.status !== 'terverifikasi')
          .reduce((s, r) => s + r.amount, 0),
        latestUpdateLabel: yearSummary.latestTx
          ? formatDateTimeWithTzID(
              yearSummary.latestTx.updatedAt || yearSummary.latestTx.createdAt,
              yearSummary.latestTx.updatedTzId,
              yearSummary.latestTx.updatedTz
            )
          : '',
        latestUpdatedBy: yearSummary.latestTx
          ? yearSummary.latestTx.updatedByName || yearSummary.latestTx.createdByName
          : '',
      });
    } finally {
      setExportingDoc(null);
    }
  };

  const onEnterKey = (e: KeyboardEvent<HTMLInputElement>, fn: () => void) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.currentTarget.blur();
      fn();
    }
  };

  const newPreview = computeCorpCharge({
    shipment: parseDigits(newGrossCost),
    surcharge: parseDigits(newSurcharge),
    packing: parseDigits(newPacking),
    insurance: parseDigits(newInsurance),
    discRate: newDiscRate,
  });

  const renderStatusButton = (tx: FinancialTransaction) => {
    const isPaid = tx.status === 'terverifikasi';
    if (!isAdmin) {
      return (
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold whitespace-nowrap ${
            isPaid ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
          }`}
        >
          {isPaid ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
          {isPaid ? 'Lunas' : 'Tempo'}
        </span>
      );
    }
    return (
      <button
        type="button"
        onClick={() => void handleTogglePaid(tx)}
        disabled={savingId === tx.id}
        title={isPaid ? 'Klik untuk ubah ke Belum Dibayar' : 'Klik untuk tandai Lunas'}
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50 ${
          isPaid
            ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
            : 'bg-amber-100 text-amber-800 hover:bg-amber-200'
        }`}
      >
        {isPaid ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
        {isPaid ? 'Lunas' : 'Tempo'}
      </button>
    );
  };

  const renderShipmentRows = (rows: FinancialTransaction[]) =>
    rows.map((tx, idx) => {
      const d = drafts[tx.id] || toDraft(tx);
      const isPaid = tx.status === 'terverifikasi';
      const canEdit = isAdmin || !isPaid;
      const canDelete = isAdmin || (!isPaid && tx.createdBy === currentUserId);
      const calc = computeCorpCharge({
        shipment: parseDigits(d.grossCost),
        surcharge: parseDigits(d.surcharge),
        packing: parseDigits(d.packing),
        insurance: parseDigits(d.insurance),
        discRate: d.discRate,
      });

      return (
        <tr
          key={tx.id}
          className={
            isPaid ? 'bg-emerald-50/30 hover:bg-emerald-50/50' : 'hover:bg-amber-50/30'
          }
        >
          <td className="px-2 py-1.5 text-center font-mono text-[11px] text-slate-500 border-r border-slate-100">
            {idx + 1}
          </td>
          <td className="px-1.5 py-1.5 border-r border-slate-100">
            {canEdit ? (
              <select
                value={d.description}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === '__REGISTER_NEW__') {
                    setCompanyModalMode('new');
                    setCompanyModalOpen(true);
                    return;
                  }
                  const found = companies.find((c) => c.name === val);
                  const patch: Partial<CorpDraft> = {
                    description: val,
                    companyId: found?.id || '',
                    ...(found ? { discRate: found.defaultDiscRate || 'none' } : {}),
                  };
                  updateDraft(tx.id, patch);
                  void commitRow(tx, patch);
                }}
                aria-label="Pilih perusahaan"
                className="w-full px-1.5 py-1 text-[11px] font-semibold text-slate-900 bg-transparent border border-transparent hover:border-slate-300 focus:border-[#0040C0] focus:bg-white rounded focus:outline-none cursor-pointer truncate"
              >
                {!companyOptionNames.some(
                  (o) => o.name.toLowerCase() === d.description.toLowerCase()
                ) && <option value={d.description}>{d.description}</option>}
                {companyOptionNames.map((o) => (
                  <option key={o.key} value={o.name}>
                    {o.name}
                  </option>
                ))}
                <option value="__REGISTER_NEW__">+ Daftarkan Perusahaan Baru...</option>
              </select>
            ) : (
              <span className="text-[11px] font-semibold text-slate-900 truncate block px-1">
                {d.description}
              </span>
            )}
          </td>
          <td className="px-1.5 py-1.5 border-r border-slate-100">
            {canEdit ? (
              <input
                type="text"
                value={d.resi}
                onChange={(e) => updateDraft(tx.id, { resi: e.target.value })}
                onBlur={() => void commitRow(tx)}
                onKeyDown={(e) => onEnterKey(e, () => void commitRow(tx))}
                placeholder="Tranck No"
                className="w-full px-1.5 py-1 text-[11px] font-mono text-slate-800 bg-transparent border border-transparent hover:border-slate-300 focus:border-[#0040C0] focus:bg-white rounded focus:outline-none"
              />
            ) : (
              <span className="text-[11px] font-mono text-slate-700 px-1">{d.resi || '—'}</span>
            )}
          </td>
          <td className="px-2 py-1.5 text-[11px] font-mono text-slate-700 border-r border-slate-100 whitespace-nowrap text-center">
            {formatSlashShort(tx.date)}
          </td>
          <td className="px-1.5 py-1.5 border-r border-slate-100">
            {canEdit ? (
              <input
                type="text"
                inputMode="numeric"
                value={d.pcs}
                onChange={(e) => updateDraft(tx.id, { pcs: e.target.value.replace(/[^\d]/g, '') })}
                onBlur={() => void commitRow(tx)}
                onKeyDown={(e) => onEnterKey(e, () => void commitRow(tx))}
                aria-label="Pcs"
                className="w-full px-1 py-1 text-[11px] font-mono text-center text-slate-800 bg-transparent border border-transparent hover:border-slate-300 focus:border-[#0040C0] focus:bg-white rounded focus:outline-none"
              />
            ) : (
              <span className="text-[11px] font-mono text-center block text-slate-700">
                {d.pcs}
              </span>
            )}
          </td>
          <td className="px-2 py-1.5 border-r border-slate-100">
            {canEdit ? (
              <input
                type="text"
                inputMode="numeric"
                value={formatInputDigits(d.grossCost)}
                onChange={(e) => updateDraft(tx.id, { grossCost: e.target.value })}
                onBlur={() => void commitRow(tx)}
                onKeyDown={(e) => onEnterKey(e, () => void commitRow(tx))}
                placeholder="0"
                aria-label="Tarif / Biaya"
                className="w-full px-1.5 py-1 text-[11px] font-mono text-right text-slate-800 bg-transparent border border-transparent hover:border-slate-300 focus:border-[#0040C0] focus:bg-white rounded focus:outline-none tabular-nums"
              />
            ) : (
              <div className="text-[11px] text-slate-700">
                <RupiahCell value={calc.shipment} />
              </div>
            )}
          </td>
          <td className="px-1.5 py-1.5 border-r border-slate-100 text-center">
            {canEdit ? (
              <select
                value={d.discRate}
                onChange={(e) => {
                  const rate = e.target.value as CorporateDiscRate;
                  updateDraft(tx.id, { discRate: rate });
                  void commitRow(tx, { discRate: rate });
                }}
                aria-label="Disc"
                className="w-full px-0.5 py-1 text-[11px] font-semibold text-slate-700 bg-transparent border border-transparent hover:border-slate-300 focus:border-[#0040C0] focus:bg-white rounded focus:outline-none cursor-pointer text-center"
              >
                <option value="none">0%</option>
                <option value="5">5%</option>
                <option value="10">10%</option>
              </select>
            ) : (
              <span className="text-[11px] font-semibold text-slate-600">
                {d.discRate === 'none' ? '—' : `${d.discRate}%`}
              </span>
            )}
          </td>
          <td
            className={`px-2 py-1.5 border-r border-slate-100 text-[11px] font-bold ${
              isPaid ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            <RupiahCell value={calc.totalCharge} />
          </td>
          <td className="px-1.5 py-1.5 border-r border-slate-100 text-center">
            {renderStatusButton(tx)}
          </td>
          <td className="px-1 py-1.5 text-center no-print">
            <div className="inline-flex items-center gap-0.5">
              {savingId === tx.id && (
                <Loader2 className="w-3 h-3 animate-spin text-[#0040C0]" />
              )}
              {savedId === tx.id && savingId !== tx.id && (
                <Check className="w-3 h-3 text-emerald-600" />
              )}
              {!canEdit && <Lock className="w-3 h-3 text-slate-400" />}
              {canDelete && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteTx(tx)}
                  title="Hapus baris"
                  className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </td>
        </tr>
      );
    });

  return (
    <Fragment>
      <div className={barcodePrintModalOpen ? 'space-y-4 print:hidden' : 'space-y-4'}>
      {/* Header Control Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-semibold text-amber-700">Pengiriman Corporate</span>
            <span aria-hidden="true">·</span>
            <span className="font-medium text-slate-700">{DEFAULT_BRANCH}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <Building2 className="w-3.5 h-3.5 text-slate-400" />
              {companies.length} perusahaan terdaftar
            </span>
          </div>
          <h2 className="text-xl font-bold text-slate-900">
            Pengiriman Corporate —{' '}
            {viewMode === 'daily' ? formatDateID(selectedDate) : `Tahun ${selectedYear}`}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
          {/* Date Picker */}
          <div className="inline-flex items-center rounded-lg border border-slate-300 bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => onChangeDate(shiftDateISO(selectedDate, -1))}
              className="p-2 text-slate-600 hover:bg-slate-100 cursor-pointer"
              aria-label="Hari sebelumnya"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <input
              type="date"
              min="1990-01-01"
              max={getTodayISO()}
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value && e.target.value <= getTodayISO()) onChangeDate(e.target.value);
              }}
              aria-label="Pilih tanggal pengiriman corporate"
              className="px-2 py-1.5 text-xs font-semibold text-slate-800 bg-transparent focus:outline-none cursor-pointer"
            />
            <button
              type="button"
              disabled={selectedDate >= getTodayISO()}
              onClick={() => {
                const next = shiftDateISO(selectedDate, 1);
                if (next <= getTodayISO()) onChangeDate(next);
              }}
              className="p-2 text-slate-600 hover:bg-slate-100 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              aria-label="Hari berikutnya"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => onChangeDate(getTodayISO())}
            className="px-2.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Hari Ini
          </button>

          <button
            type="button"
            onClick={() => {
              setCompanyModalMode('list');
              setCompanyModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-amber-600 hover:bg-amber-700 text-white cursor-pointer whitespace-nowrap"
          >
            <Building2 className="w-3.5 h-3.5" />
            Daftarkan Perusahaan
          </button>

          <button
            type="button"
            onClick={onOpenDailyReport}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#0040C0]" />
            Laporan Harian
          </button>

          <button
            type="button"
            disabled={exportingDoc !== null}
            onClick={() => void handleExportJPG()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            {exportingDoc === 'jpg' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            Unduh JPG
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak
          </button>
        </div>
      </div>

      {/* Feedback banners */}
      {errorMsg && (
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700 no-print">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span className="flex-1">{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-red-500 hover:text-red-800 font-bold cursor-pointer"
          >
            ×
          </button>
        </div>
      )}
      {noticeMsg && (
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 no-print">
          <PackageCheck className="w-4 h-4 shrink-0" />
          <span>{noticeMsg}</span>
        </div>
      )}

      {/* Contextual 4 KPI Cards */}
      {viewMode === 'daily' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-amber-50/60 border border-amber-200 rounded-xl px-4 py-3.5">
            <p className="text-xs font-medium text-amber-800">Tagihan Corporate (Piutang)</p>
            <p className="text-lg font-bold font-mono tabular-nums text-amber-700 mt-1">
              {formatRupiah(dailyTotals.unpaid)}
            </p>
            <p className="text-[11px] text-amber-800/80 mt-0.5 tabular-nums">
              {dailyTotals.paid > 0
                ? `Total: ${formatRupiah(dailyTotals.total)} · Lunas: ${formatRupiah(dailyTotals.paid)}`
                : `${dailyTotals.count} resi · ${dailyTotals.pcs} pcs`}
            </p>
          </div>
          <div className="bg-white border border-red-200/80 rounded-xl px-4 py-3.5">
            <p className="text-xs font-medium text-red-800">Belum Dibayar (Hari Ini)</p>
            <p className="text-lg font-bold font-mono tabular-nums text-[#DC2626] mt-1">
              {formatRupiah(dailyTotals.unpaid)}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">Menunggu pelunasan invoice</p>
          </div>
          <div className="bg-white border border-emerald-200/80 rounded-xl px-4 py-3.5">
            <p className="text-xs font-medium text-emerald-800">Sudah Dibayar (Hari Ini)</p>
            <p className="text-lg font-bold font-mono tabular-nums text-emerald-700 mt-1">
              {formatRupiah(dailyTotals.paid)}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Otomatis masuk Pemasukan Bulanan & Tahunan
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
            <p className="text-xs font-medium text-slate-500">Piutang Tahun {selectedYear}</p>
            <p className="text-lg font-bold font-mono tabular-nums text-[#002B7F] mt-1">
              {formatRupiah(yearSummary.unpaid)}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
              {yearSummary.count} pengiriman · Lunas: {formatRupiah(yearSummary.paid)}
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-amber-50/60 border border-amber-200 rounded-xl px-4 py-3.5">
            <p className="text-xs font-medium text-amber-800">Saldo Tagihan Corporate</p>
            <p className="text-lg font-bold font-mono tabular-nums text-amber-700 mt-1">
              {formatRupiah(yearSummary.unpaid)}
            </p>
            <p className="text-[11px] text-amber-800/80 mt-0.5 tabular-nums">
              {yearSummary.paid > 0
                ? `Piutang tersisa · Total: ${formatRupiah(yearSummary.total)}`
                : `Piutang belum dibayar (${selectedYear})`}
            </p>
          </div>
          <div className="bg-white border border-red-200/80 rounded-xl px-4 py-3.5">
            <p className="text-xs font-medium text-red-800">Belum Dibayar (Piutang)</p>
            <p className="text-lg font-bold font-mono tabular-nums text-[#DC2626] mt-1">
              {formatRupiah(yearSummary.unpaid)}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              {yearSummary.unpaidCount} pengiriman menunggu pelunasan
            </p>
          </div>
          <div className="bg-white border border-emerald-200/80 rounded-xl px-4 py-3.5">
            <p className="text-xs font-medium text-emerald-800">Sudah Dibayar (Lunas)</p>
            <p className="text-lg font-bold font-mono tabular-nums text-emerald-700 mt-1">
              {formatRupiah(yearSummary.paid)}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              {yearSummary.paidCount} lunas · masuk Pemasukan Bln & Thn
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
            <p className="text-xs font-medium text-slate-500">Total Pengiriman</p>
            <p className="text-lg font-bold font-mono tabular-nums text-[#002B7F] mt-1">
              {yearSummary.count} resi
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
              {companyGroups.length} perusahaan aktif
            </p>
          </div>
        </div>
      )}

      {/* View Mode Tabs + Filter Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'daily', label: 'Per Hari', icon: CalendarDays },
              { id: 'company', label: 'Per Perusahaan', icon: Building2 },
              { id: 'monthly', label: 'Per Bulan', icon: CalendarRange },
              { id: 'all', label: 'Semua Tagihan', icon: ListOrdered },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = viewMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setViewMode(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#002B7F] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {viewMode === 'all' && (
            <select
              value={monthFilter}
              onChange={(e) => setMonthFilter(Number(e.target.value))}
              aria-label="Filter bulan"
              className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 cursor-pointer"
            >
              <option value={0}>Semua Bulan</option>
              {MONTH_NAMES_ID.map((m, i) => (
                <option key={m} value={i + 1}>
                  {m} {selectedYear}
                </option>
              ))}
            </select>
          )}

          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            {(
              [
                { id: 'all', label: 'Semua Status' },
                { id: 'unpaid', label: 'Belum Dibayar' },
                { id: 'paid', label: 'Sudah Dibayar' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-md cursor-pointer transition-colors ${
                  statusFilter === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari resi / perusahaan / penerima..."
              className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:outline-none w-52"
            />
          </div>
        </div>
      </div>

      {/* ================= VIEW 1: PER HARI (Simplified for Surat Tagihan & Invoice) ================= */}
      {viewMode === 'daily' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Input Rincian Pengiriman Corporate — {formatDateID(selectedDate)}
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Kolom disederhanakan khusus untuk kebutuhan <strong>Surat Tagihan</strong> &amp; <strong>Invoice</strong>. Tersinkronisasi otomatis ke Laporan Harian, Bulanan &amp; Tahunan.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-xs border-collapse">
              <thead>
                <tr className="bg-[#002B7F] text-white font-semibold text-[11px]">
                  <th className="px-2 py-2.5 w-[42px] text-center border-r border-white/15">No</th>
                  <th className="px-2.5 py-2.5 min-w-[190px] text-left border-r border-white/15">Perusahaan</th>
                  <th className="px-2.5 py-2.5 w-[148px] text-left border-r border-white/15">No. Resi</th>
                  <th className="px-2 py-2.5 w-[98px] text-center border-r border-white/15">Tanggal</th>
                  <th className="px-2 py-2.5 w-[64px] text-center border-r border-white/15">Pcs</th>
                  <th className="px-2.5 py-2.5 w-[132px] text-right border-r border-white/15">Tarif / Biaya</th>
                  <th className="px-2 py-2.5 w-[74px] text-center border-r border-white/15">Disc</th>
                  <th className="px-2.5 py-2.5 w-[136px] text-right border-r border-white/15">Total Tagihan</th>
                  <th className="px-2 py-2.5 w-[92px] text-center border-r border-white/15">Status</th>
                  <th className="px-2 py-2.5 w-[64px] text-center no-print">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {renderShipmentRows(dailyTxs)}

                {dailyTxs.length === 0 && (
                  <tr>
                    <td colSpan={10} className="px-4 py-8 text-center text-slate-500 text-xs">
                      Belum ada pengiriman corporate pada tanggal <strong>{formatDateID(selectedDate)}</strong>. Tambahkan pengiriman menggunakan baris input di bawah.
                    </td>
                  </tr>
                )}

                {/* Add New Inline Row */}
                <tr className="bg-blue-50/60 border-t-2 border-blue-200 no-print">
                  <td className="px-2 py-2 text-center font-bold text-[#0040C0] border-r border-blue-100">
                    +
                  </td>
                  <td className="px-1.5 py-2 border-r border-blue-100">
                    <select
                      value={newCompanyName}
                      onChange={(e) => handleSelectNewCompany(e.target.value)}
                      aria-label="Pilih perusahaan baru"
                      className="w-full px-1.5 py-1.5 text-[11px] font-semibold rounded-md border border-blue-300 bg-white focus:border-[#0040C0] focus:outline-none cursor-pointer"
                    >
                      <option value="">-- Pilih Perusahaan --</option>
                      {companyOptionNames.map((o) => (
                        <option key={o.key} value={o.name}>
                          {o.name}
                        </option>
                      ))}
                      <option value="__REGISTER_NEW__">+ Daftarkan Perusahaan Baru...</option>
                    </select>
                  </td>
                  <td className="px-1.5 py-2 border-r border-blue-100">
                    <input
                      type="text"
                      value={newResi}
                      onChange={(e) => setNewResi(e.target.value)}
                      placeholder="600027xxxxxx"
                      aria-label="No. Resi"
                      className="w-full px-1.5 py-1.5 text-[11px] font-mono rounded-md border border-blue-200 bg-white focus:border-[#0040C0] focus:outline-none"
                    />
                  </td>
                  <td className="px-1.5 py-2 border-r border-blue-100 text-center font-mono text-[11px] text-slate-600 whitespace-nowrap">
                    {formatSlashShort(selectedDate)}
                  </td>
                  <td className="px-1.5 py-2 border-r border-blue-100">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={newPcs}
                      onChange={(e) => setNewPcs(e.target.value.replace(/[^\d]/g, ''))}
                      aria-label="Jumlah Pcs"
                      className="w-full px-1 py-1.5 text-[11px] font-mono text-center rounded-md border border-blue-200 bg-white focus:border-[#0040C0] focus:outline-none"
                    />
                  </td>
                  <td className="px-1.5 py-2 border-r border-blue-100">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={formatInputDigits(newGrossCost)}
                      onChange={(e) => setNewGrossCost(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleAddShipment();
                        }
                      }}
                      placeholder="0"
                      aria-label="Tarif / Biaya"
                      className="w-full px-1.5 py-1.5 text-[11px] font-mono text-right rounded-md border border-blue-300 bg-white focus:border-[#0040C0] focus:outline-none"
                    />
                  </td>
                  <td className="px-1.5 py-2 border-r border-blue-100">
                    <select
                      value={newDiscRate}
                      onChange={(e) => setNewDiscRate(e.target.value as CorporateDiscRate)}
                      aria-label="Diskon"
                      className="w-full px-0.5 py-1.5 text-[11px] font-semibold rounded-md border border-blue-200 bg-white focus:border-[#0040C0] focus:outline-none cursor-pointer"
                    >
                      <option value="none">0%</option>
                      <option value="5">5%</option>
                      <option value="10">10%</option>
                    </select>
                  </td>
                  <td className="px-2.5 py-2 border-r border-blue-100 text-[11px] font-bold text-[#002B7F]">
                    <RupiahCell value={newPreview.totalCharge} />
                  </td>
                  <td colSpan={2} className="px-2 py-2 text-center">
                    <button
                      type="button"
                      disabled={addingNew}
                      onClick={() => void handleAddShipment()}
                      className="w-full inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md bg-[#0040C0] hover:bg-[#002B7F] text-white disabled:opacity-60 cursor-pointer"
                    >
                      {addingNew ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Plus className="w-3.5 h-3.5" />
                      )}
                      Simpan
                    </button>
                  </td>
                </tr>
              </tbody>
              {dailyTxs.length > 0 && (
                <tfoot>
                  <tr className="bg-slate-100 border-t-2 border-slate-300 font-bold text-[11px]">
                    <td
                      colSpan={4}
                      className="px-3 py-2.5 text-right uppercase tracking-wide text-slate-700 border-r border-slate-200"
                    >
                      Total Hari Ini ({formatDateID(selectedDate)}) · {dailyTotals.count} resi
                    </td>
                    <td className="px-2 py-2.5 text-center font-mono text-slate-800 border-r border-slate-200">
                      {dailyTotals.pcs}
                    </td>
                    <td className="px-2.5 py-2.5 text-slate-800 border-r border-slate-200">
                      <RupiahCell value={dailyTotals.shipment} />
                    </td>
                    <td className="px-2 py-2.5 text-center text-emerald-700 border-r border-slate-200 text-[10px]">
                      {dailyTotals.disc > 0 ? `-${formatRupiah(dailyTotals.disc).replace('Rp ', '')}` : '—'}
                    </td>
                    <td className="px-2.5 py-2.5 text-amber-700 border-r border-slate-200">
                      <RupiahCell value={dailyTotals.total} />
                    </td>
                    <td colSpan={2} className="px-2 py-2.5 text-[10px] text-emerald-700">
                      Lunas: {formatRupiah(dailyTotals.paid)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}

      {/* ================= VIEW 2: PER PERUSAHAAN ================= */}
      {viewMode === 'company' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200">
            <h3 className="text-sm font-bold text-slate-900">
              Rekapitulasi per Perusahaan ({selectedYear})
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Klik nama perusahaan untuk melihat rincian pengiriman, atau klik Unduh 2 File untuk membuat paket tagihan bulan {MONTH_NAMES_ID[billingMonth - 1]} {selectedYear}.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-xs border-collapse">
              <thead>
                <tr className="bg-[#002B7F] text-white font-semibold">
                  <th className="text-left px-3 py-2.5 border-r border-white/15">Perusahaan</th>
                  <th className="text-center px-2 py-2.5 w-[90px] border-r border-white/15">Resi / PCS</th>
                  <th className="text-right px-2.5 py-2.5 w-[150px] border-r border-white/15">Sudah Dibayar</th>
                  <th className="text-right px-2.5 py-2.5 w-[150px] border-r border-white/15">Belum Dibayar</th>
                  <th className="text-right px-2.5 py-2.5 w-[150px] border-r border-white/15">Total Tagihan</th>
                  <th className="text-center px-2 py-2.5 w-[140px] no-print">Dokumen ({MONTH_NAMES_ID[billingMonth - 1].slice(0, 3)})</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {companyGroups.map((grp) => {
                  const expanded = expandedCompanyKey === grp.key;
                  return (
                    <Fragment key={grp.key}>
                      <tr className="hover:bg-slate-50">
                        <td
                          onClick={() => setExpandedCompanyKey(expanded ? null : grp.key)}
                          className="px-3 py-2.5 font-semibold text-slate-900 border-r border-slate-100 cursor-pointer"
                        >
                          <div className="flex items-center gap-2">
                            <ChevronDown
                              className={`w-4 h-4 text-slate-400 transition-transform ${
                                expanded ? 'rotate-180' : ''
                              }`}
                            />
                            <div>
                              <p>{grp.companyName}</p>
                              <p className="text-[10px] font-normal text-slate-500">
                                {grp.companyMeta?.customerId
                                  ? `ID: ${grp.companyMeta.customerId} · `
                                  : ''}
                                Terakhir: {formatDateID(grp.lastDate)}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-2 py-2.5 text-center font-mono text-slate-700 border-r border-slate-100">
                          {grp.count} / {grp.pcs}
                        </td>
                        <td className="px-2.5 py-2.5 text-emerald-700 font-semibold border-r border-slate-100">
                          <RupiahCell value={grp.paid} showZeroDash />
                        </td>
                        <td className="px-2.5 py-2.5 text-[#DC2626] font-semibold border-r border-slate-100">
                          <RupiahCell value={grp.unpaid} showZeroDash />
                        </td>
                        <td className="px-2.5 py-2.5 text-amber-700 font-bold border-r border-slate-100">
                          <RupiahCell value={grp.total} />
                        </td>
                        <td className="px-2 py-2.5 text-center no-print">
                          <button
                            type="button"
                            disabled={exportingDoc !== null}
                            onClick={() => {
                              setBillingCompanyKey(grp.key);
                              void handleExportBillingDoc('all', grp.key);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md bg-[#002B7F] hover:bg-[#0040C0] text-white cursor-pointer disabled:opacity-50"
                          >
                            <Download className="w-3 h-3" />
                            2 File
                          </button>
                        </td>
                      </tr>
                      {expanded && (
                        <tr className="bg-slate-50/70">
                          <td colSpan={6} className="p-3">
                            <div className="border border-slate-200 rounded-lg overflow-hidden bg-white">
                              <table className="w-full text-[11px] border-collapse">
                                <thead>
                                  <tr className="bg-slate-100 text-slate-700 font-semibold">
                                    <th className="px-2.5 py-1.5 text-left">Tanggal</th>
                                    <th className="px-2.5 py-1.5 text-left">No. Resi</th>
                                    <th className="px-2.5 py-1.5 text-center">Pcs</th>
                                    <th className="px-2.5 py-1.5 text-right">Tarif / Biaya</th>
                                    <th className="px-2.5 py-1.5 text-right">Total Tagihan</th>
                                    <th className="px-2.5 py-1.5 text-center">Status</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {grp.items.map((item) => (
                                    <tr key={item.id}>
                                      <td className="px-2.5 py-1.5 font-mono text-slate-600">
                                        {formatDateID(item.date)}
                                      </td>
                                      <td className="px-2.5 py-1.5 font-mono text-slate-800">
                                        {item.resi || item.referenceNo || '—'}
                                      </td>
                                      <td className="px-2.5 py-1.5 text-center font-mono text-slate-600">
                                        {item.pcs || 1}
                                      </td>
                                      <td className="px-2.5 py-1.5 text-right font-mono text-slate-700">
                                        <RupiahCell value={item.grossCost || item.amount} />
                                      </td>
                                      <td className="px-2.5 py-1.5 font-semibold text-amber-700">
                                        <RupiahCell value={item.amount} />
                                      </td>
                                      <td className="px-2.5 py-1.5 text-center">
                                        {renderStatusButton(item)}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
                {companyGroups.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                      Belum ada data pengiriman corporate untuk filter ini.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================= VIEW 3: PER BULAN ================= */}
      {viewMode === 'monthly' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200">
            <h3 className="text-sm font-bold text-slate-900">
              Rekapitulasi Pengiriman Corporate per Bulan ({selectedYear})
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Klik bulan untuk melihat seluruh rincian pengiriman pada bulan tersebut
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-xs border-collapse">
              <thead>
                <tr className="bg-[#002B7F] text-white font-semibold">
                  <th className="text-left px-3 py-2.5 border-r border-white/15">Bulan</th>
                  <th className="text-center px-2 py-2.5 w-[100px] border-r border-white/15">Resi / PCS</th>
                  <th className="text-right px-2.5 py-2.5 w-[160px] border-r border-white/15">Sudah Dibayar</th>
                  <th className="text-right px-2.5 py-2.5 w-[160px] border-r border-white/15">Belum Dibayar</th>
                  <th className="text-right px-2.5 py-2.5 w-[160px] border-r border-white/15">Total Tagihan</th>
                  <th className="w-[44px] no-print"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {monthlyGroups.map((m) => (
                  <tr
                    key={m.monthIndex}
                    onClick={() => {
                      setMonthFilter(m.monthIndex);
                      setBillingMonth(m.monthIndex);
                      setViewMode('all');
                    }}
                    className="hover:bg-blue-50/40 cursor-pointer"
                  >
                    <td className="px-3 py-2.5 font-semibold text-slate-900 border-r border-slate-100">
                      {m.monthName} {selectedYear}
                    </td>
                    <td className="px-2 py-2.5 text-center font-mono text-slate-600 border-r border-slate-100">
                      {m.count > 0 ? `${m.count} / ${m.pcs}` : '—'}
                    </td>
                    <td className="px-2.5 py-2.5 font-semibold text-emerald-700 border-r border-slate-100">
                      <RupiahCell value={m.paid} showZeroDash />
                    </td>
                    <td className="px-2.5 py-2.5 font-semibold text-[#DC2626] border-r border-slate-100">
                      <RupiahCell value={m.unpaid} showZeroDash />
                    </td>
                    <td className="px-2.5 py-2.5 font-bold text-amber-700 border-r border-slate-100">
                      <RupiahCell value={m.total} showZeroDash />
                    </td>
                    <td className="px-2 py-2.5 text-center no-print">
                      <ArrowRight className="w-3.5 h-3.5 text-[#0040C0] inline" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================= VIEW 4: SEMUA TAGIHAN ================= */}
      {viewMode === 'all' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200">
            <h3 className="text-sm font-bold text-slate-900">
              Seluruh Pengiriman Corporate —{' '}
              {monthFilter > 0 ? `${MONTH_NAMES_ID[monthFilter - 1]} ${selectedYear}` : `Tahun ${selectedYear}`}
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Seluruh rincian dapat diedit langsung dan tersinkronisasi dengan dokumen tagihan serta rekap keuangan
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-xs border-collapse">
              <thead>
                <tr className="bg-[#002B7F] text-white font-semibold text-[11px]">
                  <th className="px-2 py-2.5 w-[42px] text-center border-r border-white/15">No</th>
                  <th className="px-2.5 py-2.5 min-w-[190px] text-left border-r border-white/15">Perusahaan</th>
                  <th className="px-2.5 py-2.5 w-[148px] text-left border-r border-white/15">No. Resi</th>
                  <th className="px-2 py-2.5 w-[98px] text-center border-r border-white/15">Tanggal</th>
                  <th className="px-2 py-2.5 w-[64px] text-center border-r border-white/15">Pcs</th>
                  <th className="px-2.5 py-2.5 w-[132px] text-right border-r border-white/15">Tarif / Biaya</th>
                  <th className="px-2 py-2.5 w-[74px] text-center border-r border-white/15">Disc</th>
                  <th className="px-2.5 py-2.5 w-[136px] text-right border-r border-white/15">Total Tagihan</th>
                  <th className="px-2 py-2.5 w-[92px] text-center border-r border-white/15">Status</th>
                  <th className="px-2 py-2.5 w-[64px] text-center no-print">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {renderShipmentRows(allFilteredRows)}
                {allFilteredRows.length === 0 && (
                  <tr>
                    <td colSpan={10} className="px-4 py-10 text-center text-slate-500">
                      Tidak ada data pengiriman corporate untuk filter ini.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Billing Bundle Export Panel (2 official documents + templates + real Code 128 barcode) */}
      <div className="bg-white border border-blue-200 rounded-xl p-4 no-print space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="space-y-0.5">
            <h3 className="text-sm font-bold text-[#002B7F] flex items-center gap-2">
              <FileText className="w-4 h-4" />
              Unduh Paket Dokumen Penagihan Bulanan (2 File A4)
            </h3>
            <p className="text-[11px] text-slate-600">
              1) Surat Tagihan (Word A4 Portrait) · 2) Invoice Corporate (Excel A4 Landscape)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={billingCompanyKey}
              onChange={(e) => setBillingCompanyKey(e.target.value)}
              aria-label="Pilih perusahaan untuk tagihan"
              className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 focus:border-[#0040C0] focus:outline-none cursor-pointer max-w-[240px]"
            >
              {companyOptionNames.length === 0 && (
                <option value="">Belum ada perusahaan</option>
              )}
              {companyOptionNames.map((o) => (
                <option key={o.key} value={o.key}>
                  {o.name}
                </option>
              ))}
            </select>

            <select
              value={billingMonth}
              onChange={(e) => setBillingMonth(Number(e.target.value))}
              aria-label="Pilih bulan tagihan"
              className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 focus:border-[#0040C0] focus:outline-none cursor-pointer"
            >
              {MONTH_NAMES_ID.map((m, i) => (
                <option key={m} value={i + 1}>
                  {m} {selectedYear}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Document Number Templates (Date + Auto-Sequence) */}
        <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
              Tanggal Cetak
            </label>
            <input
              type="date"
              min="1990-01-01"
              max={getTodayISO()}
              value={docPrintDateISO}
              onChange={(e) => {
                if (e.target.value && e.target.value <= getTodayISO()) setDocPrintDateISO(e.target.value);
              }}
              aria-label="Tanggal cetak dokumen"
              className="w-full px-2.5 py-1.5 text-xs font-mono font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 focus:border-[#0040C0] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
              No. Urut Cetak
            </label>
            <div className="flex items-center gap-1">
              <input
                type="number"
                min={1}
                max={9999}
                value={docSeq}
                onChange={(e) => {
                  const n = Math.max(1, Math.min(9999, Number(e.target.value) || 1));
                  setDocSeq(n);
                }}
                aria-label="Nomor urut cetak dokumen"
                className="w-full px-2.5 py-1.5 text-xs font-mono font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 focus:border-[#0040C0] focus:outline-none"
              />
              <button
                type="button"
                title="Reset ke nomor urut otomatis berikutnya"
                onClick={() => {
                  const dt = parsePrintDate(docPrintDateISO);
                  setDocSeq(getSuggestedDocSeq(dt));
                  setCustomInvNo('');
                  setCustomRecNo('');
                  setCustomLetterNo('');
                }}
                className="px-2 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-600 cursor-pointer shrink-0 inline-flex items-center gap-1 text-[10px] font-semibold"
              >
                <RotateCcw className="w-3 h-3" />
                Auto
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
              No. Invoice / Tanda Terima
            </label>
            <input
              type="text"
              value={customInvNo}
              onChange={(e) => setCustomInvNo(e.target.value)}
              placeholder={activeDocNumbers.base.invNo}
              aria-label="Nomor Invoice"
              className="w-full px-2.5 py-1.5 text-xs font-mono font-semibold rounded-lg border border-slate-300 bg-white text-[#002B7F] placeholder:text-slate-500 focus:border-[#0040C0] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
              No. Kwitansi / Receipt
            </label>
            <input
              type="text"
              value={customRecNo}
              onChange={(e) => setCustomRecNo(e.target.value)}
              placeholder={activeDocNumbers.base.recNo}
              aria-label="Nomor Kwitansi"
              className="w-full px-2.5 py-1.5 text-xs font-mono font-semibold rounded-lg border border-slate-300 bg-white text-emerald-800 placeholder:text-slate-500 focus:border-[#0040C0] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
              No. Surat Tagihan
            </label>
            <input
              type="text"
              value={customLetterNo}
              onChange={(e) => setCustomLetterNo(e.target.value)}
              placeholder={activeDocNumbers.base.letterNo}
              aria-label="Nomor Surat Tagihan"
              className="w-full px-2.5 py-1.5 text-xs font-mono font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 placeholder:text-slate-500 focus:border-[#0040C0] focus:outline-none"
            />
          </div>
        </div>

        {/* Live Scannable Code 128 Barcode Preview */}
        {showBarcodePreview && (
          <div className="pt-3 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="border border-slate-200 rounded-lg bg-slate-50/70 px-3 py-2.5 flex flex-col items-center justify-center">
              <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500 mb-1">
                Barcode Code 128 — Invoice / Tanda Terima
              </span>
              <div className="bg-white border border-slate-200 rounded px-2 py-1 max-w-full overflow-x-auto">
                <BarcodeSvg value={activeDocNumbers.invNo} height={38} width={1.55} fontSize={11} />
              </div>
            </div>

            <div className="border border-slate-200 rounded-lg bg-slate-50/70 px-3 py-2.5 flex flex-col items-center justify-center">
              <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500 mb-1">
                Barcode Code 128 — Kwitansi / Receipt
              </span>
              <div className="bg-white border border-slate-200 rounded px-2 py-1 max-w-full overflow-x-auto">
                <BarcodeSvg value={activeDocNumbers.recNo} height={38} width={1.55} fontSize={11} />
              </div>
            </div>
          </div>
        )}

        <div className="pt-3 border-t border-slate-100 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
          <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-1">
            {billingTarget.option ? (
              <>
                <span className="font-semibold text-slate-900">
                  {billingTarget.option.name}
                </span>
                <span className="text-slate-300">|</span>
                <span className="tabular-nums">
                  {billingTarget.txs.length} resi · {billingTarget.pcs} pcs
                </span>
                <span className="text-slate-300">|</span>
                <span className="tabular-nums">
                  Biaya: <strong>{formatRupiah(billingTarget.gross)}</strong>
                </span>
                {billingTarget.disc > 0 && (
                  <>
                    <span className="text-slate-300">|</span>
                    <span className="tabular-nums text-emerald-700">
                      Diskon: -{formatRupiah(billingTarget.disc)}
                    </span>
                  </>
                )}
                <span className="text-slate-300">|</span>
                <span className="tabular-nums font-bold text-[#002B7F]">
                  Tagihan: {formatRupiah(billingTarget.total)}
                </span>
              </>
            ) : (
              <span>Daftarkan perusahaan terlebih dahulu untuk membuat dokumen penagihan.</span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowBarcodePreview((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <ScanBarcode className="w-3.5 h-3.5 text-[#002B7F]" />
              {showBarcodePreview ? 'Tutup Barcode' : 'Lihat Barcode'}
            </button>
            <button
              type="button"
              onClick={() => setBarcodePrintModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak Barcode
            </button>
            <button
              type="button"
              disabled={!billingTarget.option || exportingDoc !== null}
              onClick={() => void handleExportBillingDoc('surat')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-blue-300 bg-blue-50 text-[#002B7F] hover:bg-blue-100 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {exportingDoc === 'surat' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileText className="w-3.5 h-3.5" />
              )}
              Surat Tagihan (.docx)
            </button>
            <button
              type="button"
              disabled={!billingTarget.option || exportingDoc !== null}
              onClick={() => void handleExportBillingDoc('invoice')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {exportingDoc === 'invoice' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileSpreadsheet className="w-3.5 h-3.5" />
              )}
              Invoice (.xlsx)
            </button>
            <button
              type="button"
              disabled={!billingTarget.option || exportingDoc !== null}
              onClick={() => void handleExportBillingDoc('all')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#002B7F] hover:bg-[#0040C0] text-white disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {exportingDoc === 'all' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              Unduh Semua (2 File)
            </button>
          </div>
        </div>
      </div>



      {/* Company Directory & Registration Modal */}
      <CorporateCompaniesModal
        open={companyModalOpen}
        onClose={() => setCompanyModalOpen(false)}
        companies={companies}
        isAdmin={isAdmin}
        onCreateCompany={onCreateCompany}
        onUpdateCompany={onUpdateCompany}
        onDeleteCompany={onDeleteCompany}
        initialMode={companyModalMode}
        onSelectAfterCreate={(created) => {
          setNewCompanyName(created.name);
          setNewCompanyId(created.id);
          setNewDiscRate(created.defaultDiscRate || 'none');
          setBillingCompanyKey(created.name.trim().toLowerCase());
        }}
      />

      {/* Delete Confirmation Modal */}
      {confirmDeleteTx && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-4 no-print">
          <div className={`bg-white rounded-2xl border ${holidayTheme.loginCardBorderClass} shadow-2xl max-w-sm w-full overflow-hidden tiki-enter-corporate`}>
            <div className="h-1.5 w-full" style={{ background: holidayTheme.accentGradientStyle }} />
            <div className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <h3 className={`text-sm font-bold text-slate-900 ${titleFontClass}`}>
                  Hapus Pengiriman Corporate?
                </h3>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteTx(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
                  aria-label="Tutup konfirmasi hapus"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Data <strong>{confirmDeleteTx.description}</strong>
                {confirmDeleteTx.resi ? ` (Resi ${confirmDeleteTx.resi})` : ''} senilai{' '}
                <strong>{formatRupiah(confirmDeleteTx.amount)}</strong> akan dihapus permanen.
              </p>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteTx(null)}
                  className="px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={deletingId === confirmDeleteTx.id}
                  onClick={() => void handleConfirmDelete()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-red-600 hover:bg-red-700 text-white disabled:opacity-60 cursor-pointer"
                >
                  {deletingId === confirmDeleteTx.id && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  Hapus
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>

    {/* Popup-free Printable Barcode Modal (renders outside print:hidden wrapper) */}
    {barcodePrintModalOpen && (
      <div className="fixed inset-0 z-[70] bg-slate-900/60 backdrop-blur-[2px] print:bg-white print:backdrop-blur-none print:static print:inset-auto flex items-center justify-center p-4 print:p-0">
        <div className={`bg-white rounded-2xl border ${holidayTheme.loginCardBorderClass} print:border-0 shadow-2xl print:shadow-none max-w-2xl w-full overflow-hidden tiki-enter-corporate`}>
          <div className="h-1.5 w-full no-print" style={{ background: holidayTheme.accentGradientStyle }} />
          <div className="p-6 print:p-6 space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <h3 className={`text-base font-bold text-[#002B7F] print:text-slate-900 ${titleFontClass}`}>
                  Lembar Cetak Barcode Code 128 — TIKI PLW
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  {billingTarget.option ? billingTarget.option.name : 'PT. TIKI IRHANA BERKAH'} · Periode {MONTH_NAMES_ID[billingMonth - 1]} {selectedYear} · Tanggal Cetak {formatSlashShort(docPrintDateISO)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBarcodePrintModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer no-print"
                aria-label="Tutup pratinjau cetak barcode"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4">
              <div className="border-2 border-slate-900 rounded-xl p-4 flex flex-col items-center justify-center text-center">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  FAKTUR / INVOICE · TANDA TERIMA
                </p>
                <div className="mt-2 bg-white">
                  <BarcodeSvg value={activeDocNumbers.invNo} height={64} width={2.2} fontSize={14} />
                </div>
                <p className="text-[11px] font-mono text-slate-500 mt-1">
                  Scan membaca persis: <strong className="text-slate-900">{activeDocNumbers.invNo}</strong>
                </p>
              </div>

              <div className="border-2 border-slate-900 rounded-xl p-4 flex flex-col items-center justify-center text-center">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  KWITANSI / RECEIPT
                </p>
                <div className="mt-2 bg-white">
                  <BarcodeSvg value={activeDocNumbers.recNo} height={64} width={2.2} fontSize={14} />
                </div>
                <p className="text-[11px] font-mono text-slate-500 mt-1">
                  Scan membaca persis: <strong className="text-slate-900">{activeDocNumbers.recNo}</strong>
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
              <span className="font-mono">Surat: {activeDocNumbers.letterNo}</span>
              <div className="flex items-center gap-2 no-print">
                <button
                  type="button"
                  onClick={() => setBarcodePrintModalOpen(false)}
                  className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${holidayTheme.loginTabActiveClass}`}
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak Sekarang
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    )}
    </Fragment>
  );
}
