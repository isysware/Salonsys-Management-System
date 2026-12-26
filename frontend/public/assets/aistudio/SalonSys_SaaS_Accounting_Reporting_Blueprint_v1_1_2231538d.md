# SalonSys SaaS Platform Portal — Professional Accounting & Reporting Blueprint

**Version:** 1.1 — Frontend reporting contract, 02 November 2026 (Batch 2.2A setup-fee alignment)  
**Owner:** iSysware / SalonSys  
**Scope now:** Frontend-only, deterministic simulated data. **No** backend, database, live integrations, scheduled jobs, or real tax filing.  
**Design source:** `newdesign.md` (Rose Velvet / Wine gradients / Frosted Glass / Inter / dense tables).  
**Architecture source:** `SalonSys_SaaS_Platform_Frontend_Master_Flow.md`; preserve the existing Platform Portal / Salon Operations separation.  
**Status:** Approved working reference for future frontend reporting batches. Batch 2.2 reported complete; Batch 2.2A is next. This document is **not** permission to implement all 20 reports immediately.

## A. Core principles (non-negotiable)

1. A SaaS customer is a **tenant/client of iSysware**; their subscription invoices never mix with the salon's own POS transactions.
2. Clearly distinguish **contracted MRR**, **invoices issued**, **cash collected**, **accounts receivable**, **customer advances**, **deferred/unearned revenue**, **earned revenue**, **tax liability**, **expenses** and **operating profit**. No reused misleading label.
3. Use integer **paisa** for all financial posted amounts (PKR 1 = 100 paisa). Explicit rounding rules; plan-version, agreed-contract-price, tax and discounts captured at posting.
4. All posted financial activity comes from **one canonical simulated transaction source**, with stable IDs, date/time and actual simulated actor; posted history never silently edited/deleted. Corrections use credit notes / reversals / refund postings.
5. **Asset payment accounts** (cash/bank/wallet) use debit to increase, credit to decrease. An account ledger is **not by itself** a complete General Ledger. For accountant-level reports, introduce a balanced journal/Chart of Accounts read model in the later accounting/reporting batches, backed by the same canonical posting rules.
6. A customer leaving creates **Lost MRR / Churn** (analytics), not a P&L expense. Approved irrecoverable receivables can create **bad-debt expense** only through an authorized write-off transaction.
7. Every financial report has a documented `date basis` and `amount basis` (transaction date, due date, service period, posting date, as-of date). As-of balance reports and period flow reports must not be confused.
8. **FRONTEND ONLY:** simulated data/actions and demo watermarks; do not claim tax compliance, real collections, emails, verified payment, backend tenant security or production double-entry accounting.

## B. Compact Reports Center navigation

Keep **one** left-sidebar entry `Reports & Analytics`, then in-page tabs/cards grouped into:

- **SaaS Intelligence:** Client Portfolio; Subscriptions & Renewals; MRR/ARR & Revenue Trends; Churn/Retention; Plan / Extra Branch Performance.
- **Billing & Receivables:** Invoice Register; AR Aging; Client Ledger & Statements; Customer Advances & Deferred Revenue; Credits / Refunds / Write-Offs.
- **Collections & Treasury:** Collections Register; Payment Accounts & Account Statements; Account Reconciliation / Settlement; Cash Flow.
- **Accounting & Tax:** Expense Register; Profit & Loss; Trial Balance & General Ledger; Balance Sheet; Tax & Discount Register; Financial Audit Trail.

The original Master Flow's **12 report families** remain intact; accountant-level pages are deeper drilldowns, not a replacement.

## C. Report catalog: required outputs

