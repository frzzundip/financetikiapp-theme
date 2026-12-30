import { Fragment, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  Plus,
  Download,
  Printer,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Trash2,
  Clock,
  Lock,
  Check,
  Loader2,
  AlertCircle,
  RotateCcw,
  StickyNote,
  ArrowRight,
  X,
  HandCoins,
} from 'lucide-react';
import { KpiCard, PiutangKpiCard } from './KpiCard';
import { AppModal } from './AppModal';
import { UserAvatarChip } from './UserAvatarChip';
import { MarqueeText } from './MarqueeText';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import {
  DAILY_EXTRA_CATEGORIES,
  DAILY_MENU_ID,
  DEFAULT_BRANCH,
  PAYMENT_METHODS,
  PINNED_CATEGORY_ALIASES,
  PINNED_DAILY_ITEMS,
  getCategorySortRank,
  getDebtRemainingAmount,
  isDebtBorrowTransaction,
  isDebtRepayTransaction,
  isDebtTransaction,
  type DailyNote,
  type DebtRecord,
  type FinanceMenu,
  type FinancialTransaction,
  type PaymentMethod,
  type PinnedDailyItem,
  type TransactionStatus,
  type TransactionType,
} from '../types/finance';
import {
  formatDateID,
  formatDateTimeWithTzID,
  formatRestoredBadgeID,
  formatRupiah,
  formatTimeWithTzID,
  getTodayISO,
} from '../lib/formatters';
import type { CreateDebtPayload } from '../lib/serverSync';
import {
  downloadDailyReportAsJpg,
  type DailyReportJpgRow,
} from '../lib/dailyReportJpg';
import {
  computeFinancialTotals,
  formatTikikuNotes,
  isCorporateTransaction,
  isCodTransaction,
  parseTikikuNotes,
  type TikikuBreakdown,
} from '../lib/tikikuBreakdown';
import { saveDailyNote, type TransactionInputPayload } from '../lib/firestoreService';
import { RupiahCell } from './RupiahCell';
import { getActiveHolidayTheme } from '../lib/holidayTheme';
import { getHolidayTitleFontClass } from '../lib/mascotAssets';
import {
  combineCorporateAndManualNotes,
  formatCodNoteLine,
  formatCorporateNoteLine,
  parseCorporateNoteLine,
  splitDailyNoteContent,
} from '../lib/corporateNoteFormat';

interface DailyReportViewProps {
  selectedDate: string;
  onChangeDate: (isoDate: string) => void;
  dailyMenu: FinanceMenu | null;
  transactions: FinancialTransaction[];
  currentUserId: string;
  currentUserName: string;
  defaultBranch: string;
  isAdmin: boolean;
  onCreateRow: (payload: TransactionInputPayload, customId?: string) => Promise<void>;
  onUpdateRow: (txId: string, payload: TransactionInputPayload) => Promise<void>;
  onDeleteRow: (tx: FinancialTransaction) => Promise<void>;
  onUpdateStatus: (txId: string, status: TransactionStatus) => Promise<void>;
  onOpenCorporate: () => void;
  onOpenCod?: () => void;
  onOpenUtang?: () => void;
  customCategories?: string[];
  onAddCustomCategory?: (name: string) => Promise<void>;
  debts?: DebtRecord[];
  onCreateDebt?: (payload: CreateDebtPayload) => Promise<void>;
  firebaseLinked?: boolean;
  serverDailyNote?: DailyNote | null;
  onSaveDailyNoteServer?: (dateISO: string, content: string) => Promise<DailyNote>;
}

interface RowDraft {
  description: string;
  category: string;
  paymentMethod: string;
  pemasukan: string;
  pengeluaran: string;
  notes: string;
  branch: string;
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

function formatInputDigits(str: string): string {
  const num = parseDigits(str);
  return num > 0 ? num.toLocaleString('id-ID') : '';
}

function buildPinnedDocId(dateISO: string, key: string): string {
  return `daily_pin_${dateISO.replace(/-/g, '')}_${key}`;
}

function toDraft(tx: FinancialTransaction): RowDraft {
  return {
    description: tx.description,
    category: tx.category,
    paymentMethod: tx.paymentMethod || 'Tunai / Kas',
    pemasukan: tx.type === 'pemasukan' ? String(tx.amount) : '',
    pengeluaran: tx.type === 'pengeluaran' ? String(tx.amount) : '',
    notes: tx.notes || '',
    branch: tx.branch || DEFAULT_BRANCH,
  };
}

function emptyPinnedDraft(item: PinnedDailyItem, defaultBranch: string): RowDraft {
  return {
    description: item.label,
    category: item.category,
    paymentMethod: 'Tunai / Kas',
    pemasukan: '',
    pengeluaran: '',
    notes: '',
    branch: defaultBranch || DEFAULT_BRANCH,
  };
}

export function DailyReportView({
  selectedDate,
  onChangeDate,
  dailyMenu,
  transactions,
  currentUserId,
  currentUserName,
  defaultBranch,
  isAdmin,
  onCreateRow,
  onUpdateRow,
  onDeleteRow,
  onUpdateStatus,
  onOpenCorporate,
  onOpenCod,
  onOpenUtang,
  customCategories = [],
  onAddCustomCategory,
  debts = [],
  onCreateDebt,
  firebaseLinked = true,
  serverDailyNote = null,
  onSaveDailyNoteServer,
}: DailyReportViewProps) {
  const todayISO = getTodayISO();
  const holidayTheme = useMemo(() => getActiveHolidayTheme(), []);
  const titleFontClass = getHolidayTitleFontClass(holidayTheme);
  const [drafts, setDrafts] = useState<Record<string, RowDraft>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [savedKey, setSavedKey] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);
  const [confirmDeleteTx, setConfirmDeleteTx] = useState<FinancialTransaction | null>(null);
  const [confirmResetLabel, setConfirmResetLabel] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [exportingJpg, setExportingJpg] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [tikikuBreakdown, setTikikuBreakdown] = useState<TikikuBreakdown>({
    tunai: 0,
    transfer: 0,
    qris: 0,
  });
  const tikikuRef = useRef<TikikuBreakdown>({ tunai: 0, transfer: 0, qris: 0 });

  // Live collaborative daily notes (strictly excluded from calculations/recap)
  const [dailyNoteText, setDailyNoteText] = useState('');
  const [dailyNoteMeta, setDailyNoteMeta] = useState<DailyNote | null>(null);
  const [noteDirty, setNoteDirty] = useState(false);
  const [noteSaving, setNoteSaving] = useState(false);
  const [noteSaved, setNoteSaved] = useState(false);
  const noteDirtyRef = useRef(false);

  // Blank inline row ("+ Tambah Baris Baru") state
  const [newDesc, setNewDesc] = useState('');
  const [newCategory, setNewCategory] = useState<string>(DAILY_EXTRA_CATEGORIES[0]);
  const [newMethod, setNewMethod] = useState<string>('Tunai / Kas');
  const [newPemasukan, setNewPemasukan] = useState('');
  const [newPengeluaran, setNewPengeluaran] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [addingNew, setAddingNew] = useState(false);

  // Pinjam Uang / Utang Harian quick form state
  const [debtFormOpen, setDebtFormOpen] = useState(false);
  const [debtName, setDebtName] = useState('');
  const [debtAmountRaw, setDebtAmountRaw] = useState('');
  const [debtDate, setDebtDate] = useState(todayISO);
  const [debtMethod, setDebtMethod] = useState<string>('Tunai / Kas');
  const [debtNotes, setDebtNotes] = useState('');
  const [savingDebt, setSavingDebt] = useState(false);
  const [debtFeedback, setDebtFeedback] = useState<string | null>(null);

  const [addingCatFor, setAddingCatFor] = useState<string | null>(null); // 'new' or tx.id
  const [customCatDraft, setCustomCatDraft] = useState('');

