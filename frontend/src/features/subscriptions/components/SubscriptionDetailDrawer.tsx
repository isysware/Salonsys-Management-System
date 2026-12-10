/**
 * SalonSys SaaS Platform Portal — Subscription Detail Drawer
 * 
 * Slide-over drawer displaying complete commercial contract details,
 * contracted pricing snapshot, billing anchors, service coverage period,
 * extra branch add-ons, and linked invoice history for a selected subscription.
 */

import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Subscription, Tenant, PlanVersion, Invoice, SubscriptionLifecycleActionType } from '../../../domain/types';
import { usePlatformStore } from '../../../store/PlatformStore';
import {
  getTenantEffectiveLifecycleStatus,
  selectTenantInvoices,
} from '../../../domain/selectors';
import { formatPKR } from '../../../domain/calculations/money';
import { formatDisplayDate, calculateDaysRemaining } from '../../../domain/calculations/dates';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { GenerateRenewalInvoiceModal } from './GenerateRenewalInvoiceModal';
import { SubscriptionLifecycleModal } from './SubscriptionLifecycleModal';
import { PlanChangeModal } from './PlanChangeModal';
import { SubscriptionPriceHistoryCard } from './SubscriptionPriceHistoryCard';
import { ChangeSubscriptionPriceModal } from './ChangeSubscriptionPriceModal';
import {
  X,
  Building2,
  Calendar,
  Layers,
  Clock,
  ShieldCheck,
  Receipt,
  ExternalLink,
  Store,
  RefreshCw,
  AlertTriangle,
  FileCheck2,
  Phone,
  Mail,
  User,
  PauseCircle,
  PlayCircle,
  XCircle,
  Lock,
  Unlock,
  Tag,
} from 'lucide-react';

export interface SubscriptionDetailDrawerProps {
  subscription: Subscription | null;
  isOpen: boolean;
  onClose: () => void;
}

