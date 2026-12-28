const SATUAN = [
  '',
  'Satu',
  'Dua',
  'Tiga',
  'Empat',
  'Lima',
  'Enam',
  'Tujuh',
  'Delapan',
  'Sembilan',
  'Sepuluh',
  'Sebelas',
];

function convertBelowThousand(n: number): string {
  const num = Math.floor(n);
  if (num < 12) return SATUAN[num];
  if (num < 20) return `${SATUAN[num - 10]} Belas`;
  if (num < 100) {
    const tens = Math.floor(num / 10);
    const rest = num % 10;
    return `${SATUAN[tens]} Puluh${rest ? ` ${convertBelowThousand(rest)}` : ''}`;
  }
  if (num < 200) {
    const rest = num - 100;
    return `Seratus${rest ? ` ${convertBelowThousand(rest)}` : ''}`;
  }
  const hundreds = Math.floor(num / 100);
  const rest = num % 100;
  return `${SATUAN[hundreds]} Ratus${rest ? ` ${convertBelowThousand(rest)}` : ''}`;
}

function convertNumber(n: number): string {
  const num = Math.floor(Math.abs(n));
  if (num === 0) return '';
  if (num < 1000) return convertBelowThousand(num);
  if (num < 2000) {
    const rest = num - 1000;
    return `Seribu${rest ? ` ${convertNumber(rest)}` : ''}`;
  }
  if (num < 1_000_000) {
    const thousands = Math.floor(num / 1000);
    const rest = num % 1000;
    return `${convertNumber(thousands)} Ribu${rest ? ` ${convertNumber(rest)}` : ''}`;
  }
  if (num < 1_000_000_000) {
    const millions = Math.floor(num / 1_000_000);
    const rest = num % 1_000_000;
    return `${convertNumber(millions)} Juta${rest ? ` ${convertNumber(rest)}` : ''}`;
  }
  if (num < 1_000_000_000_000) {
    const billions = Math.floor(num / 1_000_000_000);
    const rest = num % 1_000_000_000;
    return `${convertNumber(billions)} Miliar${rest ? ` ${convertNumber(rest)}` : ''}`;
  }
  const trillions = Math.floor(num / 1_000_000_000_000);
  const rest = num % 1_000_000_000_000;
  return `${convertNumber(trillions)} Triliun${rest ? ` ${convertNumber(rest)}` : ''}`;
}

export function terbilangRupiah(amount: number): string {
  const rounded = Math.round(Math.abs(amount));
  if (rounded === 0) return 'Nol Rupiah';
  const words = convertNumber(rounded).replace(/\s+/g, ' ').trim();
  return `${amount < 0 ? 'Minus ' : ''}${words} Rupiah`;
}
