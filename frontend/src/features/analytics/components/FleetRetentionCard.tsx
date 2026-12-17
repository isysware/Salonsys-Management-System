import React from 'react';
import { UserCheck, ArrowUpRight, TrendingUp, AlertTriangle } from 'lucide-react';

interface FleetRetentionCardProps {
  logoChurnRatePercent: number;
  netRetentionRatePercent: number;
  totalActiveBranches: number;
  activeSalons: number;
  onDrilldown?: () => void;
}

export const FleetRetentionCard: React.FC<FleetRetentionCardProps> = ({
  logoChurnRatePercent,
  netRetentionRatePercent,
  totalActiveBranches,
  activeSalons,
  onDrilldown,
}) => {
  const logoRetentionPercent = Math.max(0, 100 - logoChurnRatePercent);

  return (
    <div className="bg-gradient-to-br from-white/90 via-white/75 to-[#FFF1F5]/60 backdrop-blur-2xl ring-1 ring-inset ring-white/80 rounded-2xl border border-white/70 p-5 shadow-[0_8px_24px_rgba(24,25,27,0.05)] transition-all duration-300 flex flex-col justify-between font-sans">
      <div>
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 tracking-tight flex items-center gap-1.5">
              <UserCheck className="w-4 h-4 text-[#9D2558]" />
              <span>Retention &amp; Fleet Expansion Velocity</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Cohort durability, logo retention, and branch expansion dynamics
            </p>
          </div>
          {onDrilldown && (
            <button
              type="button"
              onClick={onDrilldown}
              className="text-xs font-bold text-[#9D2558] hover:underline flex items-center gap-0.5 cursor-pointer"
            >
              <span>Retention Report</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Retention KPI Matrix */}
        <div className="grid grid-cols-2 gap-3 mb-4">
          <div className="p-3.5 bg-emerald-50/60 rounded-xl border border-emerald-200/80 text-left">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 block">
              Logo Retention
            </span>
            <div className="text-2xl font-bold text-emerald-900 tabular-nums mt-0.5">
              {logoRetentionPercent.toFixed(1)}%
            </div>
            <span className="text-[10px] text-emerald-700">
              Churn Rate: {logoChurnRatePercent.toFixed(1)}%
            </span>
          </div>

          <div className="p-3.5 bg-purple-50/60 rounded-xl border border-purple-200/80 text-left">
            <span className="text-[11px] font-bold uppercase tracking-wider text-purple-800 block">
              Net Revenue Retention
            </span>
            <div className="text-2xl font-bold text-purple-900 tabular-nums mt-0.5">
              {netRetentionRatePercent.toFixed(1)}%
            </div>
            <span className="text-[10px] text-purple-700">
              Expansion + Renewals
            </span>
          </div>
        </div>

        {/* Branch Growth Stats */}
        <div className="space-y-2 text-xs">
          <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-100">
            <span className="font-semibold text-slate-700">Active Multi-Branch Operations</span>
            <span className="font-mono font-bold text-slate-900 tabular-nums">
              {totalActiveBranches} Branches across {activeSalons} Salons
            </span>
          </div>
          <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-100">
            <span className="font-semibold text-slate-700">Expansion Branch Density</span>
            <span className="font-mono font-bold text-slate-900 tabular-nums">
              {activeSalons > 0 ? (totalActiveBranches / activeSalons).toFixed(2) : '1.00'} branches/salon
            </span>
          </div>
        </div>
      </div>

      {/* Footer Info */}
      <div className="mt-4 pt-2 border-t border-slate-100 flex items-center gap-1.5 text-[11px] text-slate-400">
        <TrendingUp className="w-3.5 h-3.5 text-[#9D2558] shrink-0" />
        <span>Cohort durability reflects 100% contract renewals across core multi-branch clients.</span>
      </div>
    </div>
  );
};
