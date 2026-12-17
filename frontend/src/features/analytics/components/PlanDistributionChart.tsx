import React from 'react';
import { Layers, Sparkles, TrendingUp } from 'lucide-react';
import { PlanTierDistributionSlice } from '../../../domain/selectors/analytics';
import { formatPKR } from '../../../domain/calculations/money';

interface PlanDistributionChartProps {
  slices: PlanTierDistributionSlice[];
  totalMRRPaisa: number;
  arpuPaisa: number;
}

export const PlanDistributionChart: React.FC<PlanDistributionChartProps> = ({
  slices,
  totalMRRPaisa,
  arpuPaisa,
}) => {
  return (
    <div className="bg-gradient-to-br from-white/90 via-white/75 to-[#FFF1F5]/60 backdrop-blur-2xl ring-1 ring-inset ring-white/80 rounded-2xl border border-white/70 p-5 shadow-[0_8px_24px_rgba(24,25,27,0.05)] transition-all duration-300 flex flex-col justify-between font-sans">
      <div>
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 tracking-tight flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-[#9D2558]" />
              <span>Subscription Tier Mix &amp; MRR Contribution</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Breakdown of active contracts across commercial subscription suites
            </p>
          </div>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-50 text-purple-800 border border-purple-200">
            ARPU: {formatPKR(arpuPaisa)}
          </span>
        </div>

        {/* Stacked Progress Bar */}
        <div className="w-full h-3.5 bg-slate-100 rounded-full overflow-hidden flex mb-4">
          {slices.map((slice) => (
            <div
              key={slice.planCode}
              style={{
                width: `${slice.mrrPercentage}%`,
                backgroundColor: slice.color,
              }}
              title={`${slice.label}: ${slice.mrrPercentage.toFixed(1)}% of MRR`}
              className="h-full first:rounded-l-full last:rounded-r-full transition-all duration-300"
            />
          ))}
        </div>

        {/* Tier Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {slices.map((slice) => (
            <div
              key={slice.planCode}
              className="p-3 rounded-xl bg-slate-50/70 border border-slate-100 flex flex-col justify-between hover:bg-slate-100/70 transition-colors"
            >
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: slice.color }}
                  />
                  <span className="font-bold text-slate-900 text-xs">{slice.label}</span>
                </div>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                  {slice.salonCount} {slice.salonCount === 1 ? 'salon' : 'salons'}
                </span>
              </div>

              <div className="flex items-baseline justify-between mt-1">
                <div>
                  <div className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                    {formatPKR(slice.mrrPaisa)}
                    <span className="text-[10px] text-slate-400 font-sans font-normal"> /mo</span>
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {slice.salonPercentage.toFixed(1)}% of subscribers
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-xs font-bold text-slate-800 tabular-nums">
                    {slice.mrrPercentage.toFixed(1)}%
                  </span>
                  <div className="text-[10px] text-slate-400">of Total MRR</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Footer Info */}
      <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
        <span>Contracted MRR Baseline: <strong>{formatPKR(totalMRRPaisa)}</strong></span>
        <span className="text-slate-400">Excludes one-time setup fees</span>
      </div>
    </div>
  );
};
