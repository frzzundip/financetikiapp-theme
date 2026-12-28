import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import ExcelJS from 'exceljs';
import JsBarcode from 'jsbarcode';
import {
  MONTH_NAMES_ID,
  type CorporateCompany,
  type FinancialTransaction,
} from '../types/finance';
import { terbilangRupiah } from './terbilang';
import { extractCorpExtra, formatCorpDocNumbers } from './corpExtra';

function createWorkbook(): ExcelJS.Workbook {
  const mod = ExcelJS as unknown as {
    Workbook?: typeof ExcelJS.Workbook;
    default?: { Workbook?: typeof ExcelJS.Workbook };
  };
  const Ctor = mod.Workbook ?? mod.default?.Workbook;
  if (!Ctor) {
    throw new Error('ExcelJS Workbook constructor unavailable');
  }
  return new Ctor();
}

const LOGO_SRC = '/assets/aistudio/image_b0f2eab0.png';

const ISSUER_COMPANY = 'PT. TIKI IRHANA BERKAH';
const ISSUER_ADDRESS_LONG =
  'JL. DIPONEGORO NO. 166, KEL. LERE, KEC. PALU BARAT, KOTA PALU, SULAWESI TENGAH 94221';
const ISSUER_NPWP_INVOICE = '402698344831000';
const ISSUER_NPWP_LETTER = '0022187629831000';
const ISSUER_EMAIL = 'csrtikiplw@gmail.com';
const ISSUER_PHONE_INVOICE = '085215200559';
const ISSUER_CONFIRM_PHONE = '0821-8938-0080 (Fathur)';
const ISSUER_SIGNER = 'Indriani Naim Hakim';
const ISSUER_SIGNER_UPPER = 'INDRIANI NAIM HAKIM';
const ISSUER_BANK_ACCOUNT = '1510004877236 - Bank Mandiri';

const ROMAN_MONTHS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

export interface CorporateBillingBundleInput {
  company:
    | CorporateCompany
    | {
        name: string;
        customerId?: string;
        address?: string;
        province?: string;
        phone?: string;
        contractNo?: string;
      };
  year: number;
  month: number; // 1..12
  transactions: FinancialTransaction[];
  letterDate?: Date;
  docSeq?: number;
  customInvNo?: string;
  customRecNo?: string;
  customLetterNo?: string;
}

interface ImageDataPayload {
  bytes: Uint8Array;
  base64: string;
  width: number;
  height: number;
}

async function loadCroppedLogo(): Promise<ImageDataPayload | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const srcW = img.naturalWidth;
        const srcH = img.naturalHeight;
        const cropY = Math.round(srcH * 0.36);
        const cropH = Math.round(srcH * 0.28);

        const canvas = document.createElement('canvas');
        canvas.width = srcW;
        canvas.height = cropH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, cropY, srcW, cropH, 0, 0, srcW, cropH);
        const dataUrl = canvas.toDataURL('image/png');
        const base64 = dataUrl.split(',')[1] || '';
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) {
          bytes[i] = binary.charCodeAt(i);
        }
        resolve({ bytes, base64, width: srcW, height: cropH });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = LOGO_SRC;
  });
}

/**
 * Generates a REAL, ISO/IEC 15417 scannable Code 128 linear barcode PNG encoding the exact document number.
 */
function generateBarcodePng(code: string): ImageDataPayload | null {
  try {
    const clean = (code || '').trim();
    if (!clean) return null;
    const canvas = document.createElement('canvas');
    JsBarcode(canvas, clean, {
      format: 'CODE128',
      lineColor: '#000000',
      background: '#FFFFFF',
      width: 2.2,
      height: 54,
      displayValue: false,
      margin: 8,
    });
    const dataUrl = canvas.toDataURL('image/png');
    const base64 = dataUrl.split(',')[1] || '';
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return { bytes, base64, width: canvas.width, height: canvas.height };
  } catch {
    return null;
  }
}

function triggerDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function sanitizeFileSegment(text: string): string {
  return (
    text
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48) || 'CORPORATE'
  );
}

function formatLongDateID(date: Date, padDay = false): string {
  const d = padDay ? String(date.getDate()).padStart(2, '0') : String(date.getDate());
  const m = MONTH_NAMES_ID[date.getMonth()] || '';
  const y = date.getFullYear();
  return `${d} ${m} ${y}`;
}

function formatSlashDateObj(date: Date): string {
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const y = date.getFullYear();
  return `${d}/${m}/${y}`;
}