  useEffect(() => {
    noteDirtyRef.current = false;
    setNoteDirty(false);
    setNoteSaved(false);

    if (!firebaseLinked) {
      setDailyNoteMeta(serverDailyNote || null);
      setDailyNoteText(splitDailyNoteContent(serverDailyNote?.content || '').manualText);
      return;
    }

    let unsubscribeSnap: (() => void) | null = null;
    const unsubscribeAuth = onAuthStateChanged(auth, (fbUser) => {
      if (unsubscribeSnap) {
        unsubscribeSnap();
        unsubscribeSnap = null;
      }
      if (!fbUser || !fbUser.emailVerified) {
        setDailyNoteMeta(null);
        if (!noteDirtyRef.current) {
          setDailyNoteText('');
        }
        return;
      }
      const noteRef = doc(db, 'dailyNotes', selectedDate);
      unsubscribeSnap = onSnapshot(
        noteRef,
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as DailyNote;
            setDailyNoteMeta(data);
            if (!noteDirtyRef.current) {
              setDailyNoteText(splitDailyNoteContent(data.content || '').manualText);
            }
          } else {
            setDailyNoteMeta(null);
            if (!noteDirtyRef.current) {
              setDailyNoteText('');
            }
          }
        },
        () => {
          // Ignore transient read error on date switch
        }
      );
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeSnap) {
        unsubscribeSnap();
      }
    };
  }, [selectedDate, firebaseLinked]);

  useEffect(() => {
    if (firebaseLinked || noteDirtyRef.current) return;
    setDailyNoteMeta(serverDailyNote || null);
    setDailyNoteText(splitDailyNoteContent(serverDailyNote?.content || '').manualText);
  }, [firebaseLinked, serverDailyNote]);

  // Authoritative locked corporate lines for the selected date (ordered chronologically, bolded in UI)
  const lockedCorporateNoteLines = useMemo(() => {
    const parsedFromNote = splitDailyNoteContent(dailyNoteMeta?.content || '').corporateLines;
    if (parsedFromNote.length > 0) return parsedFromNote;
    // Fallback derive directly from day's corporate shipment transactions
    return transactions
      .filter((tx) => {
        if (tx.date !== selectedDate) return false;
        const idLower = (tx.id || '').toLowerCase();
        if (idLower.startsWith('daily_pin_') && idLower.endsWith('_pengiriman_corporate')) return false;
        return isCorporateTransaction(tx);
      })
      .sort((a, b) => (a.createdAt?.toMillis?.() ?? 0) - (b.createdAt?.toMillis?.() ?? 0))
      .map((tx) =>
        parseCorporateNoteLine(
          formatCorporateNoteLine({
            companyName: tx.description || '',
            resi: tx.resi || tx.referenceNo || '-',
            amount: tx.amount,
          })
        )!
      )
      .filter(Boolean);
  }, [dailyNoteMeta?.content, transactions, selectedDate]);

  // Authoritative locked COD lines for the selected date (ordered chronologically, bolded in UI)
  const lockedCodNoteLines = useMemo(() => {
    const parsedFromNote = splitDailyNoteContent(dailyNoteMeta?.content || '').codLines;
    if (parsedFromNote.length > 0) return parsedFromNote;
    return transactions
      .filter((tx) => {
        if (tx.date !== selectedDate) return false;
        const idLower = (tx.id || '').toLowerCase();
        if (idLower.startsWith('daily_pin_') && idLower.endsWith('_pengiriman_cod')) return false;
        return isCodTransaction(tx);
      })
      .sort((a, b) => (a.createdAt?.toMillis?.() ?? 0) - (b.createdAt?.toMillis?.() ?? 0))
      .map((tx) =>
        parseCorporateNoteLine(
          formatCodNoteLine({
            destination: tx.destination || tx.recipient || tx.description || '',
            resi: tx.resi || tx.referenceNo || '-',
            amount: tx.amount,
          })
        )!
      )
      .filter(Boolean);
  }, [dailyNoteMeta?.content, transactions, selectedDate]);

  const combinedDailyNoteForExport = useMemo(
    () => combineCorporateAndManualNotes(lockedCorporateNoteLines, dailyNoteText, lockedCodNoteLines),
    [lockedCorporateNoteLines, lockedCodNoteLines, dailyNoteText]
  );

  const handleSaveDailyNote = async () => {
    const cleanManual = splitDailyNoteContent(dailyNoteText).manualText;
    const savedManual = splitDailyNoteContent(dailyNoteMeta?.content || '').manualText;
    if (cleanManual === savedManual) {
      noteDirtyRef.current = false;
      setNoteDirty(false);
      return;
    }

    setRowError(null);
    setNoteSaving(true);
    try {
      if (!firebaseLinked && onSaveDailyNoteServer) {
        const saved = await onSaveDailyNoteServer(selectedDate, cleanManual);
        setDailyNoteMeta(saved);
        setDailyNoteText(splitDailyNoteContent(saved.content || '').manualText);
      } else {
        await saveDailyNote(
          selectedDate,
          combineCorporateAndManualNotes(lockedCorporateNoteLines, cleanManual, lockedCodNoteLines),
          currentUserId,
          currentUserName
        );
      }
      noteDirtyRef.current = false;
      setNoteDirty(false);
      setNoteSaved(true);
      window.setTimeout(() => setNoteSaved(false), 1800);
    } catch {
      setRowError('Gagal menyimpan catatan harian. Periksa koneksi atau izin akses Anda.');
    } finally {
      setNoteSaving(false);
    }
  };

  const unpaidDailyDebt = useMemo(() => {
    const active = debts.filter(
      (d) => d.scope === 'daily' && getDebtRemainingAmount(d) > 0
    );
    const partialCount = active.filter((d) => d.status === 'sebagian').length;
    return {
      total: active.reduce((s, d) => s + getDebtRemainingAmount(d), 0),
      count: active.length,
      partialCount,
    };
  }, [debts]);

  // Category dropdown excludes the 6 pinned daily items and static Lain-lain; includes shared server-synced categories
  const categoryOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const pushUnique = (raw: string) => {
      const trimmed = raw.trim();
      const lower = trimmed.toLowerCase();
      if (!trimmed || lower === 'lain-lain' || PINNED_CATEGORY_ALIASES.has(lower)) return;
      if (seen.has(lower)) return;
      seen.add(lower);
      list.push(trimmed);
    };
    for (const c of DAILY_EXTRA_CATEGORIES) pushUnique(c);
    for (const c of dailyMenu?.categories || []) pushUnique(c);
    for (const c of customCategories) pushUnique(c);
    for (const tx of transactions) pushUnique(tx.category);
    return list;
  }, [dailyMenu, customCategories, transactions]);

  const handleConfirmCustomCategory = (
    tx?: FinancialTransaction,
    draft?: {
      description: string;
      paymentMethod: string;
      pemasukan: string;
      pengeluaran: string;
      branch: string;
      notes: string;
    }
  ) => {
    const cleaned = customCatDraft.trim().slice(0, 80);
    if (cleaned.length < 2) {
      setRowError('Nama kategori baru minimal 2 karakter.');
      return;
    }
    const existing = categoryOptions.find((c) => c.toLowerCase() === cleaned.toLowerCase());
    const added = existing || cleaned;
    setRowError(null);
    setAddingCatFor(null);
    setCustomCatDraft('');
    if (!existing && onAddCustomCategory) {
      void onAddCustomCategory(cleaned).catch((err) => {
        setRowError(err instanceof Error ? err.message : 'Gagal menyimpan kategori baru.');
      });
    }
    if (tx && draft) {
      setDraftField(tx.id, 'category', added);
      const inVal = parseDigits(draft.pemasukan);
      const outVal = parseDigits(draft.pengeluaran);
      const nextType: TransactionType = inVal > 0 ? 'pemasukan' : 'pengeluaran';
      const nextAmount = inVal > 0 ? inVal : outVal;
      if (nextAmount > 0) {
        setSavingKey(tx.id);
        void onUpdateRow(tx.id, {
          menuId: tx.menuId,
          type: nextType,
          date: tx.date,
          referenceNo: tx.referenceNo || '',
          category: added,
          description: draft.description.trim() || tx.description,
          amount: nextAmount,
          branch: draft.branch || tx.branch,
          paymentMethod: (draft.paymentMethod || tx.paymentMethod) as PaymentMethod,
          status: tx.status,
          notes: draft.notes.trim(),
        })
          .then(() => {
            setSavedKey(tx.id);
            window.setTimeout(() => {
              setSavedKey((curr) => (curr === tx.id ? null : curr));
            }, 1800);
          })
          .finally(() => setSavingKey(null));
      }
    } else {
      setNewCategory(added);
    }
  };

  const handleSubmitDebt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateDebt) return;
    setRowError(null);
    setDebtFeedback(null);
    const cleanName = debtName.trim();
    const numeric = parseDigits(debtAmountRaw);
    if (cleanName.length < 2) {
      setRowError('Nama pemberi pinjaman minimal 2 karakter.');
      return;
    }
    if (numeric <= 0) {
      setRowError('Nominal pinjaman harus lebih dari Rp 0.');
      return;
    }
    if (!debtDate || debtDate > todayISO) {
      setRowError('Tanggal pinjam tidak boleh melebihi hari ini.');
      return;
    }
    setSavingDebt(true);
    try {
      await onCreateDebt({
        scope: 'daily',
        lenderName: cleanName,
        amount: numeric,
        borrowDate: debtDate,
        paymentMethod: debtMethod,
        notes: debtNotes.trim(),
      });
      setDebtName('');
      setDebtAmountRaw('');
      setDebtNotes('');
      setDebtDate(todayISO);
      setDebtFeedback(
        `Pinjaman dari ${cleanName} (${formatRupiah(numeric)}) masuk ke laporan tanggal ${formatDateID(debtDate)} & menambah saldo ${debtMethod} (terpisah dari pemasukan usaha).`
      );
    } catch (err) {
      setRowError(err instanceof Error ? err.message : 'Gagal menyimpan pinjaman.');
    } finally {
      setSavingDebt(false);
    }
  };

  // All transactions matching the selected date
  const dateTransactions = useMemo(() => {
    return transactions
      .filter((tx) => tx.date === selectedDate)
      .sort((a, b) => {
        const ta = a.createdAt?.toMillis?.() ?? 0;
        const tb = b.createdAt?.toMillis?.() ?? 0;
        return ta - tb || a.id.localeCompare(b.id);
      });
  }, [transactions, selectedDate]);

  // All corporate entries on selectedDate (managed on the Pengiriman Corporate menu)
  const dailyCorporateSummary = useMemo(() => {
    const corpTxs = dateTransactions.filter((tx) => isCorporateTransaction(tx));
    let total = 0;
    let paid = 0;
    let unpaid = 0;
    let latestTx: FinancialTransaction | null = null;
    let latestMs = 0;

    for (const tx of corpTxs) {
      if (tx.type === 'pemasukan') {
        total += tx.amount;
        if (tx.status === 'terverifikasi') paid += tx.amount;
        else unpaid += tx.amount;
      }
      const ms = tx.updatedAt?.toMillis?.() ?? tx.createdAt?.toMillis?.() ?? 0;
      if (ms >= latestMs) {
        latestMs = ms;
        latestTx = tx;
      }
    }

    return {
      items: corpTxs,
      count: corpTxs.length,
      total,
      paid,
      unpaid,
      latestTx,
    };
  }, [dateTransactions]);

  // Aggregate daily COD shipments (kept separated from extraRows so they never duplicate)
  const dailyCodSummary = useMemo(() => {
    const codTxs = dateTransactions.filter((tx) => {
      const idLower = (tx.id || '').toLowerCase();
      if (idLower.startsWith('daily_pin_') && idLower.endsWith('_pengiriman_cod')) return false;
      return isCodTransaction(tx);
    });
    let total = 0;
    let paid = 0;
    let unpaid = 0;
    let latestTx: FinancialTransaction | null = null;
    let latestMs = 0;

    for (const tx of codTxs) {
      if (tx.type === 'pemasukan') {
        total += tx.amount;
        if (tx.status === 'terverifikasi') paid += tx.amount;
        else unpaid += tx.amount;
      }
      const ms = tx.updatedAt?.toMillis?.() ?? tx.createdAt?.toMillis?.() ?? 0;
      if (ms >= latestMs) {
        latestMs = ms;
        latestTx = tx;
      }
    }

    return {
      items: codTxs,
      count: codTxs.length,
      total,
      paid,
      unpaid,
      latestTx,
    };
  }, [dateTransactions]);

  // Match the pinned default slots (excluding individual corporate & COD rows from extraRows so they never duplicate)
  const { pinnedSlots, extraRows } = useMemo(() => {
    const claimedIds = new Set<string>();
    const slots = PINNED_DAILY_ITEMS.map((item) => {
      const deterministicId = buildPinnedDocId(selectedDate, item.key);
      let matched = dateTransactions.find((tx) => tx.id === deterministicId);
      if (!matched) {
        matched = dateTransactions.find((tx) => {
          if (claimedIds.has(tx.id)) return false;
          const descLower = tx.description.trim().toLowerCase();
          return descLower === item.label.toLowerCase() || item.aliases.includes(descLower);
        });
      }
      if (matched) claimedIds.add(matched.id);
      return {
        item,
        docId: deterministicId,
        tx: matched || null,
      };
    });

    const others = dateTransactions.filter(
      (tx) => !claimedIds.has(tx.id) && !isCorporateTransaction(tx) && !isCodTransaction(tx)
    );
    return { pinnedSlots: slots, extraRows: others };
  }, [dateTransactions, selectedDate]);

  useEffect(() => {
    const onBeforePrint = () => setIsPrinting(true);
    const onAfterPrint = () => setIsPrinting(false);
    window.addEventListener('beforeprint', onBeforePrint);
    window.addEventListener('afterprint', onAfterPrint);
    return () => {
      window.removeEventListener('beforeprint', onBeforePrint);
      window.removeEventListener('afterprint', onAfterPrint);
    };
  }, []);

  const handlePrintSorted = () => {
    setIsPrinting(true);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        window.print();
      });
    });
  };

  // Canonical category-grouped structure used automatically during Print
  const groupedExtraForPrint = useMemo(() => {
    const sorted = [...extraRows].sort((a, b) => {
      const catA = drafts[a.id]?.category || a.category;
      const catB = drafts[b.id]?.category || b.category;
      const ra = getCategorySortRank(catA);
      const rb = getCategorySortRank(catB);
      if (ra !== rb) return ra - rb;
      const catCmp = catA.localeCompare(catB, 'id');
      if (catCmp !== 0) return catCmp;
      return a.description.localeCompare(b.description, 'id');
    });

    const groups: Array<{
      category: string;
      items: Array<{ tx: FinancialTransaction; displayNo: number }>;
      totalIn: number;
      totalOut: number;
    }> = [];

    let seq = pinnedSlots.length + 1;
    const map = new Map<string, FinancialTransaction[]>();
    for (const tx of sorted) {
      const cat = (drafts[tx.id]?.category || tx.category || 'Lain-lain').trim();
      const list = map.get(cat) || [];
      list.push(tx);
      map.set(cat, list);
    }

    for (const [category, list] of map.entries()) {
      let totalIn = 0;
      let totalOut = 0;
      const items = list.map((tx) => {
        const draft = drafts[tx.id];
        const inVal = draft ? parseDigits(draft.pemasukan) : tx.type === 'pemasukan' ? tx.amount : 0;
        const outVal = draft ? parseDigits(draft.pengeluaran) : tx.type === 'pengeluaran' ? tx.amount : 0;
        totalIn += inVal;
        totalOut += outVal;
        return { tx, displayNo: seq++ };
      });
      groups.push({ category, items, totalIn, totalOut });
    }
    return groups;
  }, [extraRows, drafts, pinnedSlots.length]);

  // Sync drafts smoothly when date or live snapshot changes
  useEffect(() => {
    const tikikuSlot = pinnedSlots.find((s) => s.item.key === 'tikiku');
    if (savingKey !== 'pin:tikiku') {
      const nextBreakdown = tikikuSlot?.tx
        ? parseTikikuNotes(
            tikikuSlot.tx.notes,
            tikikuSlot.tx.type === 'pemasukan' ? tikikuSlot.tx.amount : 0
          )
        : { tunai: 0, transfer: 0, qris: 0 };
      tikikuRef.current = nextBreakdown;
      setTikikuBreakdown(nextBreakdown);
    }

    setDrafts((prev) => {
      const next: Record<string, RowDraft> = {};
      for (const slot of pinnedSlots) {
        const key = `pin:${slot.item.key}`;
        if (savingKey === key && prev[key]) {
          next[key] = prev[key];
        } else if (slot.tx) {
          next[key] = {
            ...toDraft(slot.tx),
            description: slot.item.label,
            category: slot.item.category,
          };
        } else {
          next[key] = emptyPinnedDraft(slot.item, defaultBranch);
        }
      }
      for (const tx of extraRows) {
        next[tx.id] =
          savingKey === tx.id && prev[tx.id] ? prev[tx.id] : toDraft(tx);
      }
      return next;
    });
  }, [pinnedSlots, extraRows, savingKey, defaultBranch]);

  const totals = useMemo(() => {
    const fin = computeFinancialTotals(dateTransactions, { includePaidCorporate: true });
    let latestTx: FinancialTransaction | null = null;
    let latestMillis = 0;

    for (const tx of dateTransactions) {
      const ms = tx.updatedAt?.toMillis?.() ?? tx.createdAt?.toMillis?.() ?? 0;
      if (ms >= latestMillis) {
        latestMillis = ms;
        latestTx = tx;
      }
    }

    return {
      pemasukan: fin.pemasukanDiterima,
      pengeluaran: fin.pengeluaran,
      pengeluaranOperasional: fin.pengeluaranOperasional,
      pinjamanMasuk: fin.pinjamanMasuk,
      pembayaranUtang: fin.pembayaranUtang,
      totalKasMasuk: fin.totalKasMasuk,
      tunaiIn: fin.tunaiIn,
      tunaiOut: fin.tunaiOut,
      nonTunaiTransfer: fin.nonTunaiTransfer,
      nonTunaiQris: fin.nonTunaiQris,
      nonTunaiOut: fin.nonTunaiOut,
      saldo: fin.saldoKas,
      saldoTunai: fin.saldoTunai,
      saldoNonTunai: fin.saldoNonTunai,
      tikikuTransfer: fin.tikikuTransfer,
      tikikuQris: fin.tikikuQris,
      corporateTotal: fin.corporateTotal,
      corporatePaid: fin.corporatePaid,
      corporateUnpaid: fin.corporateUnpaid,
      codPaid: fin.codPaid,
      codUnpaid: fin.codUnpaid,
      isBalanced: fin.isBalanced,
      count: dateTransactions.length,
      latestTx,
    };
  }, [dateTransactions]);

  const setDraftField = (key: string, field: keyof RowDraft, value: string, fallback?: RowDraft) => {
    setDrafts((prev) => {
      const current = prev[key] || fallback || {
        description: '',
        category: DAILY_EXTRA_CATEGORIES[0],
        paymentMethod: 'Tunai / Kas',
        pemasukan: '',
        pengeluaran: '',
        notes: '',
        branch: defaultBranch || DEFAULT_BRANCH,
      };
      const updated = { ...current, [field]: value };
      if (field === 'pemasukan' && parseDigits(value) > 0) {
        updated.pengeluaran = '';
      } else if (field === 'pengeluaran' && parseDigits(value) > 0) {
        updated.pemasukan = '';
      }
      return { ...prev, [key]: updated };
    });
  };

  const updateTikikuChannel = (
    item: PinnedDailyItem,
    channel: keyof TikikuBreakdown,
    rawValue: string
  ) => {
    const num = parseDigits(rawValue);
    const next: TikikuBreakdown = {
      ...tikikuRef.current,
      [channel]: num,
    };
    tikikuRef.current = next;
    setTikikuBreakdown(next);

    const sum = next.tunai + next.transfer + next.qris;
    const key = `pin:${item.key}`;
    setDrafts((prev) => {
      const current = prev[key] || emptyPinnedDraft(item, defaultBranch);
      return {
        ...prev,
        [key]: {
          ...current,
          pemasukan: sum > 0 ? String(sum) : '',
          pengeluaran: sum > 0 ? '' : current.pengeluaran,
          notes: formatTikikuNotes(next),
        },
      };
    });
  };

  const commitPinnedSlot = async (
    item: PinnedDailyItem,
    deterministicId: string,
    existingTx: FinancialTransaction | null,
    overrideDraft?: RowDraft
  ) => {
    const key = `pin:${item.key}`;
    const draft = overrideDraft || drafts[key];
    if (!draft) return;

    const inVal = parseDigits(draft.pemasukan);
    const outVal = parseDigits(draft.pengeluaran);
    const nextType: TransactionType = inVal > 0 ? 'pemasukan' : outVal > 0 ? 'pengeluaran' : item.defaultType;
    const nextAmount = inVal > 0 ? inVal : outVal;

    // Nothing entered yet on an empty pinned row -> skip write
    if (!existingTx && nextAmount <= 0) {
      return;
    }

    // If user cleared the amount on an existing saved pinned row, revert draft cleanly
    if (existingTx && nextAmount <= 0) {
      setRowError(`Gunakan tombol reset untuk mengosongkan nilai "${item.label}".`);
      setDrafts((prev) => ({
        ...prev,
        [key]: {
          ...toDraft(existingTx),
          description: item.label,
          category: item.category,
        },
      }));
      return;
    }

    // Skip no-op write if unchanged
    const isCorpPin = item.key === 'pengiriman_corporate';
    const isCodPin = item.key === 'pengiriman_cod';
    const nextPaymentMethod = (
      isCorpPin
        ? 'Tempo Korporat'
        : isCodPin
          ? 'COD (Bayar di Tujuan)'
          : draft.paymentMethod || existingTx?.paymentMethod || 'Tunai / Kas'
    ) as PaymentMethod;

    if (existingTx) {
      const unchanged =
        nextType === existingTx.type &&
        nextAmount === existingTx.amount &&
        draft.notes.trim() === (existingTx.notes || '') &&
        nextPaymentMethod === (existingTx.paymentMethod || 'Tunai / Kas') &&
        item.category === existingTx.category &&
        item.label === existingTx.description;
      if (unchanged) return;
    }

    setRowError(null);
    setSavingKey(key);
    try {
      const payload: TransactionInputPayload = {
        menuId: existingTx?.menuId || dailyMenu?.id || DAILY_MENU_ID,
        type: nextType,
        date: selectedDate,
        referenceNo: existingTx?.referenceNo || '',
        category: item.category,
        description: item.label,
        amount: nextAmount,
        branch: existingTx?.branch || defaultBranch || DEFAULT_BRANCH,
        paymentMethod: nextPaymentMethod,
        status: existingTx?.status || (isCorpPin ? 'pending' : isAdmin ? 'terverifikasi' : 'tercatat'),
        notes: draft.notes.trim(),
      };
      if (existingTx) {
        await onUpdateRow(existingTx.id, payload);
      } else {
        await onCreateRow(payload, deterministicId);
      }
      setSavedKey(key);
      window.setTimeout(() => {
        setSavedKey((curr) => (curr === key ? null : curr));
      }, 1800);
    } catch {
      setRowError(`Gagal menyimpan baris "${item.label}". Periksa izin akses Anda.`);
    } finally {
      setSavingKey(null);
    }
  };

  const commitExtraRowUpdate = async (tx: FinancialTransaction) => {
    const draft = drafts[tx.id];
    if (!draft) return;

    const cleanDesc = draft.description.trim();
    const inVal = parseDigits(draft.pemasukan);
    const outVal = parseDigits(draft.pengeluaran);
    const nextType: TransactionType = inVal > 0 ? 'pemasukan' : 'pengeluaran';
    const nextAmount = inVal > 0 ? inVal : outVal;

    const unchanged =
      cleanDesc === tx.description &&
      draft.category === tx.category &&
      draft.paymentMethod === (tx.paymentMethod || 'Tunai / Kas') &&
      draft.notes.trim() === (tx.notes || '') &&
      draft.branch === tx.branch &&
      nextType === tx.type &&
      nextAmount === tx.amount;

    if (unchanged) return;

    if (cleanDesc.length < 2) {
      setRowError('Nama pengeluaran / pemasukan minimal 2 karakter.');
      setDrafts((prev) => ({ ...prev, [tx.id]: toDraft(tx) }));
      return;
    }
    if (nextAmount <= 0) {
      setRowError('Isi salah satu nominal pada kolom Pemasukan atau Pengeluaran.');
      setDrafts((prev) => ({ ...prev, [tx.id]: toDraft(tx) }));
      return;
    }

    setRowError(null);
    setSavingKey(tx.id);
    try {
      await onUpdateRow(tx.id, {
        menuId: tx.menuId,
        type: nextType,
        date: tx.date,
        referenceNo: tx.referenceNo || '',
        category: draft.category || 'Lain-lain',
        description: cleanDesc,
        amount: nextAmount,
        branch: draft.branch || tx.branch,
        paymentMethod: (draft.paymentMethod || tx.paymentMethod || 'Tunai / Kas') as PaymentMethod,
        status: tx.status,
        notes: draft.notes.trim(),
      });
      setSavedKey(tx.id);
      window.setTimeout(() => {
        setSavedKey((curr) => (curr === tx.id ? null : curr));
      }, 1800);
    } catch {
      setRowError('Gagal menyimpan perubahan baris. Periksa izin akses Anda.');
      setDrafts((prev) => ({ ...prev, [tx.id]: toDraft(tx) }));
    } finally {
      setSavingKey(null);
    }
  };

  const handlePinnedKeyDown = (
    e: KeyboardEvent<HTMLInputElement>,
    item: PinnedDailyItem,
    docId: string,
    tx: FinancialTransaction | null
  ) => {
    if (e.key === 'Enter') {
      e.currentTarget.blur();
      void commitPinnedSlot(item, docId, tx);
    }
  };

  const handleExtraKeyDown = (e: KeyboardEvent<HTMLInputElement>, tx: FinancialTransaction) => {
    if (e.key === 'Enter') {
      e.currentTarget.blur();
      void commitExtraRowUpdate(tx);
    }
  };

  const handleAddNewRow = async () => {
    setRowError(null);
    const cleanDesc = newDesc.trim();
    const inVal = parseDigits(newPemasukan);
    const outVal = parseDigits(newPengeluaran);

    if (cleanDesc.length < 2) {
      setRowError('Isi kolom "Nama Pengeluaran / Pemasukan" terlebih dahulu.');
      return;
    }
    if (inVal <= 0 && outVal <= 0) {
      setRowError('Masukkan nominal di kolom Pemasukan atau Pengeluaran.');
      return;
    }

    const type: TransactionType = inVal > 0 ? 'pemasukan' : 'pengeluaran';
    const amount = inVal > 0 ? inVal : outVal;

    setAddingNew(true);
    try {
      await onCreateRow({
        menuId: dailyMenu?.id || DAILY_MENU_ID,
        type,
        date: selectedDate,
        referenceNo: '',
        category: newCategory || 'Lain-lain',
        description: cleanDesc,
        amount,
        branch: DEFAULT_BRANCH,
        paymentMethod: (newMethod || 'Tunai / Kas') as PaymentMethod,
        status: isAdmin ? 'terverifikasi' : 'tercatat',
        notes: newNotes.trim(),
      });
      setNewDesc('');
      setNewPemasukan('');
      setNewPengeluaran('');
      setNewNotes('');
    } catch {
      setRowError('Gagal menambahkan baris baru ke database.');
    } finally {
      setAddingNew(false);
    }
  };

  const handleNewKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void handleAddNewRow();
    }
  };

  const handleExportJPG = async () => {
    setRowError(null);
    setExportingJpg(true);
    try {
      const pinnedExport: DailyReportJpgRow[] = pinnedSlots.map((slot, idx) => {
        if (slot.item.key === 'pengiriman_corporate') {
          const cLatest = dailyCorporateSummary.latestTx;
          const corpNote =
            dailyCorporateSummary.count > 0
              ? dailyCorporateSummary.unpaid > 0
                ? `${dailyCorporateSummary.count} pengiriman · Piutang ${formatRupiah(dailyCorporateSummary.unpaid)}`
                : `${dailyCorporateSummary.count} pengiriman · Rincian di menu Pengiriman Corporate`
              : 'Input rincian pengiriman hari ini pada menu Pengiriman Corporate';
          return {
            no: idx + 1,
            name: slot.item.label,
            category: 'Tagihan Tempo',
            pemasukan: dailyCorporateSummary.paid,
            pengeluaran: 0,
            notes: corpNote,
            updatedTimeLabel: cLatest
              ? formatTimeWithTzID(cLatest.updatedAt || cLatest.createdAt, cLatest.updatedTzId, cLatest.updatedTz)
              : '',
            updatedByLabel: cLatest ? cLatest.updatedByName || cLatest.createdByName : '',
            isPinned: true,
            isVerified: dailyCorporateSummary.count > 0 && dailyCorporateSummary.unpaid === 0,
            isCorporate: true,
          };
        }

        if (slot.item.key === 'pengiriman_cod') {
          const codLatest = dailyCodSummary.latestTx;
          const codNote =
            dailyCodSummary.count > 0
              ? dailyCodSummary.unpaid > 0
                ? `${dailyCodSummary.count} pengiriman · Piutang ${formatRupiah(dailyCodSummary.unpaid)}`
                : `${dailyCodSummary.count} pengiriman · Rincian di menu Pengiriman COD`
              : 'Input rincian pengiriman hari ini pada menu Pengiriman COD';
          return {
            no: idx + 1,
            name: slot.item.label,
            category: 'Pengiriman COD',
            pemasukan: dailyCodSummary.paid,
            pengeluaran: 0,
            notes: codNote,
            updatedTimeLabel: codLatest
              ? formatTimeWithTzID(codLatest.updatedAt || codLatest.createdAt, codLatest.updatedTzId, codLatest.updatedTz)
              : '',
            updatedByLabel: codLatest ? codLatest.updatedByName || codLatest.createdByName : '',
            isPinned: true,
            isVerified: dailyCodSummary.count > 0 && dailyCodSummary.unpaid === 0,
            isCorporate: false,
            isCod: true,
          };
        }

        const key = `pin:${slot.item.key}`;
        const draft = drafts[key];
        const tx = slot.tx;
        const pemasukan = draft
          ? parseDigits(draft.pemasukan)
          : tx && tx.type === 'pemasukan'
            ? tx.amount
            : 0;
        const pengeluaran = draft
          ? parseDigits(draft.pengeluaran)
          : tx && tx.type === 'pengeluaran'
            ? tx.amount
            : 0;
        const notes = draft ? draft.notes.trim() : tx?.notes || '';
        return {
          no: idx + 1,
          name: slot.item.label,
          category: 'Default Harian',
          pemasukan,
          pengeluaran,
          notes,
          updatedTimeLabel: tx
            ? formatTimeWithTzID(tx.updatedAt || tx.createdAt, tx.updatedTzId, tx.updatedTz)
            : '',
          updatedByLabel: tx ? tx.updatedByName || tx.createdByName : '',
          isPinned: true,
          isVerified: tx?.status === 'terverifikasi',
          isCorporate: false,
        };
      });

      const extraExport: DailyReportJpgRow[] = extraRows.map((tx, idx) => {
        const isDebtRow = isDebtTransaction(tx);
        const debtBorrow = isDebtBorrowTransaction(tx);
        const debtRepay = isDebtRepayTransaction(tx);
        const draft = isDebtRow ? undefined : drafts[tx.id];
        const pemasukan = draft
          ? parseDigits(draft.pemasukan)
          : tx.type === 'pemasukan'
            ? tx.amount
            : 0;
        const pengeluaran = draft
          ? parseDigits(draft.pengeluaran)
          : tx.type === 'pengeluaran'
            ? tx.amount
            : 0;
        const nextCat = draft ? draft.category || tx.category : tx.category;
        const nextName = draft ? draft.description.trim() || tx.description : tx.description;
        const rawNotes = draft ? draft.notes.trim() : (tx.notes || '').trim();
        const methodSuffix =
          isDebtRow && tx.paymentMethod
            ? rawNotes
              ? `${rawNotes} · ${tx.paymentMethod}`
              : `Metode: ${tx.paymentMethod}`
            : rawNotes;
        return {
          no: pinnedSlots.length + idx + 1,
          name: nextName,
          category: nextCat,
          pemasukan,
          pengeluaran,
          notes: methodSuffix,
          updatedTimeLabel: formatTimeWithTzID(tx.updatedAt || tx.createdAt, tx.updatedTzId, tx.updatedTz),
          updatedByLabel: tx.updatedByName || tx.createdByName,
          isPinned: false,
          isVerified: tx.status === 'terverifikasi',
          isCorporate: isCorporateTransaction({
            id: tx.id,
            description: nextName,
            category: nextCat,
          }),
          isDebt: isDebtRow,
          debtKind: debtBorrow ? 'borrow' : debtRepay ? 'repay' : undefined,
          restoredLabel: formatRestoredBadgeID(tx) || undefined,
        };
      });

      const rows = [...pinnedExport, ...extraExport];
      const exportDraftTransactions = [
        ...dateTransactions.map((tx) => {
          if (isCorporateTransaction(tx) || isCodTransaction(tx) || isDebtTransaction(tx)) {
            return {
              id: tx.id,
              description: tx.description,
              category: tx.category,
              notes: tx.notes,
              status: tx.status,
              paymentMethod: tx.paymentMethod,
              type: tx.type,
              amount: tx.amount,
            };
          }
          const pinnedMatch = pinnedSlots.find((s) => s.tx?.id === tx.id);
          const draft = pinnedMatch ? drafts[`pin:${pinnedMatch.item.key}`] : drafts[tx.id];
          if (!draft) {
            return {
              id: tx.id,
              description: tx.description,
              category: tx.category,
              notes: tx.notes,
              status: tx.status,
              paymentMethod: tx.paymentMethod,
              type: tx.type,
              amount: tx.amount,
            };
          }
          const inAmt = parseDigits(draft.pemasukan);
          const outAmt = parseDigits(draft.pengeluaran);
          const nextType: 'pemasukan' | 'pengeluaran' =
            inAmt > 0 ? 'pemasukan' : outAmt > 0 ? 'pengeluaran' : tx.type;
          const nextAmt = inAmt > 0 ? inAmt : outAmt > 0 ? outAmt : 0;
          return {
            id: tx.id,
            description: pinnedMatch ? pinnedMatch.item.label : draft.description.trim() || tx.description,
            category: pinnedMatch ? 'Default Harian' : draft.category || tx.category,
            notes: draft.notes.trim(),
            status: tx.status,
            paymentMethod: draft.paymentMethod || tx.paymentMethod,
            type: nextType,
            amount: nextAmt,
          };
        }),
        ...pinnedSlots
          .filter(
            (s) =>
              !s.tx &&
              s.item.key !== 'pengiriman_corporate' &&
              s.item.key !== 'pengiriman_cod'
          )
          .flatMap((s) => {
            const draft = drafts[`pin:${s.item.key}`];
            if (!draft) return [];
            const inAmt = parseDigits(draft.pemasukan);
            const outAmt = parseDigits(draft.pengeluaran);
            if (inAmt <= 0 && outAmt <= 0) return [];
            return [
              {
                id: s.docId,
                description: s.item.label,
                category: 'Default Harian',
                notes: draft.notes.trim(),
                status: 'tercatat' as const,
                paymentMethod: draft.paymentMethod || 'Tunai / Kas',
                type: (inAmt > 0 ? 'pemasukan' : 'pengeluaran') as 'pemasukan' | 'pengeluaran',
                amount: inAmt > 0 ? inAmt : outAmt,
              },
            ];
          }),
      ];
      const exportFin = computeFinancialTotals(exportDraftTransactions, {
        includePaidCorporate: true,
      });

      await downloadDailyReportAsJpg({
        dateISO: selectedDate,
        rows,
        totalPemasukan: exportFin.pemasukanDiterima,
        totalPengeluaran: exportFin.pengeluaran,
        totalKasMasuk: exportFin.totalKasMasuk,
        tunaiIn: exportFin.tunaiIn,
        tunaiOut: exportFin.tunaiOut,
        nonTunaiTransfer: exportFin.nonTunaiTransfer,
        nonTunaiQris: exportFin.nonTunaiQris,
        nonTunaiOut: exportFin.nonTunaiOut,
        saldoBersih: exportFin.saldoKas,
        saldoTunai: exportFin.saldoTunai,
        saldoNonTunai: exportFin.saldoNonTunai,
        tikikuTransfer: exportFin.tikikuTransfer,
        tikikuQris: exportFin.tikikuQris,
        corporateTotal: exportFin.corporateTotal,
        corporatePaid: exportFin.corporatePaid,
        corporateUnpaid: exportFin.corporateUnpaid,
        codPaid: exportFin.codPaid,
        codUnpaid: exportFin.codUnpaid,
        pinjamanMasuk: exportFin.pinjamanMasuk,
        pembayaranUtang: exportFin.pembayaranUtang,
        saldoUtang: unpaidDailyDebt.total,
        unpaidDebtCount: unpaidDailyDebt.count,
        latestUpdateLabel: totals.latestTx
          ? formatDateTimeWithTzID(
              totals.latestTx.updatedAt || totals.latestTx.createdAt,
              totals.latestTx.updatedTzId,
              totals.latestTx.updatedTz
            )
          : '',
        latestUpdatedBy: totals.latestTx
          ? totals.latestTx.updatedByName || totals.latestTx.createdByName
          : '',
        dailyNote: combinedDailyNoteForExport,
      });
    } catch {
      setRowError('Gagal membuat file gambar JPG laporan harian.');
    } finally {
      setExportingJpg(false);
    }
  };

  const executeDelete = async () => {
    if (!confirmDeleteTx) return;
    setDeletingId(confirmDeleteTx.id);
    try {
      await onDeleteRow(confirmDeleteTx);
      setConfirmDeleteTx(null);
      setConfirmResetLabel(null);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Control Bar + Live Last Update Metadata */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-semibold text-[#0040C0]">Spreadsheet Live Update</span>
            <span aria-hidden="true">·</span>
            <span className="font-medium text-slate-700">{DEFAULT_BRANCH}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              {totals.latestTx ? (
                <>
                  Update terakhir{' '}
                  <strong className="font-semibold text-slate-800">
                    {formatDateTimeWithTzID(
                      totals.latestTx.updatedAt || totals.latestTx.createdAt,
                      totals.latestTx.updatedTzId,
                      totals.latestTx.updatedTz
                    )}
                  </strong>{' '}
                  oleh{' '}
                  <UserAvatarChip
                    uid={totals.latestTx.updatedBy || totals.latestTx.createdBy}
                    name={totals.latestTx.updatedByName || totals.latestTx.createdByName}
                    size="sm"
                  />
                </>
              ) : (
                'Belum ada input pada tanggal ini'
              )}
            </span>
          </div>
          <div className="space-y-0.5">
            <h2 className="text-xl font-bold text-slate-900 leading-tight">
              Laporan Keuangan Harian
            </h2>
            <p className="text-xs font-semibold text-[#0040C0]">
              {formatDateID(selectedDate)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
          <div className="inline-flex items-center rounded-lg border border-slate-300 bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => onChangeDate(shiftDateISO(selectedDate, -1))}
              className="p-2 hover:bg-slate-100 text-slate-700 cursor-pointer border-r border-slate-200"
              title="Hari sebelumnya"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <input
              type="date"
              min="1990-01-01"
              max={todayISO}
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value && e.target.value <= todayISO) onChangeDate(e.target.value);
              }}
              aria-label="Pilih tanggal laporan harian"
              className="px-3 py-1.5 text-xs font-semibold text-slate-900 bg-white focus:outline-none tabular-nums cursor-pointer"
            />
            <button
              type="button"
              disabled={selectedDate >= todayISO}
              onClick={() => {
                const next = shiftDateISO(selectedDate, 1);
                if (next <= todayISO) onChangeDate(next);
              }}
              className="p-2 hover:bg-slate-100 text-slate-700 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer border-l border-slate-200"
              title="Hari berikutnya"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onChangeDate(todayISO)}
            className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            Hari Ini
          </button>

          <button
            type="button"
            disabled={exportingJpg}
            onClick={() => void handleExportJPG()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            {exportingJpg ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            {exportingJpg ? 'Mengunduh...' : 'Unduh JPG'}
          </button>
          <button
            type="button"
            onClick={handlePrintSorted}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak
          </button>
        </div>
      </div>

      {/* Inline Error Banner */}
      {rowError && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs font-medium">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            <span>{rowError}</span>
          </div>
          <button
            type="button"
            onClick={() => setRowError(null)}
            className="underline cursor-pointer shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Daily Summary KPI Row (6 cards including persistent Saldo Utang) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        <KpiCard
          tone="blue"
          label="Pemasukan Usaha"
          value={formatRupiah(totals.pemasukan)}
          sub={
            totals.pinjamanMasuk > 0
              ? `+ Pinj. ${formatRupiah(totals.pinjamanMasuk)} · Total ${formatRupiah(totals.totalKasMasuk)}`
              : undefined
          }
        />
        <KpiCard
          tone="red"
          label="Total Pengeluaran"
          value={formatRupiah(totals.pengeluaran)}
          sub={
            totals.pembayaranUtang > 0
              ? `Saldo Kas: ${formatRupiah(totals.saldo)} · Utang: ${formatRupiah(totals.pembayaranUtang)}`
              : `Saldo Kas: ${formatRupiah(totals.saldo)}`
          }
        />
        <KpiCard
          tone={totals.saldoTunai >= 0 ? 'emerald' : 'red'}
          label="Saldo Tunai"
          value={formatRupiah(totals.saldoTunai)}
          sub={`Masuk ${formatRupiah(totals.tunaiIn)} − Keluar ${formatRupiah(totals.tunaiOut)}`}
        />
        <KpiCard
          tone="indigo"
          label="Saldo Non-Tunai"
          value={formatRupiah(totals.saldoNonTunai)}
          sub={
            totals.nonTunaiOut > 0
              ? `Tf ${formatRupiah(totals.nonTunaiTransfer)} · QRIS ${formatRupiah(totals.nonTunaiQris)} − ${formatRupiah(totals.nonTunaiOut)}`
              : `Tf: ${formatRupiah(totals.nonTunaiTransfer)} · QRIS: ${formatRupiah(totals.nonTunaiQris)}`
          }
        />
        <PiutangKpiCard
          corporateUnpaid={totals.corporateUnpaid}
          codUnpaid={totals.codUnpaid}
          corporatePaid={totals.corporatePaid}
          codPaid={totals.codPaid}
        />
        <KpiCard
          tone={unpaidDailyDebt.total > 0 ? 'rose' : 'slate'}
          label="Saldo Utang Harian"
          value={formatRupiah(unpaidDailyDebt.total)}
          onClick={() => onOpenUtang?.()}
          sub={
            unpaidDailyDebt.count > 0
              ? `${unpaidDailyDebt.count} belum lunas${
                  unpaidDailyDebt.partialCount > 0 ? ` (${unpaidDailyDebt.partialCount} dicicil)` : ''
                } · Kelola`
              : 'Tidak ada utang aktif'
          }
        />
      </div>

      {/* Quick Pinjam Uang / Utang Harian Strip */}
      {onCreateDebt && (
        <div className="bg-white border border-red-200/80 rounded-xl overflow-hidden no-print">
          <button
            type="button"
            onClick={() => {
              setDebtFormOpen((v) => !v);
              setDebtFeedback(null);
            }}
            className="w-full px-4 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-red-50/40 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <HandCoins className="w-4 h-4 text-[#DC2626]" />
              <span className="text-xs font-bold text-slate-900">
                Pinjam Uang / Utang Harian
              </span>
            </div>
            <span className="text-[11px] font-semibold text-[#DC2626]">
              {debtFormOpen ? 'Tutup' : '+ Catat Pinjaman'}
            </span>
          </button>
          {debtFormOpen && (
            <form onSubmit={handleSubmitDebt} className="px-4 pb-4 pt-2 border-t border-red-100 space-y-2.5 bg-red-50/20">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                <input
                  type="text"
                  value={debtName}
                  onChange={(e) => setDebtName(e.target.value)}
                  placeholder="Nama pemberi pinjaman..."
                  className="lg:col-span-2 px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:outline-none"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  value={debtAmountRaw}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/[^\d]/g, '');
                    setDebtAmountRaw(digits ? Number(digits).toLocaleString('id-ID') : '');
                  }}
                  placeholder="Nominal (Rp)"
                  className="px-3 py-2 text-xs font-mono font-semibold rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:outline-none"
                />
                <input
                  type="date"
                  max={todayISO}
                  value={debtDate}
                  onChange={(e) => {
                    if (e.target.value && e.target.value <= todayISO) setDebtDate(e.target.value);
                  }}
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:outline-none"
                />
                <select
                  value={debtMethod}
                  onChange={(e) => setDebtMethod(e.target.value)}
                  className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:outline-none cursor-pointer"
                >
                  {PAYMENT_METHODS.map((pm) => (
                    <option key={pm} value={pm}>
                      {pm}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                <input
                  type="text"
                  value={debtNotes}
                  onChange={(e) => setDebtNotes(e.target.value)}
                  placeholder="Dipakai buat bayar apa? (contoh: talangan bensin / operasional)"
                  className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white focus:border-[#0040C0] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={savingDebt}
                  className="px-4 py-2 text-xs font-bold rounded-lg bg-[#DC2626] text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {savingDebt ? 'Menyimpan...' : 'Simpan Pinjaman'}
                </button>
              </div>
              {debtFeedback && (
                <p className="text-[11px] font-medium text-emerald-700">{debtFeedback}</p>
              )}
            </form>
          )}
        </div>
      )}

      {/* Live Spreadsheet Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto lg:overflow-x-visible">
          <table className="w-full min-w-[780px] lg:min-w-0 lg:table-fixed text-xs border-collapse">
            <thead>
              <tr className="bg-[#002B7F] text-white font-semibold">
                <th className="text-center px-1.5 py-2.5 w-[4%] border-r border-white/15">No</th>
                <th className="text-left px-2.5 py-2.5 w-[18%] border-r border-white/15">
                  Nama Pengeluaran / Pemasukan
                </th>
                <th className="text-left px-2.5 py-2.5 w-[16%] border-r border-white/15">
                  Kategori
                </th>
                <th className="text-right px-2 py-2.5 w-[13%] border-r border-white/15">
                  Pemasukan
                </th>
                <th className="text-right px-2 py-2.5 w-[13%] border-r border-white/15">
                  Pengeluaran
                </th>
                <th className="text-left px-2.5 py-2.5 w-[14%] border-r border-white/15">
                  Keterangan
                </th>
                <th className="text-left px-2 py-2.5 w-[14%] border-r border-white/15">
                  Jam & Pengupdate
                </th>
                <th className="text-center px-1.5 py-2.5 w-[8%] no-print">Aksi</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-200">
              {/* 6 Pinned Default Daily Rows (MODAL is #1) */}
              {pinnedSlots.map(({ item, docId, tx }, idx) => {
                const key = `pin:${item.key}`;
                const draft = drafts[key] || emptyPinnedDraft(item, defaultBranch);
                const locked = !isAdmin && tx?.status === 'terverifikasi';
                const canReset = Boolean(tx && (isAdmin || (!locked && tx.createdBy === currentUserId)));
                const isSaving = savingKey === key;
                const isSaved = savedKey === key;
                const isCorpPin = item.key === 'pengiriman_corporate';
                const isCodPin = item.key === 'pengiriman_cod';

                return (
                  <tr
                    key={key}
                    className={`transition-colors ${
                      tx?.status === 'terverifikasi'
                        ? 'bg-emerald-50/35 hover:bg-emerald-50/55'
                        : isCorpPin
                          ? 'bg-amber-50/40 hover:bg-amber-50/65'
                          : isCodPin
                            ? 'bg-teal-50/40 hover:bg-teal-50/65'
                            : 'bg-slate-50/60 hover:bg-blue-50/30'
                    }`}
                  >
                    <td className="px-1.5 py-2 text-center font-mono font-semibold text-slate-600 border-r border-slate-100 tabular-nums">
                      {idx + 1}
                    </td>

                    {/* Pinned Locked Name */}
                    <td className="px-2.5 py-2 border-r border-slate-100">
                      <div className="flex items-center gap-1.5 font-bold text-slate-900 tracking-tight min-w-0">
                        <MarqueeText>{item.label}</MarqueeText>
                      </div>
                    </td>

                    {/* Pinned Locked Category Label + Payment Method Selector */}
                    <td className="px-2 py-1.5 border-r border-slate-100">
                      {isCorpPin ? (
                        <div className="leading-tight px-0.5">
                          <span className="text-amber-800 font-semibold text-[11px]">
                            Tagihan Tempo
                          </span>
                        </div>
                      ) : isCodPin ? (
                        <div className="leading-tight px-0.5">
                          <span className="text-teal-800 font-semibold text-[11px]">
                            Piutang COD
                          </span>
                        </div>
                      ) : item.key === 'tikiku' ? (
                        <div className="leading-tight px-0.5">
                          <div className="text-[10px] text-[#0040C0] font-medium">
                            3 Kanal Pembayaran
                          </div>
                        </div>
                      ) : (
                        <div className="leading-tight space-y-0.5">
                          <select
                            disabled={locked}
                            value={draft.paymentMethod || 'Tunai / Kas'}
                            onChange={(e) => {
                              const nextMethod = e.target.value as PaymentMethod;
                              const nextDraft: RowDraft = {
                                ...draft,
                                paymentMethod: nextMethod,
                              };
                              setDraftField(
                                key,
                                'paymentMethod',
                                nextMethod,
                                emptyPinnedDraft(item, defaultBranch)
                              );
                              if (tx) {
                                void commitPinnedSlot(item, docId, tx, nextDraft);
                              }
                            }}
                            aria-label={`Metode pembayaran ${item.label}`}
                            className="w-full py-0.5 text-[10px] font-semibold text-slate-700 bg-transparent focus:outline-none focus:text-[#0040C0] cursor-pointer disabled:cursor-default"
                          >
                            {PAYMENT_METHODS.filter(
                              (m) => m !== 'Tempo Korporat' && m !== 'COD (Bayar di Tujuan)'
                            ).map((m) => (
                              <option key={m} value={m}>
                                {m}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </td>

                    {isCorpPin ? (
                      <>
                        <td
                          colSpan={4}
                          onClick={onOpenCorporate}
                          title="Klik untuk membuka menu Pengiriman Corporate pada tanggal ini"
                          className="px-3.5 py-2.5 border-r border-amber-200/70 bg-amber-50/70 hover:bg-amber-100/70 transition-colors cursor-pointer"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-amber-900">
                              Input rincian pengiriman hari ini pada menu Pengiriman Corporate
                            </span>
                            {dailyCorporateSummary.count > 0 && (
                              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold text-amber-800 tabular-nums shrink-0">
                                {dailyCorporateSummary.unpaid > 0 && (
                                  <span>Piutang {formatRupiah(dailyCorporateSummary.unpaid)}</span>
                                )}
                                <span className="font-sans text-[10px] font-medium text-amber-700/90">
                                  ({dailyCorporateSummary.count} pengiriman)
                                </span>
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-1.5 py-1.5 text-center whitespace-nowrap no-print bg-amber-50/70">
                          <button
                            type="button"
                            onClick={onOpenCorporate}
                            className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-semibold cursor-pointer whitespace-nowrap"
                          >
                            <span>Buka</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        </td>
                      </>
                    ) : isCodPin ? (
                      <>
                        <td
                          colSpan={4}
                          onClick={onOpenCod}
                          title="Klik untuk membuka menu Pengiriman COD pada tanggal ini"
                          className="px-3.5 py-2.5 border-r border-teal-200/70 bg-teal-50/70 hover:bg-teal-100/70 transition-colors cursor-pointer"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-teal-900">
                              Input rincian pengiriman hari ini pada menu Pengiriman COD
                            </span>
                            {dailyCodSummary.count > 0 && (
                              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold text-teal-800 tabular-nums shrink-0">
                                {dailyCodSummary.unpaid > 0 && (
                                  <span>Piutang {formatRupiah(dailyCodSummary.unpaid)}</span>
                                )}
                                <span className="font-sans text-[10px] font-medium text-teal-700/90">
                                  ({dailyCodSummary.count} pengiriman)
                                </span>
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-1.5 py-1.5 text-center whitespace-nowrap no-print bg-teal-50/70">
                          <button
                            type="button"
                            onClick={onOpenCod}
                            className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-md bg-teal-600 hover:bg-teal-700 text-white text-[10px] font-semibold cursor-pointer whitespace-nowrap"
                          >
                            <span>Buka</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        </td>
                      </>
                    ) : (
                    <>
                    {/* Pemasukan (Rp) — auto-summed for TIKIKU from Tunai + Transfer + QRIS */}
                    <td className="p-0 border-r border-slate-100 bg-white align-middle">
                      {item.key === 'tikiku' ? (
                        <div
                          title="Dihitung dari rincian Tunai + Transfer + QRIS di kolom Keterangan"
                          className="w-full px-2 py-2 flex items-center justify-between gap-1 font-mono text-[11px] tabular-nums font-semibold text-[#0040C0] bg-blue-50/35 whitespace-nowrap"
                        >
                          {parseDigits(draft.pemasukan) > 0 ? (
                            <>
                              <span className="shrink-0">Rp</span>
                              <span className="text-right">{formatInputDigits(draft.pemasukan)}</span>
                            </>
                          ) : (
                            <span className="w-full text-right text-slate-300 font-normal">—</span>
                          )}
                        </div>
                      ) : (
                        <div
                          className={`flex items-center px-2 bg-transparent focus-within:ring-1 focus-within:ring-inset ${
                            isCorpPin
                              ? 'bg-amber-50/30 focus-within:bg-amber-50/70 focus-within:ring-amber-600'
                              : 'focus-within:bg-blue-50/70 focus-within:ring-[#0040C0]'
                          }`}
                        >
                          {parseDigits(draft.pemasukan) > 0 && (
                            <span
                              className={`font-mono text-[11px] font-semibold shrink-0 select-none ${
                                isCorpPin ? 'text-amber-700' : 'text-[#0040C0]'
                              }`}
                            >
                              Rp
                            </span>
                          )}
                          <input
                            type="text"
                            inputMode="numeric"
                            disabled={locked}
                            value={formatInputDigits(draft.pemasukan)}
                            placeholder="—"
                            onChange={(e) =>
                              setDraftField(
                                key,
                                'pemasukan',
                                e.target.value,
                                emptyPinnedDraft(item, defaultBranch)
                              )
                            }
                            onBlur={() => void commitPinnedSlot(item, docId, tx)}
                            onKeyDown={(e) => handlePinnedKeyDown(e, item, docId, tx)}
                            className={`w-full min-w-0 py-2.5 pl-1 bg-transparent text-right font-mono text-[11px] tabular-nums font-semibold placeholder:text-slate-300 focus:outline-none ${
                              isCorpPin
                                ? 'text-amber-700 disabled:text-amber-700/80'
                                : 'text-[#0040C0] disabled:text-[#0040C0]/80'
                            }`}
                          />
                        </div>
                      )}
                    </td>

                    {/* Editable Pengeluaran (Rp) */}
                    <td className="p-0 border-r border-slate-100 bg-white align-middle">
                      <div className="flex items-center px-2 bg-transparent focus-within:bg-red-50/60 focus-within:ring-1 focus-within:ring-inset focus-within:ring-[#DC2626]">
                        {parseDigits(draft.pengeluaran) > 0 && (
                          <span className="font-mono text-[11px] font-semibold text-[#DC2626] shrink-0 select-none">
                            Rp
                          </span>
                        )}
                        <input
                          type="text"
                          inputMode="numeric"
                          disabled={locked || (item.key === 'tikiku' && parseDigits(draft.pemasukan) > 0)}
                          value={formatInputDigits(draft.pengeluaran)}
                          placeholder="—"
                          onChange={(e) =>
                            setDraftField(
                              key,
                              'pengeluaran',
                              e.target.value,
                              emptyPinnedDraft(item, defaultBranch)
                            )
                          }
                          onBlur={() => void commitPinnedSlot(item, docId, tx)}
                          onKeyDown={(e) => handlePinnedKeyDown(e, item, docId, tx)}
                          className="w-full min-w-0 py-2.5 pl-1 bg-transparent text-right font-mono text-[11px] tabular-nums font-semibold text-[#DC2626] placeholder:text-slate-300 focus:outline-none disabled:text-[#DC2626]/80"
                        />
                      </div>
                    </td>

                    {/* Editable Keterangan (3 payment channel inputs for TIKIKU) */}
                    <td className="p-0 border-r border-slate-100 bg-white align-middle">
                      {item.key === 'tikiku' ? (
                        <div className="px-2 py-1.5 space-y-1">
                          {(
                            [
                              { id: 'tunai', label: 'Tunai' },
                              { id: 'transfer', label: 'Transfer' },
                              { id: 'qris', label: 'QRIS' },
                            ] as const
                          ).map((ch) => (
                            <div key={ch.id} className="flex items-center gap-1">
                              <label className="text-[10px] font-semibold text-slate-500 w-10 shrink-0">
                                {ch.label}
                              </label>
                              <div className="flex items-center w-full min-w-0 px-1.5 py-0.5 rounded border border-slate-200 bg-slate-50/70 focus-within:bg-white focus-within:border-[#0040C0]">
                                <span
                                  className={`font-mono text-[10px] shrink-0 select-none ${
                                    tikikuBreakdown[ch.id] > 0 ? 'text-slate-600' : 'text-slate-300'
                                  }`}
                                >
                                  Rp
                                </span>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  disabled={locked}
                                  value={
                                    tikikuBreakdown[ch.id] > 0
                                      ? tikikuBreakdown[ch.id].toLocaleString('id-ID')
                                      : ''
                                  }
                                  placeholder="0"
                                  onChange={(e) =>
                                    updateTikikuChannel(item, ch.id, e.target.value)
                                  }
                                  onBlur={() => {
                                    const b = tikikuRef.current;
                                    const sum = b.tunai + b.transfer + b.qris;
                                    const latestDraft: RowDraft = {
                                      ...draft,
                                      pemasukan: sum > 0 ? String(sum) : '',
                                      pengeluaran: sum > 0 ? '' : draft.pengeluaran,
                                      notes: formatTikikuNotes(b),
                                    };
                                    void commitPinnedSlot(item, docId, tx, latestDraft);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.currentTarget.blur();
                                    }
                                  }}
                                  className="w-full min-w-0 pl-1 text-[11px] font-mono tabular-nums text-right bg-transparent text-slate-800 placeholder:text-slate-300 focus:outline-none disabled:opacity-60"
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <input
                          type="text"
                          disabled={locked}
                          maxLength={400}
                          value={draft.notes}
                          placeholder="Isi keterangan..."
                          onChange={(e) =>
                            setDraftField(
                              key,
                              'notes',
                              e.target.value,
                              emptyPinnedDraft(item, defaultBranch)
                            )
                          }
                          onBlur={() => void commitPinnedSlot(item, docId, tx)}
                          onKeyDown={(e) => handlePinnedKeyDown(e, item, docId, tx)}
                          className="w-full px-2.5 py-2.5 bg-transparent text-slate-700 placeholder:text-slate-300 focus:bg-blue-50/70 focus:outline-none focus:ring-1 focus:ring-inset focus:ring-[#0040C0] disabled:bg-slate-50/60 disabled:text-slate-500"
                        />
                      )}
                    </td>

                    {/* Jam & Siapa Pengupdate */}
                    <td className="px-2 py-2 border-r border-slate-100 whitespace-nowrap overflow-hidden">
                      {isSaving ? (
                        <span className="inline-flex items-center gap-1 text-[#0040C0] font-medium">
                          <Loader2 className="w-3 h-3 animate-spin" />
                          Menyimpan...
                        </span>
                      ) : isSaved ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                          <Check className="w-3 h-3" />
                          Tersimpan
                        </span>
                      ) : tx ? (
                        <div className="leading-tight min-w-0">
                          <div className="font-mono text-[11px] font-semibold text-slate-800 tabular-nums">
                            <MarqueeText>{formatTimeWithTzID(tx.updatedAt || tx.createdAt, tx.updatedTzId, tx.updatedTz)}</MarqueeText>
                          </div>
                          <UserAvatarChip
                            uid={tx.updatedBy || tx.createdBy}
                            name={tx.updatedByName || tx.createdByName}
                            size="xs"
                            className="max-w-full"
                            nameClassName="text-[11px] text-slate-600 font-medium"
                          />
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">Belum diisi</span>
                      )}
                    </td>

                    {/* Aksi (Verify for Admin / Reset value) */}
                    <td className="px-2 py-2 text-center whitespace-nowrap no-print">
                      <div className="inline-flex items-center gap-1">
                        {tx && isAdmin ? (
                          <button
                            type="button"
                            onClick={() =>
                              void onUpdateStatus(
                                tx.id,
                                tx.status === 'terverifikasi' ? 'tercatat' : 'terverifikasi'
                              )
                            }
                            title={
                              tx.status === 'terverifikasi'
                                ? 'Terverifikasi (klik untuk buka kunci)'
                                : 'Verifikasi & kunci baris'
                            }
                            className={`p-1 rounded transition-colors cursor-pointer ${
                              tx.status === 'terverifikasi'
                                ? 'text-emerald-700 hover:bg-emerald-100'
                                : 'text-slate-400 hover:text-emerald-700 hover:bg-slate-100'
                            }`}
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                        ) : locked ? (
                          <span
                            className="p-1 text-emerald-700 inline-flex"
                            title="Sudah diverifikasi bagian Finance"
                          >
                            <Lock className="w-3.5 h-3.5" />
                          </span>
                        ) : null}

                        {canReset && tx && (
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmResetLabel(item.label);
                              setConfirmDeleteTx(tx);
                            }}
                            title={`Reset nilai ${item.label}`}
                            className="p-1 rounded text-slate-400 hover:text-[#DC2626] hover:bg-red-50 transition-colors cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                    </>
                    )}
                  </tr>
                );
              })}

              {/* Section Separator Row before Additional Transactions */}
              {extraRows.length > 0 && !isPrinting && (
                <tr className="bg-slate-100/80 border-t border-slate-200">
                  <td
                    colSpan={8}
                    className="px-3 py-1.5 text-[11px] font-semibold text-slate-500"
                  >
                    Transaksi Tambahan Lainnya
                  </td>
                </tr>
              )}

              {/* Additional Dynamic Rows (grouped & sorted by category automatically on Print) */}
              {(isPrinting
                ? groupedExtraForPrint.flatMap((group) => [
                    { kind: 'group' as const, group },
                    ...group.items.map((item) => ({
                      kind: 'row' as const,
                      tx: item.tx,
                      displayNo: item.displayNo,
                    })),
                  ])
                : extraRows.map((tx, idx) => ({
                    kind: 'row' as const,
                    tx,
                    displayNo: pinnedSlots.length + idx + 1,
                  }))
              ).map((entry) => {
                if (entry.kind === 'group') {
                  const { group } = entry;
                  return (
                    <tr
                      key={`group:${group.category}`}
                      className="bg-teal-50/75 border-t border-b border-teal-200/90 font-bold text-[#002B7F]"
                    >
                      <td colSpan={8} className="px-3 py-1.5 text-[11px]">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                          <span className="uppercase tracking-wide text-slate-900">
                            Kategori: {group.category}
                          </span>
                          <span className="text-teal-300" aria-hidden="true">·</span>
                          <span className="inline-flex flex-wrap items-center gap-x-2.5 text-[11px] font-semibold text-teal-800">
                            <span className="text-[10px] font-medium text-teal-700/90 uppercase tracking-wider">
                              Subtotal kategori
                            </span>
                            {group.totalIn > 0 && (
                              <span className="font-mono font-bold tabular-nums text-teal-900">
                                {group.totalOut > 0 ? 'Masuk ' : ''}Rp {group.totalIn.toLocaleString('id-ID')}
                              </span>
                            )}
                            {group.totalOut > 0 && (
                              <span className="font-mono font-bold tabular-nums text-teal-900">
                                {group.totalIn > 0 ? 'Keluar ' : ''}Rp {group.totalOut.toLocaleString('id-ID')}
                              </span>
                            )}
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                }

                const { tx, displayNo } = entry;
                const isDebtRow = isDebtTransaction(tx);
                const debtBorrow = isDebtBorrowTransaction(tx);
                const debtRepay = isDebtRepayTransaction(tx);

                if (isDebtRow) {
                  return (
                    <tr
                      key={tx.id}
                      className={
                        debtBorrow
                          ? 'bg-rose-50/45 hover:bg-rose-50/70 transition-colors'
                          : 'bg-emerald-50/40 hover:bg-emerald-50/65 transition-colors'
                      }
                    >
                      <td className="px-2.5 py-2.5 text-center font-mono text-slate-500 border-r border-slate-100 tabular-nums">
                        {displayNo}
                      </td>
                      <td className="px-3 py-2.5 border-r border-slate-100">
                        <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                          <HandCoins
                            className={`w-3.5 h-3.5 shrink-0 ${
                              debtBorrow ? 'text-[#BE123C]' : 'text-emerald-700'
                            }`}
                          />
                          <MarqueeText>{tx.description}</MarqueeText>
                        </div>
                      </td>
                      <td className="px-2.5 py-2.5 border-r border-slate-100">
                        <div
                          className={`text-[11px] font-bold ${
                            debtBorrow ? 'text-[#BE123C]' : 'text-emerald-800'
                          }`}
                        >
                          {tx.category}
                        </div>
                        <div className="text-[10px] font-medium text-slate-600 mt-0.5">
                          {tx.paymentMethod}
                        </div>
                      </td>
                      <td className="px-2 py-2.5 border-r border-slate-100 font-semibold text-[#BE123C] text-[11px]">
                        {tx.type === 'pemasukan' ? (
                          <RupiahCell value={tx.amount} />
                        ) : (
                          <div className="text-right text-slate-300">—</div>
                        )}
                      </td>
                      <td className="px-2 py-2.5 border-r border-slate-100 font-semibold text-[#DC2626] text-[11px]">
                        {tx.type === 'pengeluaran' ? (
                          <RupiahCell value={tx.amount} />
                        ) : (
                          <div className="text-right text-slate-300">—</div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 border-r border-slate-100 text-slate-700 text-[11px]">
                        {tx.notes || (debtBorrow ? 'Tidak ada keterangan penggunaan' : 'Pembayaran / cicilan utang')}
                      </td>
                      <td className="px-2 py-2 border-r border-slate-100 whitespace-nowrap overflow-hidden">
                        <div className="leading-tight min-w-0">
                          <div className="font-mono text-[11px] font-semibold text-slate-800 tabular-nums">
                            <MarqueeText>{formatTimeWithTzID(tx.updatedAt || tx.createdAt, tx.updatedTzId, tx.updatedTz)}</MarqueeText>
                          </div>
                          <UserAvatarChip
                            uid={tx.updatedBy || tx.createdBy}
                            name={tx.updatedByName || tx.createdByName}
                            size="xs"
                            className="max-w-full"
                            nameClassName="text-[11px] text-slate-600 font-medium"
                          />
                          {(() => {
                            const restoredLabel = formatRestoredBadgeID(tx);
                            return restoredLabel ? (
                              <div className="mt-0.5 text-[9.5px] font-medium text-emerald-700 leading-tight" title={restoredLabel}>
                                <MarqueeText>{restoredLabel}</MarqueeText>
                              </div>
                            ) : null;
                          })()}
                        </div>
                      </td>
                      <td className="px-1.5 py-2 text-center whitespace-nowrap no-print">
                        <button
                          type="button"
                          onClick={() => onOpenUtang?.()}
                          className={`inline-flex items-center gap-0.5 px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer transition-colors ${
                            debtBorrow
                              ? 'bg-rose-100 text-rose-800 hover:bg-rose-200'
                              : 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                          }`}
                          title="Kelola catatan ini di menu Utang"
                        >
                          Utang
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </td>
                    </tr>
                  );
                }

                const draft = drafts[tx.id] || toDraft(tx);
                const locked = !isAdmin && tx.status === 'terverifikasi';
                const canEdit =
                  isAdmin ||
                  (!locked && (tx.createdBy === currentUserId || tx.menuId === DAILY_MENU_ID));
                const canDelete =
                  isAdmin || (!locked && tx.createdBy === currentUserId);
                const isSaving = savingKey === tx.id;
                const isSaved = savedKey === tx.id;
                const isCorpExtra = isCorporateTransaction({
                  id: tx.id,
                  description: draft.description || tx.description,
                  category: draft.category || tx.category,
                });

                return (
                  <Fragment key={tx.id}>
                  <tr
                    className={`transition-colors ${
                      tx.status === 'terverifikasi'
                        ? 'bg-emerald-50/30 hover:bg-emerald-50/50'
                        : isCorpExtra
                          ? 'bg-amber-50/35 hover:bg-amber-50/60'
                          : 'bg-white hover:bg-blue-50/30'
                    }`}
                  >
                    <td className="px-2.5 py-2 text-center font-mono text-slate-500 border-r border-slate-100 tabular-nums">
                      {displayNo}
                    </td>

                    <td className="p-0 border-r border-slate-100">
                      <input
                        type="text"
                        disabled={!canEdit}
                        maxLength={240}
                        value={draft.description}
                        onChange={(e) => setDraftField(tx.id, 'description', e.target.value)}
                        onBlur={() => void commitExtraRowUpdate(tx)}
                        onKeyDown={(e) => handleExtraKeyDown(e, tx)}
                        className="w-full px-3 py-2.5 bg-transparent text-slate-900 font-medium focus:bg-blue-50/60 focus:outline-none focus:ring-1 focus:ring-inset focus:ring-[#0040C0] disabled:text-slate-600"
                      />
                    </td>

                    <td className="p-0 border-r border-slate-100">
                      {addingCatFor === tx.id ? (
                        <div className="flex items-center gap-1 px-1.5 py-1.5 bg-white">
                          <input
                            type="text"
                            autoFocus
                            value={customCatDraft}
                            onChange={(e) => setCustomCatDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleConfirmCustomCategory(tx, draft);
                              } else if (e.key === 'Escape') {
                                setAddingCatFor(null);
                                setCustomCatDraft('');
                              }
                            }}
                            placeholder="Kategori baru..."
                            className="w-full min-w-[70px] px-1.5 py-1 text-[11px] rounded border border-[#0040C0] bg-white focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleConfirmCustomCategory(tx, draft)}
                            className="p-1 rounded bg-[#0040C0] text-white hover:bg-[#002B7F] cursor-pointer shrink-0"
                            title="Simpan kategori"
                          >
                            <Check className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setAddingCatFor(null);
                              setCustomCatDraft('');
                            }}
                            className="p-1 rounded text-slate-400 hover:bg-slate-200 cursor-pointer shrink-0"
                            title="Batal"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <select
                          disabled={!canEdit}
                          value={draft.category}
                          onChange={(e) => {
                            const nextVal = e.target.value;
                            if (nextVal === '__NEW_CATEGORY__') {
                              setAddingCatFor(tx.id);
                              setCustomCatDraft('');
                              setRowError(null);
                              return;
                            }
                            setDraftField(tx.id, 'category', nextVal);
                            const inVal = parseDigits(draft.pemasukan);
                            const outVal = parseDigits(draft.pengeluaran);
                            const nextType: TransactionType = inVal > 0 ? 'pemasukan' : 'pengeluaran';
                            const nextAmount = inVal > 0 ? inVal : outVal;
                            if (nextVal !== tx.category && nextAmount > 0) {
                              setSavingKey(tx.id);
                              void onUpdateRow(tx.id, {
                                menuId: tx.menuId,
                                type: nextType,
                                date: tx.date,
                                referenceNo: tx.referenceNo || '',
                                category: nextVal,
                                description: draft.description.trim() || tx.description,
                                amount: nextAmount,
                                branch: draft.branch || tx.branch,
                                paymentMethod: tx.paymentMethod,
                                status: tx.status,
                                notes: draft.notes.trim(),
                              })
                                .then(() => {
                                  setSavedKey(tx.id);
                                  window.setTimeout(() => {
                                    setSavedKey((curr) => (curr === tx.id ? null : curr));
                                  }, 1800);
                                })
                                .finally(() => setSavingKey(null));
                            }
                          }}
                          className="w-full px-2.5 pt-2 pb-1 bg-transparent text-slate-800 focus:bg-blue-50/60 focus:outline-none focus:ring-1 focus:ring-inset focus:ring-[#0040C0] cursor-pointer disabled:cursor-default disabled:text-slate-600"
                        >
                          {categoryOptions.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                          {!categoryOptions.includes(draft.category) && (
                            <option value={draft.category}>{draft.category}</option>
                          )}
                          {canEdit && (
                            <option value="__NEW_CATEGORY__">+ Tambah Kategori Baru...</option>
                          )}
                        </select>
                      )}
                      {/* Payment method selector so Tunai vs Non-Tunai balance subtracts accurately */}
                      <div className="px-2 pb-1.5 border-t border-slate-100/80 no-print">
                        <select
                          disabled={!canEdit}
                          value={draft.paymentMethod}
                          onChange={(e) => {
                            const nextMethod = e.target.value;
                            setDraftField(tx.id, 'paymentMethod', nextMethod);
                            const inVal = parseDigits(draft.pemasukan);
                            const outVal = parseDigits(draft.pengeluaran);
                            const nextType: TransactionType = inVal > 0 ? 'pemasukan' : 'pengeluaran';
                            const nextAmount = inVal > 0 ? inVal : outVal;
                            if (nextMethod !== (tx.paymentMethod || 'Tunai / Kas') && nextAmount > 0) {
                              setSavingKey(tx.id);
                              void onUpdateRow(tx.id, {
                                menuId: tx.menuId,
                                type: nextType,
                                date: tx.date,
                                referenceNo: tx.referenceNo || '',
                                category: draft.category || tx.category,
                                description: draft.description.trim() || tx.description,
                                amount: nextAmount,
                                branch: draft.branch || tx.branch,
                                paymentMethod: nextMethod as PaymentMethod,
                                status: tx.status,
                                notes: draft.notes.trim(),
                              })
                                .then(() => {
                                  setSavedKey(tx.id);
                                  window.setTimeout(() => {
                                    setSavedKey((curr) => (curr === tx.id ? null : curr));
                                  }, 1800);
                                })
                                .finally(() => setSavingKey(null));
                            }
                          }}
                          aria-label="Metode pembayaran"
                          className="w-full py-0.5 text-[10px] font-semibold text-slate-600 bg-transparent focus:outline-none focus:text-[#0040C0] cursor-pointer disabled:cursor-default"
                        >
                          {PAYMENT_METHODS.map((pm) => (
                            <option key={pm} value={pm}>
                              {pm}
                            </option>
                          ))}
                        </select>
                      </div>
                    </td>

                    <td className="p-0 border-r border-slate-100">
                      <div className="flex items-center px-2 bg-transparent focus-within:bg-blue-50/60 focus-within:ring-1 focus-within:ring-inset focus-within:ring-[#0040C0]">
                        {parseDigits(draft.pemasukan) > 0 && (
                          <span className="font-mono text-[11px] font-semibold text-[#0040C0] shrink-0 select-none">
                            Rp
                          </span>
                        )}
                        <input
                          type="text"
                          inputMode="numeric"
                          disabled={!canEdit}
                          value={formatInputDigits(draft.pemasukan)}
                          placeholder="—"
                          onChange={(e) => setDraftField(tx.id, 'pemasukan', e.target.value)}
                          onBlur={() => void commitExtraRowUpdate(tx)}
                          onKeyDown={(e) => handleExtraKeyDown(e, tx)}
                          className="w-full min-w-0 py-2.5 pl-1 bg-transparent text-right font-mono text-[11px] tabular-nums font-semibold text-[#0040C0] placeholder:text-slate-300 focus:outline-none disabled:text-[#0040C0]/80"
                        />
                      </div>
                    </td>

                    <td className="p-0 border-r border-slate-100">
                      <div className="flex items-center px-2 bg-transparent focus-within:bg-red-50/50 focus-within:ring-1 focus-within:ring-inset focus-within:ring-[#DC2626]">
                        {parseDigits(draft.pengeluaran) > 0 && (
                          <span className="font-mono text-[11px] font-semibold text-[#DC2626] shrink-0 select-none">
                            Rp
                          </span>
                        )}
                        <input
                          type="text"
                          inputMode="numeric"
                          disabled={!canEdit}
                          value={formatInputDigits(draft.pengeluaran)}
                          placeholder="—"
                          onChange={(e) => setDraftField(tx.id, 'pengeluaran', e.target.value)}
                          onBlur={() => void commitExtraRowUpdate(tx)}
                          onKeyDown={(e) => handleExtraKeyDown(e, tx)}
                          className="w-full min-w-0 py-2.5 pl-1 bg-transparent text-right font-mono text-[11px] tabular-nums font-semibold text-[#DC2626] placeholder:text-slate-300 focus:outline-none disabled:text-[#DC2626]/80"
                        />
                      </div>
                    </td>

                    <td className="p-0 border-r border-slate-100">
                      <input
                        type="text"
                        disabled={!canEdit}
                        maxLength={400}
                        value={draft.notes}
                        placeholder="Tambahkan keterangan..."
                        onChange={(e) => setDraftField(tx.id, 'notes', e.target.value)}
                        onBlur={() => void commitExtraRowUpdate(tx)}
                        onKeyDown={(e) => handleExtraKeyDown(e, tx)}
                        className="w-full px-3 py-2.5 bg-transparent text-slate-700 placeholder:text-slate-300 focus:bg-blue-50/60 focus:outline-none focus:ring-1 focus:ring-inset focus:ring-[#0040C0] disabled:text-slate-500"
                      />
                    </td>

                    <td className="px-2 py-2 border-r border-slate-100 whitespace-nowrap overflow-hidden">
                      {isSaving ? (
                        <span className="inline-flex items-center gap-1 text-[#0040C0] font-medium">
                          <Loader2 className="w-3 h-3 animate-spin" />
                          Menyimpan...
                        </span>
                      ) : isSaved ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                          <Check className="w-3 h-3" />
                          Tersimpan
                        </span>
                      ) : (
                        <div className="leading-tight min-w-0">
                          <div className="font-mono text-[11px] font-semibold text-slate-800 tabular-nums">
                            <MarqueeText>{formatTimeWithTzID(tx.updatedAt || tx.createdAt, tx.updatedTzId, tx.updatedTz)}</MarqueeText>
                          </div>
                          <UserAvatarChip
                            uid={tx.updatedBy || tx.createdBy}
                            name={tx.updatedByName || tx.createdByName}
                            size="xs"
                            className="max-w-full"
                            nameClassName="text-[11px] text-slate-600 font-medium"
                          />
                          {(() => {
                            const restoredLabel = formatRestoredBadgeID(tx);
                            return restoredLabel ? (
                              <div className="mt-0.5 text-[9.5px] font-medium text-emerald-700 leading-tight" title={restoredLabel}>
                                <MarqueeText>{restoredLabel}</MarqueeText>
                              </div>
                            ) : null;
                          })()}
                        </div>
                      )}
                    </td>

                    <td className="px-2 py-2 text-center whitespace-nowrap no-print">
                      <div className="inline-flex items-center gap-1">
                        {isAdmin ? (
                          <button
                            type="button"
                            onClick={() =>
                              void onUpdateStatus(
                                tx.id,
                                tx.status === 'terverifikasi' ? 'tercatat' : 'terverifikasi'
                              )
                            }
                            title={
                              tx.status === 'terverifikasi'
                                ? 'Terverifikasi (klik untuk buka kunci)'
                                : 'Verifikasi & kunci baris'
                            }
                            className={`p-1 rounded transition-colors cursor-pointer ${
                              tx.status === 'terverifikasi'
                                ? 'text-emerald-700 hover:bg-emerald-100'
                                : 'text-slate-400 hover:text-emerald-700 hover:bg-slate-100'
                            }`}
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                        ) : locked ? (
                          <span
                            className="p-1 text-emerald-700 inline-flex"
                            title="Sudah diverifikasi bagian Finance"
                          >
                            <Lock className="w-3.5 h-3.5" />
                          </span>
                        ) : null}

                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmResetLabel(null);
                              setConfirmDeleteTx(tx);
                            }}
                            title="Hapus baris"
                            className="p-1 rounded text-slate-400 hover:text-[#DC2626] hover:bg-red-50 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                  </Fragment>
                );
              })}

              {/* Inline Add New Row (Dropdown excludes the 6 pinned items and includes Lain-lain) */}
              <tr className="bg-blue-50/40 border-t-2 border-[#0040C0]/25 no-print">
                <td className="px-2.5 py-2.5 text-center font-bold text-[#0040C0] border-r border-slate-200">
                  <Plus className="w-4 h-4 mx-auto" />
                </td>
                <td className="p-0 border-r border-slate-200">
                  <input
                    type="text"
                    maxLength={240}
                    value={newDesc}
                    onChange={(e) => setNewDesc(e.target.value)}
                    onKeyDown={handleNewKeyDown}
                    placeholder="Tambah baris transaksi lain..."
                    className="w-full px-3 py-2.5 bg-white/85 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-1 focus:ring-inset focus:ring-[#0040C0]"
                  />
                </td>
                <td className="p-0 border-r border-slate-200">
                  {addingCatFor === 'new' ? (
                    <div className="flex items-center gap-1 px-1.5 py-1.5 bg-white">
                      <input
                        type="text"
                        autoFocus
                        value={customCatDraft}
                        onChange={(e) => setCustomCatDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleConfirmCustomCategory();
                          } else if (e.key === 'Escape') {
                            setAddingCatFor(null);
                            setCustomCatDraft('');
                          }
                        }}
                        placeholder="Kategori baru..."
                        className="w-full min-w-[70px] px-1.5 py-1 text-[11px] rounded border border-[#0040C0] bg-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleConfirmCustomCategory()}
                        className="p-1 rounded bg-[#0040C0] text-white hover:bg-[#002B7F] cursor-pointer shrink-0"
                        title="Tambah kategori"
                      >
                        <Check className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAddingCatFor(null);
                          setCustomCatDraft('');
                        }}
                        className="p-1 rounded text-slate-400 hover:bg-slate-200 cursor-pointer shrink-0"
                        title="Batal"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <select
                      value={newCategory}
                      onChange={(e) => {
                        if (e.target.value === '__NEW_CATEGORY__') {
                          setAddingCatFor('new');
                          setCustomCatDraft('');
                          setRowError(null);
                        } else {
                          setNewCategory(e.target.value);
                        }
                      }}
                      className="w-full px-2.5 pt-2 pb-1 bg-white/85 text-slate-800 focus:bg-white focus:outline-none focus:ring-1 focus:ring-inset focus:ring-[#0040C0] cursor-pointer"
                    >
                      {categoryOptions.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                      <option value="__NEW_CATEGORY__">+ Tambah Kategori Baru...</option>
                    </select>
                  )}
                  <div className="px-2 pb-1.5 pt-0.5 border-t border-slate-200/70 bg-white/85">
                    <select
                      value={newMethod}
                      onChange={(e) => setNewMethod(e.target.value)}
                      aria-label="Metode pembayaran baris baru"
                      className="w-full py-0.5 text-[10px] font-semibold text-slate-700 bg-transparent focus:outline-none focus:text-[#0040C0] cursor-pointer"
                    >
                      {PAYMENT_METHODS.map((pm) => (
                        <option key={pm} value={pm}>
                          {pm}
                        </option>
                      ))}
                    </select>
                  </div>
                </td>
                <td className="p-0 border-r border-slate-200">
                  <div className="flex items-center px-2 bg-white/85 focus-within:bg-white focus-within:ring-1 focus-within:ring-inset focus-within:ring-[#0040C0]">
                    <span
                      className={`font-mono text-[11px] font-semibold shrink-0 select-none ${
                        parseDigits(newPemasukan) > 0 ? 'text-[#0040C0]' : 'text-slate-300'
                      }`}
                    >
                      Rp
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={formatInputDigits(newPemasukan)}
                      onChange={(e) => {
                        setNewPemasukan(e.target.value);
                        if (parseDigits(e.target.value) > 0) setNewPengeluaran('');
                      }}
                      onKeyDown={handleNewKeyDown}
                      placeholder="0"
                      className="w-full min-w-0 py-2.5 pl-1 bg-transparent text-right font-mono text-[11px] tabular-nums font-semibold text-[#0040C0] placeholder:text-slate-300 focus:outline-none"
                    />
                  </div>
                </td>
                <td className="p-0 border-r border-slate-200">
                  <div className="flex items-center px-2 bg-white/85 focus-within:bg-white focus-within:ring-1 focus-within:ring-inset focus-within:ring-[#DC2626]">
                    <span
                      className={`font-mono text-[11px] font-semibold shrink-0 select-none ${
                        parseDigits(newPengeluaran) > 0 ? 'text-[#DC2626]' : 'text-slate-300'
                      }`}
                    >
                      Rp
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={formatInputDigits(newPengeluaran)}
                      onChange={(e) => {
                        setNewPengeluaran(e.target.value);
                        if (parseDigits(e.target.value) > 0) setNewPemasukan('');
                      }}
                      onKeyDown={handleNewKeyDown}
                      placeholder="0"
                      className="w-full min-w-0 py-2.5 pl-1 bg-transparent text-right font-mono text-[11px] tabular-nums font-semibold text-[#DC2626] placeholder:text-slate-300 focus:outline-none"
                    />
                  </div>
                </td>
                <td className="p-0 border-r border-slate-200">
                  <input
                    type="text"
                    maxLength={400}
                    value={newNotes}
                    onChange={(e) => setNewNotes(e.target.value)}
                    onKeyDown={handleNewKeyDown}
                    placeholder="Keterangan singkat..."
                    className="w-full px-3 py-2.5 bg-white/85 text-slate-700 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-1 focus:ring-inset focus:ring-[#0040C0]"
                  />
                </td>
                <td className="px-2 py-2 border-r border-slate-200 text-[11px] font-medium text-slate-500">
                  Kota Palu
                </td>
                <td className="px-1.5 py-1.5 text-center">
                  <button
                    type="button"
                    disabled={addingNew}
                    onClick={() => void handleAddNewRow()}
                    className="w-full py-2 px-1.5 rounded-md bg-[#0040C0] hover:bg-[#002B7F] disabled:opacity-60 text-white font-semibold text-[11px] cursor-pointer whitespace-nowrap"
                  >
                    {addingNew ? '...' : 'Tambah'}
                  </button>
                </td>
              </tr>
            </tbody>

            <tfoot>
              <tr className="bg-slate-100 border-t-2 border-slate-300 font-bold text-slate-900">
                <td
                  colSpan={3}
                  className="px-3 py-3 text-right uppercase tracking-wide text-[11px] text-slate-600 border-r border-slate-200"
                >
                  <MarqueeText>Total Harian ({formatDateID(selectedDate)})</MarqueeText>
                </td>
                <td className="px-2 py-3 text-[11px] font-mono tabular-nums text-[#0040C0] border-r border-slate-200 whitespace-nowrap align-middle">
                  <div className="flex items-center justify-between gap-1">
                    <span className="shrink-0">Rp</span>
                    <span className="text-right">{totals.pemasukan.toLocaleString('id-ID')}</span>
                  </div>
                  {totals.pinjamanMasuk > 0 && (
                    <div className="mt-1 pt-1 border-t border-slate-200/90 space-y-0.5 text-[10px] font-sans leading-tight text-right">
                      <div className="text-[#BE123C] font-semibold tabular-nums">
                        + Pinj. {formatRupiah(totals.pinjamanMasuk)}
                      </div>
                      <div className="text-slate-900 font-bold tabular-nums">
                        Total {formatRupiah(totals.totalKasMasuk)}
                      </div>
                    </div>
                  )}
                </td>
                <td className="px-2 py-3 text-[11px] font-mono tabular-nums text-[#DC2626] border-r border-slate-200 whitespace-nowrap align-middle">
                  <div className="flex items-center justify-between gap-1">
                    <span className="shrink-0">Rp</span>
                    <span className="text-right">{totals.pengeluaran.toLocaleString('id-ID')}</span>
                  </div>
                  {totals.pembayaranUtang > 0 && (
                    <div className="mt-1 pt-1 border-t border-slate-200/90 text-[10px] font-sans text-emerald-700 font-semibold text-right tabular-nums">
                      Utang {formatRupiah(totals.pembayaranUtang)}
                    </div>
                  )}
                </td>
                <td colSpan={3} className="px-3 py-2.5 text-left text-[11px] align-middle">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 leading-snug max-w-md">
                    <div
                      className="flex items-center justify-between gap-2 whitespace-nowrap"
                      title={`Masuk ${formatRupiah(totals.tunaiIn)} − Keluar ${formatRupiah(totals.tunaiOut)}`}
                    >
                      <span className="font-sans font-medium text-slate-500">Saldo Tunai</span>
                      <span
                        className={`font-mono font-bold tabular-nums ${
                          totals.saldoTunai >= 0 ? 'text-emerald-700' : 'text-[#DC2626]'
                        }`}
                      >
                        {formatRupiah(totals.saldoTunai)}
                      </span>
                    </div>
                    <div
                      className="flex items-center justify-between gap-2 whitespace-nowrap"
                      title={`Tf ${formatRupiah(totals.nonTunaiTransfer)} + QRIS ${formatRupiah(totals.nonTunaiQris)}${totals.nonTunaiOut > 0 ? ` − Keluar ${formatRupiah(totals.nonTunaiOut)}` : ''}`}
                    >
                      <span className="font-sans font-medium text-slate-500">Non-Tunai</span>
                      <span className="font-mono font-bold tabular-nums text-indigo-900">
                        {formatRupiah(totals.saldoNonTunai)}
                      </span>
                    </div>
                    <div
                      className="flex items-center justify-between gap-2 whitespace-nowrap"
                      title="Total kas (Saldo Tunai + Saldo Non-Tunai)"
                    >
                      <span className="font-sans font-bold text-slate-800">Total Saldo Kas</span>
                      <span
                        className={`font-mono font-extrabold tabular-nums ${
                          totals.saldo >= 0 ? 'text-emerald-700' : 'text-[#DC2626]'
                        }`}
                      >
                        {formatRupiah(totals.saldo)}
                      </span>
                    </div>
                    {totals.pinjamanMasuk > 0 && (
                      <div
                        className="flex items-center justify-between gap-2 whitespace-nowrap"
                        title="Pinjaman masuk hari ini"
                      >
                        <span className="font-sans font-medium text-rose-700">Pinjaman</span>
                        <span className="font-mono font-bold tabular-nums text-[#BE123C]">
                          {formatRupiah(totals.pinjamanMasuk)}
                        </span>
                      </div>
                    )}
                    <div
                      className="flex items-center justify-between gap-2 whitespace-nowrap"
                      title="Piutang Corporate belum dibayar"
                    >
                      <span className="font-sans font-medium text-amber-800">Piutang Corp</span>
                      <span className="font-mono font-bold tabular-nums text-amber-700">
                        {formatRupiah(totals.corporateUnpaid)}
                      </span>
                    </div>
                    <div
                      className="flex items-center justify-between gap-2 whitespace-nowrap"
                      title="Piutang COD menunggu paket sampai"
                    >
                      <span className="font-sans font-medium text-teal-800">Piutang COD</span>
                      <span className="font-mono font-bold tabular-nums text-teal-700">
                        {formatRupiah(totals.codUnpaid)}
                      </span>
                    </div>
                    {totals.pembayaranUtang > 0 && (
                      <div
                        className="flex items-center justify-between gap-2 whitespace-nowrap"
                        title="Pembayaran/cicilan utang hari ini"
                      >
                        <span className="font-sans font-medium text-emerald-700">Bayar Utang</span>
                        <span className="font-mono font-bold tabular-nums text-emerald-700">
                          {formatRupiah(totals.pembayaranUtang)}
                        </span>
                      </div>
                    )}
                  </div>
                </td>
              </tr>
              <tr className="bg-emerald-50/90 border-t border-emerald-200">
                <td
                  colSpan={8}
                  className="px-4 py-2 text-center text-[11px] font-semibold text-emerald-900"
                >
                  {totals.pinjamanMasuk > 0 ? (
                    <>
                      Rekonsiliasi Balance: Pemasukan Usaha{' '}
                      <span className="font-mono font-bold">{formatRupiah(totals.pemasukan)}</span>
                      {' + Pinjaman '}
                      <span className="font-mono font-bold">{formatRupiah(totals.pinjamanMasuk)}</span>
                      {' − Pengeluaran '}
                      <span className="font-mono font-bold">{formatRupiah(totals.pengeluaran)}</span>
                      {' = Saldo Kas '}
                      <span className="font-mono font-bold">{formatRupiah(totals.saldo)}</span>
                      {'  |  Tunai '}
                      <span className="font-mono font-bold">{formatRupiah(totals.saldoTunai)}</span>
                      {' + Non-Tunai '}
                      <span className="font-mono font-bold">{formatRupiah(totals.saldoNonTunai)}</span>
                      {' = '}
                      <span className="font-mono font-bold">
                        {formatRupiah(totals.saldoTunai + totals.saldoNonTunai)}
                      </span>
                      {totals.isBalanced ? ' ✓' : ' !'}
                    </>
                  ) : (
                    <>
                      Rekonsiliasi Balance: Pemasukan{' '}
                      <span className="font-mono font-bold">{formatRupiah(totals.pemasukan)}</span>
                      {' − Pengeluaran '}
                      <span className="font-mono font-bold">{formatRupiah(totals.pengeluaran)}</span>
                      {' = Saldo Kas '}
                      <span className="font-mono font-bold">{formatRupiah(totals.saldo)}</span>
                      {'  |  Tunai '}
                      <span className="font-mono font-bold">{formatRupiah(totals.saldoTunai)}</span>
                      {' + Non-Tunai '}
                      <span className="font-mono font-bold">{formatRupiah(totals.saldoNonTunai)}</span>
                      {' = '}
                      <span className="font-mono font-bold">
                        {formatRupiah(totals.saldoTunai + totals.saldoNonTunai)}
                      </span>
                      {totals.isBalanced ? ' ✓' : ' !'}
                    </>
                  )}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Collaborative Daily Notes / Scratchpad (Excluded from Totals & Recap) */}
      <div className="bg-amber-50/60 border border-amber-200 rounded-xl p-4 sm:p-5 space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 text-sm font-bold text-amber-950">
              <StickyNote className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Catatan / Notes Harian</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 no-print">
            {noteSaving ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0040C0]">
                <Loader2 className="w-3 h-3 animate-spin" />
                Menyimpan...
              </span>
            ) : noteSaved ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                <Check className="w-3 h-3" />
                Tersimpan
              </span>
            ) : dailyNoteMeta?.updatedAt ? (
              <span className="inline-flex items-center gap-1.5 text-[11px] text-amber-900/80 tabular-nums">
                <span>
                  Update {formatTimeWithTzID(dailyNoteMeta.updatedAt, dailyNoteMeta.updatedTzId, dailyNoteMeta.updatedTz)} ·
                </span>
                <UserAvatarChip
                  uid={dailyNoteMeta.updatedBy}
                  name={dailyNoteMeta.updatedByName}
                  size="xs"
                  nameClassName="text-amber-950 font-semibold"
                />
              </span>
            ) : null}

            <button
              type="button"
              disabled={noteSaving || !noteDirty}
              onClick={() => void handleSaveDailyNote()}
              className="px-3 py-1.5 rounded-lg bg-[#0040C0] hover:bg-[#002B7F] disabled:opacity-45 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Simpan Notes
            </button>
          </div>
        </div>

        <div className="rounded-lg border border-amber-200 bg-white overflow-hidden focus-within:border-amber-500 focus-within:ring-2 focus-within:ring-amber-500/20">
          {(lockedCorporateNoteLines.length > 0 || lockedCodNoteLines.length > 0) && (
            <div
              className="select-text px-3.5 py-2.5 bg-amber-50/45 border-b border-amber-200/80 space-y-1 text-xs leading-relaxed text-slate-800"
              aria-label="Baris Pengiriman Corporate dan COD (terkunci)"
            >
              {lockedCorporateNoteLines.map((item, idx) => (
                <div
                  key={`corp-${item.resiPart}-${idx}`}
                  className="flex items-start justify-between gap-2"
                >
                  <p className="min-w-0 break-words">
                    <span>Pengiriman Corporate </span>
                    <strong className="font-bold text-slate-950">{item.companyPart}</strong>
                    <span> Resi </span>
                    <strong className="font-bold text-slate-950 tabular-nums">{item.resiPart}</strong>
                    <span> sebesar </span>
                    <strong className="font-bold text-slate-950 tabular-nums">{item.amountPart}</strong>
                  </p>
                  <span
                    className="mt-0.5 text-amber-700/75 shrink-0 no-print"
                    title="Baris dari menu Pengiriman Corporate (terkunci)"
                  >
                    <Lock className="w-3.5 h-3.5" />
                  </span>
                </div>
              ))}
              {lockedCodNoteLines.map((item, idx) => (
                <div
                  key={`cod-${item.resiPart}-${idx}`}
                  className="flex items-start justify-between gap-2"
                >
                  <p className="min-w-0 break-words">
                    <span>Pengiriman COD </span>
                    <strong className="font-bold text-teal-950">{item.companyPart}</strong>
                    <span> Resi </span>
                    <strong className="font-bold text-teal-950 tabular-nums">{item.resiPart}</strong>
                    <span> sebesar </span>
                    <strong className="font-bold text-teal-950 tabular-nums">{item.amountPart}</strong>
                  </p>
                  <span
                    className="mt-0.5 text-teal-700/75 shrink-0 no-print"
                    title="Baris dari menu Pengiriman COD (terkunci)"
                  >
                    <Lock className="w-3.5 h-3.5" />
                  </span>
                </div>
              ))}
            </div>
          )}

          <textarea
            rows={lockedCorporateNoteLines.length > 0 || lockedCodNoteLines.length > 0 ? 4 : 6}
            maxLength={4000}
            value={dailyNoteText}
            onChange={(e) => {
              setDailyNoteText(e.target.value);
              noteDirtyRef.current = true;
              setNoteDirty(true);
              setNoteSaved(false);
            }}
            onBlur={() => void handleSaveDailyNote()}
            placeholder={
              lockedCorporateNoteLines.length > 0 || lockedCodNoteLines.length > 0
                ? 'Ketik catatan tambahan lainnya di sini...'
                : '1. Via TF Rp 90.000\n2. Via TF Rp 87.000\n3. Via QRIS Rp 89.000\n4. Via QRIS Rp 70.000'
            }
            className="w-full bg-white px-3.5 py-2.5 text-xs leading-relaxed text-slate-800 placeholder:text-slate-400 focus:outline-none resize-y border-0"
          />
        </div>
      </div>



      {/* Delete / Reset Confirmation Modal */}
      {confirmDeleteTx && (
        <AppModal
          onClose={() => {
            setConfirmDeleteTx(null);
            setConfirmResetLabel(null);
          }}
        >
          <div className={`bg-white w-full max-w-md rounded-2xl border ${holidayTheme.loginCardBorderClass} shadow-2xl overflow-hidden`}>
            <div className="h-1.5 w-full" style={{ background: holidayTheme.accentGradientStyle }} />
            <div className="p-6">
              <div className="flex items-start justify-between gap-2 mb-2">
                <h3 className={`text-base font-bold text-slate-900 ${titleFontClass}`}>
                  {confirmResetLabel
                    ? `Reset Nilai "${confirmResetLabel}"?`
                    : 'Hapus Baris Laporan Harian?'}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDeleteTx(null);
                    setConfirmResetLabel(null);
                  }}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
                  aria-label="Tutup konfirmasi"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-sm text-slate-600 mb-5 leading-relaxed">
                {confirmResetLabel ? (
                  <>
                    Nilai <span className="font-mono font-semibold text-slate-900">{formatRupiah(confirmDeleteTx.amount)}</span> akan dikosongkan. Baris default <span className="font-semibold text-slate-900">{confirmResetLabel}</span> tetap ter-pin dan siap diisi ulang.
                  </>
                ) : (
                  <>
                    Hapus <span className="font-semibold text-slate-900">&ldquo;{confirmDeleteTx.description}&rdquo;</span> ({confirmDeleteTx.category}) senilai{' '}
                    <span className="font-mono font-semibold text-slate-900">{formatRupiah(confirmDeleteTx.amount)}</span>? Data akan dipindahkan ke <strong>Riwayat Hapus</strong> dan dapat dipulihkan kembali.
                  </>
                )}
              </p>
              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDeleteTx(null);
                    setConfirmResetLabel(null);
                  }}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={deletingId === confirmDeleteTx.id}
                  onClick={() => void executeDelete()}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {deletingId === confirmDeleteTx.id
                    ? 'Memproses...'
                    : confirmResetLabel
                      ? 'Ya, Kosongkan'
                      : 'Ya, Hapus'}
                </button>
              </div>
            </div>
          </div>
        </AppModal>
      )}
    </div>
  );
}