| Report | Main KPIs / columns | Drilldowns / controls |
|---|---|---|
| 1. Client Portfolio | opening clients, new, active, grace, suspended, cancelled; by plan; average tenure | Client profile and lifecycle history |
| 2. Subscriptions & Renewals | renewal due 7/15/30 days, paid coverage, past due, grace expiry, manual extensions, upgrades, downgrades | Subscription, linked invoice, coverage timeline |
| 3. MRR / ARR & Revenue Bridge | opening MRR + New + Expansion + Reactivation − Contraction − Churn = closing MRR; ARR = closing MRR × 12 | Plan, client, effective contract, recurring add-ons / discounts |
| 4. Churn & Retention | customer churn, gross revenue churn, net revenue retention, lost MRR, cancellation reasons, cohorts | Client profiles; churn reasons not treated as accounting expenses |
| 5. Plan / Branch Performance | Basic/Standard/Pro counts, included vs extra branches, recurring extra-branch revenue | Contract and subscription plan version |
| 6. Invoice Register | issued, paid, part-paid, due, overdue, void; subtotal, discounts, tax, total, allocated, balance | Invoice detail, adjustment and allocation history |
| 7. AR Aging | **as-of** outstanding: current, 1–30, 31–60, 61–90, 90+ days; client and invoice | Invoice/ledger; unpaid portion of partial invoice included |
| 8. Client Ledger & Statement | opening receivable, invoice debits, allocated-payment/credit-note credits, running AR and closing; separate available advance | Client ID, invoice/payment reference; PDF/Excel/Print |
| 9. Advances & Deferred Revenue | unapplied advances, deferred earned-service liability, recognized portion by month, coverage end | Original receipt, allocations, future service periods |
| 10. Credit Notes / Refunds / Write-offs | authorizations, linked invoice/payment, tax effect, reason, actual actor, before/after | Source document, account ledger, audit |
| 11. Collections Register | cleared receipts by posting date, bank/cash/wallet, client, invoice allocation, unallocated receipts, operator, cheque clearance | Account entry and receipt; pending slips excluded |
| 12. Payment Accounts / Treasury | opening account balances + debit/inflow − credit/outflow = closing; transfer pairs; pending clearance separately | Actual account statement, transaction source/actor |
| 13. Account Reconciliation | ledger opening and movements vs mock confirmed/statement balance; difference and review status | Explain variance; no pretending to integrate a real bank |
| 14. Company Expenses | expenses by category/vendor/account; paid vs accrued/outstanding when supported; recurring vs one-off | Expense voucher, receipt, approval/audit |
| 15. Profit & Loss | earned subscription + recognized setup/other services − recognized credits/discounts − direct operating costs − operating expenses = operating profit; margin | Compare current vs previous period, expand by account category |
| 16. General Ledger & Trial Balance | account code/name, opening debit/credit, period debits/credits, closing debit/credit; total debits = credits | Journal document, posting source, reversal linkage |
| 17. Balance Sheet | assets (cash/bank/AR), liabilities (customer advances/deferred revenue/tax payable/AP if modeled), equity/retained earnings; Assets = Liabilities + Equity | As-of date; note mock chart-of-accounts completeness |
| 18. Cash Flow | cash receipts from customers, vendor/salary/expense payments, refunds; internal account transfers excluded from consolidated cash flow | Period and cash vs noncash classifications |
| 19. Tax / Discounts Register | tax billed/credited/collected according to configured tax timing, liability balance, inclusive/exclusive treatment, discounts by authority | Invoices, credit notes, source policies; *no tax-compliance claim* |
| 20. Audit & Exception Reports | reversals, backdates, overrides, duplicate attempts, failed validations, status changes, unreconciled entries | Who/when/why, before-after values |

## D. Minimum professional accounting read model

**Chart of Accounts (suggested categories):**

- **Assets:** Office Cash, Bank Accounts, Wallet/Clearing Accounts, Accounts Receivable, Prepaid Company Expenses (if modeled).
- **Liabilities:** Customer Advances / Unapplied Receipts, Deferred Subscription Revenue, Deferred Setup Revenue (when applicable), Tax Payable, Accounts Payable (if accrual expenses modeled).
- **Equity:** Opening Equity, Retained Earnings / Current Period Result.
- **Income:** Subscription Revenue, Extra Branch Revenue, Recognized Setup Fee Revenue, Other SaaS Service Income, Contra-Revenue Discounts/Refund Adjustments.
- **Expenses:** Hosting & Infrastructure, Marketing, Salaries, Tools, SMS/Email, Payment Gateway Fees, Support/Operations, Rent & Utilities, Bad-Debt Expense (only when authorized), Miscellaneous.

**Balanced journal examples (policy-dependent):**

| Event | Debit | Credit | Caution |
|---|---|---|---|
| Issue future-service subscription invoice | Accounts Receivable | Deferred Subscription Revenue (+ Tax Payable when applicable) | Net revenue amount and tax sum to gross invoice |
| Recognize delivered subscription service | Deferred Subscription Revenue | Subscription Revenue | Daily/monthly service coverage rule |
| Collect invoice in bank | Bank Account | Accounts Receivable | Only cleared/verified; invoice allocation |
| Collect unapplied advance | Bank Account | Customer Advances Liability | Not earned revenue |
| Apply advance to an issued invoice | Customer Advances Liability | Accounts Receivable | No second cash receipt |
| Pay company operating expense | Operating Expense | Bank/Cash | If unpaid, credit AP instead and pay later |
| Transfer cash to bank | Destination Bank | Source Cash | Not income and no consolidated cash-flow gain |
| Authorized write-off | Bad Debt Expense or allowance account | Accounts Receivable | Not the same as Lost MRR |

**Tax timing** and **setup fee earned timing** are policy-dependent; in the frontend use explicit settings and source-labeled accounting assumptions. Credit note/reversal journals must mirror the underlying original classification.

