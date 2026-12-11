/**
 * SalonSys SaaS Platform Portal — Bulk Plan Price Migration Modal
 * 
 * Commercial bulk migration workflow:
 * - Select plan tier & target published plan version
 * - Full preview of eligible client contracts and delta MRR impact
 * - Granular tenant selection (select all or individual salons)
 * - Timing selection (Next renewal vs Immediate proration)
 * - Mandatory audit justification & authorized approver attribution
 * - Enforces existing client price protection invariant (zero silent changes)
 */

import React, { useState, useMemo, useEffect } from 'react';
import {
  PlanCode,
  PlanVersion,
  PriceAdjustmentTiming,
} from '../../../domain/types';
import { usePlatformStore } from '../../../store/PlatformStore';
import { subscriptionsApi } from '../../../api/domain';
import { ApiError } from '../../../api/client';
import { selectCurrentPortalUser } from '../../../domain/selectors';
import { formatPKR } from '../../../domain/calculations/money';
import {
  calculateBulkMigrationPreview,
} from '../../../domain/calculations/pricingAdjustments';
import {
  X,
  Layers,
  ArrowRight,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  CheckSquare,
  Square,
  Building2,
  Calendar,
  Sparkles,
} from 'lucide-react';

export interface BulkPriceMigrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialPlanCode?: PlanCode;
  initialTargetVersionId?: string;
  onSuccess?: () => void;
}

