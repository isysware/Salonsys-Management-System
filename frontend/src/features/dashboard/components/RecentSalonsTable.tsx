import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, ExternalLink, Plus } from 'lucide-react';
import { GlassCard } from '../../../components/ui/GlassCard';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { PrimaryButton } from '../../../components/ui/PrimaryButton';
import { usePlatformStore } from '../../../store/PlatformStore';
import { formatPKR } from '../../../domain/calculations/money';
import { formatDisplayDate } from '../../../domain/calculations/dates';
import { getEffectiveSubscriptionForTenant, getTenantEffectiveLifecycleStatus } from '../../../domain/selectors';

export const RecentSalonsTable: React.FC = () => {
  const navigate = useNavigate();
  const { state } = usePlatformStore();
  const currentDate = state.simulationSettings?.currentDate || '2026-11-02';

  // Sort salons by createdAt descending
  const sortedSalons = [...state.tenants].sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));

  return (
    <GlassCard className="p-5 sm:p-6 overflow-hidden">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-bold text-[#18191B] tracking-tight">
              Recent Salon Onboardings & Client Health
            </h3>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#FDF2F5] text-[#B82E69] tabular-numbers">
              {sortedSalons.length} Registered Salons
            </span>
          </div>
          <p className="text-xs text-[#78616C] mt-0.5">
            Active multi-location salon tenants, contracted tiers and renewal health
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <PrimaryButton
            icon={Plus}
            onClick={() => navigate('/tenants/new')}
            className="text-xs py-1.5 px-3"
          >
            Onboard Salon
          </PrimaryButton>
          <button
            onClick={() => navigate('/tenants')}
            className="text-xs font-semibold text-[#B82E69] hover:text-[#851C47] inline-flex items-center gap-1 cursor-pointer px-2 py-1.5 rounded-lg hover:bg-[#FDF2F5] transition-colors"
          >
            All Salons <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* High-Density Table with .platform-records styling (Desktop) */}
      <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200/90 shadow-2xs">
        <table className="platform-records">
          <thead>
            <tr>
              <th>Salon & Slug</th>
              <th>Owner & Contact</th>
              <th>Plan & Monthly Rate</th>
              <th className="text-center">Branches</th>
              <th>Subscription Status</th>
              <th>Next Renewal</th>
              <th className="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {sortedSalons.map((salon) => {
              const sub = getEffectiveSubscriptionForTenant(state, salon.id, currentDate);
              const nextRenewal = sub ? formatDisplayDate(sub.currentPeriodEnd) : '—';
              const effectiveStatus = getTenantEffectiveLifecycleStatus(state, salon.id, currentDate);

              return (
                <tr key={salon.id} className="hover:bg-slate-50/50 cursor-pointer" onClick={() => navigate(`/tenants/${salon.id}`)}>
                  <td>
                    <div className="font-bold text-[#18191B] text-[13px]">{salon.name}</div>
                    <div className="text-[11px] font-mono text-[#78616C]">/{salon.slug}</div>
                  </td>
                  <td>
                    <div className="font-medium text-[#18191B]">{salon.owner?.name || '—'}</div>
                    <div className="text-[11px] text-[#78616C]">{salon.owner?.phone || salon.owner?.email || '—'}</div>
                  </td>
                  <td>
                    <div className="font-semibold text-[#18191B]">{salon.contractPlanCode} Tier</div>
                    <div className="text-[11px] font-medium text-[#9D2558] tabular-numbers">
                      {formatPKR(sub?.contractMonthlyPaisa || salon.contractMonthlyPaisa)}
                    </div>
                  </td>
                  <td className="text-center font-bold text-[#18191B] tabular-numbers">
                    {salon.branchesCount}
                  </td>
                  <td>
                    <StatusBadge status={effectiveStatus} size="sm" />
                  </td>
                  <td className="font-medium text-[#18191B] tabular-numbers">
                    {nextRenewal}
                  </td>
                  <td className="text-right" onClick={(e) => e.stopPropagation()}>
                    <div className="inline-flex items-center gap-1">
                      <button
                        onClick={() => navigate(`/tenants/${salon.id}`)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-[#B82E69] hover:bg-[#FCE8EC] transition-colors cursor-pointer"
                        title="Inspect Client Record"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Card Tiles (<768px) */}
      <div className="md:hidden space-y-3">
        {sortedSalons.map((salon) => {
          const sub = getEffectiveSubscriptionForTenant(state, salon.id, currentDate);
          const nextRenewal = sub ? formatDisplayDate(sub.currentPeriodEnd) : '—';
          const effectiveStatus = getTenantEffectiveLifecycleStatus(state, salon.id, currentDate);

          return (
            <div
              key={salon.id}
              onClick={() => navigate(`/tenants/${salon.id}`)}
              className="p-3.5 rounded-xl bg-white/70 border border-slate-200/80 shadow-2xs space-y-2 cursor-pointer hover:bg-white/90 transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold text-sm text-[#18191B]">{salon.name}</div>
                  <div className="text-xs font-mono text-[#78616C]">/{salon.slug}</div>
                </div>
                <StatusBadge status={effectiveStatus} size="sm" />
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-slate-100">
                <div>
                  <span className="text-[10px] text-[#A38D98] uppercase font-semibold block">Owner</span>
                  <span className="text-[#18191B] font-medium">{salon.owner?.name || '—'}</span>
                </div>
                <div>
                  <span className="text-[10px] text-[#A38D98] uppercase font-semibold block">Rate & Branches</span>
                  <span className="text-[#9D2558] font-bold tabular-numbers">{formatPKR(salon.contractMonthlyPaisa)}</span>
                  <span className="text-[#78616C]"> ({salon.branchesCount} br)</span>
                </div>
                <div>
                  <span className="text-[10px] text-[#A38D98] uppercase font-semibold block">Next Renewal</span>
                  <span className="text-[#18191B] font-medium">{nextRenewal}</span>
                </div>
                <div className="text-right self-end">
                  <span className="text-[11px] font-semibold text-[#B82E69] inline-flex items-center gap-0.5">
                    View <ExternalLink className="w-3 h-3" />
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </GlassCard>
  );
};