function formatSlashDate(iso: string): string {
  if (!iso || iso.length < 10) return iso;
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

function getMonthPeriodRange(year: number, month: number): string {
  const mm = String(month).padStart(2, '0');
  const lastDay = new Date(year, month, 0).getDate();
  return `01/${mm}/${year} - ${String(lastDay).padStart(2, '0')}/${mm}/${year}`;
}

function resolveDocNumbers(input: CorporateBillingBundleInput) {
  const printDate = input.letterDate || new Date();
  const formatted = formatCorpDocNumbers(printDate, input.docSeq || 1, input.month);
  return {
    invNo: (input.customInvNo || '').trim() || formatted.invNo,
    recNo: (input.customRecNo || '').trim() || formatted.recNo,
    letterSeq: formatted.letterSeq,
    letterNo: (input.customLetterNo || '').trim() || formatted.letterNo,
  };
}

function formatRupiahNumber(amount: number): string {
  return Math.round(amount).toLocaleString('id-ID');
}

function formatTimestampNow(): string {
  const now = new Date();
  const d = String(now.getDate()).padStart(2, '0');
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const y = now.getFullYear();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  return `${d}/${m}/${y} ${hh}:${mm}:${ss}`;
}

function getRowFinancials(tx: FinancialTransaction) {
  const extra = extractCorpExtra(tx);
  const disc5 = Math.round(tx.disc5 || 0);
  const disc10 = Math.round(tx.disc10 || 0);
  const surcharge = extra.surcharge;
  const packing = extra.packing;
  const insurance = extra.insurance;
  const grossCost =
    tx.grossCost !== undefined && tx.grossCost > 0
      ? Math.round(tx.grossCost)
      : Math.max(0, Math.round(tx.amount + disc5 + disc10 - surcharge - packing - insurance));
  const net = Math.max(0, Math.round(tx.amount));
  const lineGrossTotal = grossCost + surcharge + packing + insurance;
  const weightKg = tx.weightKg !== undefined && tx.weightKg > 0 ? tx.weightKg : 1;
  const pcs = tx.pcs !== undefined && tx.pcs > 0 ? tx.pcs : 1;
  return {
    grossCost,
    surcharge,
    packing,
    insurance,
    lineGrossTotal,
    disc5,
    disc10,
    net,
    weightKg,
    pcs,
    refNo: extra.refNo,
    puNo: extra.puNo,
  };
}

function computeTotalAmount(txs: FinancialTransaction[]): number {
  return txs.reduce((sum, tx) => sum + Math.round(tx.amount), 0);
}

const NO_BORDER = {
  top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
};

const NO_TABLE_BORDERS = {
  top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
};

/**
 * 1. Surat Tagihan Corporate (Word .docx, A4 Portrait)
 * Format matches SURAT_TAGIHAN_COR_TIKI_e12bbd9f.pdf
 */
export async function downloadSuratTagihanDocx(
  input: CorporateBillingBundleInput
): Promise<string> {
  const { company, year, month, transactions } = input;
  const letterDate = input.letterDate || new Date();
  const monthName = MONTH_NAMES_ID[month - 1] || '';
  const totalAmount = computeTotalAmount(transactions);
  const terbilang = terbilangRupiah(totalAmount);
  const logo = await loadCroppedLogo();
  const { letterNo } = resolveDocNumbers(input);

  const fontName = 'Times New Roman';

  const makeMetaRow = (
    label: string,
    value: string,
    opts?: { italicValue?: boolean; boldValue?: boolean; labelWidth?: number }
  ) =>
    new TableRow({
      children: [
        new TableCell({
          borders: NO_BORDER,
          width: { size: opts?.labelWidth ?? 1900, type: WidthType.DXA },
          children: [
            new Paragraph({
              spacing: { after: 60 },
              children: [new TextRun({ text: label, font: fontName, size: 22 })],
            }),
          ],
        }),
        new TableCell({
          borders: NO_BORDER,
          width: { size: 280, type: WidthType.DXA },
          children: [
            new Paragraph({
              spacing: { after: 60 },
              children: [new TextRun({ text: ':', font: fontName, size: 22 })],
            }),
          ],
        }),
        new TableCell({
          borders: NO_BORDER,
          width: { size: 6820, type: WidthType.DXA },
          children: [
            new Paragraph({
              spacing: { after: 60 },
              children: [
                new TextRun({
                  text: value,
                  font: fontName,
                  size: 22,
                  italics: opts?.italicValue,
                  bold: opts?.boldValue,
                }),
              ],
            }),
          ],
        }),
      ],
    });

  const children: Array<Paragraph | Table> = [];

  // Letterhead: Logo + PT. TIKI IRHANA BERKAH + Address + NPWP
  if (logo) {
    const targetW = 148;
    const targetH = Math.round((logo.height / logo.width) * targetW);
    children.push(
      new Paragraph({
        spacing: { after: 60 },
        children: [
          new ImageRun({
            type: 'png',
            data: logo.bytes,
            transformation: { width: targetW, height: targetH },
          }),
        ],
      })
    );
  } else {
    children.push(
      new Paragraph({
        spacing: { after: 60 },
        children: [
          new TextRun({
            text: 'TiKi',
            font: 'Arial',
            size: 40,
            bold: true,
            color: '002B7F',
          }),
        ],
      })
    );
  }

  children.push(
    new Paragraph({
      spacing: { after: 20 },
      children: [
        new TextRun({
          text: ISSUER_COMPANY,
          font: 'Arial',
          size: 18,
          bold: true,
          color: '111827',
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: 20 },
      children: [
        new TextRun({
          text: ISSUER_ADDRESS_LONG,
          font: 'Arial',
          size: 13,
          color: '374151',
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: 340 },
      children: [
        new TextRun({
          text: ISSUER_NPWP_LETTER,
          font: 'Arial',
          size: 13,
          color: '374151',
        }),
      ],
    })
  );

  // Two-column header row: No / Lamp / Perihal (left) + Palu, Date (right)
  children.push(
    new Table({
      width: { size: 9355, type: WidthType.DXA },
      borders: NO_TABLE_BORDERS,
      rows: [
        new TableRow({
          children: [
            new TableCell({
              borders: NO_BORDER,
              width: { size: 5900, type: WidthType.DXA },
              children: [
                new Table({
                  width: { size: 5800, type: WidthType.DXA },
                  borders: NO_TABLE_BORDERS,
                  rows: [
                    new TableRow({
                      children: [
                        new TableCell({
                          borders: NO_BORDER,
                          width: { size: 1100, type: WidthType.DXA },
                          children: [new Paragraph({ spacing: { after: 40 }, children: [new TextRun({ text: 'No', font: fontName, size: 22 })] })],
                        }),
                        new TableCell({
                          borders: NO_BORDER,
                          width: { size: 240, type: WidthType.DXA },
                          children: [new Paragraph({ spacing: { after: 40 }, children: [new TextRun({ text: ':', font: fontName, size: 22 })] })],
                        }),
                        new TableCell({
                          borders: NO_BORDER,
                          width: { size: 4460, type: WidthType.DXA },
                          children: [
                            new Paragraph({
                              spacing: { after: 40 },
                              children: [
                                new TextRun({
                                  text: letterNo,
                                  font: fontName,
                                  size: 22,
                                }),
                              ],
                            }),
                          ],
                        }),
                      ],
                    }),
                    new TableRow({
                      children: [
                        new TableCell({
                          borders: NO_BORDER,
                          width: { size: 1100, type: WidthType.DXA },
                          children: [new Paragraph({ spacing: { after: 40 }, children: [new TextRun({ text: 'Lamp', font: fontName, size: 22 })] })],
                        }),
                        new TableCell({
                          borders: NO_BORDER,
                          width: { size: 240, type: WidthType.DXA },
                          children: [new Paragraph({ spacing: { after: 40 }, children: [new TextRun({ text: ':', font: fontName, size: 22 })] })],
                        }),
                        new TableCell({
                          borders: NO_BORDER,
                          width: { size: 4460, type: WidthType.DXA },
                          children: [new Paragraph({ spacing: { after: 40 }, children: [new TextRun({ text: '2 (Dua) Lembar', font: fontName, size: 22 })] })],
                        }),
                      ],
                    }),
                    new TableRow({
                      children: [
                        new TableCell({
                          borders: NO_BORDER,
                          width: { size: 1100, type: WidthType.DXA },
                          children: [new Paragraph({ spacing: { after: 40 }, children: [new TextRun({ text: 'Perihal', font: fontName, size: 22 })] })],
                        }),
                        new TableCell({
                          borders: NO_BORDER,
                          width: { size: 240, type: WidthType.DXA },
                          children: [new Paragraph({ spacing: { after: 40 }, children: [new TextRun({ text: ':', font: fontName, size: 22 })] })],
                        }),
                        new TableCell({
                          borders: NO_BORDER,
                          width: { size: 4460, type: WidthType.DXA },
                          children: [new Paragraph({ spacing: { after: 40 }, children: [new TextRun({ text: 'Tagihan Pengiriman', font: fontName, size: 22 })] })],
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
            new TableCell({
              borders: NO_BORDER,
              width: { size: 3455, type: WidthType.DXA },
              children: [
                new Paragraph({
                  alignment: AlignmentType.RIGHT,
                  children: [
                    new TextRun({
                      text: `Palu, ${formatLongDateID(letterDate, false)}`,
                      font: fontName,
                      size: 22,
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ],
    })
  );

  // Recipient Block
  children.push(
    new Paragraph({
      spacing: { before: 460, after: 40 },
      children: [new TextRun({ text: 'Kepada Yth.', font: fontName, size: 22 })],
    }),
    new Paragraph({
      spacing: { after: 40 },
      children: [
        new TextRun({
          text: company.name.toUpperCase(),
          font: fontName,
          size: 22,
          bold: true,
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: 40 },
      children: [new TextRun({ text: 'Bagian Finance', font: fontName, size: 22 })],
    }),
    new Paragraph({
      spacing: { after: 420 },
      children: [new TextRun({ text: 'Di - Tempat', font: fontName, size: 22 })],
    })
  );

  // Body Paragraphs
  children.push(
    new Paragraph({
      spacing: { after: 200 },
      children: [new TextRun({ text: 'Dengan Hormat,', font: fontName, size: 22 })],
    }),
    new Paragraph({
      spacing: { after: 320, line: 340 },
      children: [
        new TextRun({
          text: 'Bersama ini kami sampaikan mengenai tagihan pengiriman untuk periode ',
          font: fontName,
          size: 22,
        }),
        new TextRun({
          text: `${monthName} ${year}`,
          font: fontName,
          size: 22,
          italics: true,
          bold: true,
        }),
        new TextRun({
          text: ', dengan tagihan sebesar ',
          font: fontName,
          size: 22,
        }),
        new TextRun({
          text: `Rp. ${formatRupiahNumber(totalAmount)},-`,
          font: fontName,
          size: 22,
          bold: true,
        }),
      ],
    })
  );

  // Terbilang / No. Rekening / Atas Nama
  children.push(
    new Table({
      width: { size: 9000, type: WidthType.DXA },
      borders: NO_TABLE_BORDERS,
      rows: [
        makeMetaRow('Terbilang', terbilang, { italicValue: true, labelWidth: 1800 }),
        makeMetaRow('No. Rekening', ISSUER_BANK_ACCOUNT, { labelWidth: 1800 }),
        makeMetaRow('Atas Nama', ISSUER_SIGNER, { labelWidth: 1800 }),
      ],
    })
  );

  // Confirmation & Closing Paragraphs
  children.push(
    new Paragraph({
      spacing: { before: 360, after: 180, line: 340 },
      children: [
        new TextRun({
          text: `Setelah melakukan transaksi, dimohon untuk mengirimkan bukti pembayaran ke nomor ${ISSUER_CONFIRM_PHONE}.`,
          font: fontName,
          size: 22,
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: 760, line: 340 },
      children: [
        new TextRun({
          text: 'Demikian kami sampaikan untuk dapat diketahui dan ditindaklanjuti, apabila terdapat kekeliruan mohon dikonfirmasi kembali, atas kerjasamanya kami ucapkan terima kasih.',
          font: fontName,
          size: 22,
        }),
      ],
    })
  );

  // Right-aligned Signature Block
  children.push(
    new Table({
      width: { size: 9355, type: WidthType.DXA },
      borders: NO_TABLE_BORDERS,
      rows: [
        new TableRow({
          children: [
            new TableCell({
              borders: NO_BORDER,
              width: { size: 5300, type: WidthType.DXA },
              children: [new Paragraph({ children: [] })],
            }),
            new TableCell({
              borders: NO_BORDER,
              width: { size: 4055, type: WidthType.DXA },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { after: 40 },
                  children: [new TextRun({ text: 'Hormat kami,', font: fontName, size: 22 })],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { after: 1200 },
                  children: [new TextRun({ text: ISSUER_COMPANY, font: fontName, size: 22 })],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({
                      text: ISSUER_SIGNER_UPPER,
                      font: fontName,
                      size: 22,
                      bold: true,
                      underline: {},
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ],
    })
  );

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              // A4 Portrait in twips (210mm x 297mm)
              width: 11906,
              height: 16838,
            },
            margin: {
              top: 1000,
              bottom: 1000,
              left: 1275,
              right: 1275,
            },
          },
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const fileName = `Surat_Tagihan_Corporate_${sanitizeFileSegment(company.name)}_${monthName}_${year}.docx`;
  triggerDownload(blob, fileName);
  return fileName;
}

const THIN_BLACK: Partial<ExcelJS.Border> = { style: 'thin', color: { argb: 'FF000000' } };
const MED_BLACK: Partial<ExcelJS.Border> = { style: 'medium', color: { argb: 'FF000000' } };

function applyBoxBorder(
  ws: ExcelJS.Worksheet,
  r1: number,
  c1: number,
  r2: number,
  c2: number,
  outerStyle: Partial<ExcelJS.Border> = MED_BLACK
) {
  for (let r = r1; r <= r2; r += 1) {
    for (let c = c1; c <= c2; c += 1) {
      const cell = ws.getCell(r, c);
      const existing = cell.border || {};
      cell.border = {
        ...existing,
        top: r === r1 ? outerStyle : existing.top,
        bottom: r === r2 ? outerStyle : existing.bottom,
        left: c === c1 ? outerStyle : existing.left,
        right: c === c2 ? outerStyle : existing.right,
      };
    }
  }
}

/**
 * 2. INVOICE CORPORATE (Excel .xlsx, A4 Landscape)
 * Format matches INVOICE_CORPORATE_TIKI_a9d8c89e.pdf:
 * - Section 1: FAKTUR / INVOICE (with barcode, Bill To, metadata table, Jasa Kurir table, remarks)
 * - Section 2: KWITANSI / RECEIPT (Sudah Terima Dari, Banyaknya Uang, Untuk Pembayaran, Rp box, Direktur Utama)
 * - Section 3: TANDA TERIMA / ACCEPTANCE NOTE (with barcode, collector metadata, KETERANGAN 3-column summary)
 */
export async function downloadInvoiceCorporateXlsx(
  input: CorporateBillingBundleInput
): Promise<string> {
  const { company, year, month, transactions } = input;
  const letterDate = input.letterDate || new Date();
  const dueDate = new Date(letterDate);
  dueDate.setDate(dueDate.getDate() + 29);

  const monthName = MONTH_NAMES_ID[month - 1] || '';
  const totalAmount = computeTotalAmount(transactions);
  const terbilang = terbilangRupiah(totalAmount);
  const dateStr = formatSlashDateObj(letterDate);
  const dueStr = formatSlashDateObj(dueDate);
  const transRange = getMonthPeriodRange(year, month);
  const { invNo, recNo } = resolveDocNumbers(input);
  const logo = await loadCroppedLogo();
  const invBarcode = generateBarcodePng(invNo);
  const recBarcode = generateBarcodePng(recNo);

  const wb = createWorkbook();
  wb.creator = ISSUER_COMPANY;
  wb.created = new Date();

  const ws = wb.addWorksheet('INVOICE CORPORATE', {
    pageSetup: {
      paperSize: 9, // A4
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 1,
      horizontalCentered: true,
      margins: {
        left: 0.3,
        right: 0.3,
        top: 0.25,
        bottom: 0.25,
        header: 0.15,
        footer: 0.15,
      },
    },
    views: [{ showGridLines: false }],
  });

  // 10 columns optimized for A4 Landscape
  const colWidths = [20, 18, 16, 16, 12, 16, 16, 14, 14, 16];
  colWidths.forEach((w, idx) => {
    ws.getColumn(idx + 1).width = w;
  });

  const addLogoAt = (topRow: number, heightPx = 30) => {
    if (!logo) return;
    const imgId = wb.addImage({ base64: logo.base64, extension: 'png' });
    const wPx = Math.round((logo.width / logo.height) * heightPx);
    ws.addImage(imgId, {
      tl: { col: 0.08, row: topRow - 1 + 0.12 },
      ext: { width: wPx, height: heightPx },
    });
  };

  const addBarcodeAt = (
    topRow: number,
    img: ImageDataPayload | null,
    heightPx = 30
  ) => {
    if (!img) return;
    const imgId = wb.addImage({ base64: img.base64, extension: 'png' });
    const wPx = Math.min(360, Math.round((img.width / img.height) * heightPx));
    ws.addImage(imgId, {
      tl: { col: 5.5, row: topRow - 1 + 0.04 },
      ext: { width: wPx, height: heightPx },
    });
  };

  const fullAddress = [company.address || '-', company.province || 'SULAWESI TENGAH']
    .filter(Boolean)
    .join(', ')
    .toUpperCase();

  // ================= SECTION 1: FAKTUR / INVOICE =================
  ws.getRow(1).height = 28;
  ws.getRow(2).height = 18;
  ws.getRow(3).height = 18;
  ws.getRow(4).height = 15;
  ws.getRow(5).height = 15;
  ws.getRow(6).height = 10;

  addLogoAt(1, 28);
  addBarcodeAt(1, invBarcode, 32);

  ws.mergeCells(2, 6, 2, 10);
  const invTitle = ws.getCell(2, 6);
  invTitle.value = 'FAKTUR / INVOICE';
  invTitle.font = { name: 'Arial', size: 10, bold: true };
  invTitle.alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells(3, 6, 3, 10);
  const invNoCell = ws.getCell(3, 6);
  invNoCell.value = `NO.   ${invNo}`;
  invNoCell.font = { name: 'Arial', size: 9.5, bold: true };
  invNoCell.alignment = { horizontal: 'center', vertical: 'middle' };
  applyBoxBorder(ws, 2, 6, 2, 10, MED_BLACK);
  applyBoxBorder(ws, 3, 6, 3, 10, MED_BLACK);

  ws.mergeCells(3, 1, 3, 5);
  ws.getCell(3, 1).value = ISSUER_COMPANY;
  ws.getCell(3, 1).font = { name: 'Arial', size: 9, bold: true };
  ws.mergeCells(4, 1, 4, 5);
  ws.getCell(4, 1).value = ISSUER_ADDRESS_LONG;
  ws.getCell(4, 1).font = { name: 'Arial', size: 7 };
  ws.mergeCells(5, 1, 5, 5);
  ws.getCell(5, 1).value = ISSUER_NPWP_INVOICE;
  ws.getCell(5, 1).font = { name: 'Arial', size: 7 };

  // Rows 7-12: Bill To (left) & right metadata grid
  for (let r = 7; r <= 12; r += 1) ws.getRow(r).height = 16;

  ws.mergeCells(7, 1, 7, 5);
  ws.getCell(7, 1).value = 'Kepada / Bill To :';
  ws.getCell(7, 1).font = { name: 'Arial', size: 9, bold: true };

  ws.mergeCells(9, 1, 9, 5);
  ws.getCell(9, 1).value = company.name.toUpperCase();
  ws.getCell(9, 1).font = { name: 'Arial', size: 9, bold: true };

  ws.mergeCells(10, 1, 12, 5);
  ws.getCell(10, 1).value = fullAddress;
  ws.getCell(10, 1).font = { name: 'Arial', size: 8 };
  ws.getCell(10, 1).alignment = { wrapText: true, vertical: 'top' };

  const invMetaRows: Array<[string, string]> = [
    ['Tanggal / Date', dateStr],
    ['Tgl. Jatuh Tempo / Due Date', dueStr],
    ['No. Pelanggan / Customer ID', company.customerId || '-'],
    ['Tgl Transaksi / Trans. Date', transRange],
    ['Kontrak / Contract No', company.contractNo && company.contractNo !== '-' ? company.contractNo : ''],
    ['PO', ''],
  ];
  invMetaRows.forEach(([label, val], idx) => {
    const r = 7 + idx;
    ws.mergeCells(r, 6, r, 7);
    ws.getCell(r, 6).value = label;
    ws.getCell(r, 6).font = { name: 'Arial', size: 8.5 };
    ws.getCell(r, 6).alignment = { vertical: 'middle' };

    ws.mergeCells(r, 8, r, 10);
    ws.getCell(r, 8).value = val;
    ws.getCell(r, 8).font = { name: 'Arial', size: 8.5 };
    ws.getCell(r, 8).alignment = { vertical: 'middle' };

    applyBoxBorder(ws, r, 6, r, 7, THIN_BLACK);
    applyBoxBorder(ws, r, 8, r, 10, THIN_BLACK);
  });

  ws.getRow(13).height = 6;

  // Main Item Table
  ws.getRow(14).height = 20;
  ws.mergeCells(14, 1, 14, 7);
  ws.getCell(14, 1).value = 'Keterangan / Description';
  ws.getCell(14, 1).font = { name: 'Arial', size: 9, bold: true };
  ws.getCell(14, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  ws.mergeCells(14, 8, 14, 10);
  ws.getCell(14, 8).value = 'Jumlah / Amount (Rp.)';
  ws.getCell(14, 8).font = { name: 'Arial', size: 9, bold: true };
  ws.getCell(14, 8).alignment = { horizontal: 'center', vertical: 'middle' };
  applyBoxBorder(ws, 14, 1, 14, 7, THIN_BLACK);
  applyBoxBorder(ws, 14, 8, 14, 10, THIN_BLACK);

  ws.getRow(15).height = 18;
  ws.mergeCells(15, 1, 15, 7);
  ws.getCell(15, 1).value = 'Jasa Kurir';
  ws.getCell(15, 1).font = { name: 'Arial', size: 9, bold: true };
  ws.getCell(15, 1).alignment = { horizontal: 'left', vertical: 'middle' };
  ws.mergeCells(15, 8, 15, 10);
  const jasaVal = ws.getCell(15, 8);
  jasaVal.value = totalAmount;
  jasaVal.numFmt = '#,##0';
  jasaVal.font = { name: 'Arial', size: 9, bold: true };
  jasaVal.alignment = { horizontal: 'right', vertical: 'middle' };

  ws.getRow(16).height = 16;
  ws.mergeCells(16, 8, 16, 10);
  const subVal = ws.getCell(16, 8);
  subVal.value = { formula: 'H15', result: totalAmount };
  subVal.numFmt = '#,##0';
  subVal.font = { name: 'Arial', size: 9, bold: true };
  subVal.alignment = { horizontal: 'right', vertical: 'middle' };
  ws.getCell(16, 8).border = { top: THIN_BLACK };
  ws.getCell(16, 9).border = { top: THIN_BLACK };
  ws.getCell(16, 10).border = { top: THIN_BLACK };

  for (let r = 17; r <= 19; r += 1) ws.getRow(r).height = 14;
  applyBoxBorder(ws, 15, 1, 19, 7, THIN_BLACK);
  applyBoxBorder(ws, 15, 8, 19, 10, THIN_BLACK);

  ws.getRow(20).height = 19;
  ws.mergeCells(20, 1, 20, 7);
  ws.getCell(20, 1).value = 'Total';
  ws.getCell(20, 1).font = { name: 'Arial', size: 9, bold: true };
  ws.getCell(20, 1).alignment = { horizontal: 'right', vertical: 'middle' };
  ws.mergeCells(20, 8, 20, 10);
  const invTot = ws.getCell(20, 8);
  invTot.value = { formula: 'H15', result: totalAmount };
  invTot.numFmt = '#,##0';
  invTot.font = { name: 'Arial', size: 9.5, bold: true };
  invTot.alignment = { horizontal: 'right', vertical: 'middle' };
  applyBoxBorder(ws, 20, 1, 20, 7, THIN_BLACK);
  applyBoxBorder(ws, 20, 8, 20, 10, THIN_BLACK);

  // Remarks
  ws.getRow(21).height = 13;
  ws.getRow(22).height = 13;
  ws.getRow(23).height = 13;
  ws.mergeCells(21, 1, 21, 5);
  ws.getCell(21, 1).value = 'Catatan / Remarks :';
  ws.getCell(21, 1).font = { name: 'Arial', size: 7.5, underline: true };
  ws.mergeCells(22, 1, 22, 5);
  ws.getCell(22, 1).value = `1. Pembayaran ditujukan Ke : ${ISSUER_BANK_ACCOUNT} a.n. ${ISSUER_SIGNER}`;
  ws.getCell(22, 1).font = { name: 'Arial', size: 7.5 };
  ws.mergeCells(22, 6, 22, 10);
  ws.getCell(22, 6).value = `2. ${ISSUER_EMAIL}`;
  ws.getCell(22, 6).font = { name: 'Arial', size: 7.5 };
  ws.mergeCells(23, 6, 23, 10);
  ws.getCell(23, 6).value = `3. ${ISSUER_PHONE_INVOICE}`;
  ws.getCell(23, 6).font = { name: 'Arial', size: 7.5 };

  // Dashed divider line
  ws.getRow(24).height = 10;
  for (let c = 1; c <= 10; c += 1) {
    ws.getCell(24, c).border = { bottom: { style: 'dashed', color: { argb: 'FF94A3B8' } } };
  }
  ws.getRow(25).height = 28;

  // ================= SECTION 2: KWITANSI / RECEIPT =================
  ws.getRow(26).height = 18;
  ws.getRow(27).height = 18;
  ws.getRow(28).height = 14;
  ws.getRow(29).height = 13;
  ws.getRow(30).height = 14;
  ws.getRow(31).height = 13;
  ws.getRow(32).height = 14;
  ws.getRow(33).height = 13;
  ws.getRow(34).height = 19;
  ws.getRow(35).height = 13;

  addLogoAt(26, 26);
  addBarcodeAt(25, recBarcode, 30);

  ws.mergeCells(26, 6, 26, 10);
  ws.getCell(26, 6).value = 'KWITANSI / RECEIPT';
  ws.getCell(26, 6).font = { name: 'Arial', size: 9.5, bold: true };
  ws.getCell(26, 6).alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells(27, 6, 27, 10);
  ws.getCell(27, 6).value = `NO.   ${recNo}`;
  ws.getCell(27, 6).font = { name: 'Arial', size: 9, bold: true };
  ws.getCell(27, 6).alignment = { horizontal: 'center', vertical: 'middle' };
  applyBoxBorder(ws, 26, 6, 26, 10, MED_BLACK);
  applyBoxBorder(ws, 27, 6, 27, 10, MED_BLACK);

  ws.getCell(28, 1).value = 'Sudah Terima Dari';
  ws.getCell(28, 1).font = { name: 'Arial', size: 8.5, underline: true };
  ws.mergeCells(28, 2, 28, 7);
  ws.getCell(28, 2).value = `: ${company.name.toUpperCase()}`;
  ws.getCell(28, 2).font = { name: 'Arial', size: 8.5 };
  ws.getCell(29, 1).value = 'Received From';
  ws.getCell(29, 1).font = { name: 'Arial', size: 7.5 };

  ws.mergeCells(28, 8, 28, 10);
  ws.getCell(28, 8).value = 'Hormat Kami / Regards';
  ws.getCell(28, 8).font = { name: 'Arial', size: 8.5 };
  ws.getCell(28, 8).alignment = { horizontal: 'center', vertical: 'middle' };

  ws.getCell(30, 1).value = 'Banyaknya Uang';
  ws.getCell(30, 1).font = { name: 'Arial', size: 8.5, underline: true };
  ws.mergeCells(30, 2, 30, 7);
  ws.getCell(30, 2).value = `: ${terbilang}`;
  ws.getCell(30, 2).font = { name: 'Arial', size: 8.5 };
  ws.getCell(30, 2).alignment = { wrapText: true, vertical: 'middle' };
  ws.getCell(31, 1).value = 'Amount Received';
  ws.getCell(31, 1).font = { name: 'Arial', size: 7.5 };

  ws.getCell(32, 1).value = 'Untuk Pembayaran';
  ws.getCell(32, 1).font = { name: 'Arial', size: 8.5, underline: true };
  ws.mergeCells(32, 2, 32, 7);
  ws.getCell(32, 2).value = `: Kirim Barang Periode : ${transRange}`;
  ws.getCell(32, 2).font = { name: 'Arial', size: 8.5 };
  ws.getCell(33, 1).value = 'In Payment Of';
  ws.getCell(33, 1).font = { name: 'Arial', size: 7.5 };

  ws.mergeCells(34, 1, 34, 2);
  const kwAmt = ws.getCell(34, 1);
  kwAmt.value = `Rp. ${formatRupiahNumber(totalAmount)}`;
  kwAmt.font = { name: 'Arial', size: 9.5, bold: true };
  kwAmt.alignment = { horizontal: 'center', vertical: 'middle' };
  applyBoxBorder(ws, 34, 1, 34, 2, THIN_BLACK);

  ws.mergeCells(34, 8, 34, 10);
  ws.getCell(34, 8).value = ISSUER_SIGNER_UPPER;
  ws.getCell(34, 8).font = { name: 'Arial', size: 8.5, underline: true };
  ws.getCell(34, 8).alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells(35, 8, 35, 10);
  ws.getCell(35, 8).value = 'DIREKTUR UTAMA';
  ws.getCell(35, 8).font = { name: 'Arial', size: 8 };
  ws.getCell(35, 8).alignment = { horizontal: 'center', vertical: 'middle' };

  ws.getRow(36).height = 10;
  for (let c = 1; c <= 10; c += 1) {
    ws.getCell(36, c).border = { bottom: { style: 'dashed', color: { argb: 'FF94A3B8' } } };
  }
  ws.getRow(37).height = 8;

  // ================= SECTION 3: TANDA TERIMA / ACCEPTANCE NOTE =================
  ws.getRow(38).height = 28;
  ws.getRow(39).height = 17;
  ws.getRow(40).height = 17;
  ws.getRow(41).height = 8;

  addLogoAt(38, 26);
  addBarcodeAt(38, invBarcode, 32);

  ws.mergeCells(39, 6, 39, 10);
  ws.getCell(39, 6).value = 'TANDA TERIMA / ACCEPTANCE NOTE';
  ws.getCell(39, 6).font = { name: 'Arial', size: 9, bold: true };
  ws.getCell(39, 6).alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells(40, 6, 40, 10);
  ws.getCell(40, 6).value = `NO.   ${invNo}`;
  ws.getCell(40, 6).font = { name: 'Arial', size: 9, bold: true };
  ws.getCell(40, 6).alignment = { horizontal: 'center', vertical: 'middle' };
  applyBoxBorder(ws, 39, 6, 39, 10, MED_BLACK);
  applyBoxBorder(ws, 40, 6, 40, 10, MED_BLACK);

  for (let r = 42; r <= 46; r += 1) ws.getRow(r).height = 15;
  ws.mergeCells(42, 1, 42, 5);
  ws.getCell(42, 1).value = 'Kepada / Bill To :';
  ws.getCell(42, 1).font = { name: 'Arial', size: 8.5, bold: true };
  ws.mergeCells(43, 1, 43, 5);
  ws.getCell(43, 1).value = company.name.toUpperCase();
  ws.getCell(43, 1).font = { name: 'Arial', size: 8.5, bold: true };
  ws.mergeCells(44, 1, 46, 5);
  ws.getCell(44, 1).value = fullAddress;
  ws.getCell(44, 1).font = { name: 'Arial', size: 7.5 };
  ws.getCell(44, 1).alignment = { wrapText: true, vertical: 'top' };

  const acceptMeta: Array<[string, string]> = [
    ['TIKI Sales Exc.', ''],
    ['Kolektor / TIKI Collection', ''],
    ['No. Pelanggan / Customer ID', company.customerId || '-'],
    ['Kontak / Contact Person', '-'],
    ['Kontrak / Contract No', company.contractNo && company.contractNo !== '-' ? company.contractNo : '-'],
  ];
  acceptMeta.forEach(([k, v], idx) => {
    const r = 42 + idx;
    ws.mergeCells(r, 6, r, 7);
    ws.getCell(r, 6).value = k;
    ws.getCell(r, 6).font = { name: 'Arial', size: 8 };
    ws.mergeCells(r, 8, r, 10);
    ws.getCell(r, 8).value = v;
    ws.getCell(r, 8).font = { name: 'Arial', size: 8 };
    applyBoxBorder(ws, r, 6, r, 7, THIN_BLACK);
    applyBoxBorder(ws, r, 8, r, 10, THIN_BLACK);
  });

  // Banner bar
  ws.getRow(47).height = 17;
  ws.mergeCells(47, 1, 47, 10);
  const ketBar = ws.getCell(47, 1);
  ketBar.value = 'KETERANGAN / DESCRIPTION';
  ketBar.font = { name: 'Arial', size: 8.5, bold: true };
  ketBar.alignment = { horizontal: 'center', vertical: 'middle' };
  ketBar.border = { top: THIN_BLACK, bottom: THIN_BLACK };

  for (let r = 48; r <= 53; r += 1) ws.getRow(r).height = 13.5;

  ws.mergeCells(48, 1, 48, 3);
  ws.getCell(48, 1).value = 'FAKTUR / INVOICE';
  ws.getCell(48, 1).font = { name: 'Arial', size: 8, bold: true, underline: true };
  const invDetails: Array<[string, string]> = [
    ['Nomor / Number', `: ${invNo}`],
    ['Tanggal / Date', `: ${dateStr}`],
    ['Tempo / Due Date', `: ${dueStr}`],
    ['Jumlah / Total', `: ${formatRupiahNumber(totalAmount)}`],
    ['Tgl / Trans. Date', `: ${transRange}`],
  ];
  invDetails.forEach(([k, v], idx) => {
    const r = 49 + idx;
    ws.getCell(r, 1).value = k;
    ws.getCell(r, 1).font = { name: 'Arial', size: 7.5 };
    ws.mergeCells(r, 2, r, 3);
    ws.getCell(r, 2).value = v;
    ws.getCell(r, 2).font = { name: 'Arial', size: 7.5 };
  });

  ws.mergeCells(48, 4, 48, 6);
  ws.getCell(48, 4).value = 'DOKUMEN / DOCUMENT';
  ws.getCell(48, 4).font = { name: 'Arial', size: 8, bold: true, underline: true };
  ws.mergeCells(49, 4, 49, 6);
  ws.getCell(49, 4).value = '- Surat Tagihan & Invoice';
  ws.getCell(49, 4).font = { name: 'Arial', size: 7.5 };

  ws.mergeCells(48, 7, 48, 10);
  ws.getCell(48, 7).value = 'DITERIMA OLEH / RECEIVED BY';
  ws.getCell(48, 7).font = { name: 'Arial', size: 8, bold: true, underline: true };
  ['Nama / Name', 'Jabatan / Title', 'Departemen / Dept.', 'Tanda Tangan / Signature / Stamp'].forEach(
    (label, idx) => {
      const r = 49 + idx;
      ws.mergeCells(r, 7, r, 8);
      ws.getCell(r, 7).value = label;
      ws.getCell(r, 7).font = { name: 'Arial', size: 7.5 };
      if (idx < 3) {
        ws.mergeCells(r, 9, r, 10);
        ws.getCell(r, 9).value = ':';
        ws.getCell(r, 9).font = { name: 'Arial', size: 7.5 };
      }
    }
  );

  ws.getRow(54).height = 12;
  for (let c = 1; c <= 10; c += 1) {
    ws.getCell(54, c).border = { bottom: THIN_BLACK };
  }
  ws.getRow(55).height = 13;
  ws.mergeCells(55, 1, 55, 5);
  ws.getCell(55, 1).value = formatTimestampNow();
  ws.getCell(55, 1).font = { name: 'Arial', size: 7 };
  ws.mergeCells(55, 6, 55, 10);
  ws.getCell(55, 6).value = 'R. 0';
  ws.getCell(55, 6).font = { name: 'Arial', size: 7 };
  ws.getCell(55, 6).alignment = { horizontal: 'right' };

  const buffer = await wb.xlsx.writeBuffer();
  const fileName = `INVOICE_CORPORATE_${sanitizeFileSegment(company.name)}_${monthName}_${year}.xlsx`;
  triggerDownload(
    new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    fileName
  );
  return fileName;
}

/**
 * 3. INVOICE ATTACHMENT CORPORATE (Excel .xlsx, A4 Landscape)
 * Format matches ATTAATTATCHMENT_INVOICE_CORPORATE_TIKI_PDF_9c8dfd6f.pdf
 * All 15 columns fitted cleanly onto 1 A4 Landscape page wide + (A)-(J) summary block.
 */
export async function downloadInvoiceAttachmentXlsx(
  input: CorporateBillingBundleInput
): Promise<string> {
  const { company, year, month } = input;
  const monthName = MONTH_NAMES_ID[month - 1] || '';
  const periodRange = getMonthPeriodRange(year, month);
  const { invNo } = resolveDocNumbers(input);
  const sortedTxs = [...input.transactions].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      (a.resi || a.referenceNo || '').localeCompare(b.resi || b.referenceNo || '')
  );
  const logo = await loadCroppedLogo();
  const invBarcode = generateBarcodePng(invNo);

  const wb = createWorkbook();
  wb.creator = ISSUER_COMPANY;
  wb.created = new Date();

  const ws = wb.addWorksheet('INVOICE ATTACHMENT', {
    pageSetup: {
      paperSize: 9, // A4
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      horizontalCentered: true,
      printTitlesRow: '6:6',
      margins: {
        left: 0.25,
        right: 0.25,
        top: 0.3,
        bottom: 0.3,
        header: 0.15,
        footer: 0.15,
      },
    },
    views: [{ showGridLines: false }],
  });

  // 15 columns matching PDF: No, Tranck No, Ref No, PU No, Date, Destination, Consignee, Prod, Pcs, Wg, Shipment, Surcharge, Packing, Insurance, Total Charge
  const colWidths = [4.5, 14, 9, 20, 10.5, 18, 30, 6.5, 5, 5, 10.5, 9.5, 8.5, 9, 11.5];
  colWidths.forEach((w, idx) => {
    ws.getColumn(idx + 1).width = w;
  });

  ws.getRow(1).height = 18;
  ws.getRow(2).height = 16;
  ws.getRow(3).height = 16;
  ws.getRow(4).height = 16;
  ws.getRow(5).height = 8;

  // Header metadata left
  ws.mergeCells(2, 1, 2, 2);
  ws.getCell(2, 1).value = 'PERIOD';
  ws.getCell(2, 1).font = { name: 'Arial', size: 8.5, bold: true };
  ws.mergeCells(2, 3, 2, 6);
  ws.getCell(2, 3).value = periodRange;
  ws.getCell(2, 3).font = { name: 'Arial', size: 8.5, bold: true };

  ws.mergeCells(3, 1, 3, 2);
  ws.getCell(3, 1).value = 'CONTACT PERSONAL';
  ws.getCell(3, 1).font = { name: 'Arial', size: 8.5, bold: true };

  ws.mergeCells(4, 1, 4, 2);
  ws.getCell(4, 1).value = 'CUSTOMER';
  ws.getCell(4, 1).font = { name: 'Arial', size: 8.5, bold: true };
  ws.mergeCells(4, 3, 4, 7);
  ws.getCell(4, 3).value = `${company.customerId ? `${company.customerId} - ` : ''}${company.name.toUpperCase()}`;
  ws.getCell(4, 3).font = { name: 'Arial', size: 8.5, bold: true };

  // Header center: Scannable Barcode + INVOICE ATTACHMENT + invNo
  if (invBarcode) {
    const bcId = wb.addImage({ base64: invBarcode.base64, extension: 'png' });
    const hPx = 24;
    const wPx = Math.min(280, Math.round((invBarcode.width / invBarcode.height) * hPx));
    ws.addImage(bcId, {
      tl: { col: 6.3, row: 0.05 },
      ext: { width: wPx, height: hPx },
    });
  }
  ws.getRow(1).height = 24;
  ws.mergeCells(2, 7, 2, 10);
  ws.getCell(2, 7).value = 'INVOICE ATTACHMENT';
  ws.getCell(2, 7).font = { name: 'Arial', size: 9, bold: true };
  ws.getCell(2, 7).alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells(3, 7, 3, 10);
  ws.getCell(3, 7).value = invNo;
  ws.getCell(3, 7).font = { name: 'Arial', size: 8.5, bold: true };
  ws.getCell(3, 7).alignment = { horizontal: 'center', vertical: 'middle' };

  // Header right: Logo + Company + Address
  if (logo) {
    const imgId = wb.addImage({ base64: logo.base64, extension: 'png' });
    const hPx = 28;
    const wPx = Math.round((logo.width / logo.height) * hPx);
    ws.addImage(imgId, {
      tl: { col: 13.2, row: 0.1 },
      ext: { width: wPx, height: hPx },
    });
  }
  ws.mergeCells(3, 11, 3, 15);
  ws.getCell(3, 11).value = ISSUER_COMPANY;
  ws.getCell(3, 11).font = { name: 'Arial', size: 8.5, bold: true };
  ws.getCell(3, 11).alignment = { horizontal: 'right', vertical: 'middle' };
  ws.mergeCells(4, 11, 4, 15);
  ws.getCell(4, 11).value = ISSUER_ADDRESS_LONG;
  ws.getCell(4, 11).font = { name: 'Arial', size: 7, bold: true };
  ws.getCell(4, 11).alignment = { horizontal: 'right', vertical: 'middle' };

  // Table header row 6
  const headers = [
    'No',
    'Tranck No',
    'Ref No',
    'PU No',
    'Date',
    'Destination',
    'Consignee',
    'Prod',
    'Pcs',
    'Wg',
    'Shipment',
    'Surcharge',
    'Packing',
    'Insurance',
    'Total Charge',
  ];
  const headerRow = ws.getRow(6);
  headerRow.height = 22;
  headers.forEach((h, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = h;
    cell.font = { name: 'Arial', size: 8.5, bold: true, color: { argb: 'FF000000' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = {
      top: MED_BLACK,
      bottom: MED_BLACK,
      left: i === 0 ? MED_BLACK : THIN_BLACK,
      right: i === headers.length - 1 ? MED_BLACK : THIN_BLACK,
    };
  });

  // Data Rows
  const startRow = 7;
  let totalGross = 0;
  let totalSurcharge = 0;
  let totalPacking = 0;
  let totalInsurance = 0;
  let totalDisc = 0;
  let totalNet = 0;

  sortedTxs.forEach((tx, idx) => {
    const rNum = startRow + idx;
    const row = ws.getRow(rNum);
    row.height = 24;
    const fin = getRowFinancials(tx);
    totalGross += fin.grossCost;
    totalSurcharge += fin.surcharge;
    totalPacking += fin.packing;
    totalInsurance += fin.insurance;
    totalDisc += fin.disc5 + fin.disc10;
    totalNet += fin.net;

    const values: Array<ExcelJS.CellValue> = [
      idx + 1,
      tx.resi || tx.referenceNo || '',
      fin.refNo,
      fin.puNo,
      formatSlashDate(tx.date),
      (tx.destination || '-').toUpperCase(),
      (tx.recipient || '-').toUpperCase(),
      (tx.serviceType || 'REG').toUpperCase(),
      fin.pcs,
      fin.weightKg,
      fin.grossCost,
      fin.surcharge,
      fin.packing,
      fin.insurance,
      { formula: `K${rNum}+L${rNum}+M${rNum}+N${rNum}`, result: fin.lineGrossTotal },
    ];

    values.forEach((val, colIdx) => {
      const cell = row.getCell(colIdx + 1);
      cell.value = val;
      cell.font = { name: 'Arial', size: 8 };
      cell.border = {
        top: THIN_BLACK,
        bottom: THIN_BLACK,
        left: colIdx === 0 ? MED_BLACK : THIN_BLACK,
        right: colIdx === 14 ? MED_BLACK : THIN_BLACK,
      };
      if (colIdx === 0 || colIdx === 4 || colIdx === 7) {
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      } else if (colIdx === 1 || colIdx === 2 || colIdx === 3 || colIdx === 5 || colIdx === 6) {
        cell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
      } else if (colIdx === 8 || colIdx === 9) {
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
        cell.numFmt = colIdx === 9 ? '0.##' : '0';
      } else {
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
        cell.numFmt = '#,##0';
      }
    });
  });

  if (sortedTxs.length === 0) {
    const emptyRow = ws.getRow(startRow);
    emptyRow.height = 24;
    ws.mergeCells(startRow, 1, startRow, 15);
    const ec = emptyRow.getCell(1);
    ec.value = 'Belum ada rincian pengiriman pada periode ini.';
    ec.font = { name: 'Arial', size: 9, italic: true, color: { argb: 'FF64748B' } };
    ec.alignment = { horizontal: 'center', vertical: 'middle' };
    applyBoxBorder(ws, startRow, 1, startRow, 15, THIN_BLACK);
  }

  // Footer Total Row
  const endRow = Math.max(startRow, startRow + sortedTxs.length - 1);
  const totalRowNum = endRow + 1;
  const totalRow = ws.getRow(totalRowNum);
  totalRow.height = 20;

  ws.mergeCells(totalRowNum, 1, totalRowNum, 8);
  const tLabel = totalRow.getCell(1);
  tLabel.value = 'Total';
  tLabel.font = { name: 'Arial', size: 9, bold: true };
  tLabel.alignment = { horizontal: 'center', vertical: 'middle' };

  const sumSpecs: Array<{ col: number; letter: string; fmt: string; align: 'center' | 'right' }> = [
    { col: 9, letter: 'I', fmt: '0', align: 'center' },
    { col: 10, letter: 'J', fmt: '0.##', align: 'center' },
    { col: 11, letter: 'K', fmt: '#,##0', align: 'right' },
    { col: 12, letter: 'L', fmt: '#,##0', align: 'right' },
    { col: 13, letter: 'M', fmt: '#,##0', align: 'right' },
    { col: 14, letter: 'N', fmt: '#,##0', align: 'right' },
    { col: 15, letter: 'O', fmt: '#,##0', align: 'right' },
  ];

  sumSpecs.forEach(({ col, letter, fmt, align }) => {
    const cell = totalRow.getCell(col);
    cell.value =
      sortedTxs.length > 0
        ? { formula: `SUM(${letter}${startRow}:${letter}${endRow})` }
        : 0;
    cell.font = { name: 'Arial', size: 8.5, bold: true };
    cell.numFmt = fmt;
    cell.alignment = { horizontal: align, vertical: 'middle' };
  });

  for (let c = 1; c <= 15; c += 1) {
    ws.getCell(totalRowNum, c).border = {
      top: MED_BLACK,
      bottom: MED_BLACK,
      left: c === 1 ? MED_BLACK : THIN_BLACK,
      right: c === 15 ? MED_BLACK : THIN_BLACK,
    };
  }

  // Summary Block (A) through (J) matching bottom-right of PDF
  const sumStart = totalRowNum + 3;
  const freightTotal = totalGross + totalSurcharge + totalPacking;
  const netFreight = Math.max(0, freightTotal - totalDisc);
  const grandTotal = netFreight + totalInsurance;
  const summaryLines: Array<[string, string, number | ExcelJS.CellFormulaValue, boolean]> = [
    ['(A) Shipment', '', { formula: `K${totalRowNum}`, result: totalGross }, true],
    ['(B) Surcharge', '', { formula: `L${totalRowNum}`, result: totalSurcharge }, false],
    ['(C) Packing', '', { formula: `M${totalRowNum}`, result: totalPacking }, false],
    ['(D) Insurance', '', { formula: `N${totalRowNum}`, result: totalInsurance }, false],
    ['(E) Freight Charge', '= (A + B + C)', { formula: `N${sumStart}+N${sumStart + 1}+N${sumStart + 2}`, result: freightTotal }, true],
    ['(F) Nominal Discount', '= (A + B)x Disc %', totalDisc, false],
    ['(G) Net Charge', '= (E - F)', { formula: `N${sumStart + 4}-N${sumStart + 5}`, result: netFreight }, true],
    ['(H) VAT', '= (G x 1.1%)', 0, false],
    ['(I) Stamp', '', 0, false],
    ['(J) Total Charge', '= (D + G + H + I)', { formula: `N${sumStart + 3}+N${sumStart + 6}+N${sumStart + 7}+N${sumStart + 8}`, result: grandTotal }, true],
  ];

  summaryLines.forEach(([label, expr, val, bold], idx) => {
    const r = sumStart + idx;
    ws.getRow(r).height = 16;
    ws.mergeCells(r, 10, r, 11);
    ws.getCell(r, 10).value = label;
    ws.getCell(r, 10).font = { name: 'Arial', size: 8.5, bold };
    ws.getCell(r, 10).alignment = { horizontal: 'left', vertical: 'middle' };

    ws.mergeCells(r, 12, r, 13);
    ws.getCell(r, 12).value = expr;
    ws.getCell(r, 12).font = { name: 'Arial', size: 8.5, bold };
    ws.getCell(r, 12).alignment = { horizontal: 'left', vertical: 'middle' };

    ws.mergeCells(r, 14, r, 15);
    const vc = ws.getCell(r, 14);
    vc.value = val;
    vc.numFmt = '#,##0';
    vc.font = { name: 'Arial', size: 8.5, bold };
    vc.alignment = { horizontal: 'right', vertical: 'middle' };
  });

  const buffer = await wb.xlsx.writeBuffer();
  const fileName = `INVOICE_ATTACHMENT_CORPORATE_${sanitizeFileSegment(company.name)}_${monthName}_${year}.xlsx`;
  triggerDownload(
    new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    fileName
  );
  return fileName;
}

/**
 * Download both monthly billing documents (Surat Tagihan & Invoice) for a company sequentially.
 */
export async function downloadAllCorporateBillingDocs(
  input: CorporateBillingBundleInput
): Promise<string[]> {
  const f1 = await downloadSuratTagihanDocx(input);
  await new Promise((r) => window.setTimeout(r, 350));
  const f2 = await downloadInvoiceCorporateXlsx(input);
  return [f1, f2];
}
