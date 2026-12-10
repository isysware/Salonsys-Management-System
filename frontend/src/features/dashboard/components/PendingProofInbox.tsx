import React from 'react';
import { useNavigate } from 'react-router-dom';
import { FileSearch, ArrowRight, Eye, Landmark, CheckCircle2 } from 'lucide-react';
import { GlassCard } from '../../../components/ui/GlassCard';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { usePlatformStore } from '../../../store/PlatformStore';
import { formatPKR } from '../../../domain/calculations/money';
import { formatDisplayDate } from '../../../domain/calculations/dates';

export const PendingProofInbox: React.FC = () => {
  const navigate = useNavigate();
  const { state } = usePlatformStore();

  const pendingProofs = state.paymentProofs.filter(
    (p) => p.status === 'PENDING_VERIFICATION'
  );

  return (
    <GlassCard className="p-5 sm:p-6 flex flex-col justify-between h-full">
      <div>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center shrink-0">
              <FileSearch className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-[#18191B] tracking-tight">
                  Pending Payment Verification Desk
                </h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 tabular-numbers">
                  {pendingProofs.length} Pending
                </span>
              </div>
              <p className="text-xs text-[#78616C] mt-0.5">
                Manual bank transfer receipts submitted by salon owners awaiting approval
              </p>
            </div>
          </div>

          <button
            onClick={() => navigate('/billing/proofs')}
            className="text-xs font-semibold text-[#B82E69] hover:text-[#851C47] inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            Open Desk <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Table / Queue Preview or Empty State */}
        {pendingProofs.length === 0 ? (
          <div className="py-8 px-4 rounded-xl border border-slate-200/80 bg-white/50 text-center">
            <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
            <div className="text-sm font-semibold text-[#18191B]">Verification Inbox Clear</div>
            <p className="text-xs text-[#78616C] mt-1 max-w-sm mx-auto">
              No salon deposit slips are currently pending review. New bank transfer uploads will appear here in real-time.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200/80">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#FDF2F5] text-[#55424E] border-b border-slate-200 font-semibold">
                  <th className="py-2.5 px-3">Salon & Plan</th>
                  <th className="py-2.5 px-3">Bank & Ref</th>
                  <th className="py-2.5 px-3 text-right">Claimed Deposit</th>
                  <th className="py-2.5 px-3 text-center">Status</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white/70">
                {pendingProofs.map((item) => {
                  const tenant = state.tenants.find((t) => t.id === item.tenantId);
                  const salonName = tenant?.name || 'Unknown Salon';
                  const planName = tenant?.contractPlanCode
                    ? `${tenant.contractPlanCode} Tier${tenant.branchesCount > 1 ? ` (${tenant.branchesCount} Branches)` : ''}`
                    : 'Standard Tier';

                  return (
                    <tr key={item.id} className="hover:bg-[#FDF2F5]/70 transition-colors">
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-[#18191B]">{salonName}</div>
                        <div className="text-[11px] text-[#78616C]">{planName}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="text-[#18191B] flex items-center gap-1 font-medium">
                          <Landmark className="w-3 h-3 text-[#B82E69] shrink-0" />
                          <span className="truncate max-w-[140px]" title={item.bankName}>{item.bankName}</span>
                        </div>
                        <div className="text-[11px] font-mono text-[#78616C]">{item.referenceNumber}</div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-[#18191B] tabular-numbers">
                        {formatPKR(item.claimedAmountPaisa)}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <StatusBadge status="PENDING_VERIFICATION" size="sm" />
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          onClick={() => navigate('/billing/proofs')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FCE8EC] text-[#9D2558] hover:bg-[#FAD9E1] font-semibold text-[11px] cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          Review
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="mt-3 pt-2 text-[11px] text-[#78616C] flex items-center justify-between">
        <span>Submissions are audited before subscription entitlement extension.</span>
        <span className="text-[#B82E69] font-medium">Verification Desk</span>
      </div>
    </GlassCard>
  );
};
