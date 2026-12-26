import React from 'react';
import { CreditCard, Landmark, Wallet, DollarSign, Info } from 'lucide-react';
import { PaymentChannelSlice } from '../../../domain/selectors/analytics';
import { formatPKR } from '../../../domain/calculations/money';

interface PaymentChannelsDonutChartProps {
  slices: PaymentChannelSlice[];
}

export const PaymentChannelsDonutChart: React.FC<PaymentChannelsDonutChartProps> = ({ slices }) => {
  const totalAmountPaisa = slices.reduce((acc, s) => acc + s.amountPaisa, 0);

  // Compute SVG Donut geometry
  const radius = 64;
  const strokeWidth = 24;
  const circumference = 2 * Math.PI * radius;

  let cumulativePercent = 0;

  return (
    <div className="bg-gradient-to-br from-white/90 via-white/75 to-[#FFF1F5]/60 backdrop-blur-2xl ring-1 ring-inset ring-white/80 rounded-2xl border border-white/70 p-5 shadow-[0_8px_24px_rgba(24,25,27,0.05)] transition-all duration-300 flex flex-col justify-between font-sans">
      <div>
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 tracking-tight flex items-center gap-1.5">
              <CreditCard className="w-4 h-4 text-[#9D2558]" />
              <span>Multi-Channel Collection Distribution</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Settlement channels verified across bank, cash, and mobile wallets
            </p>
          </div>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
            Realized Float
          </span>
        </div>

        {/* Donut and Legend Section */}
        <div className="flex flex-col sm:flex-row items-center gap-6 py-2">
          {/* Donut Graphic */}
          <div className="relative w-40 h-40 flex items-center justify-center shrink-0">
            <svg viewBox="0 0 160 160" className="w-full h-full -rotate-90">
              {/* Background circle */}
              <circle
                cx="80"
                cy="80"
                r={radius}
                fill="none"
                stroke="#F1F5F9"
                strokeWidth={strokeWidth}
              />

              {/* Slices */}
              {slices.map((slice) => {
                const strokeDasharray = `${(slice.percentage / 100) * circumference} ${circumference}`;
                const strokeDashoffset = -((cumulativePercent / 100) * circumference);
                cumulativePercent += slice.percentage;

                return (
                  <circle
                    key={slice.method}
                    cx="80"
                    cy="80"
                    r={radius}
                    fill="none"
                    stroke={slice.color}
                    strokeWidth={strokeWidth}
                    strokeDasharray={strokeDasharray}
                    strokeDashoffset={strokeDashoffset}
                    className="transition-all duration-500"
                  />
                );
              })}
            </svg>

            {/* Center Summary */}
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                Total Cleared
              </span>
              <span className="text-xs font-bold text-slate-900 tabular-nums">
                {formatPKR(totalAmountPaisa)}
              </span>
            </div>
          </div>

          {/* Breakdown Slices List */}
          <div className="flex-1 w-full space-y-2">
            {slices.map((slice) => (
              <div
                key={slice.method}
                className="flex items-center justify-between text-xs p-2 rounded-xl bg-slate-50/70 border border-slate-100 hover:bg-slate-100/70 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: slice.color }}
                  />
                  <div>
                    <div className="font-bold text-slate-900 text-[11px]">{slice.label}</div>
                    <div className="text-[10px] text-slate-400">
                      {slice.count} {slice.count === 1 ? 'receipt' : 'receipts'}
                    </div>
                  </div>
                </div>

                <div className="text-right">
                  <div className="font-mono font-bold text-slate-900 tabular-nums text-xs">
                    {formatPKR(slice.amountPaisa)}
                  </div>
                  <div className="text-[10px] font-bold text-slate-500 tabular-nums">
                    {slice.percentage.toFixed(1)}%
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Internal Transfers Exclusion Footnote */}
      <div className="mt-3 pt-2 border-t border-slate-100 flex items-center gap-1.5 text-[11px] text-slate-400">
        <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        <span>
          Internal fund transfers between receiving accounts are strictly excluded from collections.
        </span>
      </div>
    </div>
  );
};
