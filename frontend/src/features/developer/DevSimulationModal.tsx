/**
 * SalonSys SaaS Platform Portal — Development Simulation & Diagnostics Console
 * 
 * DEVELOPMENT SIMULATION ONLY (Batch 2 Verification)
 * Provides real-time inspection of deterministic state, integer paisa financial reconciliation,
 * simulation clock controls, and one-click test commands.
 */

import React, { useState } from 'react';
import {
  Calendar,
  RotateCcw,
  FastForward,
  CheckCircle2,
  AlertTriangle,
  Building2,
  Wallet,
  Receipt,
  X,
  ShieldAlert,
  ArrowRight,
  Database,
} from 'lucide-react';
import { usePlatformStore } from '../../store/PlatformStore';
import {
  selectTotalSalons,
  selectActiveSalons,
  selectGraceSalons,
  selectSuspendedSalons,
  selectCancelledSalons,
  selectContractedMRRPaisa,
  selectARRPaisa,
  selectLostMRRPaisa,
  selectTotalInvoicedPaisa,
  selectClearedCollectionsPaisa,
  selectOutstandingReceivablesPaisa,
  selectUnappliedAdvancesPaisa,
  selectTotalAccountBalancesPaisa,
  selectPendingProofsCount,
  selectCompanyExpensesPaisa,
  selectRecognizedEarnedRevenuePaisa,
  selectOperatingProfitPaisa,
} from '../../domain/selectors';
import { formatPKR } from '../../domain/calculations/money';
import { GlassCard } from '../../components/ui/GlassCard';
import { PrimaryButton } from '../../components/ui/PrimaryButton';
import { SecondaryButton } from '../../components/ui/SecondaryButton';

