/**
 * SalonSys SaaS Platform Portal — Business & Financial Reporting Types
 *
 * Defines enterprise contracts for all 6 dedicated reporting views:
 * 1. Income & Expense Overview
 * 2. Detailed Income Report
 * 3. Detailed Expense Report
 * 4. Operating Profit & Loss (P&L)
 * 5. Salon Growth & Status Report
 * 6. Outstanding & Receivables Aging Report
 */

export type ReportDatePreset =
  | 'TODAY'
  | 'YESTERDAY'
  | 'THIS_WEEK'
  | 'THIS_MONTH'
  | 'LAST_MONTH'
  | 'THIS_YEAR'
  | 'ALL_TIME'
  | 'CUSTOM';

export interface ReportDateFilter {
  preset: ReportDatePreset;
  startDate?: string;
  endDate?: string;
  asOfDate?: string;
}

// ============================================================================
// 1. INCOME & EXPENSE OVERVIEW
// ============================================================================
export interface IncomeExpenseMonthlyPoint {
  monthKey: string;            // '2026-10', '2026-11'
  monthLabel: string;          // 'Oct 2026', 'Nov 2026'
  recognizedIncomePaisa: number;
  operatingExpensesPaisa: number;
  operatingProfitPaisa: number;
  cashCollectedPaisa: number;
  cashDisbursedPaisa: number;
  netCashFlowPaisa: number;
}

export interface IncomeExpenseOverviewSummary {
  periodLabel: string;
  startDate?: string;
  endDate?: string;
  recognizedIncomePaisa: number;
  operatingExpensesPaisa: number;
  operatingProfitPaisa: number;
  operatingMarginPercent: number;
  cashCollectedPaisa: number;
  cashDisbursedPaisa: number;
  netCashFlowPaisa: number;
  outstandingReceivablesPaisa: number;
  monthlyBreakdown: IncomeExpenseMonthlyPoint[];
}

// ============================================================================
// 2. DETAILED INCOME REPORT
// ============================================================================
export interface DetailedIncomeLine {
  id: string;
  invoiceNumber: string;
  issueDate: string;
  dueDate: string;
  tenantId: string;
  tenantName: string;
  planCode: string;
  purpose: string;
  status: string;
  grossAmountPaisa: number;
  discountPaisa: number;
  taxPaisa: number;
  netBilledRevenuePaisa: number;
  subscriptionPortionPaisa: number;
  setupPortionPaisa: number;
  extraBranchesPortionPaisa: number;
  cashPaidPaisa: number;
  advanceAppliedPaisa: number;
  creditNotePaisa: number;
  refundedPaisa: number;
  outstandingPaisa: number;
}

export interface DetailedIncomeSummary {
  periodLabel: string;
  startDate?: string;
  endDate?: string;
  totalInvoicedPaisa: number;
  totalDiscountPaisa: number;
  totalTaxPaisa: number;
  netRevenuePaisa: number;
  subscriptionRevenuePaisa: number;
  setupRevenuePaisa: number;
  extraBranchesRevenuePaisa: number;
  cashCollectedPaisa: number;
  advanceAppliedPaisa: number;
  creditNotesPaisa: number;
  refundsDisbursedPaisa: number;
  outstandingReceivablesPaisa: number;
  items: DetailedIncomeLine[];
}

// ============================================================================
// 3. DETAILED EXPENSE REPORT
// ============================================================================
export interface DetailedExpenseLine {
  id: string;
  expenseNumber: string;
  expenseDate: string;
  dueDate?: string;
  payee: string;
  category: string;
  categoryLabel: string;
  description: string;
  referenceNumber?: string;
  status: string;
  amountPaisa: number;
  paidAmountPaisa: number;
  payableBalancePaisa: number;
  accountId?: string;
  accountName?: string;
  isReversed: boolean;
  recoveryReceived: boolean;
  recoveredAmountPaisa: number;
}

