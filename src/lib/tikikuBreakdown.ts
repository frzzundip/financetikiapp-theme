import { isDebtBorrowTransaction, isDebtRepayTransaction } from '../types/finance';

export interface TikikuBreakdown {
  tunai: number;
  transfer: number;
  qris: number;
}

export function parseDigitsOnly(str: string): number {
  const cleaned = str.replace(/[^\d]/g, '');
  return cleaned ? Number(cleaned) : 0;
}

export function isTikikuTransaction(tx: {
  id?: string;
  description?: string;
  category?: string;
}): boolean {
  const idLower = (tx.id || '').toLowerCase();
  if (idLower.startsWith('daily_pin_') && idLower.endsWith('_tikiku')) {
    return true;
  }
  const descLower = (tx.description || '').trim().toLowerCase();
  if (descLower === 'tikiku' || descLower === 'pemasukan tikiku') {
    return true;
  }
  const catLower = (tx.category || '').trim().toLowerCase();
  return catLower === 'tikiku' || catLower === 'pemasukan tikiku';
}

export function parseTikikuNotes(notes: string, fallbackTotal = 0): TikikuBreakdown {
  const text = notes || '';
  const tunaiMatch = text.match(/tunai\s*:\s*(?:rp\s*)?([\d.]+)/i);
  const transferMatch = text.match(/transfer\s*:\s*(?:rp\s*)?([\d.]+)/i);
  const qrisMatch = text.match(/qris\s*:\s*(?:rp\s*)?([\d.]+)/i);

  if (tunaiMatch || transferMatch || qrisMatch) {
    return {
      tunai: tunaiMatch ? parseDigitsOnly(tunaiMatch[1]) : 0,
      transfer: transferMatch ? parseDigitsOnly(transferMatch[1]) : 0,
      qris: qrisMatch ? parseDigitsOnly(qrisMatch[1]) : 0,
    };
  }

  return {
    tunai: Math.max(0, Math.round(fallbackTotal)),
    transfer: 0,
    qris: 0,
  };
}

export function formatTikikuNotes(b: TikikuBreakdown): string {
  const tunai = Math.max(0, Math.round(b.tunai));
  const transfer = Math.max(0, Math.round(b.transfer));
  const qris = Math.max(0, Math.round(b.qris));
  if (tunai === 0 && transfer === 0 && qris === 0) {
    return '';
  }
  return `Tunai: Rp ${tunai.toLocaleString('id-ID')} | Transfer: Rp ${transfer.toLocaleString('id-ID')} | QRIS: Rp ${qris.toLocaleString('id-ID')}`;
}

export function isCorporateTransaction(tx: {
  id?: string;
  description?: string;
  category?: string;
}): boolean {
  const idLower = (tx.id || '').toLowerCase();
  if (idLower.startsWith('daily_pin_') && idLower.endsWith('_pengiriman_corporate')) {
    return true;
  }
  const catLower = (tx.category || '').trim().toLowerCase();
  if (catLower === 'pengiriman corporate' || catLower === 'pemasukan pengiriman corporate') {
    return true;
  }
  const descLower = (tx.description || '').trim().toLowerCase();
  return (
    descLower === 'pengiriman corporate' ||
    descLower === 'pemasukan pengiriman corporate'
  );
}

export function isCorporatePaid(tx: {
  id?: string;
  description?: string;
  category?: string;
  status?: string;
}): boolean {
  return isCorporateTransaction(tx) && tx.status === 'terverifikasi';
}

export function countsInSummaryIncome(tx: {
  id?: string;
  type: 'pemasukan' | 'pengeluaran';
  description?: string;
  category?: string;
  status?: string;
}): boolean {
  if (tx.type !== 'pemasukan') return false;
  // Borrowed money (utang) adds cash/bank balance but is NOT operational income/revenue
  if (isDebtBorrowTransaction(tx)) return false;
  if (!isCorporateTransaction(tx)) return true;
  return tx.status === 'terverifikasi';
}

