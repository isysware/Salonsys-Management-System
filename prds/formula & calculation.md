# SalonSys SaaS Platform Portal — Formula & Calculation Contract

**Document type:** Canonical financial computation and reconciliation guide for Antigravity  
**Project phase:** Frontend-only deterministic simulated financial engine (not certified tax/accounting compliance)  
**Source baseline:** 12 Nov 2026 source through Batch 5B.1; `src/domain/calculations/*.ts`, `src/domain/selectors/index.ts`, `src/store/platformReducer.ts`  
**Important:** Where this guide states an *expected business invariant*, it should be enforced/tested against source; do **not** overwrite existing behavior based on an unapproved assumption. Known limitations and policy questions are explicitly identified.

## 1. Financial definitions — do not mix metrics

| Metric | Meaning | Exclusions / note |
|---|---|---|
| Contracted MRR | Eligible recurring **monthly normalized** contracted charges at a given business date | Setup, tax, one-time charges, cash timing, cancelled/ineligible coverage |
| ARR | Contracted MRR × 12 | Not annual invoices/cash |
| Gross invoiced amount | Sum of valid gross invoice totals issued in selected period | Not synonymous with earned revenue |
| Cleared collections | Actual simulated receipt amounts marked `CLEARED`, within payment date window | Pending/reversed, transfers, advance *applications* |
| Accounts receivable (AR) | Unsettled portion of valid issued invoices | Unapplied advances are not automatically netted |
| Overdue AR | Open invoice amount where `dueDate < asOfDate` | Part-paid invoice may be overdue; void/draft excluded |
| Customer advance | Cleared receipt value reserved but not applied to invoices | Liability, not earnings |
| Deferred subscription revenue | Net invoiced future-service subscription value not yet earned | Not equal to cash advance |
| Setup fee invoiced | Net valid setup charges after setup discount/waiver | Not monthly recurring |
| Setup fee collected/settled | Cleared payment allocation applied to setup fee portion | Never assume invoice fully paid |
| Setup fee earned | Per documented setup-fulfillment/recognition policy | Collected ≠ earned by default |
| Earned subscription revenue | Amount attributable to **delivered service days**, regardless of payment | Setup and tax excluded |
| Expense | Posted iSysware company operating cost | Salon operational cost excluded |
| Operating result | Recognized platform revenue less recognized platform expenses | Demo estimate until complete corporate journals |
| Lost MRR | Cancelled subscribers' lost recurring run-rate | SaaS KPI, **not** P&L expense |

**All amount-based reports must state `period` vs `as-of` vs `contract run-rate` and whether their data is current demo state or a reconstructed historical snapshot.**

## 2. Money rules (source: `calculations/money.ts`)

- Canonical stored value: `amountPaisa: number`, safe integer. `1 PKR = 100 paisa`.
- Format rupees *only for display*: `formatPKR(amountPaisa)`; never use formatted strings as state/accounting totals.
- `assertSafePaisa(amount)` rejects non-finite, fractional and unsafe integer **paisa** values.
- Arithmetic: `addPaisa(...)`, `subtractPaisa(a,b)`, `multiplyPaisa(a,factor)`; validate intermediate products and bounds.
- Rounding on percentage/proration: deterministic nearest-paisa half-up for nonnegative amounts via existing helpers. Define negative/refund rounding consistently before enabling new operations.
- Currency inputs: strict full-string parse with at most **2 decimal places** for commercial price forms. E.g. `"6000"` → `600000`; `"6000.50"` → `600050`; reject `"6000abc"`, negatives where unsupported, scientific notation, blank required values.
- Discounts cannot exceed permitted target charge; **reject** invalid submitted values instead of silently clamping to conceal errors in a UI posting path.
- Numeric quantity and branch limits must be nonnegative/positive **integers** as defined per use case.

## 3. Coverage, dates and proration (source: `calculations/dates.ts`)

