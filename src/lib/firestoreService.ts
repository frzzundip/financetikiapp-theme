import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  AppConfigMeta,
  CorporateCompany,
  CorporateDiscRate,
  FinanceMenu,
  FinancialTransaction,
  MenuFinanceType,
  PaymentMethod,
  TransactionStatus,
  TransactionType,
  UserProfile,
  UserRole,
  UserWithPrivate,
} from '../types/finance';
import {
  buildSampleTikiTransactions,
  DAILY_MENU_DEFINITION,
  DEFAULT_TIKI_MENUS,
} from '../data/seedData';
import { sanitizeId, slugify } from './formatters';
import { encodeCorpExtraNotes } from './corpExtra';

export interface MenuInputPayload {
  name: string;
  description: string;
  type: MenuFinanceType;
  icon: string;
  color: string;
  order: number;
  isActive: boolean;
  includeInDashboard: boolean;
  categories: string[];
}

export interface TransactionInputPayload {
  menuId: string;
  type: TransactionType;
  date: string;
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
}

export interface CorporateCompanyPayload {
  name: string;
  customerId: string;
  address: string;
  province: string;
  phone: string;
  contractNo: string;
  defaultDiscRate: CorporateDiscRate;
}

function buildOptionalCorpFields(payload: TransactionInputPayload): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  if (payload.companyId !== undefined) {
    const raw = payload.companyId.trim();
    out.companyId = raw ? raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128) : '';
  }
  if (payload.resi !== undefined) {
    out.resi = payload.resi.trim().slice(0, 60);
  }
  if (payload.recipient !== undefined) {
    out.recipient = payload.recipient.trim().slice(0, 160);
  }
  if (payload.destination !== undefined) {
    out.destination = payload.destination.trim().toUpperCase().slice(0, 40);
  }
  if (payload.serviceType !== undefined) {
    out.serviceType = payload.serviceType.trim().toUpperCase().slice(0, 30);
  }
  if (payload.weightKg !== undefined && Number.isFinite(payload.weightKg)) {
    out.weightKg = Math.max(0, Math.min(100000, Number(payload.weightKg)));
  }
  if (payload.pcs !== undefined && Number.isFinite(payload.pcs)) {
    out.pcs = Math.max(0, Math.min(100000, Math.round(payload.pcs)));
  }
  if (payload.grossCost !== undefined && Number.isFinite(payload.grossCost)) {
    out.grossCost = Math.max(0, Math.min(999_999_999_999, Math.round(payload.grossCost)));
  }
  if (payload.disc5 !== undefined && Number.isFinite(payload.disc5)) {
    out.disc5 = Math.max(0, Math.min(999_999_999_999, Math.round(payload.disc5)));
  }
  if (payload.disc10 !== undefined && Number.isFinite(payload.disc10)) {
    out.disc10 = Math.max(0, Math.min(999_999_999_999, Math.round(payload.disc10)));
  }
  return out;
}

