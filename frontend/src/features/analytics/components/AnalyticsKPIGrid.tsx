import React from 'react';
import {
  Building2,
  Users,
  AlertTriangle,
  UserX,
  Receipt,
  TrendingUp,
  Clock,
  Wallet,
  CheckCircle2,
  RotateCcw,
  BadgeDollarSign,
  Percent,
  Sparkles,
  Layers,
  ArrowUpRight,
  ShieldAlert,
} from 'lucide-react';
import { ExecutiveAnalyticsSummary } from '../../../domain/selectors/analytics';
import { formatPKR } from '../../../domain/calculations/money';

interface AnalyticsKPIGridProps {
  summary: ExecutiveAnalyticsSummary;
  onDrilldown?: (reportPath: string) => void;
}

export const AnalyticsKPIGrid: React.FC<AnalyticsKPIGridProps> = ({ summary, onDrilldown }) => {
  return (
    <div className="space-y-4 font-sans">
      {/* Group 1: Fleet & Client Health */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5 text-[#9D2558]" />
            <span>Salon Fleet Health &amp; Retention</span>
          </span>
          {onDrilldown && (
            <button
              type="button"
              onClick={() => onDrilldown('/reports/salon-growth')}
              className="text-[11px] font-bold text-[#9D2558] hover:underline flex items-center gap-0.5 cursor-pointer"
            >
              <span>Salon Growth Report</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {/* Total Salons */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-white/90 via-white/75 to-[#FFF1F5]/60 backdrop-blur-2xl ring-1 ring-inset ring-white/80 border border-white/70 shadow-[0_8px_24px_rgba(24,25,27,0.05)] flex flex-col justify-between hover:border-[#9D2558]/35 hover:shadow-[0_12px_30px_rgba(157,37,88,0.10)] hover:-translate-y-0.5 transition-all duration-300">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider">Total Registered Fleet</span>
              <Building2 className="w-4 h-4 text-[#9D2558]" />
            </div>
            <div>
              <div className="text-xl font-bold text-slate-900 tabular-nums">
                {summary.totalSalons} Salons
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {summary.totalActiveBranches} Total Active Branches
              </div>
            </div>
            <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px]">
              <span className="font-bold px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 border border-purple-200">
                100% Provisioned
              </span>
              <span className="text-slate-400 font-medium">All Cities</span>
            </div>
          </div>

          {/* Active Paying Fleet */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-white/90 via-white/75 to-[#FFF1F5]/60 backdrop-blur-2xl ring-1 ring-inset ring-white/80 border border-white/70 shadow-[0_8px_24px_rgba(24,25,27,0.05)] flex flex-col justify-between hover:border-[#9D2558]/35 hover:shadow-[0_12px_30px_rgba(157,37,88,0.10)] hover:-translate-y-0.5 transition-all duration-300">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider">Active Subscribers</span>
              <Users className="w-4 h-4 text-emerald-600" />
            </div>
            <div>
              <div className="text-xl font-bold text-slate-900 tabular-nums">
                {summary.activeSalons} Salons
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {summary.trialSalons > 0 ? `${summary.trialSalons} in Onboarding Trial` : 'Active Recurring Contracts'}
              </div>
            </div>
            <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px]">
              <span className="font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                Active Fleet
              </span>
              <span className="text-slate-400 font-medium">
                {summary.totalSalons > 0
                  ? `${Math.round((summary.activeSalons / summary.totalSalons) * 100)}% of Fleet`
                  : '0%'}
              </span>
            </div>
          </div>

          {/* Grace & At-Risk */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-white/90 via-white/75 to-[#FFF1F5]/60 backdrop-blur-2xl ring-1 ring-inset ring-white/80 border border-white/70 shadow-[0_8px_24px_rgba(24,25,27,0.05)] flex flex-col justify-between hover:border-[#9D2558]/35 hover:shadow-[0_12px_30px_rgba(157,37,88,0.10)] hover:-translate-y-0.5 transition-all duration-300">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider">Grace &amp; Past Due</span>
              <AlertTriangle className="w-4 h-4 text-amber-500" />
            </div>
            <div>
              <div className="text-xl font-bold text-slate-900 tabular-nums">
                {summary.graceSalons + summary.pastDueSalons} Salons
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {summary.graceSalons} in Grace • {summary.pastDueSalons} Past Due
              </div>
            </div>
            <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px]">
              <span className="font-bold px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200">
                Attention Required
              </span>
              <span className="text-slate-400 font-medium">Soft Locking</span>
            </div>
          </div>

          {/* Suspended & Cancelled */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-white/90 via-white/75 to-[#FFF1F5]/60 backdrop-blur-2xl ring-1 ring-inset ring-white/80 border border-white/70 shadow-[0_8px_24px_rgba(24,25,27,0.05)] flex flex-col justify-between hover:border-[#9D2558]/35 hover:shadow-[0_12px_30px_rgba(157,37,88,0.10)] hover:-translate-y-0.5 transition-all duration-300">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider">Suspended &amp; Churned</span>
              <UserX className="w-4 h-4 text-rose-600" />
            </div>
            <div>
              <div className="text-xl font-bold text-slate-900 tabular-nums">
                {summary.suspendedSalons + summary.cancelledSalons} Salons
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {summary.suspendedSalons} Suspended • {summary.cancelledSalons} Cancelled
              </div>
            </div>
            <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px]">
              <span className="font-bold px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200">
                Logo Churn: {summary.logoChurnRatePercent.toFixed(1)}%
              </span>
              <span className="text-slate-400 font-medium">Lost Revenue</span>
            </div>
          </div>
        </div>
      </div>

      {/* Group 2: Revenue, Billing & Receivables */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Receipt className="w-3.5 h-3.5 text-[#9D2558]" />
            <span>SaaS Billing, Accrual Revenue &amp; Receivables</span>
          </span>
          {onDrilldown && (
            <button
              type="button"
              onClick={() => onDrilldown('/reports/detailed-income')}
              className="text-[11px] font-bold text-[#9D2558] hover:underline flex items-center gap-0.5 cursor-pointer"
            >
              <span>Detailed Income Report</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {/* Gross Billed */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-white/90 via-white/75 to-[#FFF1F5]/60 backdrop-blur-2xl ring-1 ring-inset ring-white/80 border border-white/70 shadow-[0_8px_24px_rgba(24,25,27,0.05)] flex flex-col justify-between hover:border-[#9D2558]/35 hover:shadow-[0_12px_30px_rgba(157,37,88,0.10)] hover:-translate-y-0.5 transition-all duration-300">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider">Gross Billed (Invoiced)</span>
              <Receipt className="w-4 h-4 text-[#9D2558]" />
            </div>
            <div>
              <div className="text-xl font-bold text-slate-900 tabular-nums">
                {formatPKR(summary.totalInvoicedPaisa)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Total contractual invoices issued
              </div>
            </div>
            <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px]">
              <span className="font-bold px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 border border-purple-200">
                Legally Billed
              </span>
              <span className="text-slate-400 font-medium">Setup + Subs</span>
            </div>
          </div>

          {/* Recognized SaaS Revenue */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-white/90 via-white/75 to-[#FFF1F5]/60 backdrop-blur-2xl ring-1 ring-inset ring-white/80 border border-white/70 shadow-[0_8px_24px_rgba(24,25,27,0.05)] flex flex-col justify-between hover:border-[#9D2558]/35 hover:shadow-[0_12px_30px_rgba(157,37,88,0.10)] hover:-translate-y-0.5 transition-all duration-300">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider">Recognized SaaS Revenue</span>
              <TrendingUp className="w-4 h-4 text-indigo-600" />
            </div>
            <div>
              <div className="text-xl font-bold text-slate-900 tabular-nums">
                {formatPKR(summary.recognizedRevenuePaisa)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Earned subscription revenue to date
              </div>
            </div>
            <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px]">
              <span className="font-bold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200">
                Accrual Basis
              </span>
              <span className="text-slate-400 font-medium">GAAP Compliant</span>
            </div>
          </div>

          {/* Outstanding Receivables */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-white/90 via-white/75 to-[#FFF1F5]/60 backdrop-blur-2xl ring-1 ring-inset ring-white/80 border border-white/70 shadow-[0_8px_24px_rgba(24,25,27,0.05)] flex flex-col justify-between hover:border-[#9D2558]/35 hover:shadow-[0_12px_30px_rgba(157,37,88,0.10)] hover:-translate-y-0.5 transition-all duration-300">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider">Total Outstanding</span>
              <Clock className="w-4 h-4 text-amber-600" />
            </div>
            <div>
              <div className="text-xl font-bold text-slate-900 tabular-nums">
                {formatPKR(summary.outstandingReceivablesPaisa)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Overdue: {formatPKR(summary.overdueReceivablesPaisa)}
              </div>
            </div>
            <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px]">
              <span className="font-bold px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200">
                Accounts Receivable
              </span>
              <span className="text-slate-400 font-medium">Unsettled Invoices</span>
            </div>
          </div>

          {/* Customer Advances (Khata) */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-white/90 via-white/75 to-[#FFF1F5]/60 backdrop-blur-2xl ring-1 ring-inset ring-white/80 border border-white/70 shadow-[0_8px_24px_rgba(24,25,27,0.05)] flex flex-col justify-between hover:border-[#9D2558]/35 hover:shadow-[0_12px_30px_rgba(157,37,88,0.10)] hover:-translate-y-0.5 transition-all duration-300">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider">Customer Advances (Khata)</span>
              <Wallet className="w-4 h-4 text-teal-600" />
            </div>
            <div>
              <div className="text-xl font-bold text-slate-900 tabular-nums">
                {formatPKR(summary.unappliedAdvancesPaisa)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Prepaid credit held for future renewals
              </div>
            </div>
            <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px]">
              <span className="font-bold px-2 py-0.5 rounded-md bg-teal-50 text-teal-700 border border-teal-200">
                Unapplied Liability
              </span>
              <span className="text-slate-400 font-medium">Non-Revenue</span>
            </div>
          </div>
        </div>
      </div>

      {/* Group 3: Collections Realization & Cash Velocity */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#9D2558]" />
            <span>Cash Collections &amp; Realization Performance</span>
          </span>
          {onDrilldown && (
            <button
              type="button"
              onClick={() => onDrilldown('/reports/collections-performance')}
              className="text-[11px] font-bold text-[#9D2558] hover:underline flex items-center gap-0.5 cursor-pointer"
            >
              <span>Collections Report</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {/* Cleared Net Collections */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-white/90 via-white/75 to-[#FFF1F5]/60 backdrop-blur-2xl ring-1 ring-inset ring-white/80 border border-white/70 shadow-[0_8px_24px_rgba(24,25,27,0.05)] flex flex-col justify-between hover:border-[#9D2558]/35 hover:shadow-[0_12px_30px_rgba(157,37,88,0.10)] hover:-translate-y-0.5 transition-all duration-300">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider">Cleared Net Collections</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            </div>
            <div>
              <div className="text-xl font-bold text-slate-900 tabular-nums">
                {formatPKR(summary.netCollectionsPaisa)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Gross Collections − Processed Refunds
              </div>
            </div>
            <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px]">
              <span className="font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                Net Realized
              </span>
              <span className="text-slate-400 font-medium">Cash in Bank</span>
            </div>
          </div>

          {/* Gross Collections */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-white/90 via-white/75 to-[#FFF1F5]/60 backdrop-blur-2xl ring-1 ring-inset ring-white/80 border border-white/70 shadow-[0_8px_24px_rgba(24,25,27,0.05)] flex flex-col justify-between hover:border-[#9D2558]/35 hover:shadow-[0_12px_30px_rgba(157,37,88,0.10)] hover:-translate-y-0.5 transition-all duration-300">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider">Gross Collections</span>
              <BadgeDollarSign className="w-4 h-4 text-blue-600" />
            </div>
            <div>
              <div className="text-xl font-bold text-slate-900 tabular-nums">
                {formatPKR(summary.grossClearedCollectionsPaisa)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                All cleared receipts (Cash, Bank, Wallets)
              </div>
            </div>
            <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px]">
              <span className="font-bold px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
                Gross Receipts
              </span>
              <span className="text-slate-400 font-medium">Verified Slips</span>
            </div>
          </div>

          {/* Refunds & Reversals */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-white/90 via-white/75 to-[#FFF1F5]/60 backdrop-blur-2xl ring-1 ring-inset ring-white/80 border border-white/70 shadow-[0_8px_24px_rgba(24,25,27,0.05)] flex flex-col justify-between hover:border-[#9D2558]/35 hover:shadow-[0_12px_30px_rgba(157,37,88,0.10)] hover:-translate-y-0.5 transition-all duration-300">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider">Refunds &amp; Adjustments</span>
              <RotateCcw className="w-4 h-4 text-rose-600" />
            </div>
            <div>
              <div className="text-xl font-bold text-slate-900 tabular-nums">
                {formatPKR(summary.totalRefundsPaisa)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Reversed deposits &amp; goodwill adjustments
              </div>
            </div>
            <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px]">
              <span className="font-bold px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200">
                Audited Disbursed
              </span>
              <span className="text-slate-400 font-medium">Approved</span>
            </div>
          </div>

          {/* Collection Efficiency */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-white/90 via-white/75 to-[#FFF1F5]/60 backdrop-blur-2xl ring-1 ring-inset ring-white/80 border border-white/70 shadow-[0_8px_24px_rgba(24,25,27,0.05)] flex flex-col justify-between hover:border-[#9D2558]/35 hover:shadow-[0_12px_30px_rgba(157,37,88,0.10)] hover:-translate-y-0.5 transition-all duration-300">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider">Collection Realization Rate</span>
              <Percent className="w-4 h-4 text-[#9D2558]" />
            </div>
            <div>
              <div className="text-xl font-bold text-slate-900 tabular-nums">
                {summary.collectionEfficiencyPercent.toFixed(1)}%
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Net Collections / Gross Billed Ratio
              </div>
            </div>
            <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px]">
              <span className="font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                High Velocity
              </span>
              <span className="text-slate-400 font-medium">Cash Health</span>
            </div>
          </div>
        </div>
      </div>

      {/* Group 4: Recurring Contract Velocity (MRR/ARR) */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#9D2558]" />
            <span>Recurring Contract Velocity &amp; Pipeline</span>
          </span>
          {onDrilldown && (
            <button
              type="button"
              onClick={() => onDrilldown('/reports/mrr-arr')}
              className="text-[11px] font-bold text-[#9D2558] hover:underline flex items-center gap-0.5 cursor-pointer"
            >
              <span>MRR &amp; ARR Report</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {/* Contracted MRR */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-white/90 via-white/75 to-[#FFF1F5]/60 backdrop-blur-2xl ring-1 ring-inset ring-white/80 border border-white/70 shadow-[0_8px_24px_rgba(24,25,27,0.05)] flex flex-col justify-between hover:border-[#9D2558]/35 hover:shadow-[0_12px_30px_rgba(157,37,88,0.10)] hover:-translate-y-0.5 transition-all duration-300">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider">Contracted MRR</span>
              <Sparkles className="w-4 h-4 text-[#9D2558]" />
            </div>
            <div>
              <div className="text-xl font-bold text-slate-900 tabular-nums">
                {formatPKR(summary.contractedMRRPaisa)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Monthly recurring subscription revenue
              </div>
            </div>
            <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px]">
              <span className="font-bold px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 border border-purple-200">
                SaaS Baseline
              </span>
              <span className="text-slate-400 font-medium">Excludes Setup</span>
            </div>
          </div>

          {/* ARR Run Rate */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-white/90 via-white/75 to-[#FFF1F5]/60 backdrop-blur-2xl ring-1 ring-inset ring-white/80 border border-white/70 shadow-[0_8px_24px_rgba(24,25,27,0.05)] flex flex-col justify-between hover:border-[#9D2558]/35 hover:shadow-[0_12px_30px_rgba(157,37,88,0.10)] hover:-translate-y-0.5 transition-all duration-300">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider">Annual Run Rate (ARR)</span>
              <TrendingUp className="w-4 h-4 text-emerald-600" />
            </div>
            <div>
              <div className="text-xl font-bold text-slate-900 tabular-nums">
                {formatPKR(summary.annualRunRatePaisa)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Normalized 12-month forward contract rate
              </div>
            </div>
            <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px]">
              <span className="font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                MRR × 12
              </span>
              <span className="text-slate-400 font-medium">Forward Projection</span>
            </div>
          </div>

          {/* Average Revenue Per User (ARPU) */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-white/90 via-white/75 to-[#FFF1F5]/60 backdrop-blur-2xl ring-1 ring-inset ring-white/80 border border-white/70 shadow-[0_8px_24px_rgba(24,25,27,0.05)] flex flex-col justify-between hover:border-[#9D2558]/35 hover:shadow-[0_12px_30px_rgba(157,37,88,0.10)] hover:-translate-y-0.5 transition-all duration-300">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider">Fleet ARPU</span>
              <Layers className="w-4 h-4 text-blue-600" />
            </div>
            <div>
              <div className="text-xl font-bold text-slate-900 tabular-nums">
                {formatPKR(summary.arpuPaisa)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Average monthly contract per active salon
              </div>
            </div>
            <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px]">
              <span className="font-bold px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
                Unit Economics
              </span>
              <span className="text-slate-400 font-medium">Per Tenant</span>
            </div>
          </div>

          {/* 30-Day Renewal Pipeline */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-white/90 via-white/75 to-[#FFF1F5]/60 backdrop-blur-2xl ring-1 ring-inset ring-white/80 border border-white/70 shadow-[0_8px_24px_rgba(24,25,27,0.05)] flex flex-col justify-between hover:border-[#9D2558]/35 hover:shadow-[0_12px_30px_rgba(157,37,88,0.10)] hover:-translate-y-0.5 transition-all duration-300">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider">30-Day Renewals Pipeline</span>
              <Clock className="w-4 h-4 text-indigo-600" />
            </div>
            <div>
              <div className="text-xl font-bold text-slate-900 tabular-nums">
                {formatPKR(summary.renewalPipeline30dPaisa)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Expected recurring cash flow in 30 days
              </div>
            </div>
            <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px]">
              <span className="font-bold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200">
                Upcoming Pipeline
              </span>
              <span className="text-slate-400 font-medium">Forecasted</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
