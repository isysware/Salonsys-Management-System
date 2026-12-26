# SalonSys SaaS Platform Portal — Business Rules, Financial & Reporting Audit

This document satisfies **Part 4 (Business Rules & Financial Audit)** and **Part 7 (Reporting & Analytics Audit)**. All formulas, baselines, reconciliations, and risks are traced directly to `src/domain/calculations/`, `src/domain/selectors/`, `src/store/platformReducer.ts`, and observed CLI output from `npx tsx scripts/audit-financial-matrix.ts`.

---

## PART 4 — BUSINESS RULES & FINANCIAL AUDIT

### 4.1 Currency & Date Arithmetic Standards
- **Minor Units (`src/domain/calculations/money.ts`):** All monetary quantities are stored and processed as safe integer **paisa** (`PAISA_PER_PKR = 100`). Every addition/subtraction uses `assertSafePaisa` (`addPaisa`, `subtractPaisa`), percentage/tax uses half-up rounding (`Math.round(...)`), and inputs validate via `rupeesToPaisa` / `parsePKRInput`.
- **End-Exclusive Service Windows (`src/domain/calculations/dates.ts`):** Subscriptions and invoices cover `[periodStart, periodEnd)` in `Asia/Karachi` (`YYYY-MM-DD`). Renewal anchoring preserves month-end dates (`Jan 31 -> Feb 28 -> Mar 31`).
- **Scope Separation:** SalonSys Platform Portal strictly governs **iSysware SaaS subscription billing** (setup fees, recurring plans, extra branches, sales tax, collections, client advances, refunds, and receiving bank/wallet/cash accounts). Tenant POS/stylist/salon finances are excluded, and company-wide OPEX / GL / P&L / Balance Sheet / Cash Flow were archived/redirected in Batch 11 (`src/App.tsx`).

### 4.2 SaaS Plan Pricing & Immutability Rules (`src/domain/constants/plans.ts`)
| Tier Code | Monthly Fee | Annual Fee (12x) | One-Time Setup | Included Branches | Extra Branch / Mo | Max Quotas (`Branches / Staff / Devices`) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **`BASIC`** | `270000` (PKR 2,700) | `3240000` (PKR 32,400) | `500000` (PKR 5,000) | 1 | `0` (Forbidden) | `1 / 8 / 1` |
| **`STANDARD`** | `550000` (PKR 5,500) | `6600000` (PKR 66,000) | `750000` (PKR 7,500) | 1 | `150000` (PKR 1,500) | `5 / 25 / 3` |
| **`PRO`** | `750000` (PKR 7,500) | `9000000` (PKR 90,000) | `1000000` (PKR 10,000) | 1 | `200000` (PKR 2,000) | `20 / 100 / 10` |

- **Immutable Contract Snapshots:** Updating a tier creates a new immutable `PlanVersion` (`PUBLISH_PLAN_VERSION`). Existing tenants retain their historical `contractPlanVersionId` and agreed rates until upgraded/downgraded or explicitly migrated (`BULK_MIGRATE_PLAN_PRICING`).

### 4.3 First Invoice, Discounts & Tax Formulas (`src/domain/calculations/firstInvoice.ts`)
1. **Setup Fee:**
   $$\text{netSetupFeePaisa} = \text{agreedSetupFeePaisa} - \min(\text{agreedSetupFeePaisa},\ \text{setupDiscountPaisa})$$
   *(or `0` if `setupFeeWaived === true`; cannot cross-subsidize subscription discounts).*
2. **Subscription & Extra Branches:**
   - **Custom First Period (`billingAnchor === 'CUSTOM_FIRST_PERIOD'`):** `prorateDailyPaisa(monthlyRate, daysActive, totalDaysInMonth)` applied separately to `monthlyRate` and each extra branch. *(Note: UI option `'CALENDAR_MONTH'` in `SalonOnboardingWizard.tsx:1223` falls back to `'ANNIVERSARY'` due to key mismatch in `onboardingAdapter.ts:397`).*
   - **Annual (`ANNUAL`):** `annualPrice + (extraBranches × extraBranchUnitPrice × 12)`.
   - **Monthly (`MONTHLY`):** `monthlyPrice + (extraBranches × extraBranchUnitPrice)`.
   - $\text{netSubscriptionPaisa} = (\text{baseSubscriptionPaisa} - \min(\text{baseSubscriptionPaisa},\ \text{subscriptionDiscountPaisa})) + \text{netExtraBranchesPaisa}$.