## E. Key calculations and reconciliation contracts

- **Closing AR (as-of)** = Opening AR + valid issued receivables − allocated cleared payments − valid advance applications − credit notes ± authorized AR adjustments. Unallocated advance does not reduce AR until applied.
- **Account closing** = Opening balance + posted debits − posted credits, excluding pending uncleared receipts.
- **Payment allocation invariant:** Each cleared payment can be used at most once across direct invoice allocations, reserved advances and other valid destinations; never exceed cleared amount.
- **Invoice outstanding** = valid invoice total − settled allocations − valid credits, floored only after validating against over-allocation (no silent clamping).
- **MRR** = monthly-normalized contracted recurring plan + recurring add-ons − recurring discounts; exclude setup fee, tax, one-offs, advance collection and overdue timing. Define grace/suspended inclusion policy transparently and consistently.
- **Earned subscription revenue** = net billed (and validly adjusted) service value earned for delivered days in the selected period, independent of when cash was received; reduce for credits/cancellations under documented policies.
- **Cash collected** = cleared money received within the chosen collection date range; applying a previously received advance is not new cash.
- **AR Aging** = open invoice balances as-of selected date, bucketed by days past due; a partially paid overdue invoice retains both "partial" and "overdue" flags.
- **Deferred revenue** = net invoiced future service not yet earned (and separately show unbilled coverage, if relevant), not automatically the same as all customer advances.
- **P&L** = recognized revenue − recognized costs and expenses; never cash received − expenses.
- **Trial balance:** sum of debit balances equals sum of credit balances. **Balance Sheet:** Assets = Liabilities + Equity, with current-period earnings reflected consistently.
- **Cash reconciliation:** Sum of component cash/bank/wallet balances equals cash/bank summary; transfers net to zero at consolidated level.
- **Invoice to ledger:** Sum of open client invoice receivables matches AR subledger/control balance.
- **Client churn:** Lost recurring run-rate is an analytic indicator, **not** operating expense.

For annual contracts, make contract price / discount, billing schedule (annual vs monthly), subscription coverage and earned-revenue schedule explicit. Configure initial balance/equity to make seeded mock trial balance and Balance Sheet reconcile. Avoid invented entries just to force a display balance.

## F. Reporting UX per `newdesign.md`

Each report is a *read-only analysis/history* screen. Operational actions such as payment collection, plan revision, write-off and refunds remain in source modules with permission-aware links.

1. Compact page title, description and breadcrumb; optional status indicator that data is **SIMULATED**.
2. One horizontal filter row where space allows: Today, Yesterday, This Week, This Month, Last Month, This Year, Custom Range; client/plan/account/status/method; report-specific **as-of date**.
3. Four or fewer primary summary metrics (clearly named, with formula tooltip) and restrained comparison vs prior period where meaningful.
4. One relevant chart at most if it improves understanding; charts must derive from exactly the same filtered records as tables and exports.
5. Dense frosted 13px financial table: sticky tinted header, tabular right-aligned amounts, subtotal and grand-total footer, status badges, searchable rows and source-detail drawer.
6. Exports: **Print / PDF / Excel** generated client-side from current filters, including report name, date/as-of, applied filters, generated timestamp, currency PKR, opening/closing totals and demo watermark.
7. Detail page/drawer links back to immutable source transaction, invoice, subscription or journal; never mutate the journal from a report page.
8. Include loading, empty, error and reconciliation-warning states, even when mock-backed.
9. Match the expanded 288px / collapsed 80px sidebar, premium glass cards, rose-wine visual tokens, Inter font and mobile tiles required in design spec.

## G. Reconciliation Dashboard (Finance Health panel)

Show explicit health checks, each with a pass/warn/fail state computed from mock records:

- AR invoice balances vs AR client subledger
- Cash/bank/wallet account opening + movements vs closing
- Posted cleared receipts vs payment-account debits
- Advances created vs applied vs remaining
- Deferred subscription revenue roll-forward
- Trial balance: debits vs credits
- Balance Sheet equation
- Consolidated internal transfer net zero
- Total collections vs collected receipts (no duplicate idempotency key)
- No cross-tenant settlement allocations

Do not label "Balanced" or "Verified" without actual calculations; display reason and source rows for a discrepancy.

## H. Revised build sequence — verified source review and setup-fee alignment