export async function getAppConfigMeta(): Promise<AppConfigMeta | null> {
  const path = 'appConfig/meta';
  try {
    const snap = await getDoc(doc(db, 'appConfig', 'meta'));
    return snap.exists() ? (snap.data() as AppConfigMeta) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function ensureDefaultMenusForAdmin(adminUid: string): Promise<boolean> {
  const metaRef = doc(db, 'appConfig', 'meta');
  try {
    const dailyRef = doc(db, 'menus', DAILY_MENU_DEFINITION.id);
    const [metaSnap, dailySnap] = await Promise.all([getDoc(metaRef), getDoc(dailyRef)]);

    // Always guarantee the primary "Laporan Keuangan Harian" menu exists even on previously seeded DBs
    if (!dailySnap.exists()) {
      await setDoc(dailyRef, {
        ...DAILY_MENU_DEFINITION,
        createdBy: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (metaSnap.exists() && metaSnap.data().seededMenus === true) {
      return !dailySnap.exists();
    }
    const existingMenus = await getDocs(query(collection(db, 'menus'), limit(1)));
    const batch = writeBatch(db);
    if (existingMenus.empty) {
      for (const menu of DEFAULT_TIKI_MENUS) {
        batch.set(doc(db, 'menus', menu.id), {
          id: menu.id,
          name: menu.name,
          slug: menu.slug,
          description: menu.description,
          type: menu.type,
          icon: menu.icon,
          color: menu.color,
          order: menu.order,
          isActive: menu.isActive,
          includeInDashboard: menu.includeInDashboard,
          categories: menu.categories.slice(0, 25),
          createdBy: adminUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    batch.set(
      metaRef,
      {
        companyName: 'PT. TIKI IRHANA BERKAH',
        seededMenus: true,
        seededDemoData: metaSnap.exists() ? Boolean(metaSnap.data().seededDemoData) : false,
        updatedAt: serverTimestamp(),
      },
      { merge: false }
    );
    await batch.commit();
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'appConfig/meta');
  }
}

export async function seedSampleTransactionsOnce(
  adminUid: string,
  adminName: string,
  year: number
): Promise<number> {
  const metaRef = doc(db, 'appConfig', 'meta');
  try {
    // Ensure default menus exist before referencing them
    await ensureDefaultMenusForAdmin(adminUid);

    const drafts = buildSampleTikiTransactions(year);
    const batch = writeBatch(db);
    for (const draft of drafts) {
      const txRef = doc(db, 'transactions', draft.id);
      batch.set(txRef, {
        id: draft.id,
        menuId: draft.menuId,
        type: draft.type,
        date: draft.date,
        year: draft.year,
        month: draft.month,
        referenceNo: draft.referenceNo,
        category: draft.category,
        description: draft.description,
        amount: draft.amount,
        branch: draft.branch,
        paymentMethod: draft.paymentMethod,
        status: draft.status,
        notes: draft.notes,
        createdBy: adminUid,
        createdByName: adminName.slice(0, 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    batch.update(metaRef, {
      seededDemoData: true,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return drafts.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'transactions');
  }
}

export async function createMenu(payload: MenuInputPayload, createdByUid: string): Promise<string> {
  const slug = slugify(payload.name) || `menu-${Date.now()}`;
  const id = sanitizeId(`${slug}-${Date.now().toString(36)}`);
  const cleanCategories = payload.categories
    .map((c) => c.trim().slice(0, 80))
    .filter(Boolean)
    .slice(0, 25);

  const path = `menus/${id}`;
  try {
    await setDoc(doc(db, 'menus', id), {
      id,
      name: payload.name.trim().slice(0, 60),
      slug: slug.slice(0, 60),
      description: payload.description.trim().slice(0, 220),
      type: payload.type,
      icon: payload.icon.slice(0, 40),
      color: /^#[0-9A-Fa-f]{6}$/.test(payload.color) ? payload.color : '#0040C0',
      order: Math.max(0, Math.min(999, Math.round(payload.order))),
      isActive: payload.isActive,
      includeInDashboard: payload.includeInDashboard,
      categories: cleanCategories,
      createdBy: createdByUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMenu(menuId: string, payload: MenuInputPayload): Promise<void> {
  const slug = slugify(payload.name) || menuId;
  const cleanCategories = payload.categories
    .map((c) => c.trim().slice(0, 80))
    .filter(Boolean)
    .slice(0, 25);

  const path = `menus/${menuId}`;
  try {
    await updateDoc(doc(db, 'menus', menuId), {
      name: payload.name.trim().slice(0, 60),
      slug: slug.slice(0, 60),
      description: payload.description.trim().slice(0, 220),
      type: payload.type,
      icon: payload.icon.slice(0, 40),
      color: /^#[0-9A-Fa-f]{6}$/.test(payload.color) ? payload.color : '#0040C0',
      order: Math.max(0, Math.min(999, Math.round(payload.order))),
      isActive: payload.isActive,
      includeInDashboard: payload.includeInDashboard,
      categories: cleanCategories,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMenu(menuId: string): Promise<void> {
  const path = `menus/${menuId}`;
  try {
    await deleteDoc(doc(db, 'menus', menuId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createTransaction(
  payload: TransactionInputPayload,
  userUid: string,
  userName: string,
  isAdmin: boolean,
  customId?: string
): Promise<string> {
  const [y, m] = payload.date.split('-').map(Number);
  const id = sanitizeId(
    customId || `tx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
  );
  const status: TransactionStatus = isAdmin
    ? payload.status
    : payload.status === 'terverifikasi'
      ? 'tercatat'
      : payload.status;

  const corpFields = buildOptionalCorpFields(payload);
  const packedNotes = encodeCorpExtraNotes(payload.notes, {
    refNo: payload.refNo,
    puNo: payload.puNo,
    surcharge: payload.surcharge,
    packing: payload.packing,
    insurance: payload.insurance,
  });
  const path = `transactions/${id}`;
  try {
    await setDoc(doc(db, 'transactions', id), {
      id,
      menuId: payload.menuId,
      type: payload.type,
      date: payload.date,
      year: y,
      month: m,
      referenceNo: payload.referenceNo.trim().slice(0, 60),
      category: payload.category.trim().slice(0, 80),
      description: payload.description.trim().slice(0, 240),
      amount: Math.max(1, Math.min(999_999_999_999, Math.round(payload.amount))),
      branch: payload.branch.trim().slice(0, 80),
      paymentMethod: payload.paymentMethod,
      status,
      notes: packedNotes,
      ...corpFields,
      createdBy: userUid,
      createdByName: (userName || 'Karyawan TIKI').trim().slice(0, 100),
      updatedBy: userUid,
      updatedByName: (userName || 'Karyawan TIKI').trim().slice(0, 100),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTransaction(
  txId: string,
  payload: TransactionInputPayload,
  isAdmin: boolean,
  editorUid?: string,
  editorName?: string
): Promise<void> {
  const [y, m] = payload.date.split('-').map(Number);
  const path = `transactions/${txId}`;
  const auditFields =
    editorUid
      ? {
          updatedBy: editorUid,
          updatedByName: (editorName || 'Pegawai TIKI').trim().slice(0, 100),
        }
      : {};
  const corpFields = buildOptionalCorpFields(payload);
  const packedNotes = encodeCorpExtraNotes(payload.notes, {
    refNo: payload.refNo,
    puNo: payload.puNo,
    surcharge: payload.surcharge,
    packing: payload.packing,
    insurance: payload.insurance,
  });
  try {
    if (isAdmin) {
      await updateDoc(doc(db, 'transactions', txId), {
        menuId: payload.menuId,
        type: payload.type,
        date: payload.date,
        year: y,
        month: m,
        referenceNo: payload.referenceNo.trim().slice(0, 60),
        category: payload.category.trim().slice(0, 80),
        description: payload.description.trim().slice(0, 240),
        amount: Math.max(1, Math.min(999_999_999_999, Math.round(payload.amount))),
        branch: payload.branch.trim().slice(0, 80),
        paymentMethod: payload.paymentMethod,
        status: payload.status,
        notes: packedNotes,
        ...corpFields,
        ...auditFields,
        updatedAt: serverTimestamp(),
      });
    } else {
      const safeStatus: TransactionStatus =
        payload.status === 'terverifikasi' ? 'tercatat' : payload.status;
      await updateDoc(doc(db, 'transactions', txId), {
        type: payload.type,
        date: payload.date,
        year: y,
        month: m,
        referenceNo: payload.referenceNo.trim().slice(0, 60),
        category: payload.category.trim().slice(0, 80),
        description: payload.description.trim().slice(0, 240),
        amount: Math.max(1, Math.min(999_999_999_999, Math.round(payload.amount))),
        branch: payload.branch.trim().slice(0, 80),
        paymentMethod: payload.paymentMethod,
        status: safeStatus,
        notes: packedNotes,
        ...corpFields,
        ...auditFields,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateTransactionStatus(
  txId: string,
  status: TransactionStatus,
  editorUid?: string,
  editorName?: string
): Promise<void> {
  const path = `transactions/${txId}`;
  try {
    await updateDoc(doc(db, 'transactions', txId), {
      status,
      ...(editorUid
        ? {
            updatedBy: editorUid,
            updatedByName: (editorName || 'Admin Finance').trim().slice(0, 100),
          }
        : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTransaction(txId: string): Promise<void> {
  const path = `transactions/${txId}`;
  try {
    await deleteDoc(doc(db, 'transactions', txId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchAllUsersForAdmin(): Promise<UserWithPrivate[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(100)));
    const users: UserWithPrivate[] = [];
    for (const d of snap.docs) {
      const profile = d.data() as UserProfile;
      let email = '';
      try {
        const privSnap = await getDoc(doc(db, 'users', profile.uid, 'private', 'info'));
        if (privSnap.exists()) {
          email = String(privSnap.data().email || '');
        }
      } catch {
        // Ignore single private doc read errors
      }
      users.push({ ...profile, email });
    }
    return users.sort((a, b) => a.displayName.localeCompare(b.displayName));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function updateUserRoleByAdmin(
  targetUid: string,
  newRole: UserRole,
  grantedByUid: string
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', targetUid), {
    role: newRole,
    updatedAt: serverTimestamp(),
  });
  const adminRef = doc(db, 'admins', targetUid);
  if (newRole === 'admin') {
    batch.set(adminRef, {
      uid: targetUid,
      grantedBy: grantedByUid,
      createdAt: serverTimestamp(),
    });
  } else {
    batch.delete(adminRef);
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${targetUid}`);
  }
}

export async function updateUserDetailsByAdmin(
  targetUid: string,
  updates: { branch: string; department: string; isActive: boolean }
): Promise<void> {
  const path = `users/${targetUid}`;
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      branch: updates.branch.trim().slice(0, 80),
      department: updates.department.trim().slice(0, 80),
      isActive: updates.isActive,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveDailyNote(
  dateISO: string,
  content: string,
  editorUid: string,
  editorName: string
): Promise<void> {
  const path = `dailyNotes/${dateISO}`;
  try {
    await setDoc(doc(db, 'dailyNotes', dateISO), {
      date: dateISO,
      content: content.slice(0, 5000),
      updatedBy: editorUid,
      updatedByName: (editorName || 'Pegawai TIKI').trim().slice(0, 100),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createCorporateCompany(
  payload: CorporateCompanyPayload,
  createdByUid: string
): Promise<CorporateCompany> {
  const cleanName = payload.name.trim().slice(0, 160);
  const slug = slugify(cleanName).slice(0, 48) || 'company';
  const id = sanitizeId(`corp_${slug}_${Date.now().toString(36)}`);
  const path = `corporateCompanies/${id}`;
  const docData = {
    id,
    name: cleanName,
    customerId: payload.customerId.trim().slice(0, 60),
    address: payload.address.trim().slice(0, 240),
    province: (payload.province.trim() || 'SULAWESI TENGAH').slice(0, 80),
    phone: (payload.phone.trim() || '-').slice(0, 40),
    contractNo: (payload.contractNo.trim() || '-').slice(0, 80),
    defaultDiscRate: payload.defaultDiscRate,
    createdBy: createdByUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'corporateCompanies', id), docData);
    return {
      id,
      name: docData.name,
      customerId: docData.customerId,
      address: docData.address,
      province: docData.province,
      phone: docData.phone,
      contractNo: docData.contractNo,
      defaultDiscRate: docData.defaultDiscRate,
      createdBy: createdByUid,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCorporateCompany(
  companyId: string,
  payload: CorporateCompanyPayload
): Promise<void> {
  const path = `corporateCompanies/${companyId}`;
  try {
    await updateDoc(doc(db, 'corporateCompanies', companyId), {
      name: payload.name.trim().slice(0, 160),
      customerId: payload.customerId.trim().slice(0, 60),
      address: payload.address.trim().slice(0, 240),
      province: (payload.province.trim() || 'SULAWESI TENGAH').slice(0, 80),
      phone: (payload.phone.trim() || '-').slice(0, 40),
      contractNo: (payload.contractNo.trim() || '-').slice(0, 80),
      defaultDiscRate: payload.defaultDiscRate,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCorporateCompany(companyId: string): Promise<void> {
  const path = `corporateCompanies/${companyId}`;
  try {
    await deleteDoc(doc(db, 'corporateCompanies', companyId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function sortMenus(menus: FinanceMenu[]): FinanceMenu[] {
  return [...menus].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
}

export function sortTransactionsDesc(txs: FinancialTransaction[]): FinancialTransaction[] {
  return [...txs].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
}

// Keep unused imports guard clean if needed
export { orderBy, where };