- All service coverage intervals are **`[periodStart, periodEnd)`**: inclusive start, **exclusive end**.
- `2026-11-15` through `2026-12-01` means **16 service days (Nov 15–30)**.
- Calendar date computations use ISO `YYYY-MM-DD` and the business timezone `Asia/Karachi`. Avoid browser timezone shifts when converting dates to timestamps.
- Monthly anniversary: `periodEnd = addMonths(start, 1)` (source clamps month ends); annual: `addMonths(start, 12)`.
- Calendar alignment: custom first period begins on agreed date; ends at **first of following month exclusive**, then ordinary calendar periods begin with no gaps/overlaps.
- **Prorated monthly charge**: `roundPaisa(monthlyFeePaisa × activeServiceDays / daysInRelevantMonth)`.
- Example: Standard PKR 5,500 × 16/30 = `293,333 paisa` = **PKR 2,933.33**. Setup PKR 7,500 + first prorated fee PKR 2,933.33 = **PKR 10,433.33** before tax and branch add-ons.
- Extra branches for same short period use the corresponding unit rate × eligible branch count and consistent coverage/proration.
- Important *QA boundary*: the current first-invoice implementation prorates with the **start month denominator**. If custom first period crosses multiple calendar months, either implement a properly approved segmented proration formula (month by month) or reject unsupported ranges. Do not silently apply 16/30 logic to a 45-day period.
- Date due = issue date + agreed due days as stored; overdue only after due date (`dueDate < asOfDate`), not on due date.
- Business simulation “through 2026-11-02 end of day” must be translated consistently to end-exclusive cutoff `2026-11-03` for service-day recognition if required. Current selector APIs differ in date semantics; test/report this explicitly rather than changing all silently.

## 4. Approved plan and extra-branch amounts

| Tier | Monthly base paisa | Annual base paisa | Setup paisa | Extra branch / month paisa |
|---|---:|---:|---:|---:|
| Basic | 270,000 | 3,240,000 | 500,000 | not permitted |
| Standard | 550,000 | 6,600,000 | 750,000 | 150,000 |
| Pro | 750,000 | 9,000,000 | 1,000,000 | 200,000 |

First invoice totals (before tax/discount): Basic 770,000 paisa, Standard 1,300,000 paisa, Pro 1,750,000 paisa. Annual Pro + 1 extra branch: `1,000,000 + 9,000,000 + (200,000 × 12) = 12,400,000 paisa` = **PKR 124,000**.

**Approved Basic:** exactly **1 branch**, no extra. **Standard/Pro:** one included branch and charge per additional branch. Current `maxBranches`, `maxStaff`, `maxDevices` beyond Basic are **provisional demo controls**, not approved commercial ceilings.

## 5. Single first invoice — source: `calculateFirstInvoiceBreakdown`

A first invoice should contain separately identifiable immutable line purposes: `SETUP_FEE`, subscription period (`MONTHLY_RENEWAL`/`ANNUAL_SUBSCRIPTION`/`CUSTOM_PRORATION` as currently modeled), and `EXTRA_BRANCH` when applicable. `Invoice.purpose = FIRST_INVOICE`. Pricing snapshot includes plan/version, agreed prices, waiver, separate discounts, tax settings, extra-branch count/rate, cycle, actor and timestamp.

**Net setup:** `S = agreedSetupFee − validatedSetupDiscount` (with `0 ≤ validatedSetupDiscount ≤ agreedSetupFee`); waived setup = zero, with original/waived amount in snapshot. **Do not charge initial setup again at renewal or upgrade.**

**Net base subscription:** `B = validFirstPeriodPrice − subscriptionDiscount`. First-period price may be full monthly, agreed annual or approved custom proration/manual override.

**Extra branches:** `E = extraBranchesCount × eligibleMonthlyExtraRate` for full month; for full annual coverage `E = extraBranchesCount × eligibleMonthlyExtraRate × 12`; prorate short custom first period per coverage.

**Subtotal before tax:** `N = S + B + E` (after discounts); source's `Invoice.subtotalPaisa` can store the **pre-discount gross** plus separate `Invoice.discountPaisa`, so don't assume `subtotalPaisa === N`.

**Tax exclusive:** `T = roundPaisa(taxableNetBase × rate%)`; `invoiceTotal = N + T`.

**Tax inclusive:** `tax = grossIncluded − roundPaisa(grossIncluded × 100/(100+rate))`; **invoiceTotal is inclusive**, not `N + tax` again. Tax is liability, **never subscription or setup earned income**.

**Line allocation:** setup discount reduces setup, subscription discount reduces subscription (not setup), applicable credit-note/tax adjustments preserve origin. Any tax attributable to extra branches must reconcile to category/subline breakdown; verify line versus header allocation before reporting it as fully implemented.

**Snapshot immutability:** future catalogue price/feature updates and tax-policy changes cannot retroactively recalculate posted invoices.

### Three example invoices

| Scenario | Setup | Subscription | Extras | Total before tax |
|---|---:|---:|---:|---:|
| Basic first month | 5,000 | 2,700 | 0 | **7,700** |
| Standard from Nov 15, short Nov period | 7,500 | 2,933.33 | 0 | **10,433.33** |
| Negotiated 2,000/mo + agreed 10,000 setup | 10,000 | 2,000 | 0 | **12,000** |