export const SubscriptionDetailDrawer: React.FC<SubscriptionDetailDrawerProps> = ({
  subscription,
  isOpen,
  onClose,
}) => {
  const navigate = useNavigate();
  const { state } = usePlatformStore();
  const currentDate = state.simulationSettings?.currentDate || '2026-11-02';
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
  const [isLifecycleModalOpen, setIsLifecycleModalOpen] = useState(false);
  const [lifecycleAction, setLifecycleAction] = useState<SubscriptionLifecycleActionType>('GRANT_GRACE');
  const [isPlanChangeModalOpen, setIsPlanChangeModalOpen] = useState(false);
  const [isPriceModalOpen, setIsPriceModalOpen] = useState(false);

  const handleOpenLifecycleModal = (action: SubscriptionLifecycleActionType) => {
    setLifecycleAction(action);
    setIsLifecycleModalOpen(true);
  };

  // Handle ESC key to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !subscription) return null;

  const tenant = (state.tenants || []).find((t) => t.id === subscription.tenantId);
  const plan = (state.plans || []).find((p) => p.code === subscription.planCode);
  const planVersion = plan?.versions.find((v) => v.id === subscription.planVersionId) || plan?.currentVersion;
  const effectiveStatus = tenant
    ? getTenantEffectiveLifecycleStatus(state, tenant.id, currentDate)
    : subscription.status;
  const daysRemaining = calculateDaysRemaining(subscription.currentPeriodEnd, currentDate);
  const isOverdue = daysRemaining < 0;

  const tenantInvoices: Invoice[] = tenant ? selectTenantInvoices(state, tenant.id) : [];

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-slate-900/40 backdrop-blur-xs transition-opacity duration-300"
        onClick={onClose}
      />

      <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
        <div className="w-screen max-w-xl bg-white/95 backdrop-blur-2xl shadow-2xl border-l border-white/80 flex flex-col transform transition-transform duration-300 ease-in-out">
          {/* Header */}
          <div className="p-6 border-b border-slate-100 bg-linear-to-r from-rose-50/50 via-white to-transparent">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#9D2558]/10 text-[#9D2558] flex items-center justify-center shrink-0">
                  <FileCheck2 className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-bold text-slate-900">Subscription Contract</h2>
                    <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-semibold">
                      {subscription.id}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Contracted agreement terms, recurring billing schedule &amp; linked invoices.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100/80 transition-colors cursor-pointer"
                aria-label="Close drawer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Drawer Body */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Salon Client Profile Strip */}
            {tenant ? (
              <div className="p-4 rounded-2xl bg-white/80 border border-slate-200/80 shadow-2xs space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-linear-to-br from-[#9D2558] to-[#750D35] text-white flex items-center justify-center font-bold text-xs">
                      {tenant.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <div className="font-bold text-slate-900 text-sm">{tenant.name}</div>
                      <div className="text-xs font-mono text-slate-500">salonsys.pk/{tenant.slug}</div>
                    </div>
                  </div>
                  <StatusBadge status={effectiveStatus} size="sm" />
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-xs text-slate-600">
                  <div className="flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-slate-400" />
                    <span className="truncate">{tenant.owner?.name || 'Owner'}</span>
                  </div>
                  <div className="flex items-center gap-1.5 font-mono text-[11px]">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    <span>{tenant.owner?.phone || '—'}</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-amber-50 text-amber-800 text-xs font-medium border border-amber-200">
                Salon client entity not found for tenant ID: {subscription.tenantId}
              </div>
            )}

            {/* Contract Key Metrics Ribbon */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl bg-linear-to-br from-rose-50/50 to-white border border-rose-100 space-y-0.5">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Contracted Rate</span>
                <div className="text-base font-bold text-[#9D2558] font-mono tabular-nums">
                  {formatPKR(subscription.contractMonthlyPaisa)}
                </div>
                <span className="text-[10px] text-slate-500">
                  {subscription.billingCycle === 'ANNUAL' ? 'Monthly equivalent' : 'per month'}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-200 space-y-0.5">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Plan Tier</span>
                <div className="text-base font-bold text-slate-900">{subscription.planCode}</div>
                <span className="text-[10px] font-mono text-slate-500">
                  {planVersion ? `v${planVersion.versionNumber}.0` : 'Current version'}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-200 space-y-0.5 sm:col-span-1 col-span-2">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Billing Cycle</span>
                <div className="text-base font-bold text-slate-900">{subscription.billingCycle}</div>
                <span className="text-[10px] text-slate-500">
                  {subscription.billingAnchorType.replace(/_/g, ' ')}
                </span>
              </div>
            </div>

            {/* Coverage Period & Renewal Timeline */}
            <div className="p-4 rounded-2xl bg-white/80 border border-slate-200/80 shadow-2xs space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#9D2558]" />
                  Service Period &amp; Renewal Timing
                </span>
                <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                  isOverdue ? 'bg-rose-100 text-rose-800' : 'bg-emerald-50 text-emerald-800'
                }`}>
                  {isOverdue ? `${Math.abs(daysRemaining)} days past due` : `Renews in ${daysRemaining} days`}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase block mb-0.5">Period Start</span>
                  <span className="font-mono text-slate-900 font-semibold">{formatDisplayDate(subscription.currentPeriodStart)}</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase block mb-0.5">Period End (Renewal Due)</span>
                  <span className="font-mono text-slate-900 font-semibold">{formatDisplayDate(subscription.currentPeriodEnd)}</span>
                </div>
                {subscription.graceUntil && (
                  <div className="col-span-2 p-2.5 rounded-xl bg-amber-50/80 border border-amber-200 text-amber-900 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <div>
                      <span className="font-bold">Grace Period Deadline:</span>{' '}
                      <span className="font-mono font-semibold">{formatDisplayDate(subscription.graceUntil)}</span>
                      <span className="text-[11px] block text-amber-700">Service active under grace policy; pending invoice payment.</span>
                    </div>
                  </div>
                )}
                {subscription.cancelledAt && (
                  <div className="col-span-2 p-2.5 rounded-xl bg-rose-50/80 border border-rose-200 text-rose-900 flex items-center gap-2">
                    <X className="w-4 h-4 text-rose-600 shrink-0" />
                    <div>
                      <span className="font-bold">Contract Cancelled:</span>{' '}
                      <span className="font-mono font-semibold">{formatDisplayDate(subscription.cancelledAt)}</span>
                      <span className="text-[11px] block text-rose-700">Account de-provisioned; removed from active MRR.</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Commercial Terms & Branch Breakdown */}
            <div className="p-4 rounded-2xl bg-white/80 border border-slate-200/80 shadow-2xs space-y-3">
              <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5 pb-2 border-b border-slate-100">
                <Layers className="w-3.5 h-3.5 text-[#9D2558]" />
                Contract Commercial Snapshot
              </span>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between text-slate-600">
                  <span>Base Plan Subscription</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {formatPKR(planVersion ? planVersion.monthlyPricePaisa : 0)} / mo
                  </span>
                </div>

                <div className="flex items-center justify-between text-slate-600">
                  <span>Branch Locations</span>
                  <span className="font-semibold text-slate-900">
                    {tenant ? `${tenant.branchesCount || tenant.branches?.length || 1} Total` : '1 Branch'}
                    {subscription.extraBranches > 0 && (
                      <span className="text-[#9D2558] font-mono ml-1.5">
                        (+{subscription.extraBranches} extra branch @ {formatPKR(planVersion?.extraBranchMonthlyPricePaisa || 0)})
                      </span>
                    )}
                  </span>
                </div>

                <div className="flex items-center justify-between text-slate-600">
                  <span>Auto-Renewal Enabled</span>
                  <span className={`font-semibold ${subscription.autoRenew ? 'text-emerald-700' : 'text-slate-500'}`}>
                    {subscription.autoRenew ? 'Yes (Automatic)' : 'No (Manual)'}
                  </span>
                </div>

                {subscription.manualHold && (
                  <div className="flex items-center justify-between text-amber-700 font-semibold bg-amber-50/50 px-2 py-1 rounded-md">
                    <span>Manual Protection Hold</span>
                    <span>Active (Protected from auto-suspension)</span>
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-slate-100 font-bold">
                  <span className="text-slate-900">Contracted Run-Rate (MRR)</span>
                  <span className="font-mono text-[#9D2558] text-sm tabular-nums">
                    {formatPKR(subscription.contractMonthlyPaisa)}
                  </span>
                </div>

                {subscription.scheduledPlanCode && (
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center justify-between mt-2">
                    <div>
                      <span className="font-bold block">Scheduled Plan Change: {subscription.scheduledPlanCode}</span>
                      <span className="text-[11px] text-amber-700">
                        Effective on next renewal ({formatDisplayDate(subscription.scheduledEffectiveDate || subscription.currentPeriodEnd)})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsPlanChangeModalOpen(true)}
                      className="text-[11px] font-bold text-amber-800 underline hover:text-amber-900 cursor-pointer"
                    >
                      Manage
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Lifecycle & Access Controls Card */}
            <div className="p-4 rounded-2xl bg-white/80 border border-slate-200/80 shadow-2xs space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <RefreshCw className="w-3.5 h-3.5 text-[#9D2558]" />
                  Lifecycle &amp; Access Controls
                </span>
                <span className="text-[10px] font-mono text-slate-400">
                  Sim Date: {currentDate}
                </span>
              </div>

              {/* Status and Protection Tags */}
              <div className="flex items-center gap-2 flex-wrap">
                <StatusBadge status={effectiveStatus} size="sm" />
                {subscription.manualHold && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 border border-amber-200 inline-flex items-center gap-1">
                    <Lock className="w-3 h-3" />
                    <span>Protected Hold Active</span>
                  </span>
                )}
                {subscription.isManualOverride && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 inline-flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" />
                    <span>Admin Override Active</span>
                  </span>
                )}
              </div>

              {/* Action Buttons Grid */}
              <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                {/* 1. Grace Period */}
                <button
                  type="button"
                  onClick={() => handleOpenLifecycleModal('GRANT_GRACE')}
                  disabled={subscription.status === 'CANCELLED'}
                  className="p-2 rounded-xl bg-slate-50 hover:bg-rose-50 hover:text-[#9D2558] border border-slate-200 text-slate-700 text-left font-bold transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Clock className="w-3.5 h-3.5 text-[#9D2558] shrink-0" />
                  <span>Grant / Extend Grace</span>
                </button>

                {/* 2. Manual Hold */}
                <button
                  type="button"
                  onClick={() => handleOpenLifecycleModal('TOGGLE_HOLD')}
                  className="p-2 rounded-xl bg-slate-50 hover:bg-amber-50 hover:text-amber-800 border border-slate-200 text-slate-700 text-left font-bold transition-all cursor-pointer flex items-center gap-1.5"
                >
                  {subscription.manualHold ? (
                    <Unlock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  )}
                  <span>{subscription.manualHold ? 'Release Hold' : 'Manual Hold'}</span>
                </button>

                {/* 3. Mark Past Due */}
                <button
                  type="button"
                  onClick={() => handleOpenLifecycleModal('SET_PAST_DUE')}
                  disabled={subscription.status === 'CANCELLED'}
                  className="p-2 rounded-xl bg-slate-50 hover:bg-amber-50 hover:text-amber-800 border border-slate-200 text-slate-700 text-left font-bold transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>Mark Past Due</span>
                </button>

                {/* 4. Suspend / Reactivate */}
                {subscription.status === 'SUSPENDED' ? (
                  <button
                    type="button"
                    onClick={() => handleOpenLifecycleModal('REACTIVATE')}
                    className="p-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-left font-bold transition-all cursor-pointer flex items-center gap-1.5"
                  >
                    <PlayCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>Reactivate Service</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleOpenLifecycleModal('SUSPEND')}
                    disabled={subscription.status === 'CANCELLED'}
                    className="p-2 rounded-xl bg-slate-50 hover:bg-rose-50 hover:text-rose-700 border border-slate-200 text-slate-700 text-left font-bold transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <PauseCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                    <span>Suspend Service</span>
                  </button>
                )}

                {/* 5. Adjust Contract Price */}
                <button
                  type="button"
                  onClick={() => setIsPriceModalOpen(true)}
                  disabled={subscription.status === 'CANCELLED'}
                  className="col-span-2 p-2 rounded-xl bg-rose-50/70 hover:bg-rose-100/80 text-[#9D2558] border border-rose-200 text-left font-bold transition-all cursor-pointer flex items-center justify-between disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <span className="flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-[#9D2558] shrink-0" />
                    <span>Adjust Contract Price &amp; Discounts</span>
                  </span>
                  <span className="text-[10px] text-slate-500 font-normal">Immediate or Next Renewal</span>
                </button>

                {/* 6. Cancel Contract */}
                <button
                  type="button"
                  onClick={() => handleOpenLifecycleModal('CANCEL')}
                  disabled={subscription.status === 'CANCELLED'}
                  className="col-span-2 p-2 rounded-xl bg-slate-50 hover:bg-slate-900 hover:text-white border border-slate-200 text-slate-600 text-left font-bold transition-all cursor-pointer flex items-center justify-between disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <span className="flex items-center gap-1.5">
                    <XCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                    <span>Cancel Subscription Agreement</span>
                  </span>
                  <span className="text-[10px] text-slate-400">Irreversible</span>
                </button>
              </div>
            </div>

            {/* Commercial Pricing & History Card */}
            <SubscriptionPriceHistoryCard
              subscription={subscription}
              currentDate={currentDate}
              onOpenAdjustModal={() => setIsPriceModalOpen(true)}
            />

            {/* Linked Tenant Invoices */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <Receipt className="w-3.5 h-3.5 text-[#9D2558]" />
                  Linked Invoices ({tenantInvoices.length})
                </span>
                {tenant && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      navigate(`/tenants/${tenant.id}`);
                    }}
                    className="text-[11px] font-semibold text-[#9D2558] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>View all invoices in profile</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                )}
              </div>

              {tenantInvoices.length === 0 ? (
                <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200 text-center text-xs text-slate-500">
                  No invoices recorded for this tenant yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {tenantInvoices.map((inv) => (
                    <div
                      key={inv.id}
                      className="p-3 rounded-xl bg-white/80 border border-slate-200/80 hover:border-[#9D2558]/30 transition-all flex items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900">{inv.invoiceNumber}</span>
                          <StatusBadge status={inv.status} size="sm" />
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          Issued: {formatDisplayDate(inv.issueDate)} • Due: {formatDisplayDate(inv.dueDate)}
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="font-mono font-bold text-slate-900 tabular-nums">
                          {formatPKR(inv.totalPaisa)}
                        </div>
                        {inv.outstandingPaisa > 0 ? (
                          <div className="text-[10px] font-mono text-rose-600 font-semibold">
                            Open: {formatPKR(inv.outstandingPaisa)}
                          </div>
                        ) : (
                          <div className="text-[10px] font-mono text-emerald-600 font-semibold">
                            Fully Paid
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Drawer Footer */}
          <div className="p-4 border-t border-slate-100 bg-slate-50/80 flex items-center justify-between gap-2 flex-wrap">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl text-slate-600 hover:text-slate-900 text-xs font-semibold cursor-pointer"
            >
              Close
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsPlanChangeModalOpen(true)}
                disabled={subscription.status === 'CANCELLED'}
                className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:text-[#9D2558] hover:bg-rose-50 text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Layers className="w-3.5 h-3.5 text-[#9D2558]" />
                <span>Upgrade / Downgrade</span>
              </button>
              <button
                type="button"
                onClick={() => setIsInvoiceModalOpen(true)}
                className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-[#9D2558] hover:bg-rose-50 hover:border-rose-200 text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer"
              >
                <Receipt className="w-3.5 h-3.5" />
                <span>Issue Renewal Invoice</span>
              </button>
              {tenant && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    navigate(`/tenants/${tenant.id}`);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-linear-to-r from-[#9D2558] to-[#750D35] hover:from-[#851C47] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm hover:shadow-md transition-all cursor-pointer"
                >
                  <span>Salon Profile</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Preview & Generate Renewal Invoice Modal */}
      <GenerateRenewalInvoiceModal
        subscription={subscription}
        isOpen={isInvoiceModalOpen}
        onClose={() => setIsInvoiceModalOpen(false)}
      />

      {/* Subscription Lifecycle Modal */}
      <SubscriptionLifecycleModal
        subscription={subscription}
        initialAction={lifecycleAction}
        isOpen={isLifecycleModalOpen}
        onClose={() => setIsLifecycleModalOpen(false)}
      />

      {/* Plan Upgrade / Downgrade Modal */}
      <PlanChangeModal
        subscription={subscription}
        isOpen={isPlanChangeModalOpen}
        onClose={() => setIsPlanChangeModalOpen(false)}
      />

      {/* Subscription Price Adjustment Modal */}
      <ChangeSubscriptionPriceModal
        subscription={subscription}
        isOpen={isPriceModalOpen}
        onClose={() => setIsPriceModalOpen(false)}
      />
    </div>
  );
};
