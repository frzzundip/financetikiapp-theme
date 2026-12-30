import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';

export type KpiCardTone =
  | 'blue'
  | 'navy'
  | 'red'
  | 'emerald'
  | 'indigo'
  | 'amber'
  | 'rose'
  | 'slate'
  | 'teal';

interface ToneStyle {
  bg: string;
  border: string;
  labelColor: string;
  valueColor: string;
  subColor: string;
  hover: string;
  arrowColor: string;
}

const TONE_STYLES: Record<KpiCardTone, ToneStyle> = {
  blue: {
    bg: 'bg-white',
    border: 'border-slate-200',
    labelColor: 'text-slate-500 font-medium',
    valueColor: 'text-[#0040C0]',
    subColor: 'text-slate-400',
    hover: 'hover:border-blue-300 hover:bg-blue-50/30',
    arrowColor: 'text-[#0040C0]',
  },
  navy: {
    bg: 'bg-white',
    border: 'border-slate-200',
    labelColor: 'text-slate-500 font-medium',
    valueColor: 'text-[#002B7F]',
    subColor: 'text-slate-400',
    hover: 'hover:border-blue-300 hover:bg-blue-50/30',
    arrowColor: 'text-[#002B7F]',
  },
  red: {
    bg: 'bg-white',
    border: 'border-slate-200',
    labelColor: 'text-slate-500 font-medium',
    valueColor: 'text-[#DC2626]',
    subColor: 'text-slate-400',
    hover: 'hover:border-red-300 hover:bg-red-50/30',
    arrowColor: 'text-[#DC2626]',
  },
  emerald: {
    bg: 'bg-white',
    border: 'border-emerald-200/90',
    labelColor: 'text-emerald-800 font-medium',
    valueColor: 'text-emerald-700',
    subColor: 'text-slate-500',
    hover: 'hover:border-emerald-400 hover:bg-emerald-50/30',
    arrowColor: 'text-emerald-600',
  },
  indigo: {
    bg: 'bg-white',
    border: 'border-indigo-200/90',
    labelColor: 'text-indigo-800 font-medium',
    valueColor: 'text-indigo-900',
    subColor: 'text-slate-500',
    hover: 'hover:border-indigo-400 hover:bg-indigo-50/30',
    arrowColor: 'text-indigo-600',
  },
  amber: {
    bg: 'bg-amber-50/60',
    border: 'border-amber-200',
    labelColor: 'text-amber-800 font-semibold',
    valueColor: 'text-amber-700',
    subColor: 'text-amber-800/80',
    hover: 'hover:border-amber-400 hover:bg-amber-50',
    arrowColor: 'text-amber-600',
  },
  rose: {
    bg: 'bg-rose-50/60',
    border: 'border-rose-200',
    labelColor: 'text-rose-800 font-semibold',
    valueColor: 'text-[#BE123C]',
    subColor: 'text-rose-800/80',
    hover: 'hover:border-rose-400 hover:bg-rose-50',
    arrowColor: 'text-rose-500',
  },
  slate: {
    bg: 'bg-white',
    border: 'border-slate-200',
    labelColor: 'text-slate-500 font-medium',
    valueColor: 'text-slate-700',
    subColor: 'text-slate-400',
    hover: 'hover:border-slate-300 hover:bg-slate-50',
    arrowColor: 'text-slate-500',
  },
  teal: {
    bg: 'bg-teal-50/55',
    border: 'border-teal-200',
    labelColor: 'text-teal-800 font-semibold',
    valueColor: 'text-teal-700',
    subColor: 'text-teal-800/80',
    hover: 'hover:border-teal-400 hover:bg-teal-50',
    arrowColor: 'text-teal-600',
  },
};

export interface KpiCardProps {
  tone: KpiCardTone;
  label: string;
  value?: string;
  valueContent?: ReactNode;
  sub?: ReactNode;
  subClassName?: string;
  valueMono?: boolean;
  onClick?: () => void;
  className?: string;
}

/**
 * Shared KPI summary card matching the exact reference design:
 * clean rounded white/soft-tinted card with subtle colored border,
 * no left accent stripe, crisp colored label & monospace value,
 * and naturally wrapped subtitle (zero ellipsis truncation).
 */
export function KpiCard({
  tone,
  label,
  value,
  valueContent,
  sub,
  subClassName,
  valueMono = true,
  onClick,
  className = '',
}: KpiCardProps) {
  const style = TONE_STYLES[tone];
  const baseClass = `rounded-xl border ${style.border} ${style.bg} px-3 py-2.5 flex flex-col justify-start min-w-0 h-full text-left`;

  const inner = (
    <>
      <div className="flex items-start justify-between gap-1 min-w-0">
        <p className={`text-[10.5px] leading-tight ${style.labelColor}`}>{label}</p>
        {onClick && (
          <ArrowRight className={`w-3 h-3 shrink-0 mt-0.5 ${style.arrowColor}`} />
        )}
      </div>
      {valueContent !== undefined ? (
        <div className="mt-0.5 min-w-0">{valueContent}</div>
      ) : (
        <p
          className={`text-[15px] font-bold ${
            valueMono ? 'font-mono tabular-nums tracking-tight' : ''
          } ${style.valueColor} mt-0.5 leading-tight break-words`}
        >
          {value}
        </p>
      )}
      {sub !== undefined && sub !== null && sub !== '' && (
        <p
          className={`text-[10px] leading-tight mt-0.5 tabular-nums break-words ${
            subClassName ?? style.subColor
          }`}
        >
          {sub}
        </p>
      )}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${baseClass} ${style.hover} transition-colors cursor-pointer ${className}`}
      >
        {inner}
      </button>
    );
  }

  return <div className={`${baseClass} ${className}`}>{inner}</div>;
}

export interface PiutangKpiCardProps {
  corporateUnpaid: number;
  codUnpaid: number;
  corporatePaid?: number;
  codPaid?: number;
  label?: string;
  onClick?: () => void;
  className?: string;
}

/**
 * Unified "Piutang" card showing both Piutang Corporate and Piutang COD
 * (strictly separated from operational saldo until marked Lunas).
 */
export function PiutangKpiCard({
  corporateUnpaid,
  codUnpaid,
  label = 'Piutang',
  onClick,
  className = '',
}: PiutangKpiCardProps) {
  const safeCorp = Math.max(0, Math.round(corporateUnpaid || 0));
  const safeCod = Math.max(0, Math.round(codUnpaid || 0));
  const totalPiutang = safeCorp + safeCod;
  const fmt = (n: number) => `Rp ${Math.max(0, Math.round(n)).toLocaleString('id-ID')}`;

  return (
    <KpiCard
      tone="amber"
      label={label}
      value={fmt(totalPiutang)}
      onClick={onClick}
      className={className}
      sub={
        <span className="flex flex-col gap-0.5 pt-0.5 leading-tight">
          <span className="flex items-center justify-between gap-2 text-[10px]">
            <span className="text-amber-800/90 font-medium">Corporate</span>
            <span className="font-mono font-semibold text-amber-800 tabular-nums">{fmt(safeCorp)}</span>
          </span>
          <span className="flex items-center justify-between gap-2 text-[10px]">
            <span className="text-teal-800 font-medium">COD</span>
            <span className="font-mono font-semibold text-teal-700 tabular-nums">{fmt(safeCod)}</span>
          </span>
        </span>
      }
      subClassName="text-amber-800/80"
    />
  );
}