For annual upfront payment of Standard PKR 66,000, **the cash receipt is PKR 66,000 but earned revenue is delivered progressively**, never all immediately because payment was received.

## 6. Receivables and payments

**Invoice balance:** `OpenInvoiceAR = validInvoiceTotal − validClearedAllocatedPayments − appliedAdvance − validCreditNotes`. Validate over-allocation before posting (do not silently use zero clamps). Invoice statuses (`ISSUED`, `PARTIALLY_PAID`, `PAID`, `OVERDUE`, `VOIDED`) reflect balance and effective due date, with separate overdue facet where needed.

Example: first invoice PKR 12,000, cleared payment PKR 5,000 → AR **PKR 7,000**. If payment is `PENDING_CLEARANCE`, AR remains **PKR 12,000** and cash/bank asset remains unchanged.

**Payment uniqueness:** global payment ID, receipt number and idempotency key; bank reference uniqueness scoped to receiving account as designed in current reducer. Reject duplicate initial/onboarding IDs, invoice natural billing identity and cross-tenant allocations.

**Committed payment funds:** `sum(direct allocations + reserved customer advance)` **≤ cleared receipt amount**. Future applications of existing advances do not create another receipt.

**Overpayment example:** Cleared PKR 15,000 on PKR 12,000 invoice → valid PKR 12,000 allocated to AR and PKR 3,000 customer advance liability (subject to canonical chosen allocation command/policy). New company cash = PKR 15,000 once; new earned revenue is **not** PKR 15,000.

**Setup-first partial settlement** is current explicit policy for a mixed first invoice: valid settled allocation clears setup line before subscription line; store `setupFeeSettledPaisa` and `subscriptionSettledPaisa`. **Do not infer line collections only via total invoice paid amount** for arbitrary future adjustment paths; apply documented deterministic line allocation rules.

## 7. Receivables roll-forward and aging

**Current AR:** `sum(nonvoid, nondraft invoices' outstandingPaisa)`. Source: `selectOutstandingReceivablesPaisa`.

**AR as-of:** requires dated issuance, dated payment allocations, advance applications and valid credit notes; current-stored invoice outstanding is **not** sufficient for arbitrary prior dates. For historical reports, build an event-based reconstruction or clearly label “Current Demo AR”.

**Aging buckets based on open amount at chosen as-of:** `Current (not yet due)`, `1–30`, `31–60`, `61–90`, `90+` days after due. Invoice can be *Partially Paid* **and** *Overdue*; the remainder appears once in aging.

**Client ledger/khata, future UI:** Opening receivable + posted invoice debits − cleared allocations − authorized credit notes ± approved adjustments = Closing AR. Unapplied advances appear in a separate liability register until applied.

## 8. Customer advances

Current `CustomerAdvance.unappliedBalancePaisa` is the balance stock. Entries `DEPOSIT` add reserved funds and `CONSUMPTION` apply funds to invoices (without extra cash inflow). In the company account ledger, only the **original cleared payment** debits cash/bank.

Example: PKR 66,000 received as 12-month advance today:

- Cash/bank asset +PKR 66,000 on clearance.
- Customer advance liability +PKR 66,000 until invoiced/allocated as the agreed workflow requires.
- **No instantaneous 12 months earned subscription revenue.**
- Advance application later: customer advance liability decreases; invoice AR decreases; company cash **does not increase again**.

Do not conflate *unapplied advance* and *deferred invoiced future-service revenue*; they can coexist with different source entries.

## 9. MRR, ARR, churn and active subscription eligibility

Canonical source: `selectContractedMRRPaisa(state)` based on **one effective subscription per tenant**, eligible period and lifecycle. Source's `sub.contractMonthlyPaisa` is intended to be the **agreed recurring monthly run-rate**, including recurring extra branch rates and applicable contracted recurring reductions when present. Do not use `invoice.totalPaisa`, the latest catalogue monthly rate or payment amount as MRR.

`MRR = Σ eligible tenants' net contracted monthly recurring rate`. For billed annual plans, use **monthly-normalized contract rate**; annual invoice amount does not make MRR 12 times larger. `ARR = 12 × MRR`.

Include current eligibility per source documented policy (currently active and eligible grace; see `isSubscriptionActiveOnDate`); exclude future-starting, cancelled, suspended, expired without valid override/grace. Document manual-hold exceptions. Trial inclusion is policy-dependent; do not invent unconditional paid MRR for free trials.