export interface DetailedExpenseSummary {
  periodLabel: string;
  startDate?: string;
  endDate?: string;
  totalIncurredPaisa: number;
  totalCashDisbursedPaisa: number;
  totalPayableLiabilitiesPaisa: number;
  totalReversedPaisa: number;
  netRecognizedExpensePaisa: number;
  byCategory: { category: string; label: string; amountPaisa: number; count: number; percent: number }[];
  byAccount: { accountId: string; accountName: string; amountPaisa: number }[];
  items: DetailedExpenseLine[];
}

// ============================================================================
// 4. OPERATING PROFIT & LOSS (P&L)
// ============================================================================
export interface ProfitAndLossSummary {
  periodLabel: string;
  startDate?: string;
  endDate?: string;
  asOfDate: string;
  // Operating Revenue
  subscriptionRevenuePaisa: number;
  setupFeeRevenuePaisa: number;
  extraBranchRevenuePaisa: number;
  grossBilledRevenuePaisa: number;
  discountsPaisa: number;
  creditNotesPaisa: number;
  salesReturnsPaisa: number;
  netOperatingRevenuePaisa: number;
  // Operating Expenses (OPEX by category)
  expensesByCategory: { category: string; label: string; code: string; amountPaisa: number }[];
  totalOperatingExpensesPaisa: number;
  // Operating Profitability
  grossOperatingProfitPaisa: number;
  operatingProfitMarginPercent: number;
  // Non-P&L Balance Sheet Segregations
  customerAdvancesHeldPaisa: number;
  taxLiabilitiesCollectedPaisa: number;
  cashCollectionsPaisa: number;
  cashDisbursementsPaisa: number;
  netCashFlowPaisa: number;
  accrualVsCashVariancePaisa: number;
}

// ============================================================================
// 5. SALON GROWTH & STATUS REPORT
// ============================================================================
export interface SalonGrowthCohortItem {
  tenantId: string;
  tenantName: string;
  slug: string;
  planCode: string;
  joinDate: string;
  status: string;
  effectiveStatus: string;
  tenureDays: number;
  contractMonthlyPaisa: number;
  extraBranches: number;
  totalInvoicedPaisa: number;
  totalCollectedPaisa: number;
  outstandingPaisa: number;
}

export interface SalonGrowthSummary {
  periodLabel: string;
  startDate?: string;
  endDate?: string;
  asOfDate: string;
  openingActiveSalons: number;
  newSalonsOnboarded: number;
  reactivatedSalons: number;
  churnedSalons: number;
  closingActiveSalons: number;
  graceSalons: number;
  suspendedSalons: number;
  trialSalons: number;
  netGrowthCount: number;
  netGrowthPercent: number;
  planDistribution: { planCode: string; planName: string; count: number; percent: number; mrrPaisa: number }[];
  statusDistribution: { status: string; count: number; percent: number }[];
  items: SalonGrowthCohortItem[];
}

// ============================================================================
// 6. OUTSTANDING & RECEIVABLES AGING REPORT
// ============================================================================
export interface ReceivablesAgingBucketSummary {
  currentPaisa: number;        // Not yet due
  days1To30Paisa: number;      // 1-30 days overdue
  days31To60Paisa: number;     // 31-60 days overdue
  days61To90Paisa: number;     // 61-90 days overdue
  days90PlusPaisa: number;     // 90+ days overdue
  totalOverduePaisa: number;
  totalOutstandingPaisa: number;
}

export interface ReceivablesAgingLine {
  invoiceId: string;
  invoiceNumber: string;
  tenantId: string;
  tenantName: string;
  planCode: string;
  issueDate: string;
  dueDate: string;
  daysPastDue: number;
  agingBucket: 'CURRENT' | 'DAYS_1_30' | 'DAYS_31_60' | 'DAYS_61_90' | 'DAYS_90_PLUS';
  totalPaisa: number;
  paidPaisa: number;
  creditNotePaisa: number;
  advanceAppliedPaisa: number;
  outstandingPaisa: number;
  unappliedAdvancePaisa: number; // Segregated, never netted!
}

