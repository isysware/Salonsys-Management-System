import React from 'react';
import { Clock, ArrowUpRight, AlertCircle } from 'lucide-react';
import { AgingBucketSlice } from '../../../domain/selectors/analytics';
import { formatPKR } from '../../../domain/calculations/money';

interface ReceivablesAgingChartProps {
  buckets: AgingBucketSlice[];
  totalOutstandingPaisa: number;
  onDrilldown?: () => void;
}

export const ReceivablesAgingChart: React.FC<ReceivablesAgingChartProps> = ({
  buckets,
  totalOutstandingPaisa,
  onDrilldown,
}) => {
  return (
    <div className="bg-gradient-to-br from-white/90 via-white/75 to-[#FFF1F5]/60 backdrop-blur-2xl ring-1 ring-inset ring-white/80 rounded-2xl border border-white/70 p-5 shadow-[0_8px_24px_rgba(24,25,27,0.05)] transition-all duration-300 flex flex-col justify-between font-sans">
      <div>
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 tracking-tight flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-[#9D2558]" />
              <span>Receivables Aging Schedule</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Chronological delinquency buckets for unsettled client subscriptions
            </p>
          </div>
          {onDrilldown && (
            <button
              type="button"
              onClick={onDrilldown}
              className="text-xs font-bold text-[#9D2558] hover:underline flex items-center gap-0.5 cursor-pointer"
            >
              <span>Aging Report</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Total Outstanding Header */}
        <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between mb-4">
          <span className="text-xs text-slate-600 font-medium">Total Open Receivables:</span>
          <span className="text-sm font-bold text-slate-900 tabular-nums">
            {formatPKR(totalOutstandingPaisa)}
          </span>
        </div>

        {/* Aging Buckets Bars */}
        <div className="space-y-3">
          {buckets.map((b) => (
            <div key={b.key} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">{b.label}</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {formatPKR(b.amountPaisa)}
                  </span>
                  <span className="text-[10px] text-slate-400 tabular-nums min-w-[36px] text-right">
                    {b.percentage.toFixed(1)}%
                  </span>
                </div>
              </div>

              {/* Bar */}
              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                <div
                  style={{
                    width: `${Math.max(b.percentage > 0 ? 3 : 0, b.percentage)}%`,
                    backgroundColor: b.color,
                  }}
                  className="h-full rounded-full transition-all duration-300"
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Footer Alert */}
      <div className="mt-4 pt-2 border-t border-slate-100 flex items-center gap-1.5 text-[11px] text-slate-400">
        <AlertCircle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
        <span>Invoices past 14 days trigger automatic grace period warnings in the lifecycle engine.</span>
      </div>
    </div>
  );
};
