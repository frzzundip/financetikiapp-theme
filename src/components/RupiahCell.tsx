interface RupiahCellProps {
  value: number;
  className?: string;
  showZeroDash?: boolean;
}

/**
 * Renders Indonesian currency in accounting alignment:
 * "Rp" aligned flush left, numeric amount aligned flush right.
 */
export function RupiahCell({
  value,
  className = '',
  showZeroDash = false,
}: RupiahCellProps) {
  const safe = Number.isFinite(value) ? Math.round(value) : 0;

  if (showZeroDash && safe === 0) {
    return (
      <div className={`w-full text-right font-mono text-slate-300 font-normal ${className}`}>
        —
      </div>
    );
  }

  const isNegative = safe < 0;
  const formatted = Math.abs(safe).toLocaleString('id-ID');

  return (
    <div
      className={`w-full flex items-center justify-between gap-1 font-mono tabular-nums whitespace-nowrap ${className}`}
    >
      <span className="shrink-0 select-none">Rp</span>
      <span className="text-right">
        {isNegative ? `-${formatted}` : formatted}
      </span>
    </div>
  );
}
