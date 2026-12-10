/**
 * SalonSys SaaS Platform Portal — Plan First Invoice Preview Component
 * 
 * Compact, read-only visualization of the First Invoice calculation for a plan.
 * Conforms to canonical first invoice engine: Setup Fee + Subscription + Extra Branches.
 */

import React, { useMemo } from 'react';
import { formatPKR } from '../../../domain/calculations/money';
import { calculateFirstInvoiceBreakdown } from '../../../domain/calculations/firstInvoice';
import { PlanCode, PlanVersion } from '../../../domain/types';
import { FileText, Sparkles, AlertCircle } from 'lucide-react';

interface PlanFirstInvoicePreviewProps {
  planCode?: PlanCode;
  monthlyPricePaisa: number;
  annualPricePaisa: number;
  setupFeePaisa: number;
  extraBranchPricePaisa: number;
  includedBranches: number;
  planName: string;
  isBasic: boolean;
}

export const PlanFirstInvoicePreview: React.FC<PlanFirstInvoicePreviewProps> = ({
  planCode,
  monthlyPricePaisa,
  annualPricePaisa,
  setupFeePaisa,
  extraBranchPricePaisa,
  includedBranches,
  planName,
  isBasic,
}) => {
  const calculation = useMemo(() => {
    try {
      const resolvedCode: PlanCode =
        planCode || (isBasic ? 'BASIC' : planName.toLowerCase().includes('pro') ? 'PRO' : 'STANDARD');

      const syntheticVersion: PlanVersion = {
        id: 'preview-version',
        planCode: resolvedCode,
        versionNumber: 1,
        name: planName,
        description: `${planName} commercial tier preview`,
        monthlyPricePaisa,
        annualPricePaisa,
        setupFeePaisa,
        includedBranches,
        extraBranchMonthlyPricePaisa: isBasic ? 0 : extraBranchPricePaisa,
        allowedModules: [],
        maxBranches: isBasic ? 1 : resolvedCode === 'STANDARD' ? 5 : 10,
        maxStaff: isBasic ? 8 : resolvedCode === 'STANDARD' ? 15 : 50,
        maxDevices: isBasic ? 1 : resolvedCode === 'STANDARD' ? 3 : 10,
        effectiveFrom: '2026-11-02',
        isActive: true,
      };

      const monthlyBreakdown = calculateFirstInvoiceBreakdown({
        tenantId: 'preview-tenant',
        tenantName: 'Preview Salon',
        planCode: syntheticVersion.planCode,
        planVersion: syntheticVersion,
        billingCycle: 'MONTHLY',
        startDate: '2026-11-02',
        issueDate: '2026-11-02',
        dueDate: '2026-11-09',
        extraBranchesCount: 0,
      });

      const annualBreakdown = calculateFirstInvoiceBreakdown({
        tenantId: 'preview-tenant',
        tenantName: 'Preview Salon',
        planCode: syntheticVersion.planCode,
        planVersion: syntheticVersion,
        billingCycle: 'ANNUAL',
        startDate: '2026-11-02',
        issueDate: '2026-11-02',
        dueDate: '2026-11-09',
        extraBranchesCount: 0,
      });

      let monthly1ExtraBreakdown = null;
      let annual1ExtraBreakdown = null;

      if (!isBasic && extraBranchPricePaisa > 0) {
        monthly1ExtraBreakdown = calculateFirstInvoiceBreakdown({
          tenantId: 'preview-tenant',
          tenantName: 'Preview Salon',
          planCode: syntheticVersion.planCode,
          planVersion: syntheticVersion,
          billingCycle: 'MONTHLY',
          startDate: '2026-11-02',
          issueDate: '2026-11-02',
          dueDate: '2026-11-09',
          extraBranchesCount: 1,
        });

        annual1ExtraBreakdown = calculateFirstInvoiceBreakdown({
          tenantId: 'preview-tenant',
          tenantName: 'Preview Salon',
          planCode: syntheticVersion.planCode,
          planVersion: syntheticVersion,
          billingCycle: 'ANNUAL',
          startDate: '2026-11-02',
          issueDate: '2026-11-02',
          dueDate: '2026-11-09',
          extraBranchesCount: 1,
        });
      }

      return {
        success: true as const,
        monthly: monthlyBreakdown,
        annual: annualBreakdown,
        monthly1Extra: monthly1ExtraBreakdown,
        annual1Extra: annual1ExtraBreakdown,
      };
    } catch (err: unknown) {
      return {
        success: false as const,
        error: err instanceof Error ? err.message : 'Invalid pricing parameters',
      };
    }
  }, [monthlyPricePaisa, annualPricePaisa, setupFeePaisa, extraBranchPricePaisa, includedBranches, planName, isBasic]);

  if (!calculation.success) {
    return (
      <div className="rounded-xl bg-amber-50/80 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/40 p-3 flex items-center gap-2 text-xs text-amber-700 dark:text-amber-300">
        <AlertCircle className="w-4 h-4 shrink-0" />
        <span>First Invoice preview unavailable: {calculation.error}</span>
      </div>
    );
  }

  const { monthly, annual, monthly1Extra, annual1Extra } = calculation;

  return (
    <div className="rounded-xl bg-slate-50/80 dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-[#9D2558]" />
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            First Invoice Breakdown Preview
          </span>
        </div>
        <span className="text-[10px] font-medium text-slate-600 dark:text-slate-300 bg-slate-200/60 dark:bg-slate-800 px-2 py-0.5 rounded">
          Read-Only Calculation
        </span>
      </div>

      <p className="text-xs text-slate-500 leading-relaxed">
        Canonical first invoice issued upon new salon onboarding for this plan version. One-time setup fees are billed once and never recur on renewals.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
        {/* Monthly Default */}
        <div className="p-3 rounded-lg bg-white/90 dark:bg-slate-900/80 border border-slate-200/60 dark:border-slate-800/80 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>Monthly Onboarding</span>
            <span className="text-[10px] text-emerald-600 font-medium">1st Month</span>
          </div>
          <div className="space-y-1 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>One-Time Setup:</span>
              <span className="font-mono tabular-nums">{formatPKR(monthly.netSetupFeePaisa)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>1st Month Subscription:</span>
              <span className="font-mono tabular-nums">{formatPKR(monthly.netSubscriptionPaisa)}</span>
            </div>
            <div className="border-t border-slate-100 dark:border-slate-800 pt-1 flex justify-between font-semibold text-slate-900 dark:text-slate-100">
              <span>Initial Invoice Total:</span>
              <span className="font-mono tabular-nums text-[#9D2558]">
                {formatPKR(monthly.grandTotalPaisa)}
              </span>
            </div>
          </div>
        </div>

        {/* Annual Default */}
        <div className="p-3 rounded-lg bg-white/90 dark:bg-slate-900/80 border border-slate-200/60 dark:border-slate-800/80 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>Annual Onboarding</span>
            <span className="text-[10px] text-blue-600 font-medium">12 Months</span>
          </div>
          <div className="space-y-1 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>One-Time Setup:</span>
              <span className="font-mono tabular-nums">{formatPKR(annual.netSetupFeePaisa)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Annual Subscription:</span>
              <span className="font-mono tabular-nums">{formatPKR(annual.netSubscriptionPaisa)}</span>
            </div>
            <div className="border-t border-slate-100 dark:border-slate-800 pt-1 flex justify-between font-semibold text-slate-900 dark:text-slate-100">
              <span>Initial Invoice Total:</span>
              <span className="font-mono tabular-nums text-[#9D2558]">
                {formatPKR(annual.grandTotalPaisa)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Extra branch scenario if allowed */}
      {!isBasic && monthly1Extra && annual1Extra && (
        <div className="text-[11px] text-slate-500 bg-white/60 dark:bg-slate-900/60 p-2.5 rounded-lg border border-slate-200/50 flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#B82E69]" />
            <span>Example with 1 Additional Branch:</span>
          </div>
          <div className="space-x-3 font-mono tabular-nums">
            <span className="text-slate-700">Monthly: <strong className="text-slate-900">{formatPKR(monthly1Extra.grandTotalPaisa)}</strong></span>
            <span className="text-slate-400">·</span>
            <span className="text-slate-700">Annual (12x): <strong className="text-slate-900">{formatPKR(annual1Extra.grandTotalPaisa)}</strong></span>
          </div>
        </div>
      )}
    </div>
  );
};

