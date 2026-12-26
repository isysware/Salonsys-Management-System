import React from 'react';
import { UserCheck, Clock, AlertTriangle, XCircle, ArrowUpRight, CalendarClock } from 'lucide-react';
import { GlassCard } from '../../../components/ui/GlassCard';
import { useNavigate } from 'react-router-dom';
import { usePlatformStore } from '../../../store/PlatformStore';
import { selectTenantLifecycleCounts } from '../../../domain/selectors';

export const SubscriptionStatusCard: React.FC = () => {
  const navigate = useNavigate();
  const { state } = usePlatformStore();
  const counts = selectTenantLifecycleCounts(state);

  const statuses = [
    {
      label: 'Active Salons',
      count: counts.active,
      color: 'text-emerald-700 bg-emerald-50 border-emerald-200',
      icon: UserCheck,
    },
    {
      label: 'Trial Period',
      count: counts.trial,
      color: 'text-sky-700 bg-sky-50 border-sky-200',
      icon: Clock,
    },
    {
      label: 'Grace Period',
      count: counts.grace,
      color: 'text-amber-700 bg-amber-50 border-amber-200',
      icon: AlertTriangle,
    },
    {
      label: 'Suspended Salons',
      count: counts.suspended,
      color: 'text-rose-700 bg-rose-50 border-rose-200',
      icon: XCircle,
    },
  ];

  return (
    <GlassCard className="p-5 sm:p-6 flex flex-col justify-between h-full">
      <div>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-bold text-[#18191B] tracking-tight">
              Subscription Status Overview
            </h3>
            <p className="text-xs text-[#78616C] mt-0.5">
              Current lifecycle status across all client contracts
            </p>
          </div>
          <button
            onClick={() => navigate('/tenants')}
            className="text-xs font-semibold text-[#B82E69] hover:text-[#851C47] inline-flex items-center gap-0.5 cursor-pointer"
          >
            All Salons <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {statuses.map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={idx}
                className="p-3.5 rounded-2xl bg-white/70 border border-white/90 shadow-2xs flex flex-col justify-between"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#78616C]">{item.label}</span>
                  <div className={`w-6 h-6 rounded-lg flex items-center justify-center border ${item.color}`}>
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                </div>
                <div className="text-2xl font-bold text-[#18191B] tabular-numbers mt-2">
                  {item.count}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-[#78616C]">
        <span>
          Total Active Branches: <strong className="text-[#18191B] font-semibold tabular-numbers">{counts.activeBranches}</strong>
        </span>
        <span>
          Churned / Cancelled: <strong className="text-[#18191B] font-semibold tabular-numbers">{counts.cancelled}</strong>
        </span>
        {counts.pendingActivation > 0 && (
          <span className="text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
            Pending Setup: <strong className="font-semibold tabular-numbers">{counts.pendingActivation}</strong>
          </span>
        )}
        {counts.pastDue > 0 && (
          <span className="text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200">
            Past Due: <strong className="font-semibold tabular-numbers">{counts.pastDue}</strong>
          </span>
        )}
        <span className="flex items-center gap-1 text-[#B82E69]">
          <CalendarClock className="w-3 h-3" />
          <span>Expiring (≤14d): <strong className="font-semibold tabular-numbers">{counts.expiringSoon}</strong></span>
        </span>
      </div>
    </GlassCard>
  );
};