MRR bridge for future reports: `Opening MRR + New + Expansion + Reactivation − Contraction − Churn = Closing MRR` using **dated, auditable contract changes**, not arbitrary differences from current tenant count. `LostMRR` is the churn run-rate, not expense.

## 10. Subscription-earned and deferred revenue

**Accrual service earning** (source: `selectAccrualSubscriptionRevenue`):

For each valid nonvoid/nondraft invoice with `subscriptionNetPaisa` (excluding setup fee and tax), coverage `[s,e)`, and a reporting overlap `[a,b)` constrained to delivered service/cutoff:

`EarnedForOverlap = roundPaisa(subscriptionNetPaisa × overlapServiceDays / totalCoverageDays)`.

`EarnedSubscriptionRevenue = Σ earnedForOverlap` across eligible invoices. **Payment status does not control earned days.** Under the accounting policy, credits and cancellations must reverse/reduce correct coverage and classification.

**Deferred subscription revenue (as currently modeled):** `NetInvoicedSubscription − CumulativeEarnedSubscription`, subject to supported void/credit adjustments. This is an **unearned billed amount**, not automatically identical to cash advance.

**Financial chart bucket reconciliation:** Do **not** round separate daily shares independently and add them if they drift; derive bucket earning from cumulative accrued values: `BucketEarned = AccruedAtBucketEnd − AccruedAtBucketStart`. Then `Σ buckets = same-period canonical accrual` exactly, no missing paisa.

Chart windows: **30 actual days**; **90 actual days** (one 6-day partial week + twelve 7-day weeks where applicable); **12 calendar months** with current partial month bounded by simulation date. Gross invoices group by issue date; cleared collections by payment date; earned service by coverage. Label the lines accordingly.

## 11. Setup fee recognition and reporting

Source selectors: `selectSetupFeesInvoicedPaisa`, `selectSetupFeesCollectedPaisa`, `selectSetupFeesOutstandingPaisa`, `selectSetupFeesWaivedOrDiscountedPaisa`, `selectRecognizedSetupRevenuePaisa`, `selectDeferredSetupRevenuePaisa`.

Current `SetupFeeRecognitionPolicy` enumerates:

1. `UPON_ONBOARDING_FULFILLMENT` (default).
2. `UPON_PAYMENT_COLLECTION` (explicit optional demo policy, **cash-based**; do not falsely call this standard accrual).
3. `DEFERRED` (no recognition until authorized release per policy).

**Billed setup ≠ Collected setup ≠ Earned setup.** For fulfilled setup, recognize net valid charge according to policy and date; otherwise hold as deferred. If setup fulfillment date is missing, avoid falsely telling the user that onboarding was fulfilled. Do not include setup in MRR or ARR.

**Watch point:** existing source has legacy fallback for invoices lacking explicit `setupFeeSettledPaisa`. Before accountant-level reports, reconcile explicit line-based allocation under full/partial/advance/credit reversals. Similar attention is needed for tax components and deferred setup when recognition switches.

## 12. Cash/bank/wallet accounts and company expenses

Asset account movement uses:

`ClosingAccountBalance = OpeningAccountBalance + Σ(DEBIT asset increases) − Σ(CREDIT asset decreases)`.

Example: Company bank opening PKR 20,000 + cleared deposit PKR 5,000 − paid hosting expense PKR 2,000 = closing **PKR 23,000**.

Internal cash-to-bank transfer: bank debit + cash credit of identical amount; **consolidated cash unchanged**, no new revenue/expense. Do not count transfers as collections or cash-flow generation.

**Company expense** must represent iSysware company operating costs (hosting, marketing, tools, salaries, etc.), not each salon's own POS expenses. A paid cash expense credits the company asset account and debits the appropriate expense in the **later corporate GL**; if unpaid expense/AP not currently modeled, never invent supplier-payable journal entries on reports.

**Current limitation:** the existing `accountLedgerEntries` is an **asset-account ledger**, not the entire corporate double-entry journal. The company Trial Balance and Balance Sheet require a **separately implemented, source-linked balanced mock journal**; do not compute decorative balanced totals.

## 13. Profit, tax and professional statement policy