3. **Tax Calculation (`money.ts:169-202`):**
   - **Tax Exclusive (`!isTaxInclusive`):** `taxAmountPaisa = Math.round((taxablePaisa * rate) / 100)` computed separately on `netSetupFeePaisa` (`setupTaxPaisa`) and `netSubscriptionPaisa` (`subscriptionTaxPaisa`).
   - **Tax Inclusive (`isTaxInclusive`):** `netAmount = Math.round((gross * 100) / (100 + rate))`, `taxAmount = gross - netAmount`.
   - *(Gap: `SalonOnboardingWizard.tsx` does NOT pass `systemSettings.taxAndDiscounts.defaultTaxRatePercent` into `calculateFirstInvoiceBreakdown`, defaulting first invoices to 0% tax).*

### 4.4 Payment Allocation, Partial Collections & Customer Advances (`Khata`)
- **`SETUP_FIRST` Settlement Split (`firstInvoice.ts:517-541`):**
  When settling an invoice with both Setup Fee and Subscription charges via `RECORD_PAYMENT` or `ONBOARD_TENANT`, `determinePaymentAllocationBreakdown()` allocates cash strictly up to remaining net `SETUP_FEE` first, and applies remaining funds to `SUBSCRIPTION`.
- **Surplus & Direct Deposits (`CustomerAdvance`):**
  - If a `CLEARED` payment exceeds `invoice.outstandingPaisa` (or `paymentMode === 'ADVANCE'`), excess funds credit `customerAdvances[tenantId].unappliedBalancePaisa` as a **trust liability**.
  - `PENDING_CLEARANCE` payments do **NOT** reduce `invoice.outstandingPaisa`, do **NOT** enter `PaymentAccount.balancePaisa`, do **NOT** credit `CustomerAdvance`, and do **NOT** activate `PENDING` subscriptions.
- **Advance Consumption (`APPLY_ADVANCE_TO_INVOICE`):** Deducts `unappliedBalancePaisa`, appends a `CONSUMPTION` entry, reduces `invoice.outstandingPaisa`, and does **NOT** post to `PaymentAccount` (cash was already recognized when the advance deposit cleared).
- **Idempotency & Duplicate Prevention:**
  - `ISSUE_INVOICE` rejects duplicate `(tenantId + purpose + periodStart + periodEnd)` on active (`!= VOIDED`) renewal invoices.
  - `RECORD_PAYMENT` rejects duplicate `idempotencyKey`, duplicate global `receiptNumber`, and duplicate `referenceNumber` per `accountId` among non-`REVERSED` payments.

### 4.5 Invoice Status, Credit Notes, Refunds & Reversals
- **Credit Notes (`APPLY_CREDIT_NOTE`, `platformReducer.ts:1710-1807`):**
  - Blocks `VOIDED` and settled (`outstandingPaisa === 0`) invoices.
  - Reduces **both** `inv.totalPaisa -= amountPaisa` AND `inv.outstandingPaisa -= amountPaisa`, appends `CreditNote` + `CREDIT_NOTE` allocation, transitions to `PAID` if `outstandingPaisa === 0`. Zero bank/cash movement.
- **Refunds (`RECORD_REFUND`, `platformReducer.ts:1809-2116`):**
  - Supports `INVOICE_REFUND`, `PAYMENT_REFUND`, and `ADVANCE_REFUND`. Requires `account.balancePaisa >= amountPaisa`.
  - Credits asset `PaymentAccount.balancePaisa -= amountPaisa` and appends `AccountLedgerEntry` (`CREDIT`).
  - For `PAYMENT_REFUND`: increments `payment.refundedAmountPaisa`, unwinds invoice paid amounts & advance deposits, and flips `payment.status = 'REVERSED'` if `newRefunded === payment.amountPaisa` (`L1986-1987`).
- **Payment Reversals (`REVERSE_TRANSACTION`, `platformReducer.ts:2118+`):**
  - Requires `CLEARED` status, `refundedAmountPaisa === 0`, sufficient `PaymentAccount.balancePaisa`, and blocks if an associated advance deposit was already partially consumed.

### 4.6 Revenue Recognition, MRR/ARR & Subscription Renewals
- **Renewal Billing (`renewalBilling.ts`):** Strictly **zero setup fee** invariant on `MONTHLY_RENEWAL` / `ANNUAL_SUBSCRIPTION`. Issuing a renewal invoice creates AR only; `currentPeriodEnd` extends **only when settled** (`PAID`).
- **Accrual Subscription Revenue (`selectAccrualSubscriptionRevenue`, `selectors/index.ts:802-846`):**
  For each non-`VOIDED`/`DRAFT` invoice, takes `getInvoiceSubscriptionPortionPaisa(inv)` (gross subscription lines minus subscription discounts & non-setup credit notes), and prorates daily over `[periodStart, min(asOfDate, periodEnd))` overlapped with optional `[startDate, endDate)`.
