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
  const tunaiMatch = text.match(/tunai\s*:\s*(?:rp\s*)?([\d.,]+)/i);
  const transferMatch = text.match(/transfer\s*:\s*(?:rp\s*)?([\d.,]+)/i);
  const qrisMatch = text.match(/qris\s*:\s*(?:rp\s*)?([\d.,]+)/i);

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

export function isCodTransaction(tx: {
  id?: string;
  description?: string;
  category?: string;
}): boolean {
  const idLower = (tx.id || '').toLowerCase();
  if (idLower.startsWith('daily_pin_') && idLower.endsWith('_pengiriman_cod')) {
    return true;
  }
  const catLower = (tx.category || '').trim().toLowerCase();
  if (catLower === 'pengiriman cod' || catLower === 'pemasukan pengiriman cod') {
    return true;
  }
  const descLower = (tx.description || '').trim().toLowerCase();
  return descLower === 'pengiriman cod' || descLower === 'pemasukan pengiriman cod';
}

export function isCodPaid(tx: {
  id?: string;
  description?: string;
  category?: string;
  status?: string;
}): boolean {
  return isCodTransaction(tx) && tx.status === 'terverifikasi';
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
  if (!isCorporateTransaction(tx) && !isCodTransaction(tx)) return true;
  return tx.status === 'terverifikasi';
}

export interface FinancialTotals {
  pemasukanDiterima: number;
  pengeluaran: number;
  pengeluaranOperasional: number;
  pinjamanMasuk: number;
  pembayaranUtang: number;
  totalKasMasuk: number;
  tunaiIn: number;
  tunaiOut: number;
  nonTunaiIn: number;
  nonTunaiOut: number;
  nonTunaiTransfer: number;
  nonTunaiQris: number;
  saldoKas: number;
  saldoTunai: number;
  saldoNonTunai: number;
  tikikuTransfer: number;
  tikikuQris: number;
  corporateTotal: number;
  corporatePaid: number;
  corporateUnpaid: number;
  corporateCount: number;
  codTotal: number;
  codPaid: number;
  codUnpaid: number;
  codCount: number;
  isBalanced: boolean;
}

export interface ComputeFinancialTotalsOptions {
  /**
   * When true (used in Monthly, Annual, and Dashboard summaries),
   * paid corporate shipments and paid COD shipments (status === 'terverifikasi')
   * are automatically included in pemasukanDiterima and routed to saldoTunai
   * or saldoNonTunai according to their payment method. Unpaid shipments remain
   * separated as receivables (corporateUnpaid / codUnpaid).
   */
  includePaidCorporate?: boolean;
}

export function isNonCashMethod(method?: string): boolean {
  const m = (method || '').trim().toLowerCase();
  if (
    !m ||
    m === 'tunai / kas' ||
    m === 'tunai' ||
    m === 'kas' ||
    m === 'cash' ||
    m === 'tempo korporat' ||
    m === 'cod (bayar di tujuan)'
  ) {
    return false;
  }
  return (
    m.includes('transfer') ||
    m === 'tf' ||
    m.includes('qris') ||
    m.includes('giro') ||
    m.includes('cek') ||
    m.includes('non-tunai') ||
    m.includes('non tunai') ||
    m.includes('e-wallet') ||
    m.includes('ewallet') ||
    m.includes('bca') ||
    m.includes('bri') ||
    m.includes('bni') ||
    m.includes('mandiri') ||
    m.includes('bsi') ||
    m.includes('ovo') ||
    m.includes('gopay') ||
    m.includes('dana') ||
    m.includes('shopeepay')
  );
}

