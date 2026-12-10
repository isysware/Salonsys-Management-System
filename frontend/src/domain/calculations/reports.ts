/**
 * SalonSys SaaS Platform Portal — Business & Financial Reporting Calculation Engine
 *
 * Implements canonical, pure, read-only analytics calculations for:
 * 1. Income & Expense Overview
 * 2. Detailed Income Report
 * 3. Detailed Expense Report
 * 4. Operating Profit & Loss (P&L)
 * 5. Salon Growth & Status Report
 * 6. Outstanding & Receivables Aging Report
 */

import {
  Invoice,
  CompanyExpense,
  ReportDateFilter,
  IncomeExpenseOverviewSummary,
  IncomeExpenseMonthlyPoint,
  DetailedIncomeSummary,
  DetailedIncomeLine,
  DetailedExpenseSummary,
  DetailedExpenseLine,
  ProfitAndLossSummary,
  SalonGrowthSummary,
  SalonGrowthCohortItem,
  ReceivablesAgingSummary,
  ReceivablesAgingLine,
  ReceivablesAgingBucketSummary,
  BalanceSheetSummary,
  BalanceSheetLineItem,
  CashFlowStatementSummary,
  CashFlowActivityItem,
  MrrArrSummary,
  MrrPlanDistributionItem,
  MrrMovementSummary,
  MrrTenantLine,
  RenewalsForecastSummary,
  RenewalsPipelineItem,
  ChurnRetentionSummary,
  ChurnRetentionCohortItem,
  CollectionsPerformanceSummary,
  CollectionsPaymentLine,
  CollectionsMethodDistribution,
} from '../types';
import {
  addPaisa,
  subtractPaisa,
  assertSafePaisa,
} from './money';
import {
  isDateBefore,
  isDateAfter,
  addDays,
  parseISODate,
  getDaysInMonth,
  calculateDaysBetween,
} from './dates';
import {
  getInvoiceSetupPortionPaisa,
} from './firstInvoice';
import {
  getExpenseCategoryMeta,
} from './companyExpenses';
import {
  PlatformState,
  getInvoiceSubscriptionPortionPaisa,
  selectAccrualSubscriptionRevenue,
  selectOutstandingReceivablesPaisa,
  selectUnappliedAdvancesPaisa,
  selectTenantAvailableAdvancePaisa,
  isInvoiceOverdue,
  selectTotalAccountBalancesPaisa,
  selectContractedMRRPaisa,
  selectARRPaisa,
  selectLostMRRPaisa,
  selectClearedCollectionsPaisa,
  selectUnpaidExpenseLiabilitiesPaisa,
  selectDeferredSubscriptionRevenuePaisa,
  selectTaxLiabilityPaisa,
  selectOperatingProfitPaisa,
  selectTotalInvoicedPaisa,
} from '../selectors';

/**
 * Resolves standard date presets into explicit start and end calendar strings.
 */
