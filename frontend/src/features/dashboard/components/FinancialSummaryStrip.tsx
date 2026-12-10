import React from 'react';
import {
  Banknote,
  Receipt,
  Sparkles,
  ArrowDownLeft,
  AlertTriangle,
  TrendingDown,
  Wallet,
  Info,
} from 'lucide-react';
import { GlassCard } from '../../../components/ui/GlassCard';
import { usePlatformStore } from '../../../store/PlatformStore';
import {
  selectSetupFeesCollectedPaisa,
  selectTotalInvoicedPaisa,
  selectRecognizedSubscriptionRevenuePaisa,
  selectUnappliedAdvancesPaisa,
  selectOverdueReceivablesPaisa,
  selectLostMRRPaisa,
  selectClearedCollectionsPaisa,
} from '../../../domain/selectors';
import { formatPKR } from '../../../domain/calculations/money';
import { formatDisplayDate } from '../../../domain/calculations/dates';

export const FinancialSummaryStrip: React.FC = () => {
  const { state } = usePlatformStore();
  const currentDate = state.simulationSettings.currentDate;

  const setupFeesCollected = selectSetupFeesCollectedPaisa(state);
  const totalInvoiced = selectTotalInvoicedPaisa(state);
  const recognizedSubRev = selectRecognizedSubscriptionRevenuePaisa(state, currentDate);
  const unappliedAdvances = selectUnappliedAdvancesPaisa(state);
  const overdueReceivables = selectOverdueReceivablesPaisa(state, currentDate);
  const lostMRR = selectLostMRRPaisa(state);
  const clearedCollections = selectClearedCollectionsPaisa(state);

  const metrics = [
    {
      label: 'Setup Fees Collected',
      value: formatPKR(setupFeesCollected),
      subtitle: 'One-time onboarding cash settled',
      badge: 'Cash Inflow',
      icon: Banknote,
      color: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    },
    {
      label: 'Total Invoiced (Billed)',
      value: formatPKR(totalInvoiced),
      subtitle: 'Total billed commitments',
      badge: 'Cumulative',
      icon: Receipt,
      color: 'text-indigo-700 bg-indigo-50 border-indigo-200',
    },
    {
      label: 'Recognized Sub Revenue',
      value: formatPKR(recognizedSubRev),
      subtitle: 'Accrual earned to date',
      badge: 'Accrual Earned',
      icon: Sparkles,
      color: 'text-[#9D2558] bg-[#FDF2F5] border-[#FCE8EC]',
    },
    {
      label: 'Customer Advances',
      value: formatPKR(unappliedAdvances),
      subtitle: 'Unapplied client prepayments',
      badge: 'Liability Stock',
      icon: ArrowDownLeft,
      color: 'text-cyan-700 bg-cyan-50 border-cyan-200',
    },
    {
      label: 'Overdue Receivables',
      value: formatPKR(overdueReceivables),
      subtitle: 'Past due balances requiring action',
      badge: 'Overdue Stock',
      icon: AlertTriangle,
      color: 'text-amber-700 bg-amber-50 border-amber-200',
    },
    {
      label: 'Lost MRR (Churn)',
      value: formatPKR(lostMRR),
      subtitle: 'Cancelled subscription run-rate',
      badge: 'Churn Run-Rate',
      icon: TrendingDown,
      color: 'text-rose-700 bg-rose-50 border-rose-200',
    },
    {
      label: 'Net Collections',
      value: formatPKR(clearedCollections),
      subtitle: 'Cleared deposits minus refunds',
      badge: 'Net Realized',
      icon: Wallet,
      color: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    },
  ];

  return (
    <GlassCard className="p-5 sm:p-6 mb-8">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-[#18191B] tracking-tight">
              Secondary Financial Intelligence &amp; Accrual Overview
            </h3>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FDF2F5] text-[#9D2558] border border-[#FCE8EC]">
              As of {formatDisplayDate(currentDate)} (End of Day)
            </span>
          </div>
          <p className="text-xs text-[#78616C] mt-0.5">
            Real-time SaaS billing metrics, client prepayments, recognized earned revenue, and cleared net collections (cash, bank, wallets)
          </p>
        </div>
      </div>

      {/* Grid of 7 Financial Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-7 gap-3 min-w-0">
        {metrics.map((item, idx) => {
          const Icon = item.icon;
          return (
            <div
              key={idx}
              className="p-3 rounded-2xl bg-white/70 border border-white/90 shadow-2xs flex flex-col justify-between min-w-0"
            >
              <div className="flex items-center justify-between gap-1 mb-2">
                <span className="text-[11px] font-medium text-[#78616C] truncate" title={item.label}>
                  {item.label}
                </span>
                <div className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 ${item.color}`}>
                  <Icon className="w-3 h-3" />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-1 mb-0.5">
                  <div className="text-sm sm:text-base font-bold text-[#18191B] tabular-numbers leading-tight truncate">
                    {item.value}
                  </div>
                  <span className="text-[8px] font-bold text-[#78616C] bg-slate-100/90 px-1 py-0.5 rounded uppercase tracking-wider shrink-0">
                    {item.badge}
                  </span>
                </div>
                <div className="text-[10px] text-[#A38D98] truncate mt-0.5" title={item.subtitle}>
                  {item.subtitle}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Footnote */}
      <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center gap-1.5 text-[11px] text-[#78616C]">
        <Info className="w-3.5 h-3.5 text-[#B82E69] shrink-0" />
        <span>
          <strong>* Revenue &amp; Collections Scope:</strong> SalonSys tracks SaaS subscription billing, recognized accrual revenue, client advance liabilities, and cleared net collections. Corporate operating expenses, payroll, and statutory accounting are segregated into future central accounting.
        </span>
      </div>
    </GlassCard>
  );
};