- **Setup Fee Recognition (`selectRecognizedSetupRevenuePaisa`, `selectors/index.ts:740-777`):** Controlled by `setupFeeRecognitionPolicy` (`UPON_ONBOARDING_FULFILLMENT` default, `UPON_PAYMENT_COLLECTION`, or `DEFERRED`). Strictly excluded from MRR/ARR.
- **Contracted MRR & ARR (`selectors/index.ts:414-437`):** Sums `sub.contractMonthlyPaisa` for non-`CANCELLED` and non-`SUSPENDED` tenants whose effective subscription is active on `currentDate`; `ARR = MRR × 12`.

### 4.7 Verified Quantitative Baseline (`scripts/audit-financial-matrix.ts` Output)
Executed `npx tsx scripts/audit-financial-matrix.ts` directly against the `BASELINE_DATE = '2026-11-02'` seed state:
- **Gross Invoiced (`selectTotalInvoicedPaisa`):** `4,653,333 paisa` (**PKR 46,533.33**)
- **Recognized Earned Revenue (`selectRecognizedTotalRevenuePaisa`):** `2,146,742 paisa` (**PKR 21,467.42**)
- **Cleared Collections (`selectClearedCollectionsPaisa`):** `7,920,000 paisa` (**PKR 79,200.00**)
- **Outstanding Receivables (`selectOutstandingReceivablesPaisa`):** `2,783,333 paisa` (**PKR 27,833.33**)
- **Unapplied Customer Advances (`selectUnappliedAdvancesPaisa`):** `6,050,000 paisa` (**PKR 60,500.00**)
- **Contracted MRR / ARR:** `2,590,000 paisa` (**PKR 25,900.00**) / `31,080,000 paisa` (**PKR 310,800.00**)
- **Double-Entry Asset Account Reconciliation:** **RECONCILED (0.00 PKR variance)** across all 5 accounts (`Opening + Debits - Credits === balancePaisa`).

### 4.8 Discovered Financial & Accounting Risks (Code-Verified)

| Risk Area | Exact Code Evidence | Failure / Distortion Mechanism |
| :--- | :--- | :--- |
| **Full Payment Refund Double-Entries in Client Khata** | `platformReducer.ts:1986-1987` + `clientLedger.ts:224-273, 309-390` | A full `PAYMENT_REFUND` sets `payment.status = 'REVERSED'`. `clientLedger.ts` then emits BOTH a `PAYMENT_REVERSAL` debit (for `'REVERSED'` status) AND a `CUSTOMER_REFUND` debit (from `state.refunds`), double-counting the debit on the client ledger view! |
| **Missing `setupFeeSettledPaisa` Split on Proofs & Advances** | `platformReducer.ts:1222-1403` (`APPLY_ADVANCE_TO_INVOICE`), `1495-1515` (`VERIFY_PAYMENT_PROOF`) | Only `RECORD_PAYMENT` and `ONBOARD_TENANT` call `determinePaymentAllocationBreakdown()`. Payments settled via proof verification or Khata advance never update `setupFeeSettledPaisa` / `subscriptionSettledPaisa`, understating `selectSetupFeesCollectedPaisa()`. |
| **Credit Note Double-Subtraction in Archived P&L Engine** | `platformReducer.ts:1759` + `reports.ts:681-704` | `APPLY_CREDIT_NOTE` mutates `inv.totalPaisa -= amount` AND appends to `inv.creditNotes`. `calculateProfitAndLossReport()` subtracts `creditNotesPaisa` from net invoice revenue (via `getInvoiceSubscriptionNetPaisa` if net lines used, or gross lines minus discounts AND contra-revenue credit notes — note in `reports.ts:681-704` credit notes are pulled separately into `totalContraRevenue`, while `DetailedIncomeReport` uses mutated `inv.totalPaisa` for invoiced totals). *(Also note mutating `inv.totalPaisa` violates immutable historical invoice snapshots).* |
| **Silent Non-Atomic Multi-Action Operations** | `ChangeSubscriptionPriceModal.tsx:152-200`, `GenerateInvoicePage.tsx:221`, `ReceivePaymentModal.tsx` | Sequential `executeCommand` pairs (`ADJUST_SUBSCRIPTION_PRICE` + `APPLY_TEMPORARY_DISCOUNT`; `ISSUE_INVOICE` + `APPLY_ADVANCE_TO_INVOICE`; `RECORD_PAYMENT` + `RECORD_ADVANCE`) commit the 1st action even if the 2nd fails or errors are suppressed. |
| **Fake UI Success on Reducer Failure** | `GenerateRenewalInvoiceModal.tsx:178-207`, `SubscriptionLifecycleModal.tsx:172-198`, `BatchRenewalBillingModal.tsx:79-95` | These wrap `executeCommand` in `try/catch` and never inspect `result.success`. Reducer rejections show `"Success"` screens to operators! |
| **Missing `result` Validation & Unwired Settings** | `SalonOnboardingWizard.tsx:285-321`, `GenerateInvoicePage.tsx:635` | Onboarding omits `systemSettings.taxAndDiscounts.defaultTaxRatePercent`; changing tax rate in Settings does not affect first invoice onboarding calculations. |
| **Unprotected LocalStorage Mutation & Race Condition** | `PlatformStore.tsx:146-152` | Two browser tabs share `'salonsys_platform_state_v2'`. Last tab to change state overwrites the entire JSON blob, silently clobbering payments/invoices/ledger entries created in the other tab. |

