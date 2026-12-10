import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  History,
  Shield,
  CheckCircle2,
  UserPlus,
  Sliders,
  ArrowRight,
  Wallet,
  Receipt,
  Landmark,
  AlertTriangle,
  XCircle,
  FileText,
} from 'lucide-react';
import { GlassCard } from '../../../components/ui/GlassCard';
import { usePlatformStore } from '../../../store/PlatformStore';
import { selectRecentAuditEvents } from '../../../domain/selectors';
import { formatPKR } from '../../../domain/calculations/money';
import { formatDisplayDate } from '../../../domain/calculations/dates';

function getAuditEventIconAndColor(type: string, action: string) {
  if (action.includes('ONBOARD') || action.includes('PROVISION')) {
    return {
      icon: UserPlus,
      color: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    };
  }
  if (action.includes('PAYMENT') || action.includes('VERIFIED')) {
    return {
      icon: CheckCircle2,
      color: 'text-sky-700 bg-sky-50 border-sky-200',
    };
  }
  if (action.includes('ADVANCE') || action.includes('COLLECTION')) {
    return {
      icon: Wallet,
      color: 'text-[#9D2558] bg-[#FDF2F5] border-[#FCE8EC]',
    };
  }
  if (action.includes('SUSPEND') || action.includes('GRACE')) {
    return {
      icon: AlertTriangle,
      color: 'text-amber-700 bg-amber-50 border-amber-200',
    };
  }
  if (action.includes('CANCEL') || action.includes('REVERS')) {
    return {
      icon: XCircle,
      color: 'text-rose-700 bg-rose-50 border-rose-200',
    };
  }
  if (type === 'billing' || action.includes('INVOICE')) {
    return {
      icon: Receipt,
      color: 'text-indigo-700 bg-indigo-50 border-indigo-200',
    };
  }
  if (type === 'account') {
    return {
      icon: Landmark,
      color: 'text-cyan-700 bg-cyan-50 border-cyan-200',
    };
  }
  if (type === 'system') {
    return {
      icon: Sliders,
      color: 'text-purple-700 bg-purple-50 border-purple-200',
    };
  }
  return {
    icon: FileText,
    color: 'text-slate-700 bg-slate-50 border-slate-200',
  };
}

function formatAuditDescription(evt: {
  action: string;
  details: Record<string, unknown>;
  entity: string;
  entityId: string;
}): string {
  const d = evt.details || {};
  const tenantName = (d.tenantName as string) || (d.salonName as string) || '';

  if (evt.action === 'TENANT_ONBOARDED' || evt.action === 'TENANT_PROVISIONED') {
    const plan = (d.plan as string) || 'Standard';
    return `Salon '${tenantName || evt.entityId}' onboarded with ${plan} Tier`;
  }
  if (evt.action === 'PAYMENT_RECORDED' || evt.action === 'PAYMENT_VERIFIED') {
    const amt = typeof d.amountPaisa === 'number' ? formatPKR(d.amountPaisa) : 'payment';
    return `Payment proof verified for '${tenantName}' (${amt})`;
  }
  if (evt.action === 'ADVANCE_DEPOSIT_RECORDED') {
    const amt = typeof d.amountPaisa === 'number' ? formatPKR(d.amountPaisa) : 'advance';
    return `Advance deposit of ${amt} credited for '${tenantName}'`;
  }
  if (evt.action === 'TENANT_CANCELLED') {
    const reason = (d.reason as string) || 'Contract terminated';
    return `Tenant '${tenantName}' cancelled: ${reason}`;
  }
  if (evt.action === 'TENANT_SUSPENDED') {
    const reason = (d.reason as string) || 'Overdue grace expiry';
    return `Tenant '${tenantName}' suspended: ${reason}`;
  }
  if (evt.action === 'SUBSCRIPTION_GRACE_ENTERED') {
    return `Tenant '${tenantName}' entered grace period policy`;
  }

  // Fallback readable sentence
  const readableAction = evt.action.replace(/_/g, ' ').toLowerCase();
  return `${readableAction} on ${evt.entity}${tenantName ? ` ('${tenantName}')` : ''}`;
}

export const PlatformAuditPulse: React.FC = () => {
  const navigate = useNavigate();
  const { state } = usePlatformStore();

  const auditEvents = selectRecentAuditEvents(state, 8);

  return (
    <GlassCard className="p-5 sm:p-6 flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#FDF2F5] text-[#B82E69] flex items-center justify-center shrink-0">
              <History className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-[#18191B] tracking-tight">
                  Platform Audit Pulse
                </h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FDF2F5] text-[#9D2558] border border-[#FCE8EC] tabular-numbers">
                  {auditEvents.length} Recent Events
                </span>
              </div>
              <p className="text-xs text-[#78616C] mt-0.5">
                Real-time forensic administrative activity timeline
              </p>
            </div>
          </div>

          <button
            onClick={() => navigate('/audit')}
            className="text-xs font-semibold text-[#B82E69] hover:text-[#851C47] inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            Audit Logs <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Timeline items or Empty State */}
        {auditEvents.length === 0 ? (
          <div className="py-8 px-4 rounded-xl border border-slate-200/80 bg-white/50 text-center">
            <Shield className="w-8 h-8 text-[#B82E69]/40 mx-auto mb-2" />
            <div className="text-sm font-semibold text-[#18191B]">No Audit Activity Recorded</div>
            <p className="text-xs text-[#78616C] mt-1 max-w-sm mx-auto">
              Forensic audit events will be logged here as administrative and billing actions occur.
            </p>
          </div>
        ) : (
          <div className="space-y-3 relative before:absolute before:left-3.5 before:top-3 before:bottom-3 before:w-0.5 before:bg-slate-200/60">
            {auditEvents.map((evt) => {
              const { icon: Icon, color } = getAuditEventIconAndColor(evt.type, evt.action);
              const description = formatAuditDescription(evt);
              const datePart = evt.timestamp.slice(0, 10);
              const formattedDate = formatDisplayDate(datePart);

              return (
                <div key={evt.id} className="flex items-start gap-3 relative">
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border relative z-10 ${color}`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-[#18191B] leading-tight">
                      {description}
                    </div>
                    <div className="text-[11px] text-[#78616C] mt-0.5 flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[10px] text-[#9D2558]">{evt.action}</span>
                      <span>·</span>
                      <span>{evt.actorName}</span>
                      <span>·</span>
                      <span className="tabular-numbers">{formattedDate}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-[#78616C] flex items-center justify-between">
        <span>Immutable audit events stream</span>
        <span className="text-[#B82E69] font-medium">Forensic Administrative Trail</span>
      </div>
    </GlassCard>
  );
};
