import { useSubmissionKey } from '../../api/useSubmissionKey';
/**
 * SalonSys SaaS Platform Portal — Generate Invoice & Renewal Billing Page
 * 
 * Central billing engine for single and batch recurring renewal invoice generation,
 * plan pricing calculations, custom discount application, advance liability consumption,
 * and duplicate billing prevention via natural billing keys.
 * 
 * Invariants:
 * 1. Setup fee is strictly 0 PKR on all recurring renewals (one-time setup fee is never repeated).
 * 2. Natural billing identity: (tenantId + purpose + periodStart + periodEnd) is unique. Duplicate generation is blocked.
 * 3. Issuing an invoice creates an Accounts Receivable asset and Revenue/Tax liability, without marking it paid.
 * 4. Applying customer advances offsets unapplied liability without duplicate cash entry.
 */

import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePlatformStore } from '../../store/PlatformStore';
import { invoicesApi, khataApi } from '../../api/finance';
import { ApiError } from '../../api/client';
import {
  calculateRenewalInvoicePreview,
  calculateNextRenewalPeriod,
  findDueRenewalSubscriptions,
} from '../../domain/calculations/renewalBilling';
import {
  selectTenantAvailableAdvancePaisa,
  selectTenantContractedPlanVersion,
  selectEffectiveCompanyProfile,
} from '../../domain/selectors';
import {
  formatPKR,
  rupeesToPaisa,
  paisaToRupees,
  addPaisa,
} from '../../domain/calculations/money';
import {
  formatDisplayDate,
  calculateDaysRemaining,
} from '../../domain/calculations/dates';
import { PrintInvoiceModal } from './components/PrintInvoiceModal';
import {
  Subscription,
  Tenant,
  Invoice,
  BillingCycle,
  PlanVersion,
} from '../../domain/types';
import {
  FileSpreadsheet,
  Receipt,
  Building2,
  Calendar,
  Clock,
  Sparkles,
  Percent,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ExternalLink,
  Printer,
  RotateCcw,
  ShieldCheck,
  ShieldAlert,
  Layers,
  Search,
  Zap,
  Users,
} from 'lucide-react';