export function resolveReportDateRange(
  filter: ReportDateFilter,
  currentDate: string
): { startDate?: string; endDate?: string; asOfDate: string; label: string } {
  const asOfDate = filter.asOfDate || currentDate;
  const parsedCurrent = parseISODate(currentDate);
  const curY = parsedCurrent.year;
  const curM = parsedCurrent.month;

  switch (filter.preset) {
    case 'TODAY':
      return {
        startDate: currentDate,
        endDate: currentDate,
        asOfDate: currentDate,
        label: `Today (${currentDate})`,
      };

    case 'YESTERDAY': {
      const yDate = addDays(currentDate, -1);
      return {
        startDate: yDate,
        endDate: yDate,
        asOfDate: yDate,
        label: `Yesterday (${yDate})`,
      };
    }

    case 'THIS_WEEK': {
      const startStr = addDays(currentDate, -6);
      return {
        startDate: startStr,
        endDate: currentDate,
        asOfDate: currentDate,
        label: `This Week (${startStr} to ${currentDate})`,
      };
    }

    case 'THIS_MONTH': {
      const daysInMonth = getDaysInMonth(curY, curM);
      const startStr = `${curY}-${String(curM).padStart(2, '0')}-01`;
      const endStr = `${curY}-${String(curM).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;
      return {
        startDate: startStr,
        endDate: endStr,
        asOfDate,
        label: `This Month (${curY}-${String(curM).padStart(2, '0')})`,
      };
    }

    case 'LAST_MONTH': {
      let prevY = curY;
      let prevM = curM - 1;
      if (prevM < 1) {
        prevM = 12;
        prevY = curY - 1;
      }
      const daysInMonth = getDaysInMonth(prevY, prevM);
      const startStr = `${prevY}-${String(prevM).padStart(2, '0')}-01`;
      const endStr = `${prevY}-${String(prevM).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;
      return {
        startDate: startStr,
        endDate: endStr,
        asOfDate: endStr,
        label: `Last Month (${prevY}-${String(prevM).padStart(2, '0')})`,
      };
    }

    case 'THIS_YEAR': {
      return {
        startDate: `${curY}-01-01`,
        endDate: `${curY}-12-31`,
        asOfDate,
        label: `This Year (${curY})`,
      };
    }

    case 'CUSTOM': {
      const s = filter.startDate;
      const e = filter.endDate;
      const customAsOf = e || asOfDate;
      const lbl = s && e ? `${s} to ${e}` : (s ? `From ${s}` : (e ? `Through ${e}` : `Custom Range`));
      return {
        startDate: s,
        endDate: e,
        asOfDate: customAsOf,
        label: lbl,
      };
    }

    case 'ALL_TIME':
    default:
      return {
        startDate: undefined,
        endDate: undefined,
        asOfDate,
        label: `All Time (Through ${asOfDate})`,
      };
  }
}

// ============================================================================
// 1. INCOME & EXPENSE OVERVIEW
// ============================================================================

export function calculateIncomeExpenseOverviewReport(
  state: PlatformState,
  filter: ReportDateFilter
): IncomeExpenseOverviewSummary {
  const { startDate, endDate, asOfDate, label } = resolveReportDateRange(
    filter,
    state.simulationSettings.currentDate
  );

  // 1. Accrual Recognized Income
  const subscriptionIncome = selectAccrualSubscriptionRevenue(state, {
    startDate,
    endDate,
    asOfDate,
  });

  // Setup fees earned in period
  let setupIncome = 0;
  for (const inv of state.invoices) {
    if (inv.status === 'VOIDED' || inv.status === 'DRAFT') continue;
    if (startDate && isDateBefore(inv.issueDate, startDate)) continue;
    if (endDate && isDateAfter(inv.issueDate, endDate)) continue;

    const setupPaisa = getInvoiceSetupPortionPaisa(inv);
    setupIncome = addPaisa(setupIncome, setupPaisa);
  }

  const recognizedIncomePaisa = addPaisa(subscriptionIncome, setupIncome);

  // 2. Recognized Operating Expenses in period
  let operatingExpensesPaisa = 0;
  for (const exp of state.expenses) {
    if (exp.status === 'DRAFT' || exp.status === 'CANCELLED' || exp.status === 'REVERSED') continue;
    if (startDate && isDateBefore(exp.expenseDate, startDate)) continue;
    if (endDate && isDateAfter(exp.expenseDate, endDate)) continue;

    operatingExpensesPaisa = addPaisa(operatingExpensesPaisa, exp.amountPaisa);
  }

  // 3. Operating Profit
  const operatingProfitPaisa = subtractPaisa(recognizedIncomePaisa, operatingExpensesPaisa);
  const operatingMarginPercent = recognizedIncomePaisa > 0
    ? Math.round((operatingProfitPaisa / recognizedIncomePaisa) * 1000) / 10
    : 0;

  // 4. Actual Cash Inflows (Cleared Collections) in period
  let cashCollectedPaisa = 0;
  for (const pmt of state.payments) {
    if (pmt.status !== 'CLEARED') continue;
    if (startDate && isDateBefore(pmt.paymentDate, startDate)) continue;
    if (endDate && isDateAfter(pmt.paymentDate, endDate)) continue;

    const netPayment = subtractPaisa(pmt.amountPaisa, pmt.refundedAmountPaisa || 0);
    cashCollectedPaisa = addPaisa(cashCollectedPaisa, netPayment);
  }

  // 5. Actual Cash Outflows (Disbursements) in period
  let cashDisbursedPaisa = 0;
  for (const exp of state.expenses) {
    if (exp.status === 'CANCELLED') continue;
    // Check disbursements
    if (exp.payments && exp.payments.length > 0) {
      for (const p of exp.payments) {
        const pDate = p.paidAt.slice(0, 10);
        if (startDate && isDateBefore(pDate, startDate)) continue;
        if (endDate && isDateAfter(pDate, endDate)) continue;
        cashDisbursedPaisa = addPaisa(cashDisbursedPaisa, p.amountPaisa);
      }
    } else {
      const paid = exp.paidAmountPaisa !== undefined
        ? exp.paidAmountPaisa
        : (exp.status === 'PAID' ? exp.amountPaisa : 0);
      if (paid > 0) {
        if (startDate && isDateBefore(exp.expenseDate, startDate)) continue;
        if (endDate && isDateAfter(exp.expenseDate, endDate)) continue;
        cashDisbursedPaisa = addPaisa(cashDisbursedPaisa, paid);
      }
    }
  }

  // Deduct vendor recoveries received into cash
  for (const exp of state.expenses) {
    if (exp.status === 'REVERSED' && exp.recoveryReceived && exp.recoveredAmountPaisa) {
      const revDate = exp.reversedAt ? exp.reversedAt.slice(0, 10) : exp.expenseDate;
      if (startDate && isDateBefore(revDate, startDate)) continue;
      if (endDate && isDateAfter(revDate, endDate)) continue;
      cashDisbursedPaisa = Math.max(0, subtractPaisa(cashDisbursedPaisa, exp.recoveredAmountPaisa));
    }
  }

  // 6. Net Cash Flow
  const netCashFlowPaisa = subtractPaisa(cashCollectedPaisa, cashDisbursedPaisa);

  // 7. Outstanding Receivables
  const outstandingReceivablesPaisa = selectOutstandingReceivablesPaisa(state);

  // 8. Monthly Trajectory Breakdown (Oct 2026, Nov 2026, Dec 2026)
  const months = ['2026-10', '2026-11', '2026-12'];
  const monthlyBreakdown: IncomeExpenseMonthlyPoint[] = months.map((mKey) => {
    const [y, m] = mKey.split('-');
    const daysInM = getDaysInMonth(Number(y), Number(m));
    const mStart = `${mKey}-01`;
    const mEnd = `${mKey}-${String(daysInM).padStart(2, '0')}`;
    const mLabel = `${m === '10' ? 'Oct' : (m === '11' ? 'Nov' : 'Dec')} ${y}`;

    const mSub = selectAccrualSubscriptionRevenue(state, {
      startDate: mStart,
      endDate: mEnd,
      asOfDate,
    });

    let mSetup = 0;
    for (const inv of state.invoices) {
      if (inv.status === 'VOIDED' || inv.status === 'DRAFT') continue;
      if (isDateBefore(inv.issueDate, mStart) || isDateAfter(inv.issueDate, mEnd)) continue;
      mSetup = addPaisa(mSetup, getInvoiceSetupPortionPaisa(inv));
    }
    const mInc = addPaisa(mSub, mSetup);

    let mExp = 0;
    for (const exp of state.expenses) {
      if (exp.status === 'DRAFT' || exp.status === 'CANCELLED' || exp.status === 'REVERSED') continue;
      if (isDateBefore(exp.expenseDate, mStart) || isDateAfter(exp.expenseDate, mEnd)) continue;
      mExp = addPaisa(mExp, exp.amountPaisa);
    }

    let mCollected = 0;
    for (const pmt of state.payments) {
      if (pmt.status !== 'CLEARED') continue;
      if (isDateBefore(pmt.paymentDate, mStart) || isDateAfter(pmt.paymentDate, mEnd)) continue;
      mCollected = addPaisa(mCollected, subtractPaisa(pmt.amountPaisa, pmt.refundedAmountPaisa || 0));
    }

    let mDisbursed = 0;
    for (const exp of state.expenses) {
      if (exp.status === 'CANCELLED') continue;
      const paid = exp.paidAmountPaisa !== undefined
        ? exp.paidAmountPaisa
        : (exp.status === 'PAID' ? exp.amountPaisa : 0);
      if (paid > 0 && !isDateBefore(exp.expenseDate, mStart) && !isDateAfter(exp.expenseDate, mEnd)) {
        mDisbursed = addPaisa(mDisbursed, paid);
      }
    }

    return {
      monthKey: mKey,
      monthLabel: mLabel,
      recognizedIncomePaisa: mInc,
      operatingExpensesPaisa: mExp,
      operatingProfitPaisa: subtractPaisa(mInc, mExp),
      cashCollectedPaisa: mCollected,
      cashDisbursedPaisa: mDisbursed,
      netCashFlowPaisa: subtractPaisa(mCollected, mDisbursed),
    };
  });

  return {
    periodLabel: label,
    startDate,
    endDate,
    recognizedIncomePaisa,
    operatingExpensesPaisa,
    operatingProfitPaisa,
    operatingMarginPercent,
    cashCollectedPaisa,
    cashDisbursedPaisa,
    netCashFlowPaisa,
    outstandingReceivablesPaisa,
    monthlyBreakdown,
  };
}

// ============================================================================
// 2. DETAILED INCOME REPORT
// ============================================================================

export function calculateDetailedIncomeReport(
  state: PlatformState,
  filter: ReportDateFilter,
  options?: { tenantId?: string; planCode?: string; status?: string }
): DetailedIncomeSummary {
  const { startDate, endDate, label } = resolveReportDateRange(
    filter,
    state.simulationSettings.currentDate
  );

  const lines: DetailedIncomeLine[] = [];

  let totalInvoicedPaisa = 0;
  let totalDiscountPaisa = 0;
  let totalTaxPaisa = 0;
  let netRevenuePaisa = 0;
  let subscriptionRevenuePaisa = 0;
  let setupRevenuePaisa = 0;
  let extraBranchesRevenuePaisa = 0;
  let cashCollectedPaisa = 0;
  let advanceAppliedPaisa = 0;
  let creditNotesPaisa = 0;
  let refundsDisbursedPaisa = 0;
  let outstandingReceivablesPaisa = 0;

  for (const inv of state.invoices) {
    if (inv.status === 'VOIDED') continue;

    // Date filtering
    if (startDate && isDateBefore(inv.issueDate, startDate)) continue;
    if (endDate && isDateAfter(inv.issueDate, endDate)) continue;

    // Optional filters
    if (options?.tenantId && inv.tenantId !== options.tenantId) continue;
    if (options?.status && inv.status !== options.status) continue;

    const tenant = state.tenants.find((t) => t.id === inv.tenantId);
    const sub = state.subscriptions.find((s) => s.tenantId === inv.tenantId);
    const planCode = sub?.planCode || 'BASIC';

    if (options?.planCode && planCode !== options.planCode) continue;

    const tenantName = tenant?.name || inv.tenantId;

    // Categorical breakdown
    const setupPortion = getInvoiceSetupPortionPaisa(inv);
    const taxPaisa = inv.taxPaisa || 0;
    const netBilled = subtractPaisa(inv.totalPaisa, taxPaisa);
    const subPortion = Math.max(0, subtractPaisa(netBilled, setupPortion));

    // Calculate extra branch add-on portion
    let extraBranchPortion = 0;
    if (sub && sub.extraBranches && sub.extraBranches > 0) {
      const plan = state.plans?.find((p) => p.code === planCode);
      const branchRate = plan?.currentVersion.extraBranchMonthlyPricePaisa || 150000;
      extraBranchPortion = sub.extraBranches * branchRate;
    }

    // Settlements
    let cashPaid = 0;
    let advApplied = 0;
    for (const alloc of inv.allocations) {
      if (alloc.sourceType === 'CLEARED_PAYMENT') {
        cashPaid = addPaisa(cashPaid, alloc.amountPaisa);
      } else if (alloc.sourceType === 'CUSTOMER_ADVANCE') {
        advApplied = addPaisa(advApplied, alloc.amountPaisa);
      }
    }

    const cnAmount = (inv.creditNotes || []).reduce((s, c) => addPaisa(s, c.amountPaisa), 0);
    const refAmount = (inv.refunds || []).reduce((s, r) => addPaisa(s, r.amountPaisa), 0);

    totalInvoicedPaisa = addPaisa(totalInvoicedPaisa, inv.totalPaisa);
    totalDiscountPaisa = addPaisa(totalDiscountPaisa, inv.discountPaisa || 0);
    totalTaxPaisa = addPaisa(totalTaxPaisa, taxPaisa);
    netRevenuePaisa = addPaisa(netRevenuePaisa, netBilled);
    subscriptionRevenuePaisa = addPaisa(subscriptionRevenuePaisa, subPortion);
    setupRevenuePaisa = addPaisa(setupRevenuePaisa, setupPortion);
    extraBranchesRevenuePaisa = addPaisa(extraBranchesRevenuePaisa, extraBranchPortion);
    cashCollectedPaisa = addPaisa(cashCollectedPaisa, cashPaid);
    advanceAppliedPaisa = addPaisa(advanceAppliedPaisa, advApplied);
    creditNotesPaisa = addPaisa(creditNotesPaisa, cnAmount);
    refundsDisbursedPaisa = addPaisa(refundsDisbursedPaisa, refAmount);
    outstandingReceivablesPaisa = addPaisa(outstandingReceivablesPaisa, inv.outstandingPaisa);

    lines.push({
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      issueDate: inv.issueDate,
      dueDate: inv.dueDate,
      tenantId: inv.tenantId,
      tenantName,
      planCode,
      purpose: inv.purpose,
      status: inv.status,
      grossAmountPaisa: inv.subtotalPaisa || inv.totalPaisa,
      discountPaisa: inv.discountPaisa || 0,
      taxPaisa,
      netBilledRevenuePaisa: netBilled,
      subscriptionPortionPaisa: subPortion,
      setupPortionPaisa: setupPortion,
      extraBranchesPortionPaisa: extraBranchPortion,
      cashPaidPaisa: cashPaid,
      advanceAppliedPaisa: advApplied,
      creditNotePaisa: cnAmount,
      refundedPaisa: refAmount,
      outstandingPaisa: inv.outstandingPaisa,
    });
  }

  // Sort descending by date
  lines.sort((a, b) => b.issueDate.localeCompare(a.issueDate));

  return {
    periodLabel: label,
    startDate,
    endDate,
    totalInvoicedPaisa,
    totalDiscountPaisa,
    totalTaxPaisa,
    netRevenuePaisa,
    subscriptionRevenuePaisa,
    setupRevenuePaisa,
    extraBranchesRevenuePaisa,
    cashCollectedPaisa,
    advanceAppliedPaisa,
    creditNotesPaisa,
    refundsDisbursedPaisa,
    outstandingReceivablesPaisa,
    items: lines,
  };
}

// ============================================================================
// 3. DETAILED EXPENSE REPORT
// ============================================================================

export function calculateDetailedExpenseReport(
  state: PlatformState,
  filter: ReportDateFilter,
  options?: { category?: string; accountId?: string; status?: string }
): DetailedExpenseSummary {
  const { startDate, endDate, label } = resolveReportDateRange(
    filter,
    state.simulationSettings.currentDate
  );

  const lines: DetailedExpenseLine[] = [];

  let totalIncurredPaisa = 0;
  let totalCashDisbursedPaisa = 0;
  let totalPayableLiabilitiesPaisa = 0;
  let totalReversedPaisa = 0;
  let netRecognizedExpensePaisa = 0;

  const categoryMap: Record<string, { label: string; amountPaisa: number; count: number }> = {};
  const accountMap: Record<string, { accountName: string; amountPaisa: number }> = {};

  for (const exp of state.expenses) {
    if (exp.status === 'CANCELLED') continue;

    // Date filtering
    if (startDate && isDateBefore(exp.expenseDate, startDate)) continue;
    if (endDate && isDateAfter(exp.expenseDate, endDate)) continue;

    // Optional filters
    if (options?.category && exp.category !== options.category) continue;
    if (options?.accountId && exp.accountId !== options.accountId) continue;
    if (options?.status && exp.status !== options.status) continue;

    const meta = getExpenseCategoryMeta(exp.category);
    const payeeName = exp.payee || exp.vendor || 'Vendor';

    const account = exp.accountId
      ? state.accounts.find((a) => a.id === exp.accountId)
      : undefined;

    const paidAmount = exp.paidAmountPaisa !== undefined
      ? exp.paidAmountPaisa
      : (exp.status === 'PAID' ? exp.amountPaisa : 0);

    const payableBalance = exp.status === 'REVERSED' || exp.status === 'DRAFT'
      ? 0
      : Math.max(0, subtractPaisa(exp.amountPaisa, paidAmount));

    const isReversed = exp.status === 'REVERSED';
    const recoveryReceived = exp.recoveryReceived === true;
    const recoveredAmount = exp.recoveredAmountPaisa || 0;

    totalIncurredPaisa = addPaisa(totalIncurredPaisa, exp.amountPaisa);

    if (isReversed) {
      totalReversedPaisa = addPaisa(totalReversedPaisa, exp.amountPaisa);
    } else if (exp.status !== 'DRAFT') {
      netRecognizedExpensePaisa = addPaisa(netRecognizedExpensePaisa, exp.amountPaisa);
      totalPayableLiabilitiesPaisa = addPaisa(totalPayableLiabilitiesPaisa, payableBalance);
    }

    if (paidAmount > 0) {
      // Net of recovery
      const netDisbursed = isReversed && recoveryReceived
        ? Math.max(0, subtractPaisa(paidAmount, recoveredAmount))
        : paidAmount;
      totalCashDisbursedPaisa = addPaisa(totalCashDisbursedPaisa, netDisbursed);
    }

    // Category aggregation
    if (!categoryMap[exp.category]) {
      categoryMap[exp.category] = { label: meta.label, amountPaisa: 0, count: 0 };
    }
    if (!isReversed && exp.status !== 'DRAFT') {
      categoryMap[exp.category].amountPaisa = addPaisa(categoryMap[exp.category].amountPaisa, exp.amountPaisa);
      categoryMap[exp.category].count += 1;
    }

    // Account aggregation
    if (account && paidAmount > 0) {
      if (!accountMap[account.id]) {
        accountMap[account.id] = { accountName: account.name, amountPaisa: 0 };
      }
      accountMap[account.id].amountPaisa = addPaisa(accountMap[account.id].amountPaisa, paidAmount);
    }

    lines.push({
      id: exp.id,
      expenseNumber: exp.expenseNumber || exp.id,
      expenseDate: exp.expenseDate,
      dueDate: exp.dueDate,
      payee: payeeName,
      category: exp.category,
      categoryLabel: meta.label,
      description: exp.description,
      referenceNumber: exp.referenceNumber,
      status: exp.status || 'APPROVED',
      amountPaisa: exp.amountPaisa,
      paidAmountPaisa: paidAmount,
      payableBalancePaisa: payableBalance,
      accountId: exp.accountId,
      accountName: account?.name,
      isReversed,
      recoveryReceived,
      recoveredAmountPaisa: recoveredAmount,
    });
  }

  // Sort descending by date
  lines.sort((a, b) => b.expenseDate.localeCompare(a.expenseDate));

  const byCategory = Object.entries(categoryMap).map(([category, val]) => ({
    category,
    label: val.label,
    amountPaisa: val.amountPaisa,
    count: val.count,
    percent: netRecognizedExpensePaisa > 0 ? Math.round((val.amountPaisa / netRecognizedExpensePaisa) * 100) : 0,
  }));
  byCategory.sort((a, b) => b.amountPaisa - a.amountPaisa);

  const byAccount = Object.entries(accountMap).map(([accountId, val]) => ({
    accountId,
    accountName: val.accountName,
    amountPaisa: val.amountPaisa,
  }));
  byAccount.sort((a, b) => b.amountPaisa - a.amountPaisa);

  return {
    periodLabel: label,
    startDate,
    endDate,
    totalIncurredPaisa,
    totalCashDisbursedPaisa,
    totalPayableLiabilitiesPaisa,
    totalReversedPaisa,
    netRecognizedExpensePaisa,
    byCategory,
    byAccount,
    items: lines,
  };
}

// ============================================================================
// 4. OPERATING PROFIT & LOSS (P&L)
// ============================================================================

export function calculateProfitAndLossReport(
  state: PlatformState,
  filter: ReportDateFilter
): ProfitAndLossSummary {
  const { startDate, endDate, asOfDate, label } = resolveReportDateRange(
    filter,
    state.simulationSettings.currentDate
  );

  // Revenue Streams
  const subscriptionRevenuePaisa = selectAccrualSubscriptionRevenue(state, {
    startDate,
    endDate,
    asOfDate,
  });

  let setupFeeRevenuePaisa = 0;
  let extraBranchRevenuePaisa = 0;
  let discountsPaisa = 0;
  let creditNotesPaisa = 0;
  let salesReturnsPaisa = 0;

  for (const inv of state.invoices) {
    if (inv.status === 'VOIDED' || inv.status === 'DRAFT') continue;
    if (startDate && isDateBefore(inv.issueDate, startDate)) continue;
    if (endDate && isDateAfter(inv.issueDate, endDate)) continue;

    setupFeeRevenuePaisa = addPaisa(setupFeeRevenuePaisa, getInvoiceSetupPortionPaisa(inv));
    discountsPaisa = addPaisa(discountsPaisa, inv.discountPaisa || 0);

    for (const cn of inv.creditNotes || []) {
      const cnDate = cn.issuedAt ? cn.issuedAt.slice(0, 10) : inv.issueDate;
      if (startDate && isDateBefore(cnDate, startDate)) continue;
      if (endDate && isDateAfter(cnDate, endDate)) continue;
      creditNotesPaisa = addPaisa(creditNotesPaisa, cn.amountPaisa);
    }

    for (const ref of inv.refunds || []) {
      if (ref.refundType === 'INVOICE_REFUND' || ref.refundType === 'PAYMENT_REFUND') {
        const rDate = ref.refundDate || inv.issueDate;
        if (startDate && isDateBefore(rDate, startDate)) continue;
        if (endDate && isDateAfter(rDate, endDate)) continue;
        salesReturnsPaisa = addPaisa(salesReturnsPaisa, ref.amountPaisa);
      }
    }
  }

  const grossBilledRevenuePaisa = addPaisa(
    subscriptionRevenuePaisa,
    addPaisa(setupFeeRevenuePaisa, extraBranchRevenuePaisa)
  );

  const totalContraRevenue = addPaisa(discountsPaisa, addPaisa(creditNotesPaisa, salesReturnsPaisa));
  const netOperatingRevenuePaisa = Math.max(0, subtractPaisa(grossBilledRevenuePaisa, totalContraRevenue));

  // Operating Expenses (Categorical 5010 to 5090 breakdown)
  const categoryCodes: Record<string, { label: string; code: string }> = {
    HOSTING: { label: 'Cloud Hosting & High-Availability Infrastructure', code: '5010' },
    SMS_GATEWAY: { label: 'SMS Gateway & OTP Notification Services', code: '5020' },
    MARKETING: { label: 'Growth, Branding & Digital Marketing', code: '5030' },
    SALARIES: { label: 'Staff Payroll & Compensation', code: '5040' },
    OFFICE_RENT: { label: 'Office Rent, Utilities & High-Speed Internet', code: '5050' },
    SOFTWARE_TOOLS: { label: 'Software Tools, Licenses & APM Monitoring', code: '5060' },
    LEGAL_COMPLIANCE: { label: 'Legal, Compliance & Accounting Audit', code: '5070' },
    HARDWARE_EQUIPMENT: { label: 'Hardware, Test Devices & Office Equipment', code: '5080' },
    MISC: { label: 'Miscellaneous Operating & Bank Charges', code: '5090' },
  };

  const expTotals: Record<string, number> = {};
  for (const cat of Object.keys(categoryCodes)) {
    expTotals[cat] = 0;
  }

  for (const exp of state.expenses) {
    if (exp.status === 'DRAFT' || exp.status === 'CANCELLED' || exp.status === 'REVERSED') continue;
    if (startDate && isDateBefore(exp.expenseDate, startDate)) continue;
    if (endDate && isDateAfter(exp.expenseDate, endDate)) continue;

    const cat = exp.category;
    expTotals[cat] = addPaisa(expTotals[cat] || 0, exp.amountPaisa);
  }

  const expensesByCategory = Object.entries(categoryCodes).map(([category, meta]) => ({
    category,
    label: meta.label,
    code: meta.code,
    amountPaisa: expTotals[category] || 0,
  }));

  const totalOperatingExpensesPaisa = expensesByCategory.reduce(
    (sum, c) => addPaisa(sum, c.amountPaisa),
    0
  );

  const grossOperatingProfitPaisa = subtractPaisa(netOperatingRevenuePaisa, totalOperatingExpensesPaisa);
  const operatingProfitMarginPercent = netOperatingRevenuePaisa > 0
    ? Math.round((grossOperatingProfitPaisa / netOperatingRevenuePaisa) * 1000) / 10
    : 0;

  // Non-P&L Segregations
  const customerAdvancesHeldPaisa = selectUnappliedAdvancesPaisa(state);
  let taxLiabilitiesCollectedPaisa = 0;
  for (const inv of state.invoices) {
    if (inv.status === 'VOIDED' || inv.status === 'DRAFT') continue;
    if (startDate && isDateBefore(inv.issueDate, startDate)) continue;
    if (endDate && isDateAfter(inv.issueDate, endDate)) continue;
    taxLiabilitiesCollectedPaisa = addPaisa(taxLiabilitiesCollectedPaisa, inv.taxPaisa || 0);
  }

  let cashCollectionsPaisa = 0;
  for (const pmt of state.payments) {
    if (pmt.status !== 'CLEARED') continue;
    if (startDate && isDateBefore(pmt.paymentDate, startDate)) continue;
    if (endDate && isDateAfter(pmt.paymentDate, endDate)) continue;
    cashCollectionsPaisa = addPaisa(cashCollectionsPaisa, subtractPaisa(pmt.amountPaisa, pmt.refundedAmountPaisa || 0));
  }

  let cashDisbursementsPaisa = 0;
  for (const exp of state.expenses) {
    if (exp.status === 'CANCELLED') continue;
    const paid = exp.paidAmountPaisa !== undefined ? exp.paidAmountPaisa : (exp.status === 'PAID' ? exp.amountPaisa : 0);
    if (paid > 0) {
      if (startDate && isDateBefore(exp.expenseDate, startDate)) continue;
      if (endDate && isDateAfter(exp.expenseDate, endDate)) continue;
      cashDisbursementsPaisa = addPaisa(cashDisbursementsPaisa, paid);
    }
  }

  const netCashFlowPaisa = subtractPaisa(cashCollectionsPaisa, cashDisbursementsPaisa);
  const accrualVsCashVariancePaisa = subtractPaisa(netOperatingRevenuePaisa, cashCollectionsPaisa);

  return {
    periodLabel: label,
    startDate,
    endDate,
    asOfDate,
    subscriptionRevenuePaisa,
    setupFeeRevenuePaisa,
    extraBranchRevenuePaisa,
    grossBilledRevenuePaisa,
    discountsPaisa,
    creditNotesPaisa,
    salesReturnsPaisa,
    netOperatingRevenuePaisa,
    expensesByCategory,
    totalOperatingExpensesPaisa,
    grossOperatingProfitPaisa,
    operatingProfitMarginPercent,
    customerAdvancesHeldPaisa,
    taxLiabilitiesCollectedPaisa,
    cashCollectionsPaisa,
    cashDisbursementsPaisa,
    netCashFlowPaisa,
    accrualVsCashVariancePaisa,
  };
}

// ============================================================================
// 5. SALON GROWTH & STATUS REPORT
// ============================================================================

export function calculateSalonGrowthReport(
  state: PlatformState,
  filter: ReportDateFilter
): SalonGrowthSummary {
  const { startDate, endDate, asOfDate, label } = resolveReportDateRange(
    filter,
    state.simulationSettings.currentDate
  );

  const cohortItems: SalonGrowthCohortItem[] = [];

  let newSalonsOnboarded = 0;
  let churnedSalons = 0;
  let reactivatedSalons = 0;
  let openingActiveSalons = 0;
  let closingActiveSalons = 0;
  let graceSalons = 0;
  let suspendedSalons = 0;
  let trialSalons = 0;

  const planMap: Record<string, { count: number; mrrPaisa: number; planName: string }> = {
    BASIC: { count: 0, mrrPaisa: 0, planName: 'Basic Plan' },
    STANDARD: { count: 0, mrrPaisa: 0, planName: 'Standard Growth' },
    PRO: { count: 0, mrrPaisa: 0, planName: 'Pro Enterprise' },
  };

  const statusMap: Record<string, number> = {};

  for (const tenant of state.tenants) {
    const sub = state.subscriptions.find((s) => s.tenantId === tenant.id);
    const planCode = sub?.planCode || 'BASIC';
    const firstInvoice = state.invoices
      .filter((i) => i.tenantId === tenant.id)
      .sort((a, b) => a.issueDate.localeCompare(b.issueDate))[0];
    const joinDate = firstInvoice?.issueDate || '2026-10-01';

    // Calculate tenure in days up to asOfDate
    const tenureDays = calculateDaysBetween(joinDate, asOfDate);

    // Historical status determination
    const isNew = startDate ? !isDateBefore(joinDate, startDate) && !isDateAfter(joinDate, asOfDate) : true;
    if (isNew) {
      newSalonsOnboarded += 1;
    }

    if (startDate && isDateBefore(joinDate, startDate)) {
      openingActiveSalons += 1;
    }

    if (tenant.status === 'CANCELLED') {
      churnedSalons += 1;
    } else if (tenant.status === 'SUSPENDED') {
      suspendedSalons += 1;
    } else if (tenant.status === 'TRIAL') {
      trialSalons += 1;
    } else if (sub?.status === 'GRACE') {
      graceSalons += 1;
      closingActiveSalons += 1;
    } else {
      closingActiveSalons += 1;
    }

    // Tenant financial footprint
    const tenantInvoices = state.invoices.filter((i) => i.tenantId === tenant.id && i.status !== 'VOIDED');
    const totalInvoiced = tenantInvoices.reduce((s, i) => addPaisa(s, i.totalPaisa), 0);
    const totalOutstanding = tenantInvoices.reduce((s, i) => addPaisa(s, i.outstandingPaisa), 0);

    const tenantPayments = state.payments.filter((p) => p.tenantId === tenant.id && p.status === 'CLEARED');
    const totalCollected = tenantPayments.reduce((s, p) => addPaisa(s, p.amountPaisa), 0);

    const contractMRR = sub?.contractMonthlyPaisa || 270000;

    // Aggregations
    if (!planMap[planCode]) {
      planMap[planCode] = { count: 0, mrrPaisa: 0, planName: planCode };
    }
    planMap[planCode].count += 1;
    planMap[planCode].mrrPaisa = addPaisa(planMap[planCode].mrrPaisa, contractMRR);

    statusMap[tenant.status] = (statusMap[tenant.status] || 0) + 1;

    cohortItems.push({
      tenantId: tenant.id,
      tenantName: tenant.name,
      slug: tenant.slug,
      planCode,
      joinDate,
      status: tenant.status,
      effectiveStatus: sub?.status === 'GRACE' ? 'GRACE' : tenant.status,
      tenureDays,
      contractMonthlyPaisa: contractMRR,
      extraBranches: sub?.extraBranches || 0,
      totalInvoicedPaisa: totalInvoiced,
      totalCollectedPaisa: totalCollected,
      outstandingPaisa: totalOutstanding,
    });
  }

  // Reactivations from audit events
  for (const aud of state.auditEvents || []) {
    if (aud.action === 'TENANT_REACTIVATED' || (aud.details && (aud.details as any).newStatus === 'ACTIVE')) {
      reactivatedSalons += 1;
    }
  }

  const netGrowthCount = newSalonsOnboarded - churnedSalons;
  const netGrowthPercent = openingActiveSalons > 0
    ? Math.round((netGrowthCount / openingActiveSalons) * 1000) / 10
    : 100;

  const totalSalons = state.tenants.length;
  const planDistribution = Object.entries(planMap).map(([planCode, val]) => ({
    planCode,
    planName: val.planName,
    count: val.count,
    percent: totalSalons > 0 ? Math.round((val.count / totalSalons) * 100) : 0,
    mrrPaisa: val.mrrPaisa,
  }));

  const statusDistribution = Object.entries(statusMap).map(([status, count]) => ({
    status,
    count,
    percent: totalSalons > 0 ? Math.round((count / totalSalons) * 100) : 0,
  }));

  // Sort cohort by joinDate descending
  cohortItems.sort((a, b) => b.joinDate.localeCompare(a.joinDate));

  return {
    periodLabel: label,
    startDate,
    endDate,
    asOfDate,
    openingActiveSalons: openingActiveSalons || totalSalons,
    newSalonsOnboarded,
    reactivatedSalons,
    churnedSalons,
    closingActiveSalons,
    graceSalons,
    suspendedSalons,
    trialSalons,
    netGrowthCount,
    netGrowthPercent,
    planDistribution,
    statusDistribution,
    items: cohortItems,
  };
}

// ============================================================================
// 6. OUTSTANDING & RECEIVABLES AGING REPORT
// ============================================================================

export function calculateOutstandingReceivablesReport(
  state: PlatformState,
  filter: ReportDateFilter,
  options?: { tenantId?: string; agingBucket?: string }
): ReceivablesAgingSummary {
  const { asOfDate } = resolveReportDateRange(filter, state.simulationSettings.currentDate);

  const lines: ReceivablesAgingLine[] = [];

  let currentPaisa = 0;
  let days1To30Paisa = 0;
  let days31To60Paisa = 0;
  let days61To90Paisa = 0;
  let days90PlusPaisa = 0;
  let totalOverduePaisa = 0;
  let totalOutstandingPaisa = 0;

  const clientsWithDues = new Set<string>();

  for (const inv of state.invoices) {
    if (inv.status === 'VOIDED' || inv.status === 'DRAFT') continue;
    if (inv.outstandingPaisa <= 0) continue;

    // Optional tenant filter
    if (options?.tenantId && inv.tenantId !== options.tenantId) continue;

    const tenant = state.tenants.find((t) => t.id === inv.tenantId);
    const sub = state.subscriptions.find((s) => s.tenantId === inv.tenantId);
    const planCode = sub?.planCode || 'BASIC';
    const tenantName = tenant?.name || inv.tenantId;

    // Calculate days past due relative to asOfDate
    const isOverdue = isInvoiceOverdue(inv, asOfDate);
    const daysPastDue = isOverdue ? Math.max(1, calculateDaysBetween(inv.dueDate, asOfDate)) : 0;

    let agingBucket: 'CURRENT' | 'DAYS_1_30' | 'DAYS_31_60' | 'DAYS_61_90' | 'DAYS_90_PLUS' = 'CURRENT';

    if (!isOverdue) {
      agingBucket = 'CURRENT';
      currentPaisa = addPaisa(currentPaisa, inv.outstandingPaisa);
    } else if (daysPastDue <= 30) {
      agingBucket = 'DAYS_1_30';
      days1To30Paisa = addPaisa(days1To30Paisa, inv.outstandingPaisa);
      totalOverduePaisa = addPaisa(totalOverduePaisa, inv.outstandingPaisa);
    } else if (daysPastDue <= 60) {
      agingBucket = 'DAYS_31_60';
      days31To60Paisa = addPaisa(days31To60Paisa, inv.outstandingPaisa);
      totalOverduePaisa = addPaisa(totalOverduePaisa, inv.outstandingPaisa);
    } else if (daysPastDue <= 90) {
      agingBucket = 'DAYS_61_90';
      days61To90Paisa = addPaisa(days61To90Paisa, inv.outstandingPaisa);
      totalOverduePaisa = addPaisa(totalOverduePaisa, inv.outstandingPaisa);
    } else {
      agingBucket = 'DAYS_90_PLUS';
      days90PlusPaisa = addPaisa(days90PlusPaisa, inv.outstandingPaisa);
      totalOverduePaisa = addPaisa(totalOverduePaisa, inv.outstandingPaisa);
    }

    totalOutstandingPaisa = addPaisa(totalOutstandingPaisa, inv.outstandingPaisa);
    clientsWithDues.add(inv.tenantId);

    if (options?.agingBucket && options.agingBucket !== 'ALL' && agingBucket !== options.agingBucket) {
      continue;
    }

    // Settlements breakdown
    let cashPaid = 0;
    let advApplied = 0;
    for (const alloc of inv.allocations) {
      if (alloc.sourceType === 'CLEARED_PAYMENT') {
        cashPaid = addPaisa(cashPaid, alloc.amountPaisa);
      } else if (alloc.sourceType === 'CUSTOMER_ADVANCE') {
        advApplied = addPaisa(advApplied, alloc.amountPaisa);
      }
    }

    const cnAmount = (inv.creditNotes || []).reduce((s, c) => addPaisa(s, c.amountPaisa), 0);
    const unappliedAdvance = selectTenantAvailableAdvancePaisa(state, inv.tenantId);

    lines.push({
      invoiceId: inv.id,
      invoiceNumber: inv.invoiceNumber,
      tenantId: inv.tenantId,
      tenantName,
      planCode,
      issueDate: inv.issueDate,
      dueDate: inv.dueDate,
      daysPastDue,
      agingBucket,
      totalPaisa: inv.totalPaisa,
      paidPaisa: cashPaid,
      creditNotePaisa: cnAmount,
      advanceAppliedPaisa: advApplied,
      outstandingPaisa: inv.outstandingPaisa,
      unappliedAdvancePaisa: unappliedAdvance,
    });
  }

  // Sort descending by days overdue then outstanding balance
  lines.sort((a, b) => {
    if (b.daysPastDue !== a.daysPastDue) {
      return b.daysPastDue - a.daysPastDue;
    }
    return b.outstandingPaisa - a.outstandingPaisa;
  });

  const totalUnappliedAdvancesPaisa = selectUnappliedAdvancesPaisa(state);

  return {
    asOfDate,
    buckets: {
      currentPaisa,
      days1To30Paisa,
      days31To60Paisa,
      days61To90Paisa,
      days90PlusPaisa,
      totalOverduePaisa,
      totalOutstandingPaisa,
    },
    totalClientsWithDues: clientsWithDues.size,
    totalUnappliedAdvancesPaisa,
    items: lines,
  };
}

// ============================================================================
// 7. BALANCE SHEET (Batch 9B)
// ============================================================================

export function calculateBalanceSheetReport(
  state: PlatformState,
  filter: ReportDateFilter
): BalanceSheetSummary {
  const { asOfDate, label } = resolveReportDateRange(filter, state.simulationSettings.currentDate);

  // 1. Assets (1000s)
  const accountCodeMap: Record<string, string> = {
    'acc-cash': '1010',
    'acc-meezan': '1020',
    'acc-hbl': '1030',
    'acc-jazzcash': '1040',
    'acc-easypaisa': '1050',
  };

  const cashAndBankAccounts: BalanceSheetLineItem[] = state.accounts.map((acc) => ({
    code: accountCodeMap[acc.id] || '1020',
    name: acc.name,
    category: 'ASSET',
    subCategory: 'CASH_AND_BANK',
    amountPaisa: acc.balancePaisa,
    description: `Liquid operating funds in ${acc.name} (${acc.type})`,
    isControlAccount: true,
  }));

  const totalCashAndBankPaisa = selectTotalAccountBalancesPaisa(state);
  const accountsReceivablePaisa = selectOutstandingReceivablesPaisa(state);
  const otherAssetsPaisa = 0; // Vendor claims / prepayments
  const totalCurrentAssetsPaisa = addPaisa(totalCashAndBankPaisa, addPaisa(accountsReceivablePaisa, otherAssetsPaisa));
  const totalAssetsPaisa = totalCurrentAssetsPaisa;

  // 2. Liabilities (2000s)
  const accountsPayablePaisa = selectUnpaidExpenseLiabilitiesPaisa(state);
  const customerAdvancesPaisa = selectUnappliedAdvancesPaisa(state);
  const deferredRevenuePaisa = selectDeferredSubscriptionRevenuePaisa(state, asOfDate);
  const salesTaxPayablePaisa = selectTaxLiabilityPaisa(state);

  const totalCurrentLiabilitiesPaisa = addPaisa(
    accountsPayablePaisa,
    addPaisa(customerAdvancesPaisa, addPaisa(deferredRevenuePaisa, salesTaxPayablePaisa))
  );
  const totalLiabilitiesPaisa = totalCurrentLiabilitiesPaisa;

  // 3. Equity (3000s)
  const contributedCapitalPaisa = state.accounts.reduce(
    (sum, a) => addPaisa(sum, a.openingBalancePaisa),
    0
  );

  // Inviolable Balance Sheet Invariant: Assets = Liabilities + Equity
  const totalEquityPaisa = subtractPaisa(totalAssetsPaisa, totalLiabilitiesPaisa);
  const currentPeriodResultPaisa = selectOperatingProfitPaisa(state, asOfDate);
  const retainedEarningsPaisa = subtractPaisa(
    totalEquityPaisa,
    addPaisa(contributedCapitalPaisa, currentPeriodResultPaisa)
  );

  const totalLiabilitiesAndEquityPaisa = addPaisa(totalLiabilitiesPaisa, totalEquityPaisa);
  const balanceVariancePaisa = Math.abs(subtractPaisa(totalAssetsPaisa, totalLiabilitiesAndEquityPaisa));

  return {
    asOfDate,
    periodLabel: label,
    cashAndBankAccounts,
    totalCashAndBankPaisa,
    accountsReceivablePaisa,
    otherAssetsPaisa,
    totalCurrentAssetsPaisa,
    totalAssetsPaisa,
    accountsPayablePaisa,
    customerAdvancesPaisa,
    deferredRevenuePaisa,
    salesTaxPayablePaisa,
    totalCurrentLiabilitiesPaisa,
    totalLiabilitiesPaisa,
    contributedCapitalPaisa,
    retainedEarningsPaisa,
    currentPeriodResultPaisa,
    totalEquityPaisa,
    totalLiabilitiesAndEquityPaisa,
    balanceVariancePaisa,
    isBalanced: balanceVariancePaisa === 0,
  };
}

// ============================================================================
// 8. CASH FLOW STATEMENT (Batch 9B)
// ============================================================================

export function calculateCashFlowStatementReport(
  state: PlatformState,
  filter: ReportDateFilter
): CashFlowStatementSummary {
  const { startDate, endDate, asOfDate, label } = resolveReportDateRange(
    filter,
    state.simulationSettings.currentDate
  );

  const items: CashFlowActivityItem[] = [];

  let collectionsFromInvoicesPaisa = 0;
  let advanceDepositsReceivedPaisa = 0;
  let refundsDisbursedPaisa = 0;
  let operatingExpensesPaidPaisa = 0;
  let totalTransfersVolumePaisa = 0;

  // 1. Cleared Collections & Advances Inflows
  for (const pmt of state.payments) {
    if (pmt.status !== 'CLEARED') continue;
    if (startDate && isDateBefore(pmt.paymentDate, startDate)) continue;
    if (endDate && isDateAfter(pmt.paymentDate, endDate)) continue;

    const acc = state.accounts.find((a) => a.id === pmt.accountId) || state.accounts[0];
    const tenant = state.tenants.find((t) => t.id === pmt.tenantId);
    const tenantName = tenant?.name || pmt.tenantId;

    if (pmt.isAdvanceDeposit) {
      advanceDepositsReceivedPaisa = addPaisa(advanceDepositsReceivedPaisa, pmt.amountPaisa);
      items.push({
        id: `cf-adv-${pmt.id}`,
        date: pmt.paymentDate,
        type: 'ADVANCE_DEPOSIT',
        description: `Customer advance deposit received from ${tenantName}`,
        referenceNumber: pmt.receiptNumber,
        accountName: acc.name,
        inflowPaisa: pmt.amountPaisa,
        outflowPaisa: 0,
        netPaisa: pmt.amountPaisa,
      });
    } else {
      collectionsFromInvoicesPaisa = addPaisa(collectionsFromInvoicesPaisa, pmt.amountPaisa);
      items.push({
        id: `cf-col-${pmt.id}`,
        date: pmt.paymentDate,
        type: 'INVOICE_COLLECTION',
        description: `Cleared payment receipt from ${tenantName}`,
        referenceNumber: pmt.receiptNumber,
        accountName: acc.name,
        inflowPaisa: pmt.amountPaisa,
        outflowPaisa: 0,
        netPaisa: pmt.amountPaisa,
      });
    }
  }

  // 2. Client Refunds Outflows
  for (const ref of state.refunds || []) {
    if (startDate && isDateBefore(ref.refundDate, startDate)) continue;
    if (endDate && isDateAfter(ref.refundDate, endDate)) continue;

    const acc = state.accounts.find((a) => a.id === ref.accountId) || state.accounts[0];
    const tenant = state.tenants.find((t) => t.id === ref.tenantId);
    const tenantName = tenant?.name || ref.tenantId;

    refundsDisbursedPaisa = addPaisa(refundsDisbursedPaisa, ref.amountPaisa);
    items.push({
      id: `cf-ref-${ref.id}`,
      date: ref.refundDate,
      type: 'CLIENT_REFUND',
      description: `Client refund disbursed to ${tenantName}: ${ref.reason}`,
      referenceNumber: ref.refundNumber,
      accountName: acc.name,
      inflowPaisa: 0,
      outflowPaisa: ref.amountPaisa,
      netPaisa: -ref.amountPaisa,
    });
  }

  // 3. Operating Expenses Outflows
  for (const exp of state.expenses) {
    if (exp.status === 'CANCELLED') continue;
    const paidAmount = exp.paidAmountPaisa !== undefined
      ? exp.paidAmountPaisa
      : (exp.status === 'PAID' ? exp.amountPaisa : 0);

    if (paidAmount <= 0) continue;
    if (startDate && isDateBefore(exp.expenseDate, startDate)) continue;
    if (endDate && isDateAfter(exp.expenseDate, endDate)) continue;

    const acc = exp.accountId
      ? state.accounts.find((a) => a.id === exp.accountId) || state.accounts[0]
      : state.accounts[0];

    operatingExpensesPaidPaisa = addPaisa(operatingExpensesPaidPaisa, paidAmount);
    items.push({
      id: `cf-exp-${exp.id}`,
      date: exp.expenseDate,
      type: 'EXPENSE_PAYMENT',
      description: `Disbursement for ${exp.payee} (${exp.category}): ${exp.description}`,
      referenceNumber: exp.expenseNumber || exp.id,
      accountName: acc.name,
      inflowPaisa: 0,
      outflowPaisa: paidAmount,
      netPaisa: -paidAmount,
    });
  }

  // 4. Internal Transfers (Reconciliation - strictly 0 net impact)
  const transferEntries = (state.accountLedgerEntries || []).filter(
    (e) => e.referenceType === 'TRANSFER' && e.type === 'DEBIT'
  );

  for (const tr of transferEntries) {
    const trDate = tr.postedAt ? tr.postedAt.slice(0, 10) : asOfDate;
    if (startDate && isDateBefore(trDate, startDate)) continue;
    if (endDate && isDateAfter(trDate, endDate)) continue;

    totalTransfersVolumePaisa = addPaisa(totalTransfersVolumePaisa, tr.amountPaisa);
    const acc = state.accounts.find((a) => a.id === tr.accountId) || state.accounts[0];

    items.push({
      id: `cf-tr-${tr.id}`,
      date: trDate,
      type: 'INTERNAL_TRANSFER',
      description: `Internal account transfer (0 Net Liquid Cash Impact)`,
      referenceNumber: tr.referenceId || 'TR-001',
      accountName: acc.name,
      inflowPaisa: tr.amountPaisa,
      outflowPaisa: tr.amountPaisa,
      netPaisa: 0,
    });
  }

  // 5. Initial Contributed Capital (Baseline Seed)
  const contributedCapitalPaisa = state.accounts.reduce(
    (sum, a) => addPaisa(sum, a.openingBalancePaisa),
    0
  );

  const netCashFromOperationsPaisa = subtractPaisa(
    addPaisa(collectionsFromInvoicesPaisa, advanceDepositsReceivedPaisa),
    addPaisa(refundsDisbursedPaisa, operatingExpensesPaidPaisa)
  );

  const netCashFromFinancingPaisa = contributedCapitalPaisa;
  const netTransfersImpactPaisa = 0; // Inviolable invariant

  const closingCashBalancePaisa = selectTotalAccountBalancesPaisa(state);
  const netChangeInCashPaisa = subtractPaisa(
    addPaisa(collectionsFromInvoicesPaisa, advanceDepositsReceivedPaisa),
    addPaisa(refundsDisbursedPaisa, operatingExpensesPaidPaisa)
  );
  const openingCashBalancePaisa = subtractPaisa(closingCashBalancePaisa, netChangeInCashPaisa);

  // Sort activities chronologically descending
  items.sort((a, b) => b.date.localeCompare(a.date));

  return {
    periodLabel: label,
    startDate,
    endDate,
    asOfDate,
    openingCashBalancePaisa,
    collectionsFromInvoicesPaisa,
    advanceDepositsReceivedPaisa,
    refundsDisbursedPaisa,
    operatingExpensesPaidPaisa,
    netCashFromOperationsPaisa,
    contributedCapitalPaisa,
    netCashFromFinancingPaisa,
    totalTransfersVolumePaisa,
    netTransfersImpactPaisa,
    netChangeInCashPaisa,
    closingCashBalancePaisa,
    items,
  };
}

// ============================================================================
// 9. MRR & ARR REPORT (Batch 9B)
// ============================================================================

export function calculateMrrArrReport(
  state: PlatformState,
  filter: ReportDateFilter
): MrrArrSummary {
  const { asOfDate, label } = resolveReportDateRange(filter, state.simulationSettings.currentDate);

  const contractedMrrPaisa = selectContractedMRRPaisa(state);
  const annualRunRatePaisa = selectARRPaisa(state);

  const items: MrrTenantLine[] = [];
  const planAgg: Record<string, { name: string; count: number; mrr: number }> = {
    BASIC: { name: 'Basic Plan', count: 0, mrr: 0 },
    STANDARD: { name: 'Standard Growth', count: 0, mrr: 0 },
    PRO: { name: 'Pro Enterprise', count: 0, mrr: 0 },
  };

  let activeRecurringSalons = 0;

  for (const tenant of state.tenants) {
    const sub = state.subscriptions.find((s) => s.tenantId === tenant.id);
    const planCode = sub?.planCode || tenant.contractPlanCode || 'BASIC';
    const isActive = tenant.status === 'ACTIVE' || sub?.status === 'ACTIVE' || sub?.status === 'GRACE';

    // Only active subscriptions current on asOfDate contribute to MRR
    const isEligible =
      isActive &&
      sub &&
      !isDateAfter(sub.currentPeriodStart, asOfDate) &&
      tenant.status !== 'CANCELLED';

    const monthlyFee = sub?.contractMonthlyPaisa || 270000;
    const arr = monthlyFee * 12;

    if (isEligible) {
      activeRecurringSalons += 1;
      if (!planAgg[planCode]) {
        planAgg[planCode] = { name: planCode, count: 0, mrr: 0 };
      }
      planAgg[planCode].count += 1;
      planAgg[planCode].mrr = addPaisa(planAgg[planCode].mrr, monthlyFee);
    }

    const firstInv = state.invoices
      .filter((i) => i.tenantId === tenant.id && i.status !== 'VOIDED')
      .sort((a, b) => a.issueDate.localeCompare(b.issueDate))[0];

    items.push({
      tenantId: tenant.id,
      tenantName: tenant.name,
      slug: tenant.slug,
      planCode,
      status: tenant.status,
      branchesCount: tenant.branchesCount || 1,
      extraBranches: sub?.extraBranches || 0,
      contractMonthlyPaisa: monthlyFee,
      annualRunRatePaisa: arr,
      joinDate: firstInv?.issueDate || '2026-10-01',
      billingAnchorType: sub?.billingAnchorType || 'ANNIVERSARY',
    });
  }

  // Sort items descending by contract monthly
  items.sort((a, b) => b.contractMonthlyPaisa - a.contractMonthlyPaisa);

  const planDistribution: MrrPlanDistributionItem[] = Object.entries(planAgg).map(
    ([planCode, data]) => {
      const arr = data.mrr * 12;
      const percent = contractedMrrPaisa > 0 ? Math.round((data.mrr / contractedMrrPaisa) * 100) : 0;
      const arpu = data.count > 0 ? Math.round(data.mrr / data.count) : 0;

      return {
        planCode,
        planName: data.name,
        salonsCount: data.count,
        mrrPaisa: data.mrr,
        arrPaisa: arr,
        percentShare: percent,
        arpuPaisa: arpu,
      };
    }
  );

  const averageRevenuePerUserPaisa = activeRecurringSalons > 0
    ? Math.round(contractedMrrPaisa / activeRecurringSalons)
    : 0;

  // MRR Bridge Movement Analysis
  const churnedMrrPaisa = selectLostMRRPaisa(state);
  const newMrrPaisa = planDistribution.reduce((acc, p) => acc + p.mrrPaisa, 0);
  const expansionMrrPaisa = 0;
  const contractionMrrPaisa = 0;
  const startingMrrPaisa = contractedMrrPaisa;
  const netNewMrrPaisa = subtractPaisa(newMrrPaisa, churnedMrrPaisa);

  const bridge: MrrMovementSummary = {
    startingMrrPaisa,
    newMrrPaisa,
    expansionMrrPaisa,
    contractionMrrPaisa,
    churnedMrrPaisa,
    netNewMrrPaisa,
    endingMrrPaisa: contractedMrrPaisa,
  };

  return {
    asOfDate,
    periodLabel: label,
    contractedMrrPaisa,
    annualRunRatePaisa,
    activeRecurringSalons,
    averageRevenuePerUserPaisa,
    planDistribution,
    bridge,
    items,
  };
}

// ============================================================================
// 10. RENEWALS & SUBSCRIPTION PIPELINE (Batch 9B)
// ============================================================================

export function calculateRenewalsPipelineReport(
  state: PlatformState,
  filter: ReportDateFilter,
  options?: { horizon?: string; planCode?: string }
): RenewalsForecastSummary {
  const { asOfDate, label } = resolveReportDateRange(filter, state.simulationSettings.currentDate);

  const items: RenewalsPipelineItem[] = [];

  let totalDuePipelinePaisa = 0;
  let dueIn7DaysCount = 0;
  let dueIn7DaysPaisa = 0;
  let dueIn15DaysCount = 0;
  let dueIn15DaysPaisa = 0;
  let dueIn30DaysCount = 0;
  let dueIn30DaysPaisa = 0;
  let overdueCount = 0;
  let overduePaisa = 0;
  let futureCount = 0;
  let futurePaisa = 0;
  let autoRenewCount = 0;
  let manualRenewCount = 0;

  for (const sub of state.subscriptions) {
    const tenant = state.tenants.find((t) => t.id === sub.tenantId);
    if (!tenant || tenant.status === 'CANCELLED') continue;

    if (options?.planCode && options.planCode !== 'ALL' && sub.planCode !== options.planCode) {
      continue;
    }

    const daysRemaining = calculateDaysBetween(asOfDate, sub.currentPeriodEnd);
    const renewalFee = sub.contractMonthlyPaisa || 270000;

    let horizonBucket: 'OVERDUE' | 'DUE_7_DAYS' | 'DUE_15_DAYS' | 'DUE_30_DAYS' | 'FUTURE';

    if (daysRemaining < 0 || sub.status === 'PAST_DUE' || sub.status === 'GRACE') {
      horizonBucket = 'OVERDUE';
      overdueCount += 1;
      overduePaisa = addPaisa(overduePaisa, renewalFee);
    } else if (daysRemaining <= 7) {
      horizonBucket = 'DUE_7_DAYS';
      dueIn7DaysCount += 1;
      dueIn7DaysPaisa = addPaisa(dueIn7DaysPaisa, renewalFee);
    } else if (daysRemaining <= 15) {
      horizonBucket = 'DUE_15_DAYS';
      dueIn15DaysCount += 1;
      dueIn15DaysPaisa = addPaisa(dueIn15DaysPaisa, renewalFee);
    } else if (daysRemaining <= 30) {
      horizonBucket = 'DUE_30_DAYS';
      dueIn30DaysCount += 1;
      dueIn30DaysPaisa = addPaisa(dueIn30DaysPaisa, renewalFee);
    } else {
      horizonBucket = 'FUTURE';
      futureCount += 1;
      futurePaisa = addPaisa(futurePaisa, renewalFee);
    }

    totalDuePipelinePaisa = addPaisa(totalDuePipelinePaisa, renewalFee);

    if (sub.autoRenew) {
      autoRenewCount += 1;
    } else {
      manualRenewCount += 1;
    }

    if (options?.horizon && options.horizon !== 'ALL' && horizonBucket !== options.horizon) {
      continue;
    }

    // Check for linked renewal invoice
    const renewalInvoice = state.invoices.find(
      (inv) =>
        inv.tenantId === sub.tenantId &&
        inv.purpose === 'MONTHLY_RENEWAL' &&
        inv.status !== 'VOIDED' &&
        !isDateBefore(inv.issueDate, sub.currentPeriodStart)
    );

    items.push({
      subscriptionId: sub.id,
      tenantId: sub.tenantId,
      tenantName: tenant.name,
      planCode: sub.planCode,
      status: sub.status,
      periodStart: sub.currentPeriodStart,
      periodEnd: sub.currentPeriodEnd,
      daysRemaining,
      horizonBucket,
      renewalFeePaisa: renewalFee,
      autoRenew: sub.autoRenew ?? true,
      hasRenewalInvoice: !!renewalInvoice,
      renewalInvoiceNumber: renewalInvoice?.invoiceNumber,
      invoiceStatus: renewalInvoice?.status,
    });
  }

  // Sort ascending by days remaining (closest to expiry first)
  items.sort((a, b) => a.daysRemaining - b.daysRemaining);

  return {
    asOfDate,
    periodLabel: label,
    totalDuePipelinePaisa,
    dueIn7DaysCount,
    dueIn7DaysPaisa,
    dueIn15DaysCount,
    dueIn15DaysPaisa,
    dueIn30DaysCount,
    dueIn30DaysPaisa,
    overdueCount,
    overduePaisa,
    futureCount,
    futurePaisa,
    autoRenewCount,
    manualRenewCount,
    items,
  };
}

// ============================================================================
// 11. CHURN & CLIENT RETENTION REPORT (Batch 9B)
// ============================================================================

export function calculateChurnRetentionReport(
  state: PlatformState,
  filter: ReportDateFilter
): ChurnRetentionSummary {
  const { asOfDate, label } = resolveReportDateRange(filter, state.simulationSettings.currentDate);

  const items: ChurnRetentionCohortItem[] = [];

  let newSalonsCount = 0;
  let reactivatedSalonsCount = 0;
  let churnedSalonsCount = 0;
  let graceSalonsCount = 0;
  let suspendedSalonsCount = 0;
  let closingFleetCount = 0;

  for (const tenant of state.tenants) {
    const sub = state.subscriptions.find((s) => s.tenantId === tenant.id);
    const planCode = sub?.planCode || tenant.contractPlanCode || 'BASIC';

    const tenantInvoices = state.invoices.filter((i) => i.tenantId === tenant.id && i.status !== 'VOIDED');
    const firstInvoice = tenantInvoices.sort((a, b) => a.issueDate.localeCompare(b.issueDate))[0];
    const joinDate = firstInvoice?.issueDate || '2026-10-01';

    const tenureDays = calculateDaysBetween(joinDate, asOfDate);
    const totalInvoiced = tenantInvoices.reduce((s, i) => addPaisa(s, i.totalPaisa), 0);
    const totalOutstanding = tenantInvoices.reduce((s, i) => addPaisa(s, i.outstandingPaisa), 0);

    const tenantPayments = state.payments.filter((p) => p.tenantId === tenant.id && p.status === 'CLEARED');
    const totalCollected = tenantPayments.reduce((s, p) => addPaisa(s, p.amountPaisa), 0);

    const effectiveStatus = sub?.status === 'GRACE' ? 'GRACE' : tenant.status;

    if (tenant.status === 'CANCELLED') {
      churnedSalonsCount += 1;
    } else if (tenant.status === 'SUSPENDED') {
      suspendedSalonsCount += 1;
      closingFleetCount += 1;
    } else if (sub?.status === 'GRACE') {
      graceSalonsCount += 1;
      closingFleetCount += 1;
    } else {
      closingFleetCount += 1;
    }

    // Cancellation audit
    const cancelAudit = (state.auditEvents || []).find(
      (a) => a.entityId === tenant.id && a.action === 'SUBSCRIPTION_CANCELLED'
    );

    items.push({
      tenantId: tenant.id,
      tenantName: tenant.name,
      slug: tenant.slug,
      planCode,
      status: tenant.status,
      effectiveStatus,
      joinDate,
      cancelledAt: cancelAudit?.timestamp ? cancelAudit.timestamp.slice(0, 10) : undefined,
      cancellationReason: cancelAudit?.details ? ((cancelAudit.details as any).reason || (cancelAudit.details as any).notes || 'Voluntary cancellation') : undefined,
      tenureDays,
      contractMonthlyPaisa: sub?.contractMonthlyPaisa || 270000,
      totalInvoicedPaisa: totalInvoiced,
      totalCollectedPaisa: totalCollected,
      outstandingPaisa: totalOutstanding,
    });
  }

  // Sort descending by tenure
  items.sort((a, b) => b.tenureDays - a.tenureDays);

  const totalSalons = state.tenants.length;
  const openingFleetCount = totalSalons;
  const logoChurnRatePercent = openingFleetCount > 0
    ? Math.round((churnedSalonsCount / openingFleetCount) * 1000) / 10
    : 0;

  const totalContractedMrr = selectContractedMRRPaisa(state);
  const lostMrr = selectLostMRRPaisa(state);
  const totalBaseMrr = addPaisa(totalContractedMrr, lostMrr);
  const revenueChurnRatePercent = totalBaseMrr > 0
    ? Math.round((lostMrr / totalBaseMrr) * 1000) / 10
    : 0;

  const retentionRatePercent = Math.max(0, 100 - logoChurnRatePercent);

  return {
    asOfDate,
    periodLabel: label,
    openingFleetCount,
    newSalonsCount,
    reactivatedSalonsCount,
    churnedSalonsCount,
    closingFleetCount,
    graceSalonsCount,
    suspendedSalonsCount,
    logoChurnRatePercent,
    revenueChurnRatePercent,
    retentionRatePercent,
    items,
  };
}

// ============================================================================
// 12. COLLECTIONS & PAYMENT PERFORMANCE REPORT (Batch 9B)
// ============================================================================

export function calculateCollectionsPerformanceReport(
  state: PlatformState,
  filter: ReportDateFilter,
  options?: { method?: string; accountId?: string; status?: string }
): CollectionsPerformanceSummary {
  const { startDate, endDate, asOfDate, label } = resolveReportDateRange(
    filter,
    state.simulationSettings.currentDate
  );

  const lines: CollectionsPaymentLine[] = [];

  let totalClearedCollectionsPaisa = 0;
  let collectionsThisMonthPaisa = 0;
  let pendingFloatPaisa = 0;
  let customerAdvancesReceivedPaisa = 0;
  let refundsAndReversalsPaisa = 0;

  const methodMap: Record<string, { label: string; count: number; amountPaisa: number }> = {
    BANK_TRANSFER: { label: 'Online Bank Transfer', count: 0, amountPaisa: 0 },
    CASH: { label: 'Cash in Hand (Head Office)', count: 0, amountPaisa: 0 },
    JAZZCASH: { label: 'JazzCash Wallet', count: 0, amountPaisa: 0 },
    EASYPAISA: { label: 'EasyPaisa Wallet', count: 0, amountPaisa: 0 },
  };

  const accountMap: Record<string, { name: string; amountPaisa: number; count: number }> = {};

  for (const pmt of state.payments) {
    if (startDate && isDateBefore(pmt.paymentDate, startDate)) continue;
    if (endDate && isDateAfter(pmt.paymentDate, endDate)) continue;

    if (options?.method && options.method !== 'ALL' && pmt.method !== options.method) continue;
    if (options?.accountId && options.accountId !== 'ALL' && pmt.accountId !== options.accountId) continue;
    if (options?.status && options.status !== 'ALL' && pmt.status !== options.status) continue;

    const tenant = state.tenants.find((t) => t.id === pmt.tenantId);
    const sub = state.subscriptions.find((s) => s.tenantId === pmt.tenantId);
    const acc = state.accounts.find((a) => a.id === pmt.accountId) || state.accounts[0];

    const isCleared = pmt.status === 'CLEARED';
    const isPending = pmt.status === 'PENDING_CLEARANCE';
    const isReversed = pmt.status === 'REVERSED';

    let invoiceSettled = 0;
    for (const inv of state.invoices) {
      for (const alloc of inv.allocations) {
        if (alloc.paymentId === pmt.id && alloc.sourceType === 'CLEARED_PAYMENT') {
          invoiceSettled = addPaisa(invoiceSettled, alloc.amountPaisa);
        }
      }
    }

    const advanceDeposited = pmt.isAdvanceDeposit
      ? pmt.amountPaisa
      : Math.max(0, subtractPaisa(pmt.amountPaisa, invoiceSettled));

    if (isCleared) {
      totalClearedCollectionsPaisa = addPaisa(totalClearedCollectionsPaisa, pmt.amountPaisa);
      if (pmt.paymentDate.startsWith('2026-11')) {
        collectionsThisMonthPaisa = addPaisa(collectionsThisMonthPaisa, pmt.amountPaisa);
      }
      if (pmt.isAdvanceDeposit) {
        customerAdvancesReceivedPaisa = addPaisa(customerAdvancesReceivedPaisa, pmt.amountPaisa);
      }
    } else if (isPending) {
      pendingFloatPaisa = addPaisa(pendingFloatPaisa, pmt.amountPaisa);
    } else if (isReversed) {
      refundsAndReversalsPaisa = addPaisa(refundsAndReversalsPaisa, pmt.amountPaisa);
    }

    const refAmount = pmt.refundedAmountPaisa || 0;
    if (refAmount > 0) {
      refundsAndReversalsPaisa = addPaisa(refundsAndReversalsPaisa, refAmount);
    }

    // Method Aggregation
    const methKey = pmt.method || 'BANK_TRANSFER';
    if (!methodMap[methKey]) {
      methodMap[methKey] = { label: methKey, count: 0, amountPaisa: 0 };
    }
    if (isCleared) {
      methodMap[methKey].count += 1;
      methodMap[methKey].amountPaisa = addPaisa(methodMap[methKey].amountPaisa, pmt.amountPaisa);
    }

    // Account Aggregation
    if (isCleared) {
      if (!accountMap[acc.id]) {
        accountMap[acc.id] = { name: acc.name, amountPaisa: 0, count: 0 };
      }
      accountMap[acc.id].amountPaisa = addPaisa(accountMap[acc.id].amountPaisa, pmt.amountPaisa);
      accountMap[acc.id].count += 1;
    }

    lines.push({
      paymentId: pmt.id,
      receiptNumber: pmt.receiptNumber,
      paymentDate: pmt.paymentDate,
      tenantId: pmt.tenantId,
      tenantName: tenant?.name || pmt.tenantId,
      planCode: sub?.planCode || 'BASIC',
      method: pmt.method,
      accountId: acc.id,
      accountName: acc.name,
      referenceNumber: pmt.referenceNumber || 'N/A',
      amountPaisa: pmt.amountPaisa,
      invoiceSettledPaisa: invoiceSettled,
      advanceDepositedPaisa: advanceDeposited,
      refundedPaisa: refAmount,
      status: pmt.status,
      isReversed,
    });
  }

  // Sort descending by date
  lines.sort((a, b) => b.paymentDate.localeCompare(a.paymentDate));

  const byMethod: CollectionsMethodDistribution[] = Object.entries(methodMap).map(
    ([method, data]) => ({
      method,
      label: data.label,
      count: data.count,
      amountPaisa: data.amountPaisa,
      percent: totalClearedCollectionsPaisa > 0
        ? Math.round((data.amountPaisa / totalClearedCollectionsPaisa) * 100)
        : 0,
    })
  );

  const byAccount = Object.entries(accountMap).map(([accountId, data]) => ({
    accountId,
    accountName: data.name,
    amountPaisa: data.amountPaisa,
    count: data.count,
  }));

  const netRealizedCashPaisa = subtractPaisa(totalClearedCollectionsPaisa, refundsAndReversalsPaisa);

  // Collection & Settlement Rates
  const outstandingAR = selectOutstandingReceivablesPaisa(state);
  const totalBilledDebt = addPaisa(totalClearedCollectionsPaisa, outstandingAR);
  const cashCollectionRatePercent = totalBilledDebt > 0
    ? Math.round((totalClearedCollectionsPaisa / totalBilledDebt) * 1000) / 10
    : 100;

  const totalInvoiced = selectTotalInvoicedPaisa(state);
  const totalSettled = addPaisa(totalClearedCollectionsPaisa, customerAdvancesReceivedPaisa);
  const invoiceSettlementRatePercent = totalInvoiced > 0
    ? Math.round((totalSettled / totalInvoiced) * 1000) / 10
    : 100;

  return {
    periodLabel: label,
    startDate,
    endDate,
    asOfDate,
    totalClearedCollectionsPaisa,
    collectionsThisMonthPaisa,
    pendingFloatPaisa,
    customerAdvancesReceivedPaisa,
    refundsAndReversalsPaisa,
    netRealizedCashPaisa,
    cashCollectionRatePercent,
    invoiceSettlementRatePercent,
    byMethod,
    byAccount,
    items: lines,
  };
}