- **Batch 2.2 (Gemini reported complete):** single-source payment fund tracking, accrual subscription revenue, simulated subscription lifecycle, and 54 authored test cases. Source reviewed; independent package test/build execution not independently reproduced in this review.
- **Batch 2.2A (next):** canonical first invoice with `SETUP_FEE` and `SUBSCRIPTION`/`CUSTOM_PRORATION`/`EXTRA_BRANCH` lines; negotiated pricing, discounts, tax allocation, one-time setup prevention, initial partial/full/unpaid payment, setup fee accounting and regression tests. No full onboarding UI.
- **Batch 3:** executive dashboard connects to shared selectors; separate setup fees invoiced/collected/earned, MRR, collections, receivables, profit and churn.
- **Batches 4–6:** plan catalogue, client onboarding and subscription lifecycle UI.
- **Batches 7–8:** invoice/payment/account/expense/client subledger UI, powered by canonical transaction source.
- **Batch 8.5 (accounting foundation):** build a *mock* balanced journal, Chart of Accounts, opening equity and derived General Ledger, retaining original transaction source IDs; verify posted debit = credit and balance sheet equation before full statements.
- **Batch 9:** 20 read-only reporting views grouped under one Reports Center, with filters, drilldowns, PDF/Excel/Print; refuse to label Trial Balance/Balance Sheet balanced if mock journal is incomplete.
- **Final QA:** reconcile each reported figure across dashboard, ledgers, invoices, accounts, journals, and exports. Test full/partial/advance/reversal/refund/cancellation and custom-period flows.

## I. Test acceptance criteria

1. Partial paid overdue invoice appears in both partial and overdue reports, without double counting its open balance.
2. Record PKR 5,500 payment: invoice AR and bank ledger update once, report collection updates once.
3. Collect PKR 66,000 advance: cash increases now; no immediate 12-month earned revenue; future allocation not another receipt.
4. Cancel Pro subscriber: Lost MRR increases; operating expense unchanged unless separate valid expense/write-off posted.
5. Tax collected/credited matches configured policy and is excluded from earned subscription revenue.
6. Backdate/void/reverse with audit: balances reconcile and original source remains readable.
7. Date-period change updates the table, KPIs, chart and exported records consistently.
8. Bank-to-bank transfers cause no change in consolidated cash or profit.
9. Trial Balance and Balance Sheet are calculated from actual mock journal postings, never decorative numbers.
10. PDF/Excel/Print exports include filter scope and same totals as the visible report.

## J. Non-final configurable accounting policies

Document and expose mock UI settings for: setup-fee revenue recognition (upon fulfilled setup vs defer), applicable taxation and recognition trigger, revenue day-proration convention, service cancellation/refund/credit proration, treatment of trials and suspended subscriptions for MRR, expense accrual vs cash-only expense recording, and reporting period cutoff in Asia/Karachi. These are not yet authoritative tax/accounting advice; iSysware can have a professional accountant validate policy choices before production.


## K. One-time setup fee / first invoice contract (Batch 2.2A)

1. **Canonical first invoice:** initial setup fee + initial period subscription + extra-branch recurring add-on on **one invoice** with separate immutable lines. Example negotiated fee PKR 2,000 + setup PKR 10,000 = PKR 12,000 before applicable discount/tax. Approved plan defaults remain Basic (PKR 5,000 + 2,700), Standard (PKR 7,500 + 5,500), Pro (PKR 10,000 + 7,500).
2. **One-time charging invariant:** only the first applicable invoice charges the agreed setup fee; retries, renewals and plan upgrades/downgrades do not reapply it. An additional implementation fee requires a separate authorized charge category and reason.
3. **Commercial snapshots:** capture plan version, contracted amount, setup waiver/discount, subscription period or proration, extra-branch quantity and rate, and tax policy on each posted line; changing master prices never rewrites history.
4. **Mixed-invoice discounts and credits:** allocate them explicitly to setup vs subscription/add-on portions. Do not subtract the *entire* invoice discount or credit from subscription revenue when the invoice also contains a setup fee. Track tax basis similarly.
5. **Partial payments:** identify setup-collected vs subscription-collected from **explicit invoice-line allocations or a documented, deterministic allocation-priority policy**; do not infer setup collection as `min(invoice.paidAmount, setupFee)` without a defined allocation rule.
6. **Setup fee revenue:** separate *billed*, *collected*, *outstanding*, *discounted/waived*, and *earned/recognized*; use a configurable recognition trigger (e.g. completed setup delivery) rather than cash received alone. MRR/ARR excludes all setup fees.
7. **Account posting:** initial payment is a separate cash/bank ledger event. An unpaid first invoice creates AR, not collected cash; a partial payment reduces AR by the cleared allocated amount. Surplus is an unapplied customer advance, not additional revenue.
8. **Reports and tests:** include first-invoice columns and filters for setup versus subscription; test one-time default prices, negotiated monthly price, setup waiver, partial payment allocation, annual upfront billing, future-priced custom-period, taxes, credit notes, and duplicate onboarding retry.
9. **Readiness condition:** only after these rules are validated may Batch 3 use setup-fee-derived financial figures in dashboard cards and trend series.