export const GenerateInvoicePage: React.FC = () => {
  const navigate = useNavigate();
  const submissionKey = useSubmissionKey();
  const { state, executeCommand } = usePlatformStore();
  const currentDate = state.simulationSettings?.currentDate || '2026-11-02';

  // Mode: SINGLE vs BATCH
  const [activeTab, setActiveTab] = useState<'SINGLE' | 'BATCH'>('SINGLE');

  // Single Generator State
  const [selectedTenantId, setSelectedTenantId] = useState<string>('');
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('MONTHLY');
  const [customDiscountRupees, setCustomDiscountRupees] = useState<string>('');
  const [discountReason, setDiscountReason] = useState<string>('');
  const [applyAdvanceCredit, setApplyAdvanceCredit] = useState<boolean>(false);
  const [advanceAmountRupees, setAdvanceAmountRupees] = useState<string>('');
  const [singleIsSubmitting, setSingleIsSubmitting] = useState<boolean>(false);
  const [singleSuccessInvoice, setSingleSuccessInvoice] = useState<Invoice | null>(null);
  const [singleErrorMessage, setSingleErrorMessage] = useState<string | null>(null);

  // Batch Billing State
  const [leadTimeDays, setLeadTimeDays] = useState<number>(7);
  const [batchIsSubmitting, setBatchIsSubmitting] = useState<boolean>(false);
  const [batchSuccessReport, setBatchSuccessReport] = useState<{
    count: number;
    totalPaisa: number;
    invoices: Invoice[];
  } | null>(null);
  const [batchErrorMessage, setBatchErrorMessage] = useState<string | null>(null);

  // Print Modal
  const [printModalInvoice, setPrintModalInvoice] = useState<Invoice | null>(null);

  // Active tenant and subscription for single generation
  const selectedTenant = useMemo(() => {
    return state.tenants.find((t) => t.id === selectedTenantId) || null;
  }, [selectedTenantId, state.tenants]);

  const selectedSubscription = useMemo(() => {
    if (!selectedTenant) return null;
    return state.subscriptions.find((s) => s.tenantId === selectedTenant.id) || null;
  }, [selectedTenant, state.subscriptions]);

  const selectedPlanVersion = useMemo(() => {
    if (!selectedTenant) return null;
    return selectTenantContractedPlanVersion(state, selectedTenant.id);
  }, [selectedTenant, state]);

  // Customer advance for selected tenant
  const tenantAdvancePaisa = useMemo(() => {
    if (!selectedTenant) return 0;
    return selectTenantAvailableAdvancePaisa(state, selectedTenant.id);
  }, [selectedTenant, state]);

  // Single invoice calculation preview
  const singlePreview = useMemo(() => {
    if (!selectedTenant || !selectedSubscription || !selectedPlanVersion) {
      return null;
    }

    const discountPaisa = customDiscountRupees.trim()
      ? rupeesToPaisa(parseFloat(customDiscountRupees) || 0)
      : 0;

    return calculateRenewalInvoicePreview({
      subscription: selectedSubscription,
      tenant: selectedTenant,
      planVersion: selectedPlanVersion,
      existingInvoices: state.invoices,
      currentDate,
      billingCycle: billingCycle,
      customDiscountPaisa: discountPaisa,
      customDiscountReason: discountReason.trim() || undefined,
    });
  }, [
    selectedTenant,
    selectedSubscription,
    selectedPlanVersion,
    state.invoices,
    currentDate,
    billingCycle,
    customDiscountRupees,
    discountReason,
  ]);

  // Advance calculation for single invoice
  const effectiveAdvancePaisaToApply = useMemo(() => {
    if (!applyAdvanceCredit || !singlePreview) return 0;
    const requestedPaisa = advanceAmountRupees.trim()
      ? rupeesToPaisa(parseFloat(advanceAmountRupees) || 0)
      : tenantAdvancePaisa;
    return Math.min(requestedPaisa, tenantAdvancePaisa, singlePreview.totalPaisa);
  }, [applyAdvanceCredit, advanceAmountRupees, tenantAdvancePaisa, singlePreview]);

  // Batch due items
  const batchDueItems = useMemo(() => {
    return findDueRenewalSubscriptions(state, leadTimeDays);
  }, [state, leadTimeDays]);

  const batchTotalProjectedPaisa = useMemo(() => {
    return batchDueItems.reduce((sum, item) => sum + item.preview.totalPaisa, 0);
  }, [batchDueItems]);

  // Global KPIs for Invoice Generation
  const totalInvoicesCount = state.invoices.length;
  const totalAdvancesAvailablePaisa = useMemo(() => {
    return Object.values(state.customerAdvances || {}).reduce(
      (sum, adv) => sum + (adv.unappliedBalancePaisa || 0),
      0
    );
  }, [state.customerAdvances]);

  const upcoming7DaysRenewals = useMemo(() => {
    return findDueRenewalSubscriptions(state, 7);
  }, [state]);

  const upcoming7DaysPipelinePaisa = useMemo(() => {
    return upcoming7DaysRenewals.reduce((sum, item) => sum + item.preview.totalPaisa, 0);
  }, [upcoming7DaysRenewals]);

  // Handle Single Invoice Generation
  const handleGenerateSingleInvoice = async () => {
    if (!singlePreview || !selectedTenant) return;

    if (singlePreview.isAlreadyBilled) {
      setSingleErrorMessage(
        `Duplicate billing detected: An invoice for this renewal period (${singlePreview.periodStart} to ${singlePreview.periodEnd}) has already been issued.`
      );
      return;
    }

    if (customDiscountRupees.trim() && parseFloat(customDiscountRupees) > 0 && !discountReason.trim()) {
      setSingleErrorMessage('A business justification / reason is mandatory when applying a custom discount.');
      return;
    }

    setSingleIsSubmitting(true);
    setSingleErrorMessage(null);

    try {
      // 1. Issue canonical renewal invoice
      const payload = { subscriptionId: selectedSubscription!.id, issueDate: singlePreview.invoice.issueDate, dueDate: singlePreview.invoice.dueDate, billingCycle, customDiscountPaisa: singlePreview.invoice.discountPaisa, customDiscountReason: discountReason || undefined };
      const issued = await invoicesApi.createRenewal(payload, submissionKey(payload));

      // 2. If advance credit selected, apply it immediately
      if (applyAdvanceCredit && effectiveAdvancePaisaToApply > 0) {
        await khataApi.applyAdvance(selectedTenant.id, {
          invoiceId: issued.id,
          idempotencyKey: submissionKey({ invoiceId: issued.id, amountPaisa: effectiveAdvancePaisaToApply }),
          amountPaisa: effectiveAdvancePaisaToApply,
        });
      }

      setSingleSuccessInvoice(issued);
    } catch (err: unknown) {
      setSingleErrorMessage(err instanceof ApiError ? err.message : err instanceof Error ? err.message : String(err));
    } finally {
      setSingleIsSubmitting(false);
    }
  };

  // Handle Batch Execution
  const handleExecuteBatchRun = async () => {
    if (batchDueItems.length === 0) return;

    setBatchIsSubmitting(true);
    setBatchErrorMessage(null);

    try {
      let count = 0;
      let totalPaisa = 0;
      const generatedInvoices: Invoice[] = [];

      for (const item of batchDueItems) {
        const payload = { subscriptionId: item.subscription.id, issueDate: currentDate, leadTimeDays };
        const issued = await invoicesApi.createRenewal(payload, submissionKey(payload));
        count++;
        totalPaisa += issued.totalPaisa;
        generatedInvoices.push(issued);
      }

      setBatchSuccessReport({
        count,
        totalPaisa,
        invoices: generatedInvoices,
      });
    } catch (err: unknown) {
      setBatchErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBatchIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-full">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Generate Invoices & Billing Engine</h1>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-pink-100 text-[#B82E69]">
              Canonical Billing
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Generate single or batch recurring monthly subscription invoices, apply advance credits, and enforce natural billing idempotency.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate('/billing/invoices')}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 shadow-sm transition-colors"
          >
            <Receipt className="w-4 h-4 text-[#B82E69]" />
            <span>Invoice Center</span>
          </button>
        </div>
      </div>

      {/* 4 Rose Velvet KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-sm hover:border-pink-200 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Upcoming Renewals (7d)</span>
            <div className="w-8 h-8 rounded-lg bg-pink-50 flex items-center justify-center text-[#B82E69]">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900 tabular-nums">{upcoming7DaysRenewals.length}</span>
            <span className="text-xs text-slate-500">salons due</span>
          </div>
          <p className="text-xs text-slate-400 mt-1">Due within current 7-day lead window</p>
        </div>

        <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-sm hover:border-pink-200 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">7-Day Billing Pipeline</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-600">
              <Sparkles className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-emerald-700 tabular-nums">
              {formatPKR(upcoming7DaysPipelinePaisa)}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">Projected renewal ARR conversion</p>
        </div>

        <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-sm hover:border-pink-200 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Total Invoices Issued</span>
            <div className="w-8 h-8 rounded-lg bg-purple-50 flex items-center justify-center text-purple-600">
              <Receipt className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-purple-700 tabular-nums">{totalInvoicesCount}</span>
            <span className="text-xs text-slate-500">invoices in registry</span>
          </div>
          <p className="text-xs text-slate-400 mt-1">Full historical audit coverage</p>
        </div>

        <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-sm hover:border-pink-200 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Available Advance Float</span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 flex items-center justify-center text-amber-600">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-amber-700 tabular-nums">
              {formatPKR(totalAdvancesAvailablePaisa)}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">Customer deposits held in trust</p>
        </div>
      </div>

      {/* Mode Switcher Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        <button
          onClick={() => {
            setActiveTab('SINGLE');
            setSingleSuccessInvoice(null);
            setSingleErrorMessage(null);
          }}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-all flex items-center gap-2 ${
            activeTab === 'SINGLE'
              ? 'border-[#B82E69] text-[#B82E69]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Receipt className="w-4 h-4" />
          <span>Single Invoice Generator</span>
        </button>
        <button
          onClick={() => {
            setActiveTab('BATCH');
            setBatchSuccessReport(null);
            setBatchErrorMessage(null);
          }}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-all flex items-center gap-2 ${
            activeTab === 'BATCH'
              ? 'border-[#B82E69] text-[#B82E69]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Zap className="w-4 h-4" />
          <span>Batch Renewal Billing Engine</span>
          {upcoming7DaysRenewals.length > 0 && (
            <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-pink-100 text-[#B82E69] tabular-nums">
              {upcoming7DaysRenewals.length}
            </span>
          )}
        </button>
      </div>

      {/* TAB 1: SINGLE INVOICE GENERATOR */}
      {activeTab === 'SINGLE' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Form & Configuration (7 cols) */}
          <div className="lg:col-span-7 space-y-5">
            <div className="p-5 rounded-xl bg-white border border-slate-200 shadow-sm space-y-4">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Building2 className="w-5 h-5 text-[#B82E69]" />
                <span>1. Select Salon Tenant</span>
              </h3>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Target Salon Client
                </label>
                <select
                  value={selectedTenantId}
                  onChange={(e) => {
                    setSelectedTenantId(e.target.value);
                    setSingleSuccessInvoice(null);
                    setSingleErrorMessage(null);
                  }}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#B82E69]/20 focus:border-[#B82E69]"
                >
                  <option value="">-- Choose a salon client to bill --</option>
                  {state.tenants.map((t) => {
                    const sub = state.subscriptions.find((s) => s.tenantId === t.id);
                    return (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.contractPlanCode}) — Ends: {sub?.currentPeriodEnd || 'N/A'}
                      </option>
                    );
                  })}
                </select>
              </div>

              {selectedTenant && selectedSubscription && (
                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2 text-xs">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <span className="text-slate-400 font-medium">Contract Plan:</span>
                      <div className="font-semibold text-slate-800 mt-0.5">{selectedSubscription.planCode}</div>
                    </div>
                    <div>
                      <span className="text-slate-400 font-medium">Extra Branches:</span>
                      <div className="font-semibold text-slate-800 mt-0.5">{selectedSubscription.extraBranches}</div>
                    </div>
                    <div>
                      <span className="text-slate-400 font-medium">Current Period:</span>
                      <div className="font-semibold text-slate-800 mt-0.5 tabular-nums">
                        {formatDisplayDate(selectedSubscription.currentPeriodEnd)}
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-400 font-medium">Days Left:</span>
                      <div className="font-semibold text-slate-800 mt-0.5 tabular-nums">
                        {calculateDaysRemaining(currentDate, selectedSubscription.currentPeriodEnd)} days
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {selectedTenant && selectedSubscription && (
              <div className="p-5 rounded-xl bg-white border border-slate-200 shadow-sm space-y-4">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-[#B82E69]" />
                  <span>2. Renewal Terms & Adjustments</span>
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                      Billing Cycle
                    </label>
                    <select
                      value={billingCycle}
                      onChange={(e) => setBillingCycle(e.target.value as BillingCycle)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#B82E69]/20 focus:border-[#B82E69]"
                    >
                      <option value="MONTHLY">Monthly (Standard)</option>
                      <option value="ANNUAL">Annual (12 Months Prepaid)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                      Custom Discount (PKR)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="100"
                      placeholder="0.00"
                      value={customDiscountRupees}
                      onChange={(e) => setCustomDiscountRupees(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#B82E69]/20 focus:border-[#B82E69] tabular-nums"
                    />
                  </div>
                </div>

                {customDiscountRupees.trim() && parseFloat(customDiscountRupees) > 0 && (
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-rose-700 mb-1.5">
                      Discount Justification / Reason (Mandatory)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Annual renewal courtesy waiver, SLA service credit adjustment"
                      value={discountReason}
                      onChange={(e) => setDiscountReason(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-rose-300 bg-rose-50/30 text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                    />
                  </div>
                )}

                {/* Advance Balance Offset Section */}
                {tenantAdvancePaisa > 0 && (
                  <div className="p-4 rounded-lg bg-amber-50/70 border border-amber-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={applyAdvanceCredit}
                          onChange={(e) => setApplyAdvanceCredit(e.target.checked)}
                          className="w-4 h-4 text-[#B82E69] rounded focus:ring-[#B82E69]"
                        />
                        <span className="text-xs font-bold text-amber-900">
                          Consume Customer Advance ({formatPKR(tenantAdvancePaisa)} Available)
                        </span>
                      </label>
                      <span className="text-[11px] text-amber-700 font-semibold tabular-nums">
                        Reduces invoice balance
                      </span>
                    </div>

                    {applyAdvanceCredit && (
                      <div className="pt-2 flex items-center gap-3">
                        <input
                          type="number"
                          placeholder={paisaToRupees(tenantAdvancePaisa).toString()}
                          value={advanceAmountRupees}
                          onChange={(e) => setAdvanceAmountRupees(e.target.value)}
                          className="w-40 px-3 py-1.5 text-xs rounded-lg border border-amber-300 bg-white text-slate-800 tabular-nums focus:outline-none focus:ring-1 focus:ring-amber-500"
                        />
                        <span className="text-xs text-amber-800">
                          Applying: <strong className="tabular-nums">{formatPKR(effectiveAdvancePaisaToApply)}</strong>
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Column: Live Calculation Breakdown & Action (5 cols) */}
          <div className="lg:col-span-5 space-y-5">
            <div className="p-5 rounded-xl bg-white border border-slate-200 shadow-sm space-y-4">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Receipt className="w-5 h-5 text-[#B82E69]" />
                <span>Invoice Preview & Invariants</span>
              </h3>

              {!singlePreview ? (
                <div className="py-12 text-center text-slate-400">
                  <FileSpreadsheet className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                  <p className="text-sm font-medium text-slate-600">Select a salon to generate an invoice preview.</p>
                  <p className="text-xs text-slate-400 mt-1">All amounts calculate in real-time according to plan version.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Period badge */}
                  <div className="p-3 rounded-lg bg-pink-50/60 border border-pink-100 flex items-center justify-between text-xs">
                    <span className="text-slate-600 font-medium">Billed Renewal Coverage:</span>
                    <span className="font-bold text-[#B82E69] tabular-nums">
                      {formatDisplayDate(singlePreview.periodStart)} – {formatDisplayDate(singlePreview.periodEnd)}
                    </span>
                  </div>

                  {/* Duplicate Check Indicator */}
                  {singlePreview.isAlreadyBilled ? (
                    <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
                      <ShieldAlert className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                      <div>
                        <strong>Duplicate Billing Prevented:</strong> An invoice has already been issued for this salon covering period{' '}
                        {singlePreview.periodStart} to {singlePreview.periodEnd}.
                      </div>
                    </div>
                  ) : (
                    <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                      <span>Natural billing key verified. Clean period eligible for invoicing.</span>
                    </div>
                  )}

                  {/* Line Item Breakdown */}
                  <div className="space-y-2.5 text-xs pt-1">
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Recurring SaaS Plan ({singlePreview.billingCycle}):</span>
                      <span className="font-semibold text-slate-800 tabular-nums">
                        {formatPKR(singlePreview.baseSubscriptionPaisa)}
                      </span>
                    </div>

                    {singlePreview.extraBranchesCount > 0 && (
                      <div className="flex items-center justify-between text-slate-600">
                        <span>Extra Branch Add-ons ({singlePreview.extraBranchesCount} × {formatPKR(singlePreview.extraBranchUnitPricePaisa)}):</span>
                        <span className="font-semibold text-slate-800 tabular-nums">
                          {formatPKR(singlePreview.extraBranchesPaisa)}
                        </span>
                      </div>
                    )}

                    {/* Setup fee invariant: strictly 0 PKR */}
                    <div className="flex items-center justify-between text-slate-500 bg-slate-50 p-2 rounded border border-slate-100">
                      <span>Setup Fee (One-Time Invariant):</span>
                      <span className="font-semibold text-emerald-600 tabular-nums">0 PKR (Never Repeated)</span>
                    </div>

                    {singlePreview.discountPaisa > 0 && (
                      <div className="flex items-center justify-between text-rose-600">
                        <span>Authorized Discount:</span>
                        <span className="font-semibold tabular-nums">-{formatPKR(singlePreview.discountPaisa)}</span>
                      </div>
                    )}

                    <div className="flex items-center justify-between text-slate-600 pt-1 border-t border-slate-100">
                      <span>Tax (16% Standard):</span>
                      <span className="font-semibold text-slate-800 tabular-nums">{formatPKR(singlePreview.taxPaisa)}</span>
                    </div>

                    <div className="flex items-center justify-between text-sm font-bold text-slate-900 pt-2 border-t-2 border-slate-200">
                      <span>Total Invoice Amount:</span>
                      <span className="text-[#B82E69] text-base tabular-nums">{formatPKR(singlePreview.totalPaisa)}</span>
                    </div>

                    {applyAdvanceCredit && effectiveAdvancePaisaToApply > 0 && (
                      <div className="flex items-center justify-between text-xs font-semibold text-amber-700 bg-amber-50 p-2 rounded border border-amber-200">
                        <span>Less Customer Advance Applied:</span>
                        <span className="tabular-nums">-{formatPKR(effectiveAdvancePaisaToApply)}</span>
                      </div>
                    )}
                  </div>

                  {/* Error Feedback */}
                  {singleErrorMessage && (
                    <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs">
                      {singleErrorMessage}
                    </div>
                  )}

                  {/* Success Feedback */}
                  {singleSuccessInvoice && (
                    <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs space-y-2">
                      <div className="flex items-center gap-1.5 font-bold">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        <span>Invoice {singleSuccessInvoice.invoiceNumber} Issued Successfully!</span>
                      </div>
                      <p>
                        Total amount of {formatPKR(singleSuccessInvoice.totalPaisa)} recorded to client ledger and accounts receivable.
                      </p>
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          onClick={() => setPrintModalInvoice(singleSuccessInvoice)}
                          className="px-2.5 py-1 rounded bg-emerald-600 text-white font-medium hover:bg-emerald-700 transition-colors flex items-center gap-1"
                        >
                          <Printer className="w-3 h-3" />
                          <span>Print Invoice</span>
                        </button>
                        <button
                          onClick={() => navigate('/billing/invoices')}
                          className="px-2.5 py-1 rounded border border-emerald-300 text-emerald-800 font-medium hover:bg-emerald-100 transition-colors flex items-center gap-1"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>View in Invoices</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Submit Button */}
                  <button
                    onClick={handleGenerateSingleInvoice}
                    disabled={singleIsSubmitting || singlePreview.isAlreadyBilled}
                    className="w-full py-2.5 px-4 rounded-lg bg-[#B82E69] hover:bg-[#851C47] text-white font-semibold text-sm shadow-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    <Receipt className="w-4 h-4" />
                    <span>{singleIsSubmitting ? 'Generating Invoice...' : 'Generate & Issue Invoice'}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: BATCH RENEWAL BILLING ENGINE */}
      {activeTab === 'BATCH' && (
        <div className="space-y-6">
          <div className="p-5 rounded-xl bg-white border border-slate-200 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Zap className="w-5 h-5 text-[#B82E69]" />
                  <span>Automated Batch Renewal Billing Run</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Scan active subscriptions across the fleet and issue renewal invoices within the selected lead time horizon.
                </p>
              </div>

              {/* Horizon Selector */}
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-500">Lead Horizon:</span>
                <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
                  {[3, 7, 14, 30].map((days) => (
                    <button
                      key={days}
                      onClick={() => setLeadTimeDays(days)}
                      className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                        leadTimeDays === days
                          ? 'bg-[#B82E69] text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {days} Days
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Batch Run Summary Banner */}
            <div className="p-4 rounded-xl bg-gradient-to-r from-pink-50/70 via-purple-50/40 to-slate-50 border border-pink-100 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div>
                <div className="text-xs font-semibold text-slate-500">Fleet Evaluation Result ({leadTimeDays}-Day Horizon):</div>
                <div className="mt-1 flex items-baseline gap-3">
                  <span className="text-2xl font-bold text-slate-900 tabular-nums">{batchDueItems.length}</span>
                  <span className="text-xs text-slate-600">salons eligible for renewal invoicing</span>
                  <span className="text-sm font-bold text-emerald-700 tabular-nums">
                    ({formatPKR(batchTotalProjectedPaisa)} projected)
                  </span>
                </div>
              </div>

              <button
                onClick={handleExecuteBatchRun}
                disabled={batchIsSubmitting || batchDueItems.length === 0}
                className="px-5 py-2.5 rounded-lg bg-[#B82E69] hover:bg-[#851C47] text-white font-semibold text-sm shadow-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 whitespace-nowrap self-stretch md:self-auto justify-center"
              >
                <Zap className="w-4 h-4" />
                <span>{batchIsSubmitting ? 'Executing Batch Run...' : `Issue All (${batchDueItems.length}) Invoices`}</span>
              </button>
            </div>

            {/* Batch Feedback */}
            {batchSuccessReport && (
              <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs space-y-2">
                <div className="flex items-center gap-1.5 font-bold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Batch Run Completed: {batchSuccessReport.count} Invoices Issued Successfully!</span>
                </div>
                <p>
                  Total renewal revenue of <strong className="tabular-nums">{formatPKR(batchSuccessReport.totalPaisa)}</strong> recorded
                  to accounts receivable.
                </p>
              </div>
            )}

            {batchErrorMessage && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs">
                {batchErrorMessage}
              </div>
            )}
          </div>

          {/* Table of Due Salons */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="responsive-table-container">
              <table className="platform-records">
                <thead>
                  <tr>
                    <th className="w-12 text-center">#</th>
                    <th>Salon Tenant</th>
                    <th>Current Plan</th>
                    <th>Period End</th>
                    <th>Days Until Renewal</th>
                    <th>Projected Renewal Period</th>
                    <th className="text-right">Projected Total</th>
                    <th className="text-center w-28">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {batchDueItems.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        <div className="flex flex-col items-center justify-center">
                          <CheckCircle2 className="w-8 h-8 text-emerald-500 mb-2" />
                          <p className="font-medium text-slate-700">All renewals are up to date within the {leadTimeDays}-day horizon!</p>
                          <p className="text-xs text-slate-400 mt-1">No pending unbilled subscription contracts found.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    batchDueItems.map((item, idx) => (
                      <tr key={item.subscription.id}>
                        <td className="text-center text-xs text-slate-400 tabular-nums">{idx + 1}</td>
                        <td>
                          <div className="font-semibold text-slate-900">{item.tenant.name}</div>
                          <div className="text-xs text-slate-500">{item.tenant.owner?.city || 'Pakistan'}</div>
                        </td>
                        <td>
                          <div className="font-medium text-slate-800">{item.subscription.planCode}</div>
                          <div className="text-xs text-slate-500">{item.subscription.billingCycle}</div>
                        </td>
                        <td className="tabular-nums text-xs font-medium text-slate-800">
                          {formatDisplayDate(item.subscription.currentPeriodEnd)}
                        </td>
                        <td className="tabular-nums text-xs font-semibold text-amber-700">
                          {calculateDaysRemaining(currentDate, item.subscription.currentPeriodEnd)} days
                        </td>
                        <td className="tabular-nums text-xs text-slate-700">
                          {formatDisplayDate(item.preview.periodStart)} – {formatDisplayDate(item.preview.periodEnd)}
                        </td>
                        <td className="text-right tabular-nums text-xs font-bold text-slate-900">
                          {formatPKR(item.preview.totalPaisa)}
                        </td>
                        <td className="text-center">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">
                            Eligible
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Print Invoice Modal */}
      {printModalInvoice && (
        <PrintInvoiceModal
          invoice={printModalInvoice}
          tenant={state.tenants.find((t) => t.id === printModalInvoice.tenantId)}
          isOpen={true}
          onClose={() => setPrintModalInvoice(null)}
          accounts={state.accounts}
          payments={state.payments}
          simulationDate={currentDate}
          companyProfile={selectEffectiveCompanyProfile(state)}
          systemSettings={state.systemSettings}
        />
      )}
    </div>
  );
};