export interface ReceivablesAgingSummary {
  asOfDate: string;
  buckets: ReceivablesAgingBucketSummary;
  totalClientsWithDues: number;
  totalUnappliedAdvancesPaisa: number; // Held in trust
  items: ReceivablesAgingLine[];
}

// ============================================================================
// 7. BALANCE SHEET (Batch 9B)
// ============================================================================
export interface BalanceSheetLineItem {
  code: string;
  name: string;
  category: 'ASSET' | 'LIABILITY' | 'EQUITY';
  subCategory?: string;
  amountPaisa: number;
  description?: string;
  isControlAccount?: boolean;
}

export interface BalanceSheetSummary {
  asOfDate: string;
  periodLabel: string;
  // Assets
  cashAndBankAccounts: BalanceSheetLineItem[];
  totalCashAndBankPaisa: number;
  accountsReceivablePaisa: number;
  otherAssetsPaisa: number;
  totalCurrentAssetsPaisa: number;
  totalAssetsPaisa: number;
  // Liabilities
  accountsPayablePaisa: number;
  customerAdvancesPaisa: number;
  deferredRevenuePaisa: number;
  salesTaxPayablePaisa: number;
  totalCurrentLiabilitiesPaisa: number;
  totalLiabilitiesPaisa: number;
  // Equity
  contributedCapitalPaisa: number;
  retainedEarningsPaisa: number;
  currentPeriodResultPaisa: number;
  totalEquityPaisa: number;
  // Verification Invariant: Assets = Liabilities + Equity
  totalLiabilitiesAndEquityPaisa: number;
  balanceVariancePaisa: number;
  isBalanced: boolean;
}

// ============================================================================
// 8. CASH FLOW STATEMENT (Batch 9B)
// ============================================================================
export interface CashFlowActivityItem {
  id: string;
  date: string;
  type: 'INVOICE_COLLECTION' | 'ADVANCE_DEPOSIT' | 'CLIENT_REFUND' | 'EXPENSE_PAYMENT' | 'INTERNAL_TRANSFER' | 'CAPITAL_SEED';
  description: string;
  referenceNumber: string;
  accountName: string;
  inflowPaisa: number;
  outflowPaisa: number;
  netPaisa: number;
}

export interface CashFlowStatementSummary {
  periodLabel: string;
  startDate?: string;
  endDate?: string;
  asOfDate: string;
  openingCashBalancePaisa: number;
  // Operating Cash Flows
  collectionsFromInvoicesPaisa: number;
  advanceDepositsReceivedPaisa: number;
  refundsDisbursedPaisa: number;
  operatingExpensesPaidPaisa: number;
  netCashFromOperationsPaisa: number;
  // Financing Cash Flows
  contributedCapitalPaisa: number;
  netCashFromFinancingPaisa: number;
  // Internal Transfers (0 net impact)
  totalTransfersVolumePaisa: number;
  netTransfersImpactPaisa: number; // Always strictly 0
  // Closing Cash
  netChangeInCashPaisa: number;
  closingCashBalancePaisa: number;
  items: CashFlowActivityItem[];
}

// ============================================================================
// 9. MRR & ARR REPORT (Batch 9B)
// ============================================================================
export interface MrrPlanDistributionItem {
  planCode: string;
  planName: string;
  salonsCount: number;
  mrrPaisa: number;
  arrPaisa: number;
  percentShare: number;
  arpuPaisa: number;
}

export interface MrrMovementSummary {
  startingMrrPaisa: number;
  newMrrPaisa: number;
  expansionMrrPaisa: number;
  contractionMrrPaisa: number;
  churnedMrrPaisa: number;
  netNewMrrPaisa: number;
  endingMrrPaisa: number;
}

export interface MrrTenantLine {
  tenantId: string;
  tenantName: string;
  slug: string;
  planCode: string;
  status: string;
  branchesCount: number;
  extraBranches: number;
  contractMonthlyPaisa: number;
  annualRunRatePaisa: number;
  joinDate: string;
  billingAnchorType: string;
}

