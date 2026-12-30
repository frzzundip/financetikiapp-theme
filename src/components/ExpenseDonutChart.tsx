import { useMemo } from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
} from 'recharts';
import { EXPENSE_PIE_COLORS } from '../types/finance';
import { formatRupiah, formatRupiahCompact } from '../lib/formatters';
import { RupiahCell } from './RupiahCell';
import { MarqueeText } from './MarqueeText';

export interface ExpenseSlice {
  name: string;
  value: number;
  count: number;
}

interface ExpenseDonutChartProps {
  title: string;
  subtitle: string;
  data: ExpenseSlice[];
  emptyMessage?: string;
  onSliceClick?: (name: string) => void;
}

export function ExpenseDonutChart({
  title,
  subtitle,
  data,
  emptyMessage = 'Belum ada pengeluaran tercatat untuk periode ini.',
  onSliceClick,
}: ExpenseDonutChartProps) {
  const sorted = useMemo(
    () => [...data].filter((item) => item.value > 0).sort((a, b) => b.value - a.value),
    [data]
  );

  const totalExpense = useMemo(
    () => sorted.reduce((acc, item) => acc + item.value, 0),
    [sorted]
  );

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col h-full">
      <div className="mb-3">
        <h3 className="text-sm font-bold text-slate-900">{title}</h3>
        <p className="text-[11px] text-slate-500 mt-0.5">
          {subtitle}
          {onSliceClick && sorted.length > 0 ? ' · Klik diagram atau baris untuk rincian' : ''}
        </p>
      </div>

      {sorted.length === 0 ? (
        <div className="flex-1 flex items-center justify-center py-10 text-center text-xs text-slate-500">
          {emptyMessage}
        </div>
      ) : (
        <div className="flex flex-col gap-4 flex-1">
          {/* Centered Donut */}
          <div className="relative h-[200px] w-full shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={sorted}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={54}
                  outerRadius={84}
                  paddingAngle={2}
                  stroke="#FFFFFF"
                  strokeWidth={2}
                  onClick={(entry) => {
                    if (onSliceClick && entry?.name) {
                      onSliceClick(String(entry.name));
                    }
                  }}
                >
                  {sorted.map((entry, idx) => (
                    <Cell
                      key={entry.name}
                      fill={EXPENSE_PIE_COLORS[idx % EXPENSE_PIE_COLORS.length]}
                      className={onSliceClick ? 'cursor-pointer hover:opacity-85 transition-opacity' : undefined}
                    />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value: unknown, name: unknown) => {
                    const num = Number(value);
                    const pct = totalExpense > 0 ? ((num / totalExpense) * 100).toFixed(1) : '0.0';
                    return [`${formatRupiah(num)} (${pct}%)`, String(name)];
                  }}
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #E2E8F0',
                    boxShadow: '0 8px 24px rgba(15, 23, 42, 0.08)',
                    fontSize: '12px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            {/* Donut Center Total */}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-3">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Total Keluar
              </span>
              <span className="text-xs font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                {formatRupiahCompact(totalExpense)}
              </span>
            </div>
          </div>

          {/* Full-width Category Table Legend — zero truncation, accounting Rp alignment */}
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full table-fixed text-[11px] border-collapse">
              <thead>
                <tr className="bg-[#002B7F] text-white font-semibold">
                  <th className="text-left px-2.5 py-1.5 w-[44%] border-r border-white/15">
                    Kategori
                  </th>
                  <th className="text-right px-2 py-1.5 w-[18%] border-r border-white/15">
                    Porsi
                  </th>
                  <th className="text-right px-2.5 py-1.5 w-[38%]">
                    Nominal
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sorted.map((item, idx) => {
                  const color = EXPENSE_PIE_COLORS[idx % EXPENSE_PIE_COLORS.length];
                  const pct = totalExpense > 0 ? (item.value / totalExpense) * 100 : 0;
                  return (
                    <tr
                      key={item.name}
                      onClick={onSliceClick ? () => onSliceClick(item.name) : undefined}
                      title={onSliceClick ? `Klik untuk membuka rincian ${item.name}` : undefined}
                      className={
                        onSliceClick
                          ? 'hover:bg-blue-50/70 cursor-pointer transition-colors'
                          : 'hover:bg-slate-50/80'
                      }
                    >
                      <td className="px-2.5 py-1.5 border-r border-slate-100">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: color }}
                          />
                          <MarqueeText className="font-medium text-slate-800 flex-1">
                            {item.name}
                          </MarqueeText>
                        </div>
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono tabular-nums font-semibold text-slate-700 border-r border-slate-100">
                        {pct.toFixed(1)}%
                      </td>
                      <td className="px-2.5 py-1.5 font-semibold text-[#DC2626]">
                        <RupiahCell value={item.value} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 border-t border-slate-200 font-bold text-slate-900">
                  <td className="px-2.5 py-1.5 border-r border-slate-200">Total</td>
                  <td className="px-2 py-1.5 text-right font-mono tabular-nums border-r border-slate-200">
                    100.0%
                  </td>
                  <td className="px-2.5 py-1.5 text-[#DC2626]">
                    <RupiahCell value={totalExpense} />
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