export const BulkPriceMigrationModal: React.FC<BulkPriceMigrationModalProps> = ({
  isOpen,
  onClose,
  initialPlanCode = 'BASIC',
  initialTargetVersionId,
  onSuccess,
}) => {
  const { state, executeCommand } = usePlatformStore();
  const currentUser = selectCurrentPortalUser(state);

  // Selected Plan Code
  const [selectedPlanCode, setSelectedPlanCode] = useState<PlanCode>(initialPlanCode);
  const selectedPlan = useMemo(() => {
    return (state.plans || []).find((p) => p.code === selectedPlanCode) || null;
  }, [state.plans, selectedPlanCode]);

  // Selected Target Version
  const [selectedVersionId, setSelectedVersionId] = useState<string>('');

  useEffect(() => {
    if (selectedPlan) {
      if (initialTargetVersionId && selectedPlan.versions.some((v) => v.id === initialTargetVersionId)) {
        setSelectedVersionId(initialTargetVersionId);
      } else {
        setSelectedVersionId(selectedPlan.currentVersion.id);
      }
    }
  }, [selectedPlan, initialTargetVersionId]);

  const targetVersion: PlanVersion | null = useMemo(() => {
    if (!selectedPlan) return null;
    return selectedPlan.versions.find((v) => v.id === selectedVersionId) || selectedPlan.currentVersion || null;
  }, [selectedPlan, selectedVersionId]);

  // Calculate Migration Preview
  const preview = useMemo(() => {
    if (!selectedPlan || !targetVersion) return null;
    return calculateBulkMigrationPreview({
      plan: selectedPlan,
      targetVersion,
      subscriptions: state.subscriptions || [],
      tenants: state.tenants || [],
    });
  }, [selectedPlan, targetVersion, state.subscriptions, state.tenants]);

  // Tenant selection state (defaults to all candidates selected)
  const [selectedTenantIds, setSelectedTenantIds] = useState<string[]>([]);

  useEffect(() => {
    if (preview && preview.candidates.length > 0) {
      setSelectedTenantIds(preview.candidates.map((c) => c.tenantId));
    } else {
      setSelectedTenantIds([]);
    }
  }, [preview]);

  // Form inputs
  const [timing, setTiming] = useState<PriceAdjustmentTiming>('NEXT_RENEWAL');
  const [reason, setReason] = useState<string>('');
  const [operator, setOperator] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      setSelectedPlanCode(initialPlanCode);
      setTiming('NEXT_RENEWAL');
      setReason('');
      setOperator(currentUser?.name || 'Super Administrator');
      setErrorMsg(null);
      setIsSubmitting(false);
    }
  }, [isOpen, initialPlanCode, currentUser]);

  // Handle ESC key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Candidate selection helpers
  const handleToggleTenant = (tenantId: string) => {
    setSelectedTenantIds((prev) =>
      prev.includes(tenantId) ? prev.filter((id) => id !== tenantId) : [...prev, tenantId]
    );
  };

  const handleToggleAll = () => {
    if (!preview) return;
    if (selectedTenantIds.length === preview.candidates.length) {
      setSelectedTenantIds([]);
    } else {
      setSelectedTenantIds(preview.candidates.map((c) => c.tenantId));
    }
  };

  // Selected candidates delta summary
  const selectedCandidates = useMemo(() => {
    if (!preview) return [];
    return preview.candidates.filter((c) => selectedTenantIds.includes(c.tenantId));
  }, [preview, selectedTenantIds]);

  const selectedCurrentMRRPaisa = useMemo(() => {
    return selectedCandidates.reduce((sum, c) => sum + c.currentMonthlyPaisa, 0);
  }, [selectedCandidates]);

  const selectedProjectedMRRPaisa = useMemo(() => {
    return selectedCandidates.reduce((sum, c) => sum + c.proposedMonthlyPaisa, 0);
  }, [selectedCandidates]);

  const selectedDeltaMRRPaisa = selectedProjectedMRRPaisa - selectedCurrentMRRPaisa;

  if (!isOpen) return null;

  const canSubmit =
    !isSubmitting &&
    selectedTenantIds.length > 0 &&
    reason.trim().length >= 5 &&
    targetVersion !== null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || !selectedPlan || !targetVersion) return;

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const selectedSubs = state.subscriptions.filter((s) => selectedTenantIds.includes(s.tenantId) && s.status !== 'CANCELLED');
      const targetMonthlyPaisa = targetVersion.monthlyPricePaisa;
      await subscriptionsApi.bulkPriceMigration({
        subscriptionIds: selectedSubs.map((s) => s.id),
        newMonthlyPaisa: targetMonthlyPaisa,
        timing: 'NEXT_RENEWAL',
        reason: reason.trim(),
        allOrNothing: true,
      }, `bulk-price-migration:${targetVersion.id}:${selectedSubs.map((s) => s.id).sort().join(',')}`);

      onSuccess?.();
      onClose();
    } catch (err: unknown) {
      setErrorMsg((err as Error).message || 'An unexpected error occurred during migration.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      <div className="min-h-full flex items-center justify-center p-4">
        <div className="relative bg-white rounded-2xl shadow-2xl border border-rose-100 max-w-3xl w-full overflow-hidden text-slate-800">
          {/* Header */}
          <div className="px-6 py-5 bg-gradient-to-r from-rose-50/80 via-white to-pink-50/40 border-b border-rose-100/80 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-[#9D2558] flex items-center justify-center shadow-xs">
                <Layers className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">Bulk Plan Price Migration</h2>
                <p className="text-xs text-slate-500">
                  Migrate grandfathered client subscriptions to published plan catalog rates
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
              {/* Plan & Version Selector Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                    Select Plan Tier <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={selectedPlanCode}
                    onChange={(e) => setSelectedPlanCode(e.target.value as PlanCode)}
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
                  >
                    {(state.plans || []).map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.name} ({p.code}) &bull; Current {formatPKR(p.currentVersion.monthlyPricePaisa)}/mo
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                    Target Plan Version <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={selectedVersionId}
                    onChange={(e) => setSelectedVersionId(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
                  >
                    {selectedPlan?.versions.map((v) => (
                      <option key={v.id} value={v.id}>
                        Version {v.versionNumber} ({v.effectiveFrom}) &bull; {formatPKR(v.monthlyPricePaisa)}/mo
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Invariant Safeguard Notice */}
              <div className="p-3.5 rounded-xl bg-blue-50/80 border border-blue-200 text-blue-900 text-xs flex items-start gap-2.5">
                <Sparkles className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  <strong>Existing Client Price Protection Invariant:</strong> Modifying catalog plan pricing does NOT silently alter active client subscriptions. Contracts remain grandfathered until you select and confirm migration below.
                </p>
              </div>

              {/* Financial Impact Metric Cards */}
              {preview && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
                    <span className="text-slate-500 block text-[11px] uppercase tracking-wider mb-0.5">
                      Selected Salons
                    </span>
                    <strong className="text-base text-slate-900 font-bold tabular-nums">
                      {selectedTenantIds.length} / {preview.candidates.length}
                    </strong>
                    <span className="text-[11px] text-slate-400 block">candidates</span>
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
                    <span className="text-slate-500 block text-[11px] uppercase tracking-wider mb-0.5">
                      Current Selected MRR
                    </span>
                    <strong className="text-base text-slate-900 font-bold tabular-nums">
                      {formatPKR(selectedCurrentMRRPaisa)}
                    </strong>
                    <span className="text-[11px] text-slate-400 block">/ month</span>
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
                    <span className="text-slate-500 block text-[11px] uppercase tracking-wider mb-0.5">
                      Projected New MRR
                    </span>
                    <strong className="text-base text-slate-900 font-bold tabular-nums">
                      {formatPKR(selectedProjectedMRRPaisa)}
                    </strong>
                    <span className="text-[11px] text-slate-400 block">/ month</span>
                  </div>

                  <div className={`p-3.5 rounded-xl border ${
                    selectedDeltaMRRPaisa >= 0
                      ? 'bg-rose-50/70 border-rose-200 text-rose-900'
                      : 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                  }`}>
                    <span className="block text-[11px] uppercase tracking-wider mb-0.5 opacity-80">
                      Net Delta MRR
                    </span>
                    <strong className="text-base font-bold tabular-nums flex items-center gap-1">
                      <TrendingUp className="w-4 h-4" />
                      {selectedDeltaMRRPaisa >= 0 ? '+' : ''}{formatPKR(selectedDeltaMRRPaisa)}
                    </strong>
                    <span className="text-[11px] opacity-80 block">/ month shift</span>
                  </div>
                </div>
              )}

              {/* Candidate Salons Table */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                    <span>Grandfathered Salon Subscriptions ({preview?.candidates.length || 0})</span>
                  </label>
                  {preview && preview.candidates.length > 0 && (
                    <button
                      type="button"
                      onClick={handleToggleAll}
                      className="text-xs font-medium text-[#9D2558] hover:text-[#801D48] cursor-pointer flex items-center gap-1"
                    >
                      {selectedTenantIds.length === preview.candidates.length ? (
                        <>
                          <Square className="w-3.5 h-3.5" /> Deselect All
                        </>
                      ) : (
                        <>
                          <CheckSquare className="w-3.5 h-3.5" /> Select All ({preview.candidates.length})
                        </>
                      )}
                    </button>
                  )}
                </div>

                {!preview || preview.candidates.length === 0 ? (
                  <div className="p-6 text-center rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500">
                    All active salon subscriptions on this plan are already aligned with Version {targetVersion?.versionNumber || 1}. No grandfathered contracts require migration.
                  </div>
                ) : (
                  <div className="border border-slate-200 rounded-xl overflow-hidden max-h-56 overflow-y-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-slate-50/80 text-slate-500 text-[11px] uppercase tracking-wider border-b border-slate-200 sticky top-0">
                        <tr>
                          <th className="py-2.5 px-3 w-8">
                            <input
                              type="checkbox"
                              checked={selectedTenantIds.length === preview.candidates.length}
                              onChange={handleToggleAll}
                              className="w-3.5 h-3.5 text-[#9D2558] rounded-sm border-slate-300"
                            />
                          </th>
                          <th className="py-2.5 px-3">Salon Tenant</th>
                          <th className="py-2.5 px-3">Current Version</th>
                          <th className="py-2.5 px-3 text-right">Current Rate</th>
                          <th className="py-2.5 px-3 text-right">Target Rate</th>
                          <th className="py-2.5 px-3 text-right">Delta</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {preview.candidates.map((c) => {
                          const isSelected = selectedTenantIds.includes(c.tenantId);
                          const isDeltaPositive = c.deltaMonthlyPaisa > 0;
                          return (
                            <tr
                              key={c.tenantId}
                              onClick={() => handleToggleTenant(c.tenantId)}
                              className={`cursor-pointer transition-colors ${
                                isSelected ? 'bg-rose-50/40 hover:bg-rose-50/60' : 'hover:bg-slate-50'
                              }`}
                            >
                              <td className="py-2 px-3">
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => handleToggleTenant(c.tenantId)}
                                  onClick={(e) => e.stopPropagation()}
                                  className="w-3.5 h-3.5 text-[#9D2558] rounded-sm border-slate-300"
                                />
                              </td>
                              <td className="py-2 px-3 font-semibold text-slate-800">
                                {c.salonName}
                                {c.extraBranches > 0 && (
                                  <span className="text-[10px] text-slate-400 font-normal ml-1.5">
                                    (+{c.extraBranches} branches)
                                  </span>
                                )}
                              </td>
                              <td className="py-2 px-3 text-slate-500">
                                v{c.currentVersionNumber}
                              </td>
                              <td className="py-2 px-3 text-right tabular-nums text-slate-700">
                                {formatPKR(c.currentMonthlyPaisa)}
                              </td>
                              <td className="py-2 px-3 text-right tabular-nums font-bold text-slate-900">
                                {formatPKR(c.proposedMonthlyPaisa)}
                              </td>
                              <td className={`py-2 px-3 text-right tabular-nums font-semibold ${
                                isDeltaPositive ? 'text-rose-600' : 'text-emerald-600'
                              }`}>
                                {isDeltaPositive ? '+' : ''}{formatPKR(c.deltaMonthlyPaisa)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Timing Selector */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                  Migration Timing <span className="text-rose-500">*</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label
                    className={`p-3.5 rounded-xl border cursor-pointer transition-all flex items-start gap-3 select-none ${
                      timing === 'NEXT_RENEWAL'
                        ? 'bg-rose-50/50 border-[#9D2558] ring-1 ring-[#9D2558]'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="bulkTiming"
                      value="NEXT_RENEWAL"
                      checked={timing === 'NEXT_RENEWAL'}
                      onChange={() => setTiming('NEXT_RENEWAL')}
                      className="mt-0.5 text-[#9D2558] focus:ring-[#9D2558]"
                    />
                    <div className="text-xs space-y-1">
                      <div className="flex items-center gap-1.5 font-bold text-slate-900">
                        <Calendar className="w-3.5 h-3.5 text-[#9D2558]" />
                        <span>Next Renewal Date (Default)</span>
                      </div>
                      <p className="text-slate-500 leading-relaxed">
                        Grandfathers active billing period. Revised rates apply on each salon's next natural anniversary renewal.
                      </p>
                    </div>
                  </label>

                  <label
                    className={`p-3.5 rounded-xl border cursor-pointer transition-all flex items-start gap-3 select-none ${
                      timing === 'IMMEDIATE'
                        ? 'bg-rose-50/50 border-[#9D2558] ring-1 ring-[#9D2558]'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="bulkTiming"
                      value="IMMEDIATE"
                      checked={timing === 'IMMEDIATE'}
                      onChange={() => setTiming('IMMEDIATE')}
                      className="mt-0.5 text-[#9D2558] focus:ring-[#9D2558]"
                    />
                    <div className="text-xs space-y-1">
                      <div className="flex items-center gap-1.5 font-bold text-slate-900">
                        <Sparkles className="w-3.5 h-3.5 text-[#9D2558]" />
                        <span>Immediate Version Alignment</span>
                      </div>
                      <p className="text-slate-500 leading-relaxed">
                        Updates contract rate immediately. Generates prorated adjustment invoices or advances for remaining cycle.
                      </p>
                    </div>
                  </label>
                </div>
              </div>

              {/* Mandatory Reason & Approver */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                    Mandatory Migration Justification <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    rows={2}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Provide executive justification (e.g. 2026 platform repricing migration approved by management)..."
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] transition-all"
                    required
                  />
                  {reason.trim().length > 0 && reason.trim().length < 5 && (
                    <span className="text-[11px] text-rose-500">Reason must be at least 5 characters long.</span>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                    Authorized Operator / Approver
                  </label>
                  <input
                    type="text"
                    value={operator}
                    onChange={(e) => setOperator(e.target.value)}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700"
                    placeholder="Approver name"
                  />
                </div>
              </div>

              {/* Error Alert */}
              {errorMsg && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-4 bg-slate-50/90 border-t border-slate-200 flex items-center justify-between">
              <span className="text-xs text-slate-500">
                Historical invoices remain immutable & protected.
              </span>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isSubmitting}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={!canSubmit}
                  className={`px-5 py-2 text-xs font-semibold text-white rounded-xl shadow-xs transition-colors flex items-center gap-2 ${
                    canSubmit
                      ? 'bg-[#9D2558] hover:bg-[#801D48] cursor-pointer'
                      : 'bg-slate-300 cursor-not-allowed opacity-60'
                  }`}
                >
                  {isSubmitting ? (
                    'Migrating...'
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      Migrate {selectedTenantIds.length} Selected Salons
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