export interface FinancialTotals {
  pemasukanDiterima: number;
  pengeluaran: number;
  pengeluaranOperasional: number;
  pinjamanMasuk: number;
  pembayaranUtang: number;
  saldoKas: number;
  saldoTunai: number;
  saldoNonTunai: number;
  tikikuTransfer: number;
  tikikuQris: number;
  corporateTotal: number;
  corporatePaid: number;
  corporateUnpaid: number;
  corporateCount: number;
}

export interface ComputeFinancialTotalsOptions {
  /**
   * When true (used in Monthly, Annual, and Dashboard summaries),
   * paid corporate shipments (status === 'terverifikasi') are automatically
   * included in pemasukanDiterima and saldoNonTunai. Unpaid corporate
   * shipments remain separated as receivables (corporateUnpaid).
   */
  includePaidCorporate?: boolean;
}

export function isNonCashMethod(method?: string): boolean {
  const m = (method || '').trim().toLowerCase();
  return (
    m === 'transfer bank' ||
    m === 'transfer' ||
    m === 'tf' ||
    m === 'qris' ||
    m === 'giro / cek' ||
    m === 'non-tunai'
  );
}

export function computeFinancialTotals(
  txs: Array<{
    id?: string;
    type: 'pemasukan' | 'pengeluaran';
    amount: number;
    description?: string;
    category?: string;
    notes?: string;
    status?: string;
    paymentMethod?: string;
  }>,
  options?: ComputeFinancialTotalsOptions
): FinancialTotals {
  const includePaidCorporate = options?.includePaidCorporate === true;
  let pemasukanDiterima = 0;
  let pengeluaran = 0;
  let pengeluaranOperasional = 0;
  let pinjamanMasuk = 0;
  let pembayaranUtang = 0;
  let nonTunaiIn = 0;
  let nonTunaiOut = 0;
  let tikikuTransfer = 0;
  let tikikuQris = 0;
  let corporateTotal = 0;
  let corporatePaid = 0;
  let corporateUnpaid = 0;
  let corporateCount = 0;

  for (const tx of txs) {
    if (tx.type === 'pemasukan') {
      if (isCorporateTransaction(tx)) {
        corporateTotal += tx.amount;
        corporateCount += 1;
        if (tx.status === 'terverifikasi') {
          corporatePaid += tx.amount;
          if (includePaidCorporate) {
            pemasukanDiterima += tx.amount;
          }
        } else {
          corporateUnpaid += tx.amount;
        }
      } else if (isDebtBorrowTransaction(tx)) {
        // Loan adds to cash/non-cash balance, kept separate from operational income
        pinjamanMasuk += tx.amount;
        if (isNonCashMethod(tx.paymentMethod)) {
          nonTunaiIn += tx.amount;
        }
      } else {
        pemasukanDiterima += tx.amount;
        if (isTikikuTransaction(tx)) {
          const parsed = parseTikikuNotes(tx.notes || '', tx.amount);
          tikikuTransfer += parsed.transfer;
          tikikuQris += parsed.qris;
          nonTunaiIn += parsed.transfer + parsed.qris;
        } else if (isNonCashMethod(tx.paymentMethod)) {
          nonTunaiIn += tx.amount;
        }
      }
    } else {
      pengeluaran += tx.amount;
      if (isDebtRepayTransaction(tx)) {
        pembayaranUtang += tx.amount;
      } else {
        pengeluaranOperasional += tx.amount;
      }
      if (isNonCashMethod(tx.paymentMethod)) {
        nonTunaiOut += tx.amount;
      }
    }
  }

  const saldoKas = pemasukanDiterima + pinjamanMasuk - pengeluaran;
  const saldoNonTunai =
    nonTunaiIn - nonTunaiOut + (includePaidCorporate ? corporatePaid : 0);
  const saldoTunai = saldoKas - saldoNonTunai;

  return {
    pemasukanDiterima,
    pengeluaran,
    pengeluaranOperasional,
    pinjamanMasuk,
    pembayaranUtang,
    saldoKas,
    saldoTunai,
    saldoNonTunai,
    tikikuTransfer,
    tikikuQris,
    corporateTotal,
    corporatePaid,
    corporateUnpaid,
    corporateCount,
  };
}