export interface DevSimulationModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DevSimulationModal: React.FC<DevSimulationModalProps> = ({ isOpen, onClose }) => {
  const { state, dispatch, resetDemoData, advanceDemoDays, setDemoDate } = usePlatformStore();
  const [customDate, setCustomDate] = useState(state.simulationSettings.currentDate);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const showStatus = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(null), 3000);
  };

  const totalSalons = selectTotalSalons(state);
  const activeSalons = selectActiveSalons(state);
  const graceSalons = selectGraceSalons(state);
  const suspendedSalons = selectSuspendedSalons(state);
  const cancelledSalons = selectCancelledSalons(state);

  const mrrPaisa = selectContractedMRRPaisa(state);
  const arrPaisa = selectARRPaisa(state);
  const lostMrrPaisa = selectLostMRRPaisa(state);

  const invoicedPaisa = selectTotalInvoicedPaisa(state);
  const collectionsPaisa = selectClearedCollectionsPaisa(state);
  const receivablesPaisa = selectOutstandingReceivablesPaisa(state);
  const advancesPaisa = selectUnappliedAdvancesPaisa(state);
  const accountBalancesPaisa = selectTotalAccountBalancesPaisa(state);
  const expensesPaisa = selectCompanyExpensesPaisa(state);
  const earnedRevenuePaisa = selectRecognizedEarnedRevenuePaisa(state);
  const operatingProfitPaisa = selectOperatingProfitPaisa(state);
  const pendingProofs = selectPendingProofsCount(state);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Development Simulation Console"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] bg-white/95 backdrop-blur-2xl rounded-3xl border border-white shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-[#9D2558] to-[#550C2C] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/15 backdrop-blur-md flex items-center justify-center border border-white/20">
              <Database className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold leading-tight">Batch 2 State & Calculation Engine Diagnostics</h2>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/20 text-white">
                  Dev Only
                </span>
              </div>
              <p className="text-xs text-white/80 mt-0.5">
                Deterministic integer paisa financial reconciliation and simulation clock controls
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-full text-white/80 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 text-xs sm:text-sm">
          {/* Status notification toast if active */}
          {statusMessage && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>{statusMessage}</span>
            </div>
          )}

          {/* 1. Simulation Date Controls */}
          <div className="p-4 rounded-2xl bg-[#FDF2F5] border border-[#FCE8EC]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#B82E69]" />
                <span className="font-bold text-[#18191B] text-sm">Centralized Simulation Clock:</span>
                <span className="font-mono font-bold text-sm text-[#9D2558] px-2.5 py-0.5 rounded-md bg-white border border-[#FCE8EC]">
                  {state.simulationSettings.currentDate}
                </span>
                <span className="text-[11px] text-[#78616C]">(Asia/Karachi)</span>
              </div>

              <div className="flex items-center flex-wrap gap-2">
                <button
                  onClick={() => {
                    advanceDemoDays(1);
                    showStatus('Advanced simulation clock by +1 day.');
                  }}
                  className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-white border border-slate-200 hover:bg-[#FDF2F5] hover:text-[#B82E69] transition-all cursor-pointer"
                >
                  +1 Day
                </button>
                <button
                  onClick={() => {
                    advanceDemoDays(7);
                    showStatus('Advanced simulation clock by +7 days.');
                  }}
                  className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-white border border-slate-200 hover:bg-[#FDF2F5] hover:text-[#B82E69] transition-all cursor-pointer"
                >
                  +7 Days
                </button>
                <button
                  onClick={() => {
                    setDemoDate('2026-11-15');
                    showStatus('Advanced clock to next renewal milestone: 15 Nov 2026.');
                  }}
                  className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-white border border-slate-200 hover:bg-[#FDF2F5] hover:text-[#B82E69] transition-all cursor-pointer"
                >
                  To Next Renewal (15 Nov)
                </button>
                <button
                  onClick={() => {
                    setDemoDate(state.simulationSettings.baselineDate);
                    showStatus('Reset clock to baseline date: 02 Nov 2026.');
                  }}
                  className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 transition-all cursor-pointer flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset Date
                </button>
              </div>
            </div>
          </div>

          {/* 2. Deterministic Financial Reconciliation Grid */}
          <div>
            <h3 className="text-xs font-bold text-[#18191B] uppercase tracking-wider mb-3 flex items-center gap-2">
              <Wallet className="w-4 h-4 text-[#B82E69]" />
              Integer Paisa Mathematical Reconciliation (Safe Integer Arithmetic)
            </h3>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-[11px] text-[#78616C] font-medium block">Contracted MRR</span>
                <span className="text-base font-bold text-[#18191B] tabular-numbers mt-1 block">
                  {formatPKR(mrrPaisa)}
                </span>
                <span className="text-[10px] text-[#A38D98] font-mono">{mrrPaisa} paisa</span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-[11px] text-[#78616C] font-medium block">Annual Run-Rate (ARR)</span>
                <span className="text-base font-bold text-[#18191B] tabular-numbers mt-1 block">
                  {formatPKR(arrPaisa)}
                </span>
                <span className="text-[10px] text-[#A38D98] font-mono">{arrPaisa} paisa</span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-[11px] text-[#78616C] font-medium block">Cleared Collections</span>
                <span className="text-base font-bold text-emerald-700 tabular-numbers mt-1 block">
                  {formatPKR(collectionsPaisa)}
                </span>
                <span className="text-[10px] text-[#A38D98] font-mono">{collectionsPaisa} paisa</span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-[11px] text-[#78616C] font-medium block">Outstanding Receivables</span>
                <span className="text-base font-bold text-amber-700 tabular-numbers mt-1 block">
                  {formatPKR(receivablesPaisa)}
                </span>
                <span className="text-[10px] text-[#A38D98] font-mono">{receivablesPaisa} paisa</span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-[11px] text-[#78616C] font-medium block">Customer Advances</span>
                <span className="text-base font-bold text-sky-700 tabular-numbers mt-1 block">
                  {formatPKR(advancesPaisa)}
                </span>
                <span className="text-[10px] text-[#A38D98] font-mono">Unapplied: {advancesPaisa} paisa</span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-[11px] text-[#78616C] font-medium block">Company Account Balances</span>
                <span className="text-base font-bold text-[#18191B] tabular-numbers mt-1 block">
                  {formatPKR(accountBalancesPaisa)}
                </span>
                <span className="text-[10px] text-[#A38D98] font-mono">Across 5 Accounts</span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-[11px] text-[#78616C] font-medium block">Total Cleared Collections</span>
                <span className="text-base font-bold text-emerald-700 tabular-numbers mt-1 block">
                  {formatPKR(collectionsPaisa)}
                </span>
                <span className="text-[10px] text-[#A38D98] font-mono">Realized Inflows</span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-[11px] text-[#78616C] font-medium block">Lost MRR (Cancelled)</span>
                <span className="text-base font-bold text-rose-800 tabular-numbers mt-1 block">
                  {formatPKR(lostMrrPaisa)}
                </span>
                <span className="text-[10px] text-emerald-700 font-medium">Excluded from P&L</span>
              </div>
            </div>
          </div>

          {/* 3. Tenant Fleet Status Reconciliation */}
          <div>
            <h3 className="text-xs font-bold text-[#18191B] uppercase tracking-wider mb-2 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#B82E69]" />
              8 Deterministic Seed Scenarios (Client Fleet)
            </h3>

            <div className="overflow-x-auto rounded-xl border border-slate-200/80">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-[#55424E] border-b border-slate-200 font-semibold">
                    <th className="p-2.5">Salon Name & Slug</th>
                    <th className="p-2.5">Plan & Monthly Fee</th>
                    <th className="p-2.5">Contract Status</th>
                    <th className="p-2.5">Scenario Verification Purpose</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {state.tenants.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50/70">
                      <td className="p-2.5">
                        <span className="font-bold text-[#18191B] block">{t.name}</span>
                        <span className="text-[10px] font-mono text-[#78616C]">/{t.slug}</span>
                      </td>
                      <td className="p-2.5">
                        <span className="font-semibold text-[#18191B]">{t.contractPlanCode}</span>
                        <span className="block text-[11px] text-[#9D2558] tabular-numbers font-medium">
                          {formatPKR(t.contractMonthlyPaisa)}
                        </span>
                      </td>
                      <td className="p-2.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            t.status === 'ACTIVE'
                              ? 'bg-emerald-50 text-emerald-700'
                              : t.status === 'PAST_DUE'
                              ? 'bg-amber-50 text-amber-700'
                              : t.status === 'SUSPENDED'
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {t.status}
                        </span>
                      </td>
                      <td className="p-2.5 text-[#55424E] text-xs">
                        {t.id === 'tnt-basic-01' && '1. Active Basic with fully paid current invoice'}
                        {t.id === 'tnt-std-02' && '2. Active Standard with partially paid invoice'}
                        {t.id === 'tnt-pro-03' && '3. Active Pro with 1 extra branch (PKR 7,500 + 2,000)'}
                        {t.id === 'tnt-grace-04' && '4. Overdue invoice with active 3-day grace period'}
                        {t.id === 'tnt-susp-05' && '5. Suspended salon with outstanding receivables'}
                        {t.id === 'tnt-adv-06' && '6. 12-month advance payment allocation (PKR 66,000)'}
                        {t.id === 'tnt-custom-07' && '7. Custom 15th-to-1st initial period proration (16 days)'}
                        {t.id === 'tnt-canc-08' && '8. Cancelled salon contributing to Lost MRR'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 4. One-Click Interactive Test Actions */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/90 space-y-3">
            <h4 className="text-xs font-bold text-[#18191B] uppercase tracking-wider flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 text-[#B82E69]" />
              Simulation Action Triggers (Verify Reducer Integrity)
            </h4>

            <div className="flex flex-wrap items-center gap-2.5">
              {pendingProofs > 0 && (
                <button
                  onClick={() => {
                    const firstProof = state.paymentProofs.find((p) => p.status === 'PENDING_VERIFICATION');
                    if (firstProof) {
                      dispatch({
                        type: 'VERIFY_PAYMENT_PROOF',
                        payload: {
                          proofId: firstProof.id,
                          receivingAccountId: 'acc-meezan',
                          verifiedBy: 'Super Administrator',
                        },
                      });
                      showStatus(`Verified proof #${firstProof.id} for PKR ${firstProof.claimedAmountPaisa / 100}.`);
                    }
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#B82E69] text-white hover:bg-[#851C47] text-xs font-semibold shadow-xs cursor-pointer"
                >
                  Verify Next Payment Proof (1-Click)
                </button>
              )}

              <button
                onClick={() => {
                  dispatch({
                    type: 'TRANSFER_ACCOUNTS',
                    payload: {
                      fromAccountId: 'acc-meezan',
                      toAccountId: 'acc-cash',
                      amountPaisa: 500000,
                      reason: 'Branch float replenishment',
                      actor: 'Super Administrator',
                    },
                  });
                  showStatus('Transferred PKR 5,000 from Meezan to Cash Drawer (Non-revenue asset movement).');
                }}
                className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-[#18191B] hover:bg-[#FDF2F5] text-xs font-semibold shadow-2xs cursor-pointer"
              >
                Test Bank-to-Cash Transfer (PKR 5,000)
              </button>

              <button
                onClick={() => {
                  resetDemoData();
                  showStatus('Reset state to clean deterministic baseline seed.');
                }}
                className="px-3 py-1.5 rounded-xl bg-rose-100 text-rose-800 hover:bg-rose-200 text-xs font-semibold cursor-pointer ml-auto flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset All Demo Data to Baseline
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-slate-50 border-t border-slate-200/80 flex items-center justify-between text-xs text-[#78616C]">
          <span>SalonSys SaaS Platform Engine · Pure Frontend Deterministic Architecture</span>
          <SecondaryButton variant="outline" onClick={onClose}>
            Close Console
          </SecondaryButton>
        </div>
      </div>
    </div>
  );
};