export interface MrrArrSummary {
  asOfDate: string;
  periodLabel: string;
  contractedMrrPaisa: number;
  annualRunRatePaisa: number;
  activeRecurringSalons: number;
  averageRevenuePerUserPaisa: number; // ARPU
  planDistribution: MrrPlanDistributionItem[];
  bridge: MrrMovementSummary;
  items: MrrTenantLine[];
}

// ============================================================================
// 10. RENEWALS & SUBSCRIPTION PIPELINE (Batch 9B)
// ============================================================================
export interface RenewalsPipelineItem {
  subscriptionId: string;
  tenantId: string;
  tenantName: string;
  planCode: string;
  status: string;
  periodStart: string;
  periodEnd: string;
  daysRemaining: number;
  horizonBucket: 'OVERDUE' | 'DUE_7_DAYS' | 'DUE_15_DAYS' | 'DUE_30_DAYS' | 'FUTURE';
  renewalFeePaisa: number;
  autoRenew: boolean;
  hasRenewalInvoice: boolean;
  renewalInvoiceNumber?: string;
  invoiceStatus?: string;
}

export interface RenewalsForecastSummary {
  asOfDate: string;
  periodLabel: string;
  totalDuePipelinePaisa: number;
  dueIn7DaysCount: number;
  dueIn7DaysPaisa: number;
  dueIn15DaysCount: number;
  dueIn15DaysPaisa: number;
  dueIn30DaysCount: number;
  dueIn30DaysPaisa: number;
  overdueCount: number;
  overduePaisa: number;
  futureCount: number;
  futurePaisa: number;
  autoRenewCount: number;
  manualRenewCount: number;
  items: RenewalsPipelineItem[];
}

// ============================================================================
// 11. CHURN & CLIENT RETENTION REPORT (Batch 9B)
// ============================================================================
export interface ChurnRetentionCohortItem {
  tenantId: string;
  tenantName: string;
  slug: string;
  planCode: string;
  status: string;
  effectiveStatus: string;
  joinDate: string;
  cancelledAt?: string;
  cancellationReason?: string;
  tenureDays: number;
  contractMonthlyPaisa: number;
  totalInvoicedPaisa: number;
  totalCollectedPaisa: number;
  outstandingPaisa: number;
}

export interface ChurnRetentionSummary {
  asOfDate: string;
  periodLabel: string;
  openingFleetCount: number;
  newSalonsCount: number;
  reactivatedSalonsCount: number;
  churnedSalonsCount: number;
  closingFleetCount: number;
  graceSalonsCount: number;
  suspendedSalonsCount: number;
  logoChurnRatePercent: number;
  revenueChurnRatePercent: number;
  retentionRatePercent: number;
  items: ChurnRetentionCohortItem[];
}

// ============================================================================
// 12. COLLECTIONS & PAYMENT PERFORMANCE REPORT (Batch 9B)
// ============================================================================
export interface CollectionsPaymentLine {
  paymentId: string;
  receiptNumber: string;
  paymentDate: string;
  tenantId: string;
  tenantName: string;
  planCode: string;
  method: string;
  accountId: string;
  accountName: string;
  referenceNumber: string;
  amountPaisa: number;
  invoiceSettledPaisa: number;
  advanceDepositedPaisa: number;
  refundedPaisa: number;
  status: string;
  isReversed: boolean;
}

export interface CollectionsMethodDistribution {
  method: string;
  label: string;
  count: number;
  amountPaisa: number;
  percent: number;
}

export interface CollectionsPerformanceSummary {
  periodLabel: string;
  startDate?: string;
  endDate?: string;
  asOfDate: string;
  totalClearedCollectionsPaisa: number;
  collectionsThisMonthPaisa: number;
  pendingFloatPaisa: number;
  customerAdvancesReceivedPaisa: number;
  refundsAndReversalsPaisa: number;
  netRealizedCashPaisa: number;
  cashCollectionRatePercent: number;
  invoiceSettlementRatePercent: number;
  byMethod: CollectionsMethodDistribution[];
  byAccount: { accountId: string; accountName: string; amountPaisa: number; count: number }[];
  items: CollectionsPaymentLine[];
}