---

## PART 7 — REPORTING & ANALYTICS AUDIT

### 7.1 Actual Report Count Inventory (12 Total Coded = 7 Active + 5 Archived)
- **Active SaaS Operational & Revenue Reports (7 Dedicated Routes + 1 Hub `/reports`):**
  1. Detailed Income Report (`/reports/detailed-income`, UI badge `Report 2`)
  2. Salon Growth & Status Report (`/reports/salon-growth`, UI badge `Report 5`)
  3. Outstanding & Receivables Aging Report (`/reports/receivables-aging`, UI badge `Report 6`)
  4. MRR & ARR Valuation Report (`/reports/mrr-arr`, UI badge `Report 9`)
  5. Renewals & Subscription Pipeline Report (`/reports/renewals-forecast`, UI badge `Report 10`)
  6. Churn & Client Retention Report (`/reports/churn-retention`, UI badge `Report 11`)
  7. Collections & Payment Performance Report (`/reports/collections-performance`, UI badge `Report 12`)
- **Archived / Excluded Non-SaaS Reports (5 Pages on disk, redirected to `/reports` in `App.tsx:115-119`):**
  `IncomeExpenseOverviewPage`, `DetailedExpenseReportPage`, `ProfitAndLossReportPage`, `BalanceSheetPage`, `CashFlowStatementPage`.

### 7.2 Report-by-Report Specification & Reconciliation Audit

