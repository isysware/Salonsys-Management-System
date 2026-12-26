import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarClock, ArrowRight, AlertCircle, CalendarCheck, AlertTriangle } from 'lucide-react';
import { GlassCard } from '../../../components/ui/GlassCard';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { usePlatformStore } from '../../../store/PlatformStore';
import { selectUpcomingRenewals } from '../../../domain/selectors';
import { formatPKR } from '../../../domain/calculations/money';
import { formatDisplayDate } from '../../../domain/calculations/dates';

export const UpcomingRenewalsCard: React.FC = () => {
  const navigate = useNavigate();
  const { state } = usePlatformStore();
  const [filterDays, setFilterDays] = useState<7 | 15 | 30>(15);
  const [activeTab, setActiveTab] = useState<'upcoming' | 'overdue'>('upcoming');

  const allRenewals = selectUpcomingRenewals(state, filterDays);
  const upcomingRenewals = allRenewals.filter((r) => r.daysRemaining >= 0);
  const overdueRenewals = allRenewals.filter((r) => r.daysRemaining < 0);

  const displayedList = activeTab === 'upcoming' ? upcomingRenewals : overdueRenewals;

  return (
    <GlassCard className="p-5 sm:p-6 flex flex-col justify-between h-full">
      <div>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#FDF2F5] text-[#B82E69] flex items-center justify-center shrink-0">
              <CalendarClock className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#18191B] tracking-tight">
                Subscription Renewals &amp; Overdue
              </h3>
              <p className="text-xs text-[#78616C] mt-0.5">
                Active client renewal pipeline relative to simulation clock
              </p>
            </div>
          </div>

          <button
            onClick={() => navigate('/subscriptions/renewals')}
            className="text-xs font-semibold text-[#B82E69] hover:text-[#851C47] inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            All Renewals <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Tab & Window Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          {/* Sub-view switcher: Upcoming vs Overdue */}
          <div className="flex items-center gap-1 bg-slate-100/80 p-0.5 rounded-lg border border-slate-200/60">
            <button
              type="button"
              onClick={() => setActiveTab('upcoming')}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-all cursor-pointer ${
                activeTab === 'upcoming'
                  ? 'bg-white text-[#18191B] shadow-2xs'
                  : 'text-[#78616C] hover:text-[#18191B]'
              }`}
            >
              Upcoming ({upcomingRenewals.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('overdue')}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-all cursor-pointer ${
                activeTab === 'overdue'
                  ? 'bg-white text-rose-700 shadow-2xs'
                  : 'text-[#78616C] hover:text-[#18191B]'
              }`}
            >
              Overdue ({overdueRenewals.length})
            </button>
          </div>

          {/* Window Range Selector Pills (for upcoming) */}
          {activeTab === 'upcoming' && (
            <div className="flex items-center gap-1">
              <span className="text-[11px] font-medium text-[#78616C] mr-0.5">Window:</span>
              {([7, 15, 30] as const).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setFilterDays(days)}
                  className={`px-2 py-0.5 text-[11px] font-semibold rounded-lg transition-all cursor-pointer ${
                    filterDays === days
                      ? 'bg-[#B82E69] text-white shadow-xs'
                      : 'bg-white/80 text-[#78616C] hover:text-[#18191B] border border-slate-200/60'
                  }`}
                >
                  {days}d
                </button>
              ))}
            </div>
          )}
        </div>

        {/* List of Renewals or Empty State */}
        {displayedList.length === 0 ? (
          <div className="py-7 px-4 rounded-xl border border-slate-200/80 bg-white/50 text-center">
            {activeTab === 'upcoming' ? (
              <>
                <CalendarCheck className="w-8 h-8 text-[#B82E69]/40 mx-auto mb-2" />
                <div className="text-sm font-semibold text-[#18191B]">No Renewals Due</div>
                <p className="text-xs text-[#78616C] mt-1 max-w-sm mx-auto">
                  No client subscription renewals scheduled within the next {filterDays} days.
                </p>
              </>
            ) : (
              <>
                <AlertTriangle className="w-8 h-8 text-emerald-600/40 mx-auto mb-2" />
                <div className="text-sm font-semibold text-[#18191B]">No Overdue Subscriptions</div>
                <p className="text-xs text-[#78616C] mt-1 max-w-sm mx-auto">
                  All active salon subscriptions are current and within their active billing periods.
                </p>
              </>
            )}
          </div>
        ) : (
          <div className="space-y-2.5 max-h-[250px] overflow-y-auto pr-1">
            {displayedList.map((r) => {
              const daysText =
                r.daysRemaining === 0
                  ? 'Due today'
                  : r.daysRemaining < 0
                  ? `${Math.abs(r.daysRemaining)}d overdue`
                  : `in ${r.daysRemaining} days`;

              return (
                <div
                  key={r.tenantId}
                  className="p-3 rounded-xl bg-white/70 border border-white/90 shadow-2xs flex items-center justify-between gap-3 hover:bg-white/90 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <div className="font-semibold text-xs text-[#18191B] truncate">
                        {r.salonName}
                      </div>
                      <StatusBadge status={r.subscriptionStatus} size="sm" />
                    </div>
                    <div className="text-[11px] text-[#78616C] flex items-center gap-2 mt-0.5">
                      <span>{r.planCode} Tier</span>
                      <span>·</span>
                      <span className="text-[#B82E69] font-medium">
                        Period End: {formatDisplayDate(r.currentPeriodEnd)}
                      </span>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-xs font-bold text-[#18191B] tabular-numbers">
                      {formatPKR(r.contractMonthlyPaisa)}
                    </div>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                        r.daysRemaining < 0
                          ? 'bg-rose-100 text-rose-800'
                          : r.daysRemaining <= 3
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {daysText}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-1.5 text-xs text-[#78616C]">
        <AlertCircle className="w-3.5 h-3.5 text-[#B82E69] shrink-0" />
        <span>
          Demo preview of upcoming renewals. Automatic invoice generation and delivery are not connected in this frontend phase.
        </span>
      </div>
    </GlassCard>
  );
};