export function classifyNonCashBucket(method?: string): 'qris' | 'transfer' {
  const m = (method || '').trim().toLowerCase();
  return m.includes('qris') ? 'qris' : 'transfer';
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
  let tunaiIn = 0;
  let tunaiOut = 0;
  let nonTunaiIn = 0;
  let nonTunaiOut = 0;
  let nonTunaiTransfer = 0;
  let nonTunaiQris = 0;
  let tikikuTransfer = 0;
  let tikikuQris = 0;
  let corporateTotal = 0;
  let corporatePaid = 0;
  let corporateUnpaid = 0;
  let corporateCount = 0;
  let codTotal = 0;
  let codPaid = 0;
  let codUnpaid = 0;
  let codCount = 0;

  const addNonCashIn = (amount: number, method?: string) => {
    nonTunaiIn += amount;
    if (classifyNonCashBucket(method) === 'qris') {
      nonTunaiQris += amount;
    } else {
      nonTunaiTransfer += amount;
    }
  };

  for (const tx of txs) {
    const amt = Math.round(Number(tx.amount) || 0);
    if (tx.type === 'pemasukan') {
      if (isCorporateTransaction(tx)) {
        corporateTotal += amt;
        corporateCount += 1;
        if (tx.status === 'terverifikasi') {
          corporatePaid += amt;
          if (includePaidCorporate) {
            pemasukanDiterima += amt;
            const m = (tx.paymentMethod || '').trim().toLowerCase();
            if (isNonCashMethod(tx.paymentMethod) || !m || m === 'tempo korporat') {
              addNonCashIn(amt, tx.paymentMethod);
            } else {
              tunaiIn += amt;
            }
          }
        } else {
          corporateUnpaid += amt;
        }
      } else if (isCodTransaction(tx)) {
        codTotal += amt;
        codCount += 1;
        if (tx.status === 'terverifikasi') {
          codPaid += amt;
          if (includePaidCorporate) {
            pemasukanDiterima += amt;
            if (isNonCashMethod(tx.paymentMethod)) {
              addNonCashIn(amt, tx.paymentMethod);
            } else {
              tunaiIn += amt;
            }
          }
        } else {
          codUnpaid += amt;
        }
      } else if (isDebtBorrowTransaction(tx)) {
        // Loan adds to cash/non-cash balance, kept separate from operational income
        pinjamanMasuk += amt;
        if (isNonCashMethod(tx.paymentMethod)) {
          addNonCashIn(amt, tx.paymentMethod);
        } else {
          tunaiIn += amt;
        }
      } else {
        pemasukanDiterima += amt;
        if (isTikikuTransaction(tx)) {
          const parsed = parseTikikuNotes(tx.notes || '', amt);
          const rawTransfer = Math.max(0, Math.round(parsed.transfer));
          const rawQris = Math.max(0, Math.round(parsed.qris));
          const rawSum = rawTransfer + rawQris;
          let clampedTransfer = rawTransfer;
          let clampedQris = rawQris;
          if (rawSum > amt && rawSum > 0) {
            const ratio = amt / rawSum;
            clampedTransfer = Math.floor(rawTransfer * ratio);
            clampedQris = Math.max(0, amt - clampedTransfer);
          }
          tikikuTransfer += clampedTransfer;
          tikikuQris += clampedQris;
          nonTunaiTransfer += clampedTransfer;
          nonTunaiQris += clampedQris;
          nonTunaiIn += clampedTransfer + clampedQris;
          tunaiIn += Math.max(0, amt - clampedTransfer - clampedQris);
        } else if (isNonCashMethod(tx.paymentMethod)) {
          addNonCashIn(amt, tx.paymentMethod);
        } else {
          tunaiIn += amt;
        }
      }
    } else {
      pengeluaran += amt;
      if (isDebtRepayTransaction(tx)) {
        pembayaranUtang += amt;
      } else {
        pengeluaranOperasional += amt;
      }
      if (isNonCashMethod(tx.paymentMethod)) {
        nonTunaiOut += amt;
      } else {
        tunaiOut += amt;
      }
    }
  }

  const totalKasMasuk = pemasukanDiterima + pinjamanMasuk;
  const saldoKas = totalKasMasuk - pengeluaran;
  const saldoNonTunai = nonTunaiIn - nonTunaiOut;
  const saldoTunai = tunaiIn - tunaiOut;
  const isBalanced =
    saldoTunai + saldoNonTunai === saldoKas &&
    tunaiIn + nonTunaiIn === totalKasMasuk &&
    tunaiOut + nonTunaiOut === pengeluaran;

  return {
    pemasukanDiterima,
    pengeluaran,
    pengeluaranOperasional,
    pinjamanMasuk,
    pembayaranUtang,
    totalKasMasuk,
    tunaiIn,
    tunaiOut,
    nonTunaiIn,
    nonTunaiOut,
    nonTunaiTransfer,
    nonTunaiQris,
    saldoKas,
    saldoTunai,
    saldoNonTunai,
    tikikuTransfer,
    tikikuQris,
    corporateTotal,
    corporatePaid,
    corporateUnpaid,
    corporateCount,
    codTotal,
    codPaid,
    codUnpaid,
    codCount,
    isBalanced,
  };
}