- `RecognizedRevenue = recognized subscription + recognized setup + authorized other company service revenue − valid contra-revenue`, **excluding tax**.
- `OperatingResult = RecognizedRevenue − recognized direct/operating costs and expenses` according to period cutoffs. Current Dashboard operating result is explicitly a **simulated estimate**.
- `TaxLiability` tracks applicable billed tax/adjustments under configured tax timing; **does not appear as earned sales income**. No real Pakistan tax jurisdiction/rate should be guessed.
- **Future GL posting examples (not yet implemented):** invoice DR AR / CR Deferred Subscription Revenue (+ Tax Payable where applicable); delivered service DR Deferred Revenue / CR Earned Subscription Revenue; cleared receipt DR Cash/Bank / CR AR; unallocated cash DR Cash/Bank / CR Customer Advances; advance application DR Customer Advances / CR AR; paid company expense DR Expense / CR Cash/Bank; bank transfer DR destination account / CR source account.
- Trial Balance: Sum debit balances = sum credit balances (from actual journals). Balance Sheet: Assets = Liabilities + Equity with proper retained profit. Cash Flow: real cash receipts/disbursements, exclude internal transfers from consolidated cash change.

**These journal examples are future design guidance.** Do not claim production financial compliance based on the present frontend mock asset-account ledger.

## 14. Golden reconciliation and regression test matrix

| Scenario | Expected assertion |
|---|---|
| First Basic / Standard / Pro | PKR 7,700 / 13,000 / 17,500 before tax |
| Pro annual, one extra branch | PKR 124,000 incl setup before tax |
| Standard Nov 15 → Dec 1 short period | PKR 2,933.33 base subscription; PKR 10,433.33 incl setup |
| Negotiated custom contract | PKR 10,000 setup + PKR 2,000 monthly = PKR 12,000 |
| Waived setup | Setup net=0, MRR still base recurring value |
| Cleared partial 5k on 12k first invoice | Cleared collections +5k, invoice AR 7k; line allocation deterministic |
| Pending 5k on 12k | Cleared collections +0, invoice AR 12k, bank +0 |
| Surplus 15k on 12k | Once-only cash +15k, invoice AR 0, customer advance +3k |
| Repeat onboarding / repeat invoice issue | No duplicate salon, setup fee, cash receipt or ID |
| Future-starting subscription | Pending Activation; excluded from current MRR |
| Expired without valid grace/override | Not Active; exclude expired MRR; lifecycle partition still sums to tenants |
| Annual cash paid in advance | Cash +annual receipt once; earned revenue allocated to delivered days |
| Account bank transfer | Asset accounts move in opposite directions; consolidated cash unchanged |
| Partial overdue invoice | Included in partial status and overdue bucket once |
| Applied advance | Invoice AR down; advance liability down; **no new cash collection** |
| Posted financial reversal | Source history retained; inverse entries; no negative hidden clamps |
| Plan catalogue version updated | Existing client contract rate/features and old invoices unchanged |
| 30/90/12-month charts | Bucket totals reconcile to canonical selectors to **0 paisa difference** |
| Professional reports | Filtered table = KPI = chart = PDF/Excel/print totals; source drilldowns |

## 15. Unresolved policy and source-review checklist

Before implementing a new business calculation, explicitly state assumptions for:

- Tax jurisdiction, inclusive/exclusive treatment, rounding and recognition trigger.
- Setup fulfillment event and whether setup fees should defer until delivered.
- Cross-month custom proration, anniversary month-end alignment, credits/partial refunds.
- Past-due/grace/suspended/manual-hold treatment of MRR and entitlement access.
- Annual prepay/deferred subscription timing, billed vs cash advances.
- Default quotas and provisional policy labels.
- Historical reporting as-of rebuild vs current demo snapshot.
- Source code's exact settlement behavior on invoice credit notes, reversals and allocation priority.

If current source and a desired formula differ, **show a minimal reproducible test before changing the engine**. Protect all 270 existing tests and add scenario-level assertions for any new change.

## 16. Useful canonical source reference quick map

| Task | Existing source to read/use |
|---|---|
| PKR conversion/tax/discount/proration | `src/domain/calculations/money.ts` |
| Period dates/anniversary/calendar/leap-year | `src/domain/calculations/dates.ts` |
| First invoice and price snapshots | `src/domain/calculations/firstInvoice.ts` |
| Financial and lifecycle dashboard selectors | `src/domain/selectors/index.ts` |
| Posting/idempotency/advance/reversal | `src/store/platformReducer.ts`, `src/store/platformActions.ts` |
| Frontend persistence/safe commands | `src/store/PlatformStore.tsx` |
| Plan versions/approved defaults | `src/domain/constants/plans.ts` |
| One authoritative 20-key feature catalogue | `src/domain/constants/featureModules.ts` |
| Onboarding draft validation | `src/domain/types/onboarding.ts` |
| Regression baseline | `src/test/financialEngine.test.ts` |
| Accountant-style reporting target | `SalonSys_SaaS_Accounting_Reporting_Blueprint_v1_1.md` (when copied into root) |
