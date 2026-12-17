import React from 'react';
import { CalendarClock, ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { RenewalHorizonSlice } from '../../../domain/selectors/analytics';
import { formatPKR } from '../../../domain/calculations/money';

interface RenewalsPipelineChartProps {
  horizons: RenewalHorizonSlice[];
  totalPipelinePaisa: number;
  autoRenewPercent: number;
  onDrilldown?: () => void;
}

export const RenewalsPipelineChart: React.FC<RenewalsPipelineChartProps> = ({
  horizons,
  totalPipelinePaisa,
  autoRenewPercent,
  onDrilldown,
}) => {
  return (
    <div className="bg-gradient-to-br from-white/90 via-white/75 to-[#FFF1F5]/60 backdrop-blur-2xl ring-1 ring-inset ring-white/80 rounded-2xl border border-white/70 p-5 shadow-[0_8px_24px_rgba(24,25,27,0.05)] transition-all duration-300 flex flex-col justify-between font-sans">
      <div>
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 tracking-tight flex items-center gap-1.5">
              <CalendarClock className="w-4 h-4 text-[#9D2558]" />
              <span>Subscription Renewals Pipeline</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Forward projection of expected subscription renewal cycles
            </p>
          </div>
          {onDrilldown && (
            <button
              type="button"
              onClick={onDrilldown}
              className="text-xs font-bold text-[#9D2558] hover:underline flex items-center gap-0.5 cursor-pointer"
            >
              <span>Renewals Pipeline</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Pipeline Value and Auto-renew Status */}
        <div className="grid grid-cols-2 gap-3 mb-4">
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
            <span className="text-[11px] text-slate-500 block">Total Pipeline Value:</span>
            <span className="text-sm font-bold text-slate-900 tabular-nums">
              {formatPKR(totalPipelinePaisa)}
            </span>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
            <span className="text-[11px] text-slate-500 block">Auto-Renew Adoption:</span>
            <span className="text-sm font-bold text-emerald-700 tabular-nums">
              {autoRenewPercent.toFixed(1)}%
            </span>
          </div>
        </div>

        {/* Forecast Horizon Cards */}
        <div className="space-y-2">
          {horizons.map((h) => (
            <div
              key={h.horizon}
              className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50/70 border border-slate-100 text-xs hover:bg-slate-100/70 transition-colors"
            >
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: h.color }} />
                <span className="font-semibold text-slate-700">{h.label}</span>
                <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-white text-slate-500 border border-slate-200">
                  {h.count} {h.count === 1 ? 'sub' : 'subs'}
                </span>
              </div>

              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {formatPKR(h.amountPaisa)}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Footer Info */}
      <div className="mt-4 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
        <span className="flex items-center gap-1">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
          <span>Automated renewal invoices generate 7 days prior to expiry</span>
        </span>
      </div>
    </div>
  );
};