| Report / Dashboard View | Calculation Function & Source Entities | Filters & Date Presets | Key Metrics & Reconciliation Status | Discrepancies / Backend Requirements |
| :--- | :--- | :--- | :--- | :--- |
| **1. Detailed Income Report** (`/reports/detailed-income`) | `calculateDetailedIncomeReport()` (`reports.ts:368`); Source: `invoices` (excl. `VOIDED`/`DRAFT`), `tenants`, `plans` | Presets (`THIS_MONTH` default) + custom range + Tenant, Plan (`BASIC/STANDARD/PRO` hardcoded), Status + search | **Reconciles** gross invoiced (`4,653,333`) & AR (`2,783,333`) with `0` variance; shows **intentional** Cash vs Billed difference & does not show daily accrual proration (flagged by matrix audit). | Filtered `searchTerm` rows do **NOT** recalculate KPI cards or `grandTotals`; `exportToCSV` omits `grandTotals`; backend SQL aggregation needed over `invoices` & `invoice_lines`. |
| **2. Salon Growth & Status Report** (`/reports/salon-growth`) | `calculateSalonGrowthReport()` (`reports.ts:812`); Source: `tenants`, `subscriptions`, `invoices`, `payments`, `auditEvents` | Presets (`THIS_MONTH` default) + Plan + Effective Status + search | **RECONCILIATION BUG:** `audit-financial-matrix.ts` outputs **`Total Registered: 9` for 8 seed tenants** because `reports.ts:867-869` counts `sub?.status === 'GRACE'` in BOTH `graceSalons` AND `closingActiveSalons`! | Counts `state.tenants.find` (first sub) instead of `getEffectiveSubscriptionForTenant`; reactivations parse unstructured `auditEvents`; filtered `grandTotals` shows `'-'` for invoiced/collected/AR. |
| **3. Outstanding & Receivables Aging** (`/reports/receivables-aging`) | `calculateOutstandingReceivablesReport()` (`reports.ts:965`); Source: `invoices` (`outstandingPaisa > 0`), `customerAdvances` | Presets (`ALL_TIME` default) + Aging Bucket (5 buckets: `CURRENT`, `1-30`, `31-60`, `61-90`, `90+`) + Tenant + search | **Reconciles `0` variance** to `selectOutstandingReceivablesPaisa` (`2,783,333`) and keeps `unappliedAdvancePaisa` (`6,050,000`) strictly segregated (never netted). | Filtered `searchTerm` doesn't update `grandTotals` or KPIs; backend SQL aging query keyed on `(asOfDate - due_date)`. |
| **4. MRR & ARR Report** (`/reports/mrr-arr`) | `calculateMrrArrReport()` (`reports.ts:1366`); Source: `tenants`, `subscriptions`, `plans` | Presets (`ALL_TIME` default) + Plan + search | **Reconciles `0` variance** with `selectContractedMRRPaisa` (`2,590,000`) & ARR (`31,080,000`), excluding `CANCELLED`/`SUSPENDED` & future-starting `tnt-custom-07`. | Filtering by `selectedPlanCode` or `searchTerm` changes visible rows without updating `contractedMrrPaisa` KPI or `grandTotals`. MRR bridge relies on current snapshot rather than historical ledger table. |
| **5. Renewals & Subscription Pipeline** (`/reports/renewals-forecast`) | `calculateRenewalsPipelineReport()` (`reports.ts:1487`); Source: `subscriptions`, `tenants`, `invoices` | Presets (`ALL_TIME` default) + Horizon (`OVERDUE`, `DUE_7/15/30_DAYS`, `FUTURE`) + Plan + search | **Pipeline includes `SUSPENDED` tenant (`tnt-susp-05`)** because `L1512` only excludes `CANCELLED` (reports 7 salons / `3,410,000` paisa). Uses `contractMonthlyPaisa` even on `ANNUAL` cycle. | Link `"Manage"` points to `/subscriptions/renewals` (redirects); filtered `searchTerm` doesn't update `grandTotals`. |
| **6. Churn & Retention Report** (`/reports/churn-retention`) | `calculateChurnRetentionReport()` (`reports.ts:1611`); Source: `tenants`, `subscriptions`, `invoices`, `payments`, `auditEvents` | Presets (`ALL_TIME` default) + Status (`TRIAL` omitted from `<select>`) + Plan + search | Summarizes opening/new/reactivated/churned/closing counts, logo churn %, revenue churn %, retention %. | Uses `grandTotals` from `filteredItems` for collected/AR (`'-'` for MRR); status dropdown omits `TRIAL`. |
| **7. Collections & Payment Performance** (`/reports/collections-performance`) | `calculateCollectionsPerformanceReport()` (`reports.ts:1717`); Source: `payments`, `invoices`, `accounts`, `customerAdvances` | Presets (`ALL_TIME` default) + Method (`GATEWAY` & `CHEQUE` omitted!) + Account + Status + search | **Reconciles `0` variance** to `selectClearedCollectionsPaisa` (`7,920,000 paisa`), `pendingFloat: 0`, `collectionRate: 74%`. | Links row `"Details"` to `/billing/payments` (redirects); method filter dropdown omits `'GATEWAY'` and `'CHEQUE'`. |
| **8. Dashboard Overview & Embedded Analytics** (`/dashboard`, `?tab=analytics`) | Selectors in `selectors/index.ts` & `selectors/analytics.ts`; Charts: `RevenueCollectionsChart`, `RevenueTrajectoryChart`, `PaymentChannelsDonutChart`, `PlanDistributionChart`, `ReceivablesAgingChart`, `RenewalsPipelineChart` | Dashboard: `today \| 7d \| 30d \| month`; Analytics toolbar: `preset` + `planCode` (`ALL \| BASIC \| STANDARD \| PRO \| ENTERPRISE`) | All 4 dashboard hero KPI cards, 7-metric strip, and SVG charts render from live `PlatformStore` selectors. | **Broken Analytics Tier Filter:** `filters.planCode` (`ENTERPRISE` isn't even a valid tier!) is never passed to any analytics selector! **Partial Date Filter:** `selectExecutiveAnalyticsSummary` ignores `startDate`/`endDate` for revenue/invoicing/collections. Only analytics CSV/Excel/PDF check `export` permission (`Print` is unguarded; 7 reports have zero RBAC). |
