# SalonSys SaaS Platform Portal — Implementation Status

**Current Date Baseline:** 02 November 2026  
**Active Phase:** Batch 11D Complete (Frontend Audit Findings Fixes & Usability Refinements — 560 passing tests, 78 browser acceptance scenarios passed, clean build)  
**Strict Scope:** Frontend-Only Architecture (No backend, APIs, database, or production auth)

---

## Batch Progress Matrix

| Batch | Description | Status | Verification & Deliverables |
| :--- | :--- | :---: | :--- |
| **Batch 0** | Workspace Setup & Document Lock | ✅ Complete | Package dependencies verified, TypeScript strict mode, path aliases, document precedence locked. |
| **Batch 1** | Design System & Responsive Shell | ✅ Complete | Ambient blur mesh, expanded/collapsed sidebar dock, frosted topbar, command palette (Ctrl+K), notifications panel, profile modal, Executive Dashboard visual preview, 22 routed placeholders. |
| **Batch 2** | Shared Mock Models & Scenario Engine | ✅ Complete | Normalized TypeScript models, deterministic reducer/store (`PlatformStore`), integer paisa financial math, 8 canonical seed scenarios, unit test suite, and developer simulation console. |
| **Batch 2.1** | Financial Integrity & Tenant Isolation Fix | ✅ Complete | Strict cross-tenant isolation enforcement, complete double-entry asset account ledger reconciliation (`accountLedgerEntries`), payment idempotency and clearance checks, accrual revenue recognition & deferred subscription revenue, 32 automated unit tests passing, versioned localStorage `salonsys_platform_state_v2`. |
| **Batch 2.2** | Final Financial Integrity & Subscription Lifecycle | ✅ Complete | Single-source payment funds tracking (committed funds check), duplicate advance prevention, true period-aware accrual revenue recognition & deferred subscription revenue, hardened subscription lifecycle evaluation with manual override support, partially paid overdue receivables tracking, payment proof verification/rejection guards, safe financial reversals unwinding downstream advances, idempotent natural billing identity enforcement, safe UI command execution wrapper (`executeCommand`), 54 automated unit tests passing (100% pass rate). |
| **Batch 2.2A** | First Invoice, Setup Fees & Accounting Readiness | ✅ Complete | Canonical first invoice engine (`calculateFirstInvoiceBreakdown`), immutable separate lines for one-time setup fee + subscription + extra branches, commercial pricing snapshot audit trail, one-time setup fee charging invariants, separate setup/subscription discounts without cross-contamination, deterministic `SETUP_FIRST` partial payment classification, atomic salon onboarding command (`ONBOARD_TENANT`), single-transition `COMMIT_VALIDATED_STATE` execution, pure reporting selectors (invoiced, collected, outstanding, waived, recognized, deferred), 80 automated unit tests passing (100% pass rate). |
| **Batch 3A** | Layout Recovery & Financial Safety Fixes | ✅ Complete | Fixed viewport shell layout (`h-[100dvh]` root, `overflow: hidden`, independent sidebar & main view scrolling, route scroll-to-top), First Invoice engine hardening (annual extra branch 12x multiplier, prorated custom initial periods, validation), Pending payment protection in `ONBOARD_TENANT` (`PENDING_CLEARANCE` does not settle invoice or activate subscription), Sequential command runner & `latestStateRef`, 95 automated regression tests passing (100% pass rate). |
| **Batch 3B.1** | Dashboard Data Integration & Operational Intelligence | ✅ Complete | Live 4 signature velvet hero KPI cards, tenant-aware SubscriptionStatusCard, secondary FinancialSummaryStrip (7 accrual & balance sheet metrics), dynamic PendingProofInbox with zero-state, UpcomingRenewalsCard with 7/15/30-day filters, RecentSalonsTable with mobile tiles, PlatformAuditPulse stream, documented state re-evaluation, live sidebar badges, 114 automated tests passing (100% pass rate). |
| **Batch 3B.2** | Multi-Series Trajectory Chart & Dashboard Polish | ✅ Complete | Live multi-series financial trajectory chart (`RevenueCollectionsChart`), 3 accurate series (Invoiced, Collections, Earned), 3 time cadences (30d, 90d, 12m), interactive hover tooltip & guide line, zero-state fallback, single effective subscription selection (`getEffectiveSubscriptionForTenant`), exhaustive mutually exclusive lifecycle partition (`selectTenantLifecycleCounts`), polished upcoming vs overdue renewal pipelines (`UpcomingRenewalsCard`), audited date semantics & metric stock/flow taxonomy (`FinancialSummaryStrip`), 130 automated unit tests passing (100% pass rate). |
| **Batch 3B.2R** | Dashboard Financial Accuracy & Selector Hotfix | ✅ Complete | Cumulative accrual proration zero-drift reconciliation (30d = 1,418,322 paisa; 90d = 1,490,903 paisa across 90 days), MRR contract baseline (PKR 25,900 with future sub-07 excluded), expired subscription transition to pastDue with manual override support, synchronized `selectActiveSalons`, 'Gross Invoiced Amount' chart terminology, simulation date tooltip indicator, disclaimed renewals copy, 144 automated unit tests passing (100% pass rate). |
| **Batch 4A** | Plans Catalogue & Commercial Versioning | ✅ Complete | Shared canonical `plans` state in `PlatformStore`, backwards-compatible localStorage hydration, Basic/Standard/Pro tiers with approved pricing, immutable versioning lifecycle (CREATE_DRAFT, UPDATE_DRAFT, DISCARD_DRAFT, PUBLISH_VERSION, ARCHIVE_PLAN), inviolable salon contract protection, read-only 20-feature matrix, first invoice preview, PlansCataloguePage with top KPIs, search, plan cards, and detail/versioning drawer, 167 automated unit tests passing (100% pass rate). |
| **Batch 4A.1** | Plan Versioning Integrity & Canonical Preview | ✅ Complete | Staged draft preservation in `CREATE_PLAN_DRAFT`, protected identity rejection via `PlanDraftChanges`, future-effective version scheduling & canonical resolution (`getEffectivePlanVersion`), same-date duplicate conflict rejection, non-destructive archiving, strict currency input validation (`parseStrictPKRInput`), single-command atomic publishing, and canonical First Invoice preview (`calculateFirstInvoiceBreakdown`), 182 automated unit tests passing (100% pass rate). |
| **Batch 4B.1** | Interactive Feature Builder & Entitlements | ✅ Complete | Interactive 20-feature matrix in `PlanDetailDrawer` across 11 categories, live draft staging (`UPDATE_PLAN_ENTITLEMENTS_DRAFT`), dependency advisories (`FEATURE_DEPENDENCIES`), pure contract feature selectors (`selectTenantContractedFeatures`), 204 automated unit tests passing (100% pass rate). |
| **Batch 4B.2** | Comparison Matrix, Quotas & Publishing Integrity | ✅ Complete | Single-transition atomic publish with staged entitlements and quota limits, strict historical contract resolution with fallback protection and diagnostics (`getTenantContractVersionDiagnostic`), full side-by-side Commercial & 20-Feature Comparison Matrix (`PlanComparisonMatrix.tsx`), provisional Usage & Limits editor with Basic branch lockdown, interactive Plan Access Simulation Preview (`PlanAccessPreviewModal.tsx`), unsaved changes guard, 225 automated unit tests passing (100% pass rate). |
| **Batch 5A** | Salon Client Directory & Client Profile Screen | ✅ Complete | Plan quota consistency (`includedBranches <= maxBranches`), modal selection sync on open, 20-feature navigation metadata, pure tenant selectors (`selectTenantInvoices`, `selectTenantPayments`, `selectTenantOutstandingReceivablesPaisa`, `selectTenantOverdueReceivablesPaisa`, `selectTenantAvailableAdvancePaisa`, `selectTenantCurrentSubscription`, `selectTenantFinancialSummary`), All Salons Directory (`/tenants`) with 4 velvet KPI cards, search, multi-filters, sorting, and mobile tiles, dedicated Client Profile (`/tenants/:tenantId`) with 6 tabs (Overview, Subscription & Contract with 20-feature matrix and diagnostic, Branches, Invoices, Payments, Activity), and RecentSalonsTable deep linking. 250 automated tests passing (100% pass rate). |
| **Batch 5B.1** | New Salon Onboarding Wizard & First Invoice Preview | ✅ Complete | Batch 5A corrections (canonical `getTenantEffectiveLifecycleStatus` with `PENDING_ACTIVATION` for future-starting salon `tnt-custom-07`, payment collection cutoff `paymentDate <= asOfDate`, relational audit linking eliminating loose name matching); 6-step interactive onboarding wizard (`/tenants/new`) with Step 1 (salon name, regex slug generator, case-insensitive duplicate check, master contacts), Step 2 (primary branch + additional branches, Basic plan 1-branch quota enforcement), Step 3 (owner credentials & safe simulation disclaimer), Step 4 (active signup plans via `selectActivePlansForNewSignups`, effective version resolution, billing cycles, anniversary/calendar/custom anchor, commercial overrides for negotiated rates, setup fee waiver, separate discounts), Step 5 (live reactive First Invoice preview with `calculateFirstInvoiceBreakdown`), Step 6 (validated draft contract review with clear Batch 5B.2 reservation notice), and desktop live draft summary sidebar. 270 automated unit tests passing (100% pass rate). |
| **Batch 5B.2** | Payment Collection & Atomic Provisioning | ✅ Complete | Pure canonical conversion adapter (`convertDraftToOnboardPayload`), 4 initial payment modes (Unpaid, Cleared Full, Cleared Partial, Pending Clearance), receiving account selection from `state.accounts`, `SETUP_FIRST` partial allocation & surplus customer advance liability, strengthened atomic reducer validation in `ONBOARD_TENANT` with double-entry ledger posting, Step 6 interactive payment UI with post-onboarding Success Receipt Card and deep navigation, 298 automated tests passing (100% pass rate). |
| **Batch 6A** | Subscription Register & Renewal Calendar | ✅ Complete | Master Subscription Register (`/subscriptions`) with summary KPIs, search, plan/status/cycle/anchor multi-filters, sorting, high-density table and slide-over `SubscriptionDetailDrawer`; Renewal Calendar (`/subscriptions/renewals`) with 7/15/30-day forecast horizons, Pipeline and interactive Month Calendar grid, cross-tenant isolation and 313 automated tests passing (100% pass rate). |
| **Batch 6B** | Renewal Billing Engine & Invoice Operations | ✅ Complete | Canonical monthly/annual renewal calculations (`calculateNextRenewalPeriod`), anchor alignment (Anniversary, 1st of Month, Custom First Period), month-end date preservation (Jan 31 -> Feb 28 -> Mar 31) & leap-year handling, strictly zero setup fee invariant on renewals, extra branches recurring add-on (monthly & 12x annual), Preview & Generate Renewal Invoice modal (`GenerateRenewalInvoiceModal`), simulated Batch Renewal Billing modal (`BatchRenewalBillingModal`) with configurable 3/7/14/30-day lead time, natural billing identity duplicate prevention for monthly/annual renewals in `platformReducer`, customer advance credit allocation without cash duplication, non-premature subscription extension, 330 automated tests passing (100% pass rate). |
| **Batch 6C.1** | Subscription Lifecycle & Access Controls | ✅ Complete | Interactive Subscription Lifecycle Modal (`SubscriptionLifecycleModal.tsx`), 7 canonical lifecycle actions (`GRANT_GRACE`, `SET_PAST_DUE`, `TOGGLE_HOLD`, `SUSPEND`, `REACTIVATE`, `CANCEL`, `CHANGE_BILLING_CYCLE`), non-empty audit reasons with operator attribution, overdue unpaid invoice exception policy, active MRR to churn synchronization, controls wired into Register, Drawer, and Salon Profile, 346 automated tests passing (100% pass rate). |
| **Batch 6C.2** | Subscription Upgrade, Downgrade & Contract Changes | ✅ Complete | Canonical plan change engine (`calculatePlanChangePreview`), upgrade mid-cycle adjustment invoice with strictly ZERO setup fee invariant, downgrade Customer Advance (Khata) credit deposit preventing negative receivables, Basic plan 1-branch quota enforcement, scheduled renewal plan changes (`scheduledPlanCode`, `scheduledPlanVersionId`), cancel scheduled change, renewal billing forecasting integration, lifecycle inconsistency fixes (unauthorized grace on suspended sub rejection, expired coverage reactivation validation, mandatory reason on billing cycle change), interactive `PlanChangeModal.tsx` wired into Register, Drawer, and Salon Profile, 360 automated tests passing (100% pass rate). |
| **Batch 7A** | Professional Invoice Center & Invoice Details | ✅ Complete | Plan-change audit fixes (unfunded downgrade advances, annual 12x term proration, scheduled renewal plan activation in reducer & lifecycle engine), functional Invoice Center (`/billing/invoices`) with 4 signature velvet KPI cards, search, multi-filters (status, purpose, date range), sortable high-density table, responsive mobile view, `InvoiceDetailDrawer.tsx` with itemized lines, discounts, tax, payment allocations & audit trail, `PrintInvoiceModal.tsx` with corporate header & bank payment instructions, 370 automated tests passing (100% pass rate). |
| **Batch 7B.1** | Payment Collection & Receipts | ✅ Complete | Printable invoice audit (safe fallbacks, dynamic active bank/wallet settlement accounts from `state.accounts`), functional `/billing/payments` directory (`PaymentsDirectoryPage.tsx`) with 4 Rose Velvet KPI cards (Total Cleared, This Month, Pending Float, Customer Advances), search, multi-filters (status tabs, receiving account, client, date range), sortable high-density table, responsive mobile view, `ReceivePaymentModal.tsx` supporting invoice full/partial allocation, surplus advance deposits, direct khata deposits, account-scoped reference uniqueness, and uncleared float invariant, wired into `InvoiceDetailDrawer` & `TenantDetailPage`, 380 automated tests passing (100% pass rate). |
| **Batch 7B.2** | Payment Proof Verification Desk | ✅ Complete | Split-screen slip review with zoom/rotate, 1-click verification/rejection desk, automated invoice allocation preview, surplus customer advance credit, double-entry asset account debit posting, duplicate reference warning, dynamic nav badge count, and 392 automated tests passing (100% pass rate). |
| **Batch 7C.1** | Receivables & Outstanding Management | ✅ Complete | Receivables Center (`/billing/receivables`), 4 Rose Velvet KPI cards (Total Outstanding, Overdue Amount, Current Receivables, Collection Rate), interactive aging schedule (Current, 1–30, 31–60, 61–90, 90+ days), dual-view client-wise and invoice-wise tables, `ClientDuesDetailDrawer`, navigation linking, and 400 automated tests passing (100% pass rate). |
| **Batch 7C.2A** | Credit Notes & Invoice Adjustments | ✅ Complete | Interactive `ApplyCreditNoteModal`, full/partial adjustment modes with quick chips (25%, 50%, 75%, Max), commercial presets & custom reasons, simulated approver, legal confirmation, canonical `APPLY_CREDIT_NOTE` reducer command, zero cash movement invariant, fully settled invoice rejection, Cash Collection Rate vs Settlement Rate separation, multi-surface integration across 4 billing views, and 408 automated tests passing (100% pass rate). |
| **Batch 7C.2B** | Refunds, Reversals & Financial Reconciliation | ✅ Complete | Interactive `IssueRefundModal` and `ReversePaymentModal`, canonical `RECORD_REFUND` command, double-entry ledger reconciliation, non-cash credit-note protection, multi-surface synchronization across Invoice Details, Payment Directory, Client Profile, and Ledgers, 416 automated tests passing (100% pass rate). |
| **Batch 8A** | Complete Client Ledger / Khata | ✅ Complete | Pure canonical calculation engine (`clientLedger.ts`), strict unnetted segregation of Accounts Receivable vs Customer Advance Khata, chronological Debit/Credit running balances, 0 paisa reconciliation check across all 8 seed salons, full `/finance/client-ledgers` page (`ClientLedgersPage.tsx`), printable client statement voucher (`PrintClientStatementModal.tsx`), and deep linking across directory, drawer, and profile. 424 automated tests passing (100% pass rate). |
| **Batch 8B** | Payment Accounts Master, Transactions & Fund Transfers | ✅ Complete | Dynamic bank & cash registers, account directory, add/edit/deactivate with safeguards, internal fund transfers (non-revenue/non-expense), chronological ledger running balance, 432 automated tests passing (100% pass rate). |
| **Batch 8C** | Company Expenses & Financial Adjustments | ✅ Complete | Company expenses management, configurable categories, draft/approved/paid/reversed workflows, cash account deduction with CREDIT ledger entries, safe non-destructive reversals restoring liquid funds, printable expense vouchers, 440 automated tests passing (100% pass rate). |
| **Batch 8.5** | Chart of Accounts, General Ledger & Trial Balance | ✅ Complete | Enterprise double-entry Chart of Accounts (Assets, Liabilities, Equity, Revenue, OPEX), protected system control accounts, 100% balanced General Journal & General Ledger, zero-variance Trial Balance sheet, real-time control account sub-ledger reconciliation (Cash/Banks, Receivables, Advances, Payables), printable Trial Balance statement (`PrintTrialBalanceModal.tsx`), `ChartOfAccountsPage.tsx`, `GeneralLedgerPage.tsx`, and `TrialBalancePage.tsx`. 449 automated tests passing (100% pass rate). |
| **Batch 9A** | Professional Business & Financial Reporting | ✅ Complete | Complete reporting calculations engine (`calculations/reports.ts`), 6 dedicated report views with working routes (`/reports/income-expense`, `/reports/detailed-income`, `/reports/detailed-expenses`, `/reports/profit-loss`, `/reports/salon-growth`, `/reports/receivables-aging`), central Reports Hub (`/reports`), standardized filter toolbar with presets (`ReportFilterToolbar.tsx`), RFC 4180 CSV export with UTF-8 BOM, printable official report modal (`ReportExportModal.tsx`), strict double-entry accrual & balance sheet segregation, 458 automated tests passing (100% pass rate). |
| **Batch 9B** | Advanced Financial & SaaS Analytics | ✅ Complete | Built and verified remaining 6 dedicated analytical reports expanding suite to 12 total reports: Report 7 Balance Sheet (`/reports/balance-sheet`) with strict equilibrium `Assets = Liabilities + Equity` (0.00 PKR variance) and canonical GL code verification (4080, 4090, 4095, 2020, 2040); Report 8 Cash Flow Statement (`/reports/cash-flow`) direct method operating cash flows, customer prepayments, refunds, disbursements, and zero-impact internal transfers; Report 9 MRR & ARR Report (`/reports/mrr-arr`) contracted recurring revenue, ARR run rate, plan tier distribution, fleet ARPU, and MRR bridge (excluding setup fees & taxes); Report 10 Subscription Renewals & Pipeline Report (`/reports/renewals-forecast`) with 5 forecast horizons (Overdue, 7d, 15d, 30d, Future), auto-renew adoption ratio, pipeline fees, and linked renewal billing status; Report 11 Churn & Client Retention Report (`/reports/churn-retention`) fleet cohort dynamics, Logo Churn %, Revenue Churn %, Net Retention %, and cohort tenure; Report 12 Collections & Payment Performance (`/reports/collections-performance`) with Cash Collection Rate % vs Invoice Settlement Rate % segregation, pending float proofs, and channels; Reports Center Hub (`/reports`) upgraded to display all 12 analytical report cards; full CSV and printable export modal integration; 468 automated regression tests passing (100% pass rate). |
| **Batch 9C** | Reporting Finalization, Exports & Local QA | ✅ Complete | Native Excel (.xlsx via SheetJS), vector PDF (.pdf via jsPDF/AutoTable), RFC 4180 CSV, browser print, 4 un-conflated export channels across all 12 reports, Account 3030 reconciliation with asOfDate cutoff, local Vite server verification, 475 passing unit tests (100% pass rate). |
| **Batch 9D** | Global UI/UX, Layout & Responsive Fixes | ✅ Complete | Global overflow resolution, `min-w-0` architectural discipline, standardized KPI card dimensions (`rounded-2xl p-4 sm:p-5 min-w-0`) & typography (`text-xl sm:text-2xl font-bold font-mono tracking-tight tabular-nums truncate`), responsive grids (`grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4`), wrapped `<Outlet />` with max width container (1520px), standardized all 12 analytical reports, executive dashboard, billing, finance and subscription registers, 475 passing unit tests (100% pass rate). |
| **Batch 9E** | Missing Pages, Global Inter Font & Route Completion | ✅ Complete | Centralized Google Inter typography globally (`index.html`, `src/index.css`), full weights (300 to 900), removed JetBrains Mono, mapped `--font-sans` and `--font-mono` to Inter with `tabular-nums` for crisp numeric figures; implemented `/tenants/lifecycle` (`ClientLifecyclePage.tsx`) with 4 Velvet KPIs, status tabs, policy evaluation trigger, and `SubscriptionLifecycleModal.tsx` + audit trail drawer; implemented `/billing/generate` (`GenerateInvoicePage.tsx`) with Single Invoice Generator and Batch Renewal Billing Engine, strict 0 PKR setup fee invariant on renewals, advance offset, duplicate billing key idempotency protection, and `PrintInvoiceModal.tsx`; implemented `/finance/adjustments` (`CreditsAndAdjustmentsPage.tsx`) unifying Credit Notes, Cash Refunds, and Reversals with 4 Velvet KPIs, `ApplyCreditNoteModal.tsx`, `IssueRefundModal.tsx`, and `ReversePaymentModal.tsx`; completed navigation audit (33 implemented routes, 4 scheduled items for Batch 10); 480 automated tests passing (100% pass rate). |
| **Batch 10A** | Complete Company & System Settings Center | ✅ Complete | Replaced `/settings` placeholder with complete, professional Settings Center (`SettingsCenterPage.tsx`); implemented 4 Rose Velvet KPI cards (Corporate Standing, Tax & Discount Policy, Billing Lifecycle, Settlement Routing); implemented 7 functional tabs (Company Profile with Verified Corporate Credentials Safeguard, Regional Localization with locked sovereign PKR baseline, Tax & Discounts with PRA 16% standard and justification toggle, Invoice & Statements with prefixes and payment instructions, Billing & Lifecycle with simulation synchronization and strictly one-time setup fee invariant, Payment Channels with active account routing, and Configuration Audit Trail); connected settings dynamically to printable invoice modals, client statement vouchers, expense vouchers, trial balance statements, and export utilities; 486 automated tests passing (100% pass rate). |
| **Batch 10B** | Portal Users, Roles & Permissions Management | ✅ Complete | Complete Portal Users & Roles Management page (`/users`), 4 Rose Velvet KPI cards, User directory with search & filters, Add/Edit/Status modals, Anti-Lockout & Super Admin protection invariants, 8-module dynamic role permission matrix, simulated invitation reissue; 492 automated tests passing (100% pass rate). |
| **Batch 10S** | Final Financial Scope Alignment | ✅ Complete | Product scope alignment: SalonSys manages SaaS subscriptions, billing, and product performance. Hidden non-SaaS accounting UI (Equity, GL, Trial Balance, COA, Cash Flow) while preserving underlying ledger integrity; 494 automated tests passing (100% pass rate). |
| **Batch 10S.1** | Final Revenue & Collections-Only Scope | ✅ Complete | Complete separation of company expenses and owner accounting to future Central Accounting Platform; focused UI strictly on Billed, Recognized SaaS Revenue, Cleared Collections, Refunds/Reversals, and Client Outstanding; 7 core SaaS reports; Weekly date filter; 496 automated tests passing (100% pass rate). |
| **Batch 10H** | Hosting, Domains & Infrastructure Management | ✅ Complete | Created `/infrastructure` page and dedicated sidebar section "Hosting & Domains"; extensible provider models (Namecheap, Cloudflare, Vercel, cPanel/WHM) with mock transparency and zero real secrets; salon subdomains (`{slug}.salonsys.pk`) and custom domain mapping (`glowunisex.pk`, `bellastudio.pk`, `luxebeauty.com`); cross-tenant uniqueness validation; DNS setup instructions & Let's Encrypt SSL lifecycle; multi-tenant edge cluster architecture; domain suspension & release safeguards with strict billing isolation; `HOSTING_DOMAINS` permission governance; 505 automated tests passing (100% pass rate). |
| **Batch 10C** | Platform Audit Trail & Forensic Activity Log | ✅ Complete | Replaced `/audit` placeholder with complete Audit Center (`AuditCenterPage.tsx`); 4 Rose Velvet KPI cards (Total Records, Security & Governance, Financial Modifications, Tenant & Infrastructure); multi-dimensional filters (search, category, role, date range presets, custom range); unified high-density activity table; `AuditDetailDrawer` with cryptographic redaction of sensitive credentials (`••••••••`), operational justifications, structured & JSON tabs, contextual deep linking; native CSV/PDF/Print exports with RBAC enforcement (`ADMINISTRATION:view`, `ADMINISTRATION:export`); demo simulation disclaimer; 516 automated unit tests passing (100% pass rate). |
| **Batch 10D** | Platform Analytics & SaaS Business Intelligence | ✅ Complete | Complete Platform Analytics Center (`/analytics`) replacing placeholder with `PlatformAnalyticsPage.tsx`; Executive KPI Dashboard (Fleet Health, Billed Revenue, Recognized Accrual Rev, Collections Realization, Contract Velocity MRR/ARR); 6 vector SVG visual analytics charts (Revenue Trajectory, Multi-channel Collection Donut, Plan Tier Mix, Receivables Aging, Renewals Horizon, Fleet Retention); 7 dedicated SaaS reporting drilldown links; multi-format exports (CSV, Excel, PDF, Print); 100% navigation completion (all 29 items across 8 groups implemented, 0 pending); 527 automated tests passing (100% pass rate). |
| **Batch 10P** | Subscription Pricing & Amount Adjustment Controls | ✅ Complete | Plan price version increases/decreases with effective dates; strict existing client price protection invariant (zero silent changes on active contracts); individual salon subscription price adjustments with Next Renewal and Immediate Prorated timing; prorated adjustment invoice with zero setup fee on increase; unearned credit deposit to Customer Advance Khata on decrease; custom negotiated contract rates (`customBasePricePaisa`); temporary promotional / goodwill discounts with automatic date expiry; authorized bulk plan price migration with preview (salons, delta MRR) and selective execution; `ChangeSubscriptionPriceModal`, `BulkPriceMigrationModal`, `SubscriptionPriceHistoryCard`; full multi-surface integration in Register, Drawer, Client Profile, and Plan Catalogue; 538 automated tests passing (100% pass rate). |
| **Batch 11U** | Global UI/UX Simplification & Professional Reporting Redesign | ✅ Complete | Test suite deduplication & reconciliation (eliminated 68 redundant tests from duplicate recovery blocks, leaving 538 sequential tests with 100% pass rate); navigation polish with longest-prefix active route matching across desktop sidebar and mobile drawer; redesigned all 7 core SaaS reporting pages with compact, uniform layout (Header -> Filter toolbar with presets, search & exports -> Compact Metric Summary Strip -> immediately visible Itemized Table); typography standardized with Google Inter and `tabular-nums` throughout; 538 automated tests passing (100% pass rate); clean TypeScript & production build. |
| **Batch 11A** | Complete Functional & Financial Workflow QA | ✅ Complete | Verified end-to-end salon lifecycle (onboard, activation, grace, suspension, reactivation, cancellation); mid-cycle price decrease invariant verified (Customer Advance credited, zero fake cash receipt, zero receiving account change, zero negative invoice, zero credit duplication); scheduled price adjustment & bulk plan version migration verified; billing & collections QA verified (payment settlement, receivables reduction, 100% client ledger reconciliation across fleet); customer advance application & zero double counting verified; inter-account transfers liquidity preservation invariant verified; 7 SaaS reports & Platform Analytics 7-way cross-reconciliation (0 paisa variance against canonical selectors); RBAC permissions & audit trail attribution verified; 546 automated unit tests passing (100% pass rate); clean TypeScript & production build. |
| **Batch 11B** | Final UI/UX Consistency, Responsive Design, Performance & Export QA | ✅ Complete | Standardized Inter typography globally with tabular-nums; created shadcn/ui base components (Card, Input, Badge, Button); replaced oversized KPI cards with compact horizontal summary strip in TenantsDirectoryPage; updated Hosting & Domains to simulated/sandbox transparency; implemented route code-splitting in App.tsx reducing initial bundle from 2.8MB to 327kB; 550 automated unit tests passing (100% pass rate); clean TypeScript & production build. |
| **Batch 11C** | Final Frontend Sign-off, End-to-End QA & Backend Readiness | ✅ Complete | Verified all 29 navigation items, longest-prefix active item matching, multi-channel exports, pristine baseline financial reconciliation (0 paisa variance), BACKEND_READINESS_BLUEPRINT.md, 554 automated unit tests passing (100% pass rate). |
| **Final Browser Gate** | Frontend Sign-off Correction & Backend Handoff | ✅ Complete (Final Sign-off: PASS) | Executed 71 real Playwright/Chrome browser acceptance tests (100% pass, 0 console errors), archived screen redirects, scope lock in backend blueprint, 555 Vitest tests passing. |
| **Batch 11** | End-to-End QA & Polish | ✅ Complete (Final Sign-off: PASS) | Complete end-to-end customer journey verification, financial invariant protection, code-splitting & performance optimization, and final signoff. |
| **Batch 11D** | Frontend Audit Findings Fixes & Usability Refinements | ✅ Complete | Resolved financial report label ambiguity (Net Billed Revenue with subtitle & tooltip), added 1-click persona simulation switcher in ProfileModal, added mobile touch backdrop dismiss controls, persisted AuditTable page size across reloads, 5 new Vitest tests (560 total passing, 100%), 7 new Playwright scenarios (78 total passing, 100%), 0 console errors, clean TypeScript & build. |

---

## Verification Results for Batch 2.1

- **Automated Unit Testing (`npm test` / `npx vitest run`):**
  - **1 test file, 32 tests passed (0 failures).**
  - All 32 mandatory regression and domain invariant tests verified:
    1. Money conversion & paisa formatting
    2. Safe integer precision & reject malformed input (`'100abc'`, `assertSafePaisa`)
    3. Fixed discounts
    4. Percentage discounts
    5. Tax-exclusive calculations
    6. Tax-inclusive calculations
    7. Strict ISO date validation (reject invalid calendar dates e.g. `'2026-02-31'`)
    8. Proration for mid-month onboarding (Nov 15 to Dec 01)
    9. Leap year February calculations
    10. Monthly anniversary billing schedule & end-of-month clamping
    11. Custom first-period proration
    12. Grace period transition on date advance
    13. Suspension triggered on grace expiry
    14. Idempotent invoice generation (reject duplicate key)
    15. Payment allocation validation (reject allocation exceeding payment or invoice)
    16. **Strict cross-tenant isolation on advance application:** verified that attempting to apply `tnt-adv-06` advance to `inv-002` (belonging to `tnt-std-02`) throws a strict Tenant Isolation error.
    17. Valid same-tenant advance application does not touch cash accounts, reduces advance liability and invoice balance.
    18. Pending clearance payments / cheques excluded from settled collections and cannot settle invoices.
    19. Verified payment proof updates account, creates debit ledger entry, and settles invoice.
    20. Surplus payment proof creates customer advance liability rather than being lost.
    21. Proof verification does NOT extend subscription on partial settlement.
    22. Mandatory rejection reason required for payment proof rejection.
    23. **Double-entry asset account ledger reconciliation:** verified across all accounts that `Closing Balance === Opening Balance + sum(Debits) - sum(Credits)` with zero discrepancies.
    24. Payment reversal creates credit ledger entry, restores invoice balance, and reverses advance if applicable.
    25. Credit note reduces invoice total and outstanding without cash movement.
    26. Internal account transfer updates accounts via debit/credit ledger without affecting revenue.
    27. Cancellation increases Lost MRR but not operating P&L expense.
    28. Operating profit equals recognized total revenue minus legitimate company expenses.
    29. Accrual subscription revenue recognition prorated daily across covered period.
    30. Deferred subscription revenue correctly calculated as unearned portion of paid subscriptions.
    31. Sales tax liability tracked separately from earned revenue.
    32. Demo reset restores identical deterministic seed with full reconciliation.
- **TypeScript Strict Compilation (`tsc --noEmit`):** Passed with `"strict": true` enabled.
- **Production Build (`npm run build`):** Clean build output without warnings or errors.
- **State Persistence:** Upgraded versioned localStorage to `salonsys_platform_state_v2`.

---

## Verification Results for Batch 2.2

- **Automated Unit Testing (`npx vitest run`):**
  - **1 test file, 54 tests passed (0 failures, 100% pass rate).**
  - All 22 new mandatory regression tests and domain invariants verified:
    - **Test 33:** Single-source funds tracking blocks duplicate advance deposits exceeding cleared payment balance.
    - **Test 34:** Single-source funds tracking blocks direct invoice allocation when funds are already committed to advance deposit.
    - **Test 35:** Payment registration rejects duplicate `idempotencyKey` and duplicate `payment.id`.
    - **Test 36:** Payment registration rejects duplicate `receiptNumber`.
    - **Test 37:** Payment registration rejects duplicate `referenceNumber` within the same payment account.
    - **Test 38:** Same reference number is permitted across different payment accounts (account-scoped namespace).
    - **Test 39:** `EVALUATE_SUBSCRIPTION_LIFECYCLE` automatically transitions expired grace subscription to `SUSPENDED` and syncs tenant status.
    - **Test 40:** Subscription lifecycle transition respects `manualHold: true` and preserves active/grace status.
    - **Test 41:** Subscription lifecycle transition respects `isManualOverride: true` and preserves status.
    - **Test 42:** `isInvoiceOverdue` correctly identifies overdue status and preserves partially settled status without balance reset.
    - **Test 43:** Outstanding receivables includes all unpaid balances while overdue receivables only counts past due dates.
    - **Test 44:** Total overdue receivables accurately reflects all past due balances across all tenants (PKR 17,400.00 / 1,740,000 paisa on baseline date).
    - **Test 45:** Payment proof rejection requires proof to be in `PENDING_VERIFICATION` and requires non-empty rejection reason.
    - **Test 46:** Proof verification only extends subscription when renewal invoice matches upcoming renewal period and is fully paid.
    - **Test 47:** Payment reversal rejects already-reversed transactions.
    - **Test 48:** Payment reversal safely unwinds downstream consumed customer advance without clamping.
    - **Test 49:** Invoice issuance validates tenant existence and blocks issuance to non-existent or voided tenants.
    - **Test 50:** Invoice issuance enforces natural billing identity (`tenantId + purpose + periodStart + periodEnd`) to prevent duplicate monthly renewals even with distinct idempotency keys.
    - **Test 51:** True accrual subscription revenue prorates daily over covered service period (`selectAccrualSubscriptionRevenue`).
    - **Test 52:** Recognized subscription revenue accurately computes accrued amount up to cutoff date.
    - **Test 53:** Deferred subscription revenue equals total contracted subscription revenue minus recognized revenue.
    - **Test 54:** `PlatformStore` exposes safe `executeCommand` catching errors without UI crash and returning `{ success, error }`.
- **TypeScript Strict Compilation (`npx tsc --noEmit`):** 0 errors.
- **Production Build (`npm run build`):** Clean build.

---

## Verification Results for Batch 2.2A

- **Automated Unit Testing (`npx vitest run`):**
  - **1 test file, 80 tests passed (0 failures, 100% pass rate).**
  - All 26 new mandatory regression tests and domain invariants verified:
    - **Test 55:** Basic default first invoice equals PKR 7,700 (PKR 5,000 setup + PKR 2,700 monthly = 770,000 paisa).
    - **Test 56:** Standard default first invoice equals PKR 13,000 (PKR 7,500 setup + PKR 5,500 monthly = 1,300,000 paisa).
    - **Test 57:** Pro default first invoice equals PKR 17,500 (PKR 10,000 setup + PKR 7,500 monthly = 1,750,000 paisa).
    - **Test 58:** Custom negotiated subscription (PKR 2,000) + setup fee (PKR 10,000) equals PKR 12,000 (1,200,000 paisa).
    - **Test 59:** Extra branch recurring charge included correctly on Standard tier (7,500 setup + 5,500 base + 1,500 extra branch = PKR 14,500).
    - **Test 60:** Setup fee waiver reduces net setup fee to PKR 0, billing only the subscription charge.
    - **Test 61:** Setup fee partial discount reduces setup portion without altering the master plan catalog.
    - **Test 62:** Subscription discount applies strictly to subscription portion and does not discount or cross-contaminate setup fee.
    - **Test 63:** Setup discount applies strictly to setup portion and does not discount or cross-contaminate subscription fee.
    - **Test 64:** Tax applied according to configured policy with separate setup tax and subscription tax portions.
    - **Test 65:** First invoice unpaid creates accounts receivable without touching collections or cash accounts.
    - **Test 66:** First invoice partially paid settles setup first (`SETUP_FIRST`) and accurately records outstanding balance.
    - **Test 67:** First invoice fully paid marks invoice `PAID` and settles both setup and subscription portions.
    - **Test 68:** Deterministic `SETUP_FIRST` allocation rule properly divides payments between setup and subscription charges.
    - **Test 69:** Subsequent monthly renewals exclude setup fee and reject duplicate setup charges for the same tenant.
    - **Test 70:** Annual first invoice uses agreed annual charge plus one-time setup fee (e.g. Pro PKR 90,000 + PKR 10,000 = PKR 100,000).
    - **Test 71:** Custom initial-period proration combines prorated subscription with full setup fee.
    - **Test 72:** Duplicate onboarding prevented by tenant ID, slug, and idempotency key.
    - **Test 73:** Plan upgrade does not repeat original setup fee.
    - **Test 74:** Setup fee is strictly excluded from Contracted MRR and ARR.
    - **Test 75:** Unpaid setup fee is not automatically treated as collected.
    - **Test 76:** Earned setup revenue follows recognition policy (deferred if unfulfilled, recognized if fulfilled).
    - **Test 77:** All invoice/payment/account/receivable totals reconcile perfectly after onboarding and payment.
    - **Test 78:** Failed onboarding leaves state completely untouched (atomic rollback).
    - **Test 79:** Repeated command with duplicate idempotency key cannot double-post.
    - **Test 80:** Original historical pricing and setup snapshots are preserved after plan revisions.
- **TypeScript Strict Compilation (`npx tsc --noEmit`):** 0 errors.
- **Production Build (`npm run build`):** Clean build.

---

## Verification Results for Batch 3A

- **Automated Unit Testing (`npx vitest run`):**
  - **1 test file, 95 tests passed (0 failures, 100% pass rate).**
  - All 15 new mandatory regression tests and domain invariants verified:
    - **Test 81:** Annual first invoice with extra branches charges 12 months for extra branches (e.g. Pro annual PKR 90,000 + 1 extra branch PKR 24,000 + setup PKR 10,000 = PKR 124,000 / 12,400,000 paisa).
    - **Test 82:** Custom initial period takes precedence over annual billing and prorates extra branch charges with daily precision.
    - **Test 83:** Extra branches are strictly disallowed on the Basic plan (`calculateFirstInvoiceBreakdown` throws error).
    - **Test 84:** Negative extra branches count is rejected.
    - **Test 85:** Negative setup fee or negative subscription monthly fee is rejected.
    - **Test 86:** Setup fee discount cannot exceed setup fee, and subscription discount cannot exceed subscription fee.
    - **Test 87:** First invoice calculation rejects inverted period dates (`periodEnd <= periodStart`) and invalid calendar dates.
    - **Test 88:** First invoice breakdown generation produces deterministic IDs and dates.
    - **Test 89:** `ONBOARD_TENANT` with pending clearance payment does NOT mark first invoice as paid or partially paid.
    - **Test 90:** `ONBOARD_TENANT` with pending clearance payment does NOT credit bank accounts or create asset ledger entries.
    - **Test 91:** `ONBOARD_TENANT` with pending clearance payment sets subscription status to `PENDING` rather than `ACTIVE`.
    - **Test 92:** `ONBOARD_TENANT` with cleared payment credits bank accounts and marks subscription `ACTIVE`.
    - **Test 93:** Rapid consecutive dispatch of duplicate expense actions is rejected by duplicate ID check.
    - **Test 94:** Sequential command execution produces consistent closing account balances and reconciled ledger entries.
    - **Test 95:** Setup fees remain strictly excluded from MRR and ARR.
- **TypeScript Strict Compilation (`npx tsc --noEmit`):** 0 errors.
- **Production Build (`npm run build`):** Clean build.

---

## Verification Results for Batch 3B.1

- **Automated Unit & Integration Testing (`npx vitest run`):**
  - **1 test file, 114 tests passed (0 failures, 100% pass rate).**
  - All 19 new regression, selector, and React component integration tests verified:
    - **Test 96:** Total registered salons equals tenant count (`selectTotalSalons(state) === 8`).
    - **Test 97:** Active counts are accurate across tenant fleet (`lifecycleCounts.active === 5`, `activeBranches === 7`).
    - **Test 98:** Grace and suspended states are correctly classified without double-counting (1 grace, 1 suspended, 1 cancelled, total adds to 8).
    - **Test 99:** MRR strictly excludes setup fees and sales taxes.
    - **Test 100:** MRR accurately captures contracted recurring extra branch fees (`tnt-pro-03` Pro base PKR 7,500 + 1 extra branch PKR 2,000 = PKR 9,500).
    - **Test 101:** Cleared collection filters strictly exclude pending payments (`PENDING_CLEARANCE`).
    - **Test 102:** Customer advance applications to open invoices reduce liabilities and receivables without double-counting as new collections.
    - **Test 103:** Receivables match unpaid invoice balances across all non-voided invoices.
    - **Test 104:** Partially paid invoices (`inv-002`) contribute remaining receivable balance only (PKR 2,500 / 250,000 paisa).
    - **Test 105:** Setup fees collected remain segregated from earned subscription revenues.
    - **Test 106:** Tenant onboarding atomic command updates tenant fleet count, primary branches, and lifecycle totals.
    - **Test 107:** Pending payment proof counts and badges decrease in real-time after proof verification.
    - **Test 108:** Upcoming renewals pipeline calculates days remaining against simulation clock with window filtering.
    - **Test 109:** Recent salon onboardings are ordered by registration timestamp descending.
    - **Test 110:** Audit events are sorted newest first with domain-mapped icons and readable summaries.
    - **Test 111:** Period date filters (Today, Last 7 Days, Last 30 Days, This Month) accurately restrict flow metrics.
    - **Test 112:** Demo reset restores original deterministic selector values across all metrics.
    - **Test 113:** Sidebar navigation badges dynamically update from live store state rather than hardcoded text.
    - **Test 114:** React component integration (`SubscriptionStatusCard` wrapped in `PlatformProvider` and `MemoryRouter`) renders live store state into HTML.
- **TypeScript Strict Compilation (`npx tsc --noEmit`):** 0 errors.
- **Production Build (`npm run build`):** Clean build.

---

## Verification Results for Batch 3B.2

- **Automated Unit & Integration Testing (`npx vitest run`):**
  - **1 test file, 130 tests passed (0 failures, 100% pass rate).**
  - All 16 new trajectory chart, bucket reconciliation, subscription selection, lifecycle partition, and component rendering tests verified:
    - **Test 115:** `selectFinancialChartSeries('30d')` generates exactly 30 daily buckets covering the 30-day window ending on `currentDate`.
    - **Test 116:** Chart 30d invoiced amounts reconcile to issued invoices on matching dates (e.g. 2026-10-25 invoices sum to 1,500,000 paisa, 2026-11-02 invoice is 1,043,333 paisa). Total invoiced matches sum across all buckets.
    - **Test 117:** Chart 30d collections amounts reconcile to cleared payments on paymentDate (e.g. 2026-10-14 is 270,000 paisa, 2026-11-01 advance is 6,600,000 paisa). Total collections matches sum across all buckets.
    - **Test 118:** Chart earned series strictly reflects accrual subscription delivery, excluding one-time setup fees and sales taxes. Total earned is positive and bounded by total invoiced.
    - **Test 119:** Chart 90d generates 13 weekly contiguous non-overlapping buckets (91 days) ending on `currentDate`.
    - **Test 120:** Chart 12m generates 12 calendar month buckets ending with current month (November 2026) and starting 11 months prior (December 2025).
    - **Test 121:** `getEffectiveSubscriptionForTenant` returns active subscription covering period and ignores historical expired subscriptions.
    - **Test 122:** `getEffectiveSubscriptionForTenant` correctly resolves cancelled subscription for churned salon tenant.
    - **Test 123:** `selectTenantLifecycleCounts` partition invariant: `active + trial + grace + suspended + cancelled + pendingActivation + pastDue === state.tenants.length` (8/8).
    - **Test 124:** `selectUpcomingRenewals` separates forward upcoming renewals (`daysRemaining >= 0`) from past-due renewals (`daysRemaining < 0`).
    - **Test 125:** `selectUpcomingRenewals` strictly excludes cancelled (`tnt-canc-08`) and suspended (`tnt-susp-05`) salon tenants from forward renewal pipelines.
    - **Test 126:** `RevenueCollectionsChart` renders live SVG paths, interactive legend totals, and series data using `PlatformProvider`.
    - **Test 127:** `UpcomingRenewalsCard` renders tabbed upcoming and overdue sections with live store data.
    - **Test 128:** `FinancialSummaryStrip` renders semantic badges (Cash Inflow, Cumulative, Accrual Earned, Liability Stock, Overdue Stock, Churn Run-Rate, Simulated P&L) and End of Day cutoff note.
    - **Test 129:** Zero-data state handling: Chart displays clean empty state when no transactions exist without division by zero.
    - **Test 130:** Contracted MRR and ARR correctly use `getEffectiveSubscriptionForTenant` without double-counting duplicate or expired subscriptions.
- **TypeScript Strict Compilation (`npx tsc --noEmit`):** 0 errors.
- **Production Build (`npm run build`):** Clean build.

---

## Verification Results for Batch 3B.2R

- **Automated Unit & Integration Testing (`npx vitest run`):**
  - **1 test file, 144 tests passed (0 failures, 100% pass rate).**
  - All 14 new hotfix and regression tests verified:
    - **Test 131:** 30-day cumulative earned revenue equals exactly 1,418,322 paisa across all 30 daily buckets with 0 paisa discrepancy compared to canonical accrual selector.
    - **Test 132:** 90-day cumulative earned revenue equals exactly 1,490,903 paisa across all 13 contiguous weekly buckets with 0 paisa discrepancy compared to canonical accrual selector.
    - **Test 133:** 90-day bucket coverage spans exactly 90 calendar days across 13 buckets (bucket 0 covers 6 days, buckets 1–12 cover 7 days each, ending on `currentDate`).
    - **Test 134:** 12-month calendar month buckets start on first day and end on last day of each calendar month, with current month bounded by simulation date.
    - **Test 135:** Contracted MRR baseline on 2026-11-02 equals PKR 25,900 (2,590,000 paisa) with future-starting `sub-07` strictly excluded.
    - **Test 136:** Contracted MRR includes future-starting subscription once simulation date advances to or past its start date.
    - **Test 137:** Expired active subscription without grace or override transitions to `pastDue`, decreases Contracted MRR from 25,900 to 23,200, decreases active count from 4 to 3 (with pastDue increasing to 1), preserves total partition sum (8), and manual override restores active status.
    - **Test 138:** Subscription in valid grace period maintains grace classification and is included in Contracted MRR.
    - **Test 139:** `selectActiveSalons` perfectly synchronizes with `selectTenantLifecycleCounts(state).active`.
    - **Test 140:** 12-month series current month displays partial month indicator in tooltip without error.
    - **Test 141:** Legend and tooltip labels use Gross Invoiced Amount, Cleared Collections, and Recognized Earned Subscription Revenue.
    - **Test 142:** Invoices and payments with future dates are strictly excluded from historical/current chart buckets.
    - **Test 143:** Zero-division and empty transaction states handle empty data cleanly across all three chart series.
    - **Test 144:** Advancing simulation date to sub-07 start date dynamically transitions pendingActivation count to active.
- **TypeScript Strict Compilation (`npx tsc --noEmit`):** 0 errors.
- **Production Build (`npm run build`):** Clean build.

---

## Verification Results for Batch 4A

- **Automated Unit & Integration Testing (`npx vitest run`):**
  - **1 test file, 167 tests passed (0 failures, 100% pass rate).**
  - All 23 new commercial catalogue, versioning, contract protection, and component integration tests verified:
    - **Test 145:** Exactly three approved seeded plans exist in state (`BASIC`, `STANDARD`, `PRO`).
    - **Test 146:** Correct default monthly pricing (Basic PKR 2,700, Standard PKR 5,500, Pro PKR 7,500).
    - **Test 147:** Correct default annual pricing (12 undiscounted months: Basic PKR 32,400, Standard PKR 66,000, Pro PKR 90,000).
    - **Test 148:** Correct one-time setup fees (Basic PKR 5,000, Standard PKR 7,500, Pro PKR 10,000).
    - **Test 149:** Correct extra branch recurring prices (Basic PKR 0 / disallowed, Standard PKR 1,500, Pro PKR 2,000).
    - **Test 150:** Basic plan disallows additional branches (rejects setting extraBranchMonthlyPricePaisa > 0 or maxBranches > 1).
    - **Test 151:** Plan version draft creation (`CREATE_PLAN_DRAFT` creates isolated draft version v2.0 without altering published v1.0).
    - **Test 152:** Draft edits do not mutate published versions (`UPDATE_PLAN_DRAFT` updates draft without affecting current published version).
    - **Test 153:** Publishing creates a unique immutable version (`PUBLISH_PLAN_VERSION` sets currentVersion to v2.0, preserves v1.0, clears draft).
    - **Test 154:** Historical versions remain accessible and immutable (v1.0 remains fully inspectable with historical pricing).
    - **Test 155:** Invalid commercial prices are rejected (negative monthly fee or negative setup fee throws error).
    - **Test 156:** Invalid branch counts are rejected (included branches < 1 throws error).
    - **Test 157:** Duplicate publishing is blocked (cannot publish without active draft, cannot reuse version identity).
    - **Test 158:** Existing client contract prices are strictly preserved (updating Standard catalogue price to PKR 6,000 does not alter existing tenant `tnt-std-02` contracted rate of PKR 5,500).
    - **Test 159:** Existing MRR remains unchanged after catalogue price publication (baseline MRR remains exactly 2,590,000 paisa).
    - **Test 160:** Historical invoices and recognized revenue remain unchanged after catalogue price publication.
    - **Test 161:** New catalogue version can be used for future tenant onboarding (`calculateFirstInvoiceBreakdown` uses new catalogue rate for future signups).
    - **Test 162:** Publication creates an audit event (`PLAN_VERSION_PUBLISHED` with actor, changeReason, previous and new rates).
    - **Test 163:** Legacy localStorage state migrates without losing financial records (missing `plans` field hydrates `SEED_PLANS` while preserving tenants, invoices, payments, accounts).
    - **Test 164:** Reset Demo Data restores original plan catalogue back to v1.0 baseline.
    - **Test 165:** Plan invoice preview matches canonical calculations (Basic monthly = 7,700 PKR, Standard = 13,000 PKR, Pro = 17,500 PKR, Pro annual with 1 branch = 124,000 PKR).
    - **Test 166:** Plans page renders without errors (`PlansCataloguePage` with `PlatformProvider` and `MemoryRouter`).
    - **Test 167:** Plan draft discard behaves correctly (`DISCARD_PLAN_DRAFT` clears draft without side effects).
- **TypeScript Strict Compilation (`npx tsc --noEmit`):** 0 errors.
- **Production Build (`npm run build`):** Clean build.

---

## Verification Results for Batch 4A.1

- **Automated Unit & Integration Testing (`npx vitest run`):**
  - **1 test file, 182 tests passed (0 failures, 100% pass rate).**
  - All 15 new commercial plan versioning, strict validation, and canonical invoice tests verified:
    - **Test 168:** `CREATE_PLAN_DRAFT` preserves existing staged draft without overwriting.
    - **Test 169:** `UPDATE_PLAN_DRAFT` rejects unauthorized identity and capability fields.
    - **Test 170:** `UPDATE_PLAN_DRAFT` accepts valid commercial pricing updates.
    - **Test 171:** `UPDATE_PLAN_DRAFT` rejects negative pricing, negative setup fee, and Basic extra branch pricing.
    - **Test 172:** Future-effective plan version is scheduled and does not prematurely replace `currentVersion` on baseline simulation date.
    - **Test 173:** `getEffectivePlanVersion` and `selectEffectivePlanVersion` resolve versions accurately based on date.
    - **Test 174:** Advancing simulation date to future effective date automatically activates the scheduled plan version.
    - **Test 175:** Same-effective-date conflicting versions for the same plan are strictly rejected.
    - **Test 176:** Archiving a plan sets `isArchived` to true without mutating historical version `isActive` flags.
    - **Test 177:** `selectActivePlansForNewSignups` returns only non-archived plans.
    - **Test 178:** Existing tenant subscriptions, MRR, and invoices are untouched by plan version publishing or archiving.
    - **Test 179:** Atomic `PUBLISH_PLAN_VERSION` merges `draftChanges` and validates in a single state transition.
    - **Test 180:** If `PUBLISH_PLAN_VERSION` validation fails, state and draft remain untouched and no audit event is emitted.
    - **Test 181:** Canonical First Invoice preview calculations match `calculateFirstInvoiceBreakdown` for Basic, Standard, and Pro.
    - **Test 182:** Strict input validation regex rejects non-numeric suffixes and negative strings.
- **TypeScript Strict Compilation (`npx tsc --noEmit`):** 0 errors.
- **Production Build (`npm run build`):** Clean build.

---

## Verification Results for Batch 4B.1

- **Automated Unit & Integration Testing (`npx vitest run`):**
  - **1 test file, 204 tests passed (0 failures, 100% pass rate).**
  - All 22 new feature entitlement builder, draft validation, dependency governance, and tenant contract isolation tests verified:
    - **Test 183:** Basic plan cannot publish or update with `includedBranches > 1`.
    - **Test 184:** Fractional included branch counts (e.g. 1.5) rejected during update and publish.
    - **Test 185:** Unknown commercial fields rejected at runtime (e.g. `{ description: "INJECTED" }`).
    - **Test 186:** Standard first-invoice preview uses STANDARD identity and correct breakdown (Monthly 13,000 PKR, Monthly 1-extra 14,500 PKR, Annual 73,500 PKR, Annual 1-extra 91,500 PKR).
    - **Test 187:** Exactly 20 unique FeatureKey definitions and 11 categories in catalogue.
    - **Test 188:** Three original plan baseline entitlement counts are strictly 7, 15, 20.
    - **Test 189:** New draft starts with inherited entitlements of current published version.
    - **Test 190:** `UPDATE_PLAN_ENTITLEMENTS_DRAFT` enables a feature in draft only without mutating published version.
    - **Test 191:** `UPDATE_PLAN_ENTITLEMENTS_DRAFT` disables a feature in draft only without mutating published version.
    - **Test 192:** Duplicate feature keys in `UPDATE_PLAN_ENTITLEMENTS_DRAFT` are rejected.
    - **Test 193:** Unknown feature keys in `UPDATE_PLAN_ENTITLEMENTS_DRAFT` are rejected.
    - **Test 194:** Commercial price edits do not overwrite feature entitlement edits.
    - **Test 195:** Feature entitlement edits do not overwrite commercial price edits.
    - **Test 196:** Publishing saves an immutable entitlement snapshot in `PlanVersion`.
    - **Test 197:** Future-effective feature changes do not activate before `effectiveFrom`.
    - **Test 198:** Historical versions retain original entitlements indefinitely.
    - **Test 199:** Existing subscribed salons retain contracted feature access via `selectTenantContractedFeatures`.
    - **Test 200:** Missing tenant or unresolvable version returns empty array (safe error state).
    - **Test 201:** Invalid publication does not partially commit or alter draft/published state.
    - **Test 202:** Audit event `PLAN_VERSION_PUBLISHED` includes `addedFeatures` and `removedFeatures`.
    - **Test 203:** Reset Demo Data restores original 7/15/20 entitlements.
    - **Test 204:** `FEATURE_DEPENDENCIES` correctly defines key module relationships.
- **TypeScript Strict Compilation (`npx tsc --noEmit`):** 0 errors.
- **Production Build (`npm run build`):** Clean build in 1.46s.

---

## Verification Results for Batch 5B.2

- **Automated Unit & Integration Testing (`npm test` / `npx vitest run`):**
  - **1 test file, 298 tests passed (0 failures, 100% pass rate).**
  - All 28 new Batch 5B.2 onboarding, payment settlement, ledger reconciliation, and atomic posting tests verified:
    - **Test 271:** Valid onboarding draft converts to canonical payload via `convertDraftToOnboardPayload`.
    - **Test 272:** Unpaid onboarding creates first invoice with outstanding balance without recording payment or cash balance movement.
    - **Test 273:** Full payment results in zero receivable, marks invoice `PAID`, and debits receiving asset account.
    - **Test 274:** Partial payment preserves correct outstanding balance and marks invoice `PARTIALLY_PAID`.
    - **Test 275:** Pending payment (`PENDING_CLEARANCE`) does not settle invoice, does not increment cash account, and retains subscription in `PENDING` status.
    - **Test 276:** Cash account receives only cleared funds with associated debit ledger entry.
    - **Test 277:** Bank account receives only cleared funds with associated debit ledger entry.
    - **Test 278:** JazzCash/Easypaisa receiving account selection operates strictly through existing active accounts.
    - **Test 279:** Duplicate receipt number is strictly rejected.
    - **Test 280:** Duplicate payment reference number is rejected within the same receiving account.
    - **Test 281:** Duplicate salon slug is rejected case-insensitively across draft validation and reducer.
    - **Test 282:** Duplicate onboarding retry cannot double-create records (atomic rollback on error).
    - **Test 283:** Cross-tenant entity references in onboarding payload are rejected.
    - **Test 284:** Invoice totals exactly reconcile across setup, subscription, extra branch line items, and tax.
    - **Test 285:** Setup fee and subscription amounts are separately classified on invoice line items.
    - **Test 286:** Setup fee is strictly excluded from Contracted MRR and ARR.
    - **Test 287:** Surplus payment amount exceeding invoice total becomes unapplied customer advance liability.
    - **Test 288:** Archiving a plan while the onboarding wizard is open blocks submission.
    - **Test 289:** Scheduled future plan version is selected only when subscription start date reaches `effectiveFrom`.
    - **Test 290:** Basic plan draft with extra branches is strictly rejected.
    - **Test 291:** Existing tenant records and invoices remain completely unchanged after onboarding new salon.
    - **Test 292:** Failed posting with invalid receiving account leaves store state completely untouched.
    - **Test 293:** Account ledger and invoice allocations reconcile with zero discrepancies (`verifyLedgerReconciliation`).
    - **Test 294:** Newly onboarded tenant appears immediately in directory (`/tenants`) and profile selectors.
    - **Test 295:** Dashboard metrics update correctly (fleet count increments, MRR increments if paid and active).
    - **Test 296:** Simulation-date changes preserve correct lifecycle behavior (`PENDING_ACTIVATION` for future start dates).
    - **Test 297:** Sequential command execution prevents duplicate submission with matching idempotency key.
    - **Test 298:** Wizard final confirmation and Step 6 interactive rendering operates cleanly without runtime errors.
- **TypeScript Strict Compilation (`npx tsc --noEmit`):** 0 errors.
- **Production Build (`npm run build`):** Clean build in 647ms.
- **Local Runtime:** Dev server running at `http://localhost:3000/` (HTTP 200 OK).

---

## Verification Results for Batch 6A

- **Automated Unit & Integration Testing (`npm test` / `npx vitest run`):**
  - **1 test file, 313 tests passed (0 failures, 100% pass rate).**
  - All 15 new Batch 6A subscription register, renewal pipeline, and calendar tests verified:
    - **Test 299:** Subscription Register displays current fleet candidate count matching registered tenants (8 seed tenants).
    - **Test 300:** Subscription Register search filters accurately by salon name, slug, and subscription ID (`sub-01`).
    - **Test 301:** Plan filter correctly isolates Basic (3), Standard (3), and Pro (2) subscriptions.
    - **Test 302:** Status filter matches canonical lifecycle status (`ACTIVE`, `GRACE`, `SUSPENDED`, `CANCELLED`, `PENDING_ACTIVATION`).
    - **Test 303:** Billing cycle filter correctly isolates Monthly vs Annual subscriptions.
    - **Test 304:** Billing anchor filter correctly isolates Anniversary (3), First-of-Month (4), and Custom (1).
    - **Test 305:** All Subscriptions scope includes historical and cancelled records (`sub-08` Vogue Hair Lounge).
    - **Test 306:** Contracted MRR in Subscription Register matches canonical `selectContractedMRRPaisa` (PKR 25,900.00 / 2,590,000 paisa).
    - **Test 307:** Renewal Calendar aggregates upcoming renewals across 7-day, 15-day, and 30-day horizons.
    - **Test 308:** Overdue and grace subscriptions are accurately identified with negative days remaining (`Glow Unisex Salon` sub-04).
    - **Test 309:** Cancelled and suspended subscriptions are excluded from forward renewal pipeline forecasts.
    - **Test 310:** Future-starting subscriptions (`sub-07` Luxe Beauty Studio starting Nov 15) are classified as `PENDING_ACTIVATION` and displayed in extended pipeline.
    - **Test 311:** `SubscriptionsRegisterPage` renders successfully with PlatformProvider and MemoryRouter (`/subscriptions`).
    - **Test 312:** `RenewalsCalendarPage` renders successfully with PlatformProvider and MemoryRouter (`/subscriptions/renewals`).
    - **Test 313:** Newly onboarded salon from Batch 5B.2 appears in Subscription Register with accurate renewal timing.
- **TypeScript Strict Compilation (`npx tsc --noEmit`):** 0 errors.
- **Production Build (`npm run build`):** Clean build in 1.50s (`dist/index.html`, `dist/assets/*`).
- **Local Runtime:** Dev server running at `http://localhost:3000/` (HTTP 200 OK).

---

## Verification Results for Batch 6B

- **Automated Unit & Integration Testing (`npm test` / `npx vitest run`):**
  - **1 test file, 330 tests passed (0 failures, 100% pass rate).**
  - All 17 new Batch 6B renewal billing engine and invoice operation tests verified:
    - **Test 314:** `calculateNextRenewalPeriod` calculates canonical monthly anniversary cycle `[periodStart, periodEnd)`.
    - **Test 315:** `calculateNextRenewalPeriod` preserves month-end anniversary day across short months (Jan 31 -> Feb 28 -> Mar 31).
    - **Test 316:** `calculateNextRenewalPeriod` handles leap year February 29th month-end anniversary.
    - **Test 317:** `calculateNextRenewalPeriod` aligns 1st-of-month and custom-first-period anchors to calendar months.
    - **Test 318:** `calculateNextRenewalPeriod` calculates 12-month annual renewal term `[start, end)`.
    - **Test 319:** `calculateRenewalInvoicePreview` strictly excludes setup fee (0 PKR, no `SETUP_FEE` line in lines array).
    - **Test 320:** `calculateRenewalInvoicePreview` includes subscription recurring charge and extra branch add-ons.
    - **Test 321:** `calculateRenewalInvoicePreview` correctly multiplies extra branches by 12 on annual renewal contracts.
    - **Test 322:** `calculateRenewalInvoicePreview` computes authorized discount and tax without cross-contamination.
    - **Test 323:** `calculateRenewalInvoicePreview` detects existing invoice and sets `isAlreadyBilled: true`.
    - **Test 324:** `ISSUE_INVOICE` issues renewal invoice with unpaid status (`ISSUED`) and does NOT prematurely extend subscription entitlement.
    - **Test 325:** `ISSUE_INVOICE` natural billing identity rejects duplicate renewal invoice for identical coverage period.
    - **Test 326:** `ISSUE_INVOICE` natural billing identity rejects duplicate annual subscription invoice for identical coverage period.
    - **Test 327:** `APPLY_ADVANCE_TO_INVOICE` applies customer advance to renewal invoice without recording duplicate cash or touching receiving accounts.
    - **Test 328:** `APPLY_ADVANCE_TO_INVOICE` fully settling next-period renewal invoice advances subscription period and activates it.
    - **Test 329:** `findDueRenewalSubscriptions` finds salons expiring within 7-day lead time and skips already billed/cancelled salons.
    - **Test 330:** `GenerateRenewalInvoiceModal` and `BatchRenewalBillingModal` render successfully in DOM with interactive options and invariant badges.
- **TypeScript Strict Compilation (`npx tsc --noEmit`):** 0 errors.
- **Production Build (`npm run build`):** Clean build in 689ms (`dist/index.html`, `dist/assets/index-*.css`, `dist/assets/index-*.js`).
- **Local Runtime:** Dev server running at `http://localhost:3000/` (HTTP 200 OK).

---

## Verification Results for Batch 6C.1

- **Automated Unit & Integration Testing (`npm test` / `npx vitest run`):**
  - **1 test file, 346 tests passed (0 failures, 100% pass rate).**
  - All 16 new Batch 6C.1 subscription lifecycle and access control tests verified:
    - **Test 331:** `MANAGE_SUBSCRIPTION_LIFECYCLE` with `GRANT_GRACE` sets grace deadline, updates status to `GRACE`, and logs structured audit event.
    - **Test 332:** `GRANT_GRACE` restores suspended tenant to active access when grace is granted.
    - **Test 333:** `GRANT_GRACE` rejects invalid grace date in the past relative to simulation date.
    - **Test 334:** `MANAGE_SUBSCRIPTION_LIFECYCLE` with `SET_PAST_DUE` marks subscription past due and enforces non-empty audit reason.
    - **Test 335:** `MANAGE_SUBSCRIPTION_LIFECYCLE` with `TOGGLE_HOLD` protects subscription from auto-suspension during `EVALUATE_SUBSCRIPTION_LIFECYCLE`.
    - **Test 336:** `MANAGE_SUBSCRIPTION_LIFECYCLE` with `SUSPEND` halts service access, excludes salon from active MRR, and preserves full accounting history.
    - **Test 337:** `SUSPEND` enforces non-empty audit reason and prevents re-suspension of an already suspended subscription (idempotency guard).
    - **Test 338:** `REACTIVATE` blocks reactivation without authorized administrative override when overdue unpaid invoices exist.
    - **Test 339:** `REACTIVATE` succeeds with `authorizedOverride: true`, restoring active status and recording override audit details.
    - **Test 340:** `MANAGE_SUBSCRIPTION_LIFECYCLE` with `CANCEL` permanently cancels contract, routes MRR to Lost MRR, and preserves historical invoices/ledgers.
    - **Test 341:** Cancelled subscription strictly forbids subsequent lifecycle actions (`CANCEL`, `REACTIVATE`, `GRANT_GRACE`, `SUSPEND`, `SET_PAST_DUE`, `CHANGE_BILLING_CYCLE`).
    - **Test 342:** `CHANGE_BILLING_CYCLE` updates billingCycle between `MONTHLY` and `ANNUAL` with audit log and rejects cancelled subscriptions.
    - **Test 343:** Sensitive lifecycle actions strictly require a non-empty audit reason (`SUSPEND`, `REACTIVATE`, `CANCEL`, `TOGGLE_HOLD`, `SET_PAST_DUE`).
    - **Test 344:** Full double-entry ledger balance integrity and cross-tenant isolation are preserved after multiple lifecycle transitions.
    - **Test 345:** `BatchRenewalBillingModal` isolates individual salon renewal rejections with descriptive partial-failure summary.
    - **Test 346:** `SubscriptionLifecycleModal` renders DOM correctly for Grace, Hold, Past Due, Suspend, Reactivate, and Cancel actions.
- **TypeScript Strict Compilation (`npx tsc --noEmit`):** 0 errors.
- **Production Build (`npm run build`):** Clean build in 1.11s (`dist/index.html`, `dist/assets/index-YSKI695M.css`, `dist/assets/index-fNQi44IV.js`).
- **Local Runtime:** Dev server running at `http://localhost:3000/` (HTTP 200 OK).

---

## Verification Results for Batch 6C.2

- **Automated Unit & Integration Testing (`npm test` / `npx vitest run`):**
  - **1 test file, 360 tests passed (0 failures, 100% pass rate).**
  - All 14 new Batch 6C.2 subscription upgrade, downgrade, and contract change tests verified:
    - **Test 347:** `REACTIVATE` rejects expired coverage without authorized administrative override.
    - **Test 348:** `CHANGE_BILLING_CYCLE` requires a mandatory reason, rejects identical cycles, and strictly preserves contracted pricing and billing dates.
    - **Test 349:** `calculatePlanChangePreview` computes accurate Upgrade metrics (Basic -> Standard) with added features and prorated charge.
    - **Test 350:** `calculatePlanChangePreview` computes accurate Downgrade metrics (Pro -> Standard) with removed features and prorated credit.
    - **Test 351:** `calculatePlanChangePreview` enforces Basic plan branch quota (rejects downgrade when salon operates >1 branch).
    - **Test 352:** `CHANGE_SUBSCRIPTION_PLAN` with `IMMEDIATE` timing executes Plan Upgrade, creates adjustment invoice with strictly ZERO setup fee invariant, and updates contracted MRR.
    - **Test 353:** `CHANGE_SUBSCRIPTION_PLAN` with `IMMEDIATE` timing executes Plan Downgrade, credits Customer Advance (Khata) liability, and prevents negative receivables.
    - **Test 354:** `CHANGE_SUBSCRIPTION_PLAN` with `NEXT_RENEWAL` schedules the plan change, preserves current terms, and issues zero mid-cycle invoice.
    - **Test 355:** `CANCEL_SCHEDULED_PLAN_CHANGE` clears scheduled plan change and records structured audit event.
    - **Test 356:** `renewalBilling` honors scheduled plan change when generating renewal invoice at period end.
    - **Test 357:** Plan change rejects invalid requests (empty reason, cancelled subscription, identical configuration).
    - **Test 358:** Plan change for suspended subscription requires explicit authorized administrative override.
    - **Test 359:** Ledger reconciliation and double-entry invariants remain 100% intact after multiple upgrades and downgrades.
    - **Test 360:** `PlanChangeModal` renders successfully in DOM with interactive comparison, timing selectors, and invariants.
- **TypeScript Strict Compilation (`npx tsc --noEmit`):** 0 errors.
- **Production Build (`npm run build`):** Clean build in 1.30s (`dist/index.html`, `dist/assets/index-4_Sean8O.css`, `dist/assets/index-26cCPcL2.js`).
- **Local Runtime:** Dev server running at `http://localhost:3000/` (HTTP 200 OK).

---

## Verification Results for Batch 7A

- **Automated Unit & Integration Testing (`npm test` / `npx vitest run`):**
  - **1 test file, 370 tests passed (0 failures, 100% pass rate).**
  - All 10 new Batch 7A audit, invoice center, and document tests verified:
    - **Test 361:** Plan change audit: Downgrade with an outstanding period invoice offsets the invoice first and prevents unfunded advance deposit.
    - **Test 362:** Plan change audit: Annual mid-cycle proration calculates term difference over the full 12-month period ($12 \times \text{monthlyDifference}$).
    - **Test 363:** Plan change audit: Scheduled plan change activates when next renewal invoice is settled or when simulation date reaches effective renewal date.
    - **Test 364:** Invoice Center KPIs accurately aggregate Total Invoiced, Cleared Collections, Outstanding Receivables, and Overdue Receivables matching invariant bounds.
    - **Test 365:** `isInvoiceOverdue` strictly respects simulation date cutoff and excludes settled or voided invoices.
    - **Test 366:** Invoice status classifications (Paid, Partially Paid, Unpaid/Issued, Overdue, Voided) partition accurately across all invoices without overlapping.
    - **Test 367:** Onboarding (`FIRST_INVOICE`), monthly renewal (`MONTHLY_RENEWAL`), and plan adjustment (`ADJUSTMENT`) invoices are indexed with accurate purposes and non-zero totals.
    - **Test 368:** `InvoiceCenterPage` renders successfully in DOM with 4 velvet KPI cards, filter controls, table headers, and status badges.
    - **Test 369:** `InvoiceDetailDrawer` renders complete itemized lines, coverage period, payment allocations, credit notes, and pricing snapshots.
    - **Test 370:** `PrintInvoiceModal` renders official printable tax invoice layout with corporate header, bill-to details, line items table, and bank instructions.
- **TypeScript Strict Compilation (`npx tsc --noEmit`):** 0 errors.
- **Production Build (`npm run build`):** Clean build in 1.35s (`dist/index.html`, `dist/assets/index-C6x2X4Ly.css`, `dist/assets/index-DIG9JfRf.js`).
- **Local Runtime:** Dev server running at `http://localhost:3000/` (HTTP 200 OK).

---

## Verification Results for Batch 7B.1

- **Automated Unit & Integration Testing (`npm test` / `npx vitest run`):**
  - **1 test file, 384 tests passed (0 failures, 100% pass rate).**
  - All 14 new Batch 7B.1 payment collection, double-entry ledger, financial QA, and printable invoice tests verified:
    - **Test 371:** `RECORD_PAYMENT` with `CLEARED` status debits target account balance, appends `DEBIT` `AccountLedgerEntry`, and settles target invoice.
    - **Test 372:** `RECORD_PAYMENT` with `PENDING_CLEARANCE` does not increase account balance, does not settle invoice, and is tracked as uncleared float.
    - **Test 373:** `RECORD_PAYMENT` enforces account-scoped reference number uniqueness for non-cash payments (`BANK_TRANSFER`, `CHEQUE`, `ONLINE_GATEWAY`).
    - **Test 374:** `RECORD_PAYMENT` with customer advance deposit increases customer advance liability without invoice allocation.
    - **Test 375:** Double-entry asset account reconciliation (`verifyLedgerReconciliation`) remains 100% intact after recording cleared payments.
    - **Test 376:** `PaymentsDirectoryPage` renders successfully in DOM with 4 Rose Velvet KPI cards (Total Cleared, This Month, Pending Float, Customer Advances), filters, and payment rows.
    - **Test 377:** `ReceivePaymentModal` renders successfully with client picker, active accounts, and invoice allocation options.
    - **Test 378:** `InvoiceDetailDrawer` renders "Receive Payment" action button when invoice has outstanding balance, and hides it when settled.
    - **Test 379:** `ReceivePaymentModal` surplus payment allocation settles invoice in full and deposits excess credit to Customer Advance Khata.
    - **Test 380:** `PaymentsDirectoryPage` filters correctly by receiving account, status tab, and search term.
    - **Test 381:** Financial QA: Cleared receipt of PKR 15,000 against PKR 13,000 invoice creates exactly PKR 13,000 invoice allocation, PKR 2,000 customer advance, PKR 15,000 account debit, and zero duplicate ledger postings.
    - **Test 382:** Financial QA: Pending payments strictly isolate cash, invoices, and usable customer advances, rejecting uncleared allocation or advance funding.
    - **Test 383:** Financial QA: Enforces idempotency, receipt uniqueness, and atomic rejection without state mutation.
    - **Test 384:** Printable Invoice Correction: `PrintInvoiceModal` omits unverified NTN claims and omits settlement bank section when unconfigured.
- **TypeScript Strict Compilation (`npx tsc --noEmit`):** 0 errors.
- **Production Build (`npm run build`):** Clean build in 2.25s (`dist/index.html`, `dist/assets/index-DjZqFAKe.css`, `dist/assets/index-CfuACb8Y.js`).
- **Local Runtime:** Dev server running at `http://localhost:3000/` (HTTP 200 OK).

---

## Verification Results for Batch 7B.2

- **Automated Unit & Integration Testing (`npm test` / `npx vitest run`):**
  - **1 test file, 392 tests passed (0 failures, 100% pass rate).**
  - All 8 new Batch 7B.2 verification desk, modal inspection, and financial ledger tests verified:
    - **Test 385:** `VERIFY_PAYMENT_PROOF` approval debits receiving account, posts debit ledger entry, settles eligible invoices in due date order, and marks proof `VERIFIED`.
    - **Test 386:** `VERIFY_PAYMENT_PROOF` allocates surplus to Customer Advance Khata liability when claimed amount exceeds outstanding invoices.
    - **Test 387:** `REJECT_PAYMENT_PROOF` marks proof `REJECTED` with mandatory reason and strictly leaves accounts and invoices untouched.
    - **Test 388:** Duplicate decision prevention: cannot re-verify or reject an already decided proof.
    - **Test 389:** Verification desk rejects non-existent proof ID or inactive target account.
    - **Test 390:** `PaymentProofsDirectoryPage` renders successfully in DOM with 4 KPI cards, filters, and proof rows.
    - **Test 391:** `PaymentProofReviewModal` renders successfully with zoom controls, document preview, and allocation preview.
    - **Test 392:** Status synchronization across Payment Directory, Client Profile, and dynamic nav badge (`selectPendingProofsCount`).
- **TypeScript Strict Compilation (`npx tsc --noEmit`):** 0 errors.
- **Production Build (`npm run build`):** Clean build in 1.91s (`dist/index.html`, `dist/assets/index-BlUdigCw.css`, `dist/assets/index-CELwazBG.js`).
- **Local Runtime:** Dev server running at `http://localhost:3000/` (HTTP 200 OK).

---

## Verification Results for Batch 7C.1

- **Automated Unit & Integration Testing (`npm test` / `npx vitest run`):**
  - **1 test file, 400 tests passed (0 failures, 100% pass rate).**
  - All 8 new Batch 7C.1 receivables, aging schedule, client dues, and navigation tests verified:
    - **Test 393:** `calculateReceivablesAgingSummary` accurately buckets invoices into Current, 1–30, 31–60, 61–90, 90+ days based on simulation date.
    - **Test 394:** Aging calculation excludes voided and draft invoices, and includes ONLY the unpaid portion (`outstandingPaisa`) of partially paid invoices.
    - **Test 395:** `calculateClientReceivables` aggregates dues per salon client with oldest due date, primary aging bucket, and unapplied advance (Khata) balances without cash leakage.
    - **Test 396:** Dynamic aging shift: advancing the simulation date shifts invoices across aging buckets (e.g. from Current to 1–30, and 1–30 to 31–60).
    - **Test 397:** Collection rate efficiency calculation correctly reflects `(Total Invoiced - Total Outstanding) / Total Invoiced`.
    - **Test 398:** `ReceivablesManagementPage` renders successfully in DOM with 4 Rose Velvet KPI cards, visual aging distribution bar, and client/invoice table toggles.
    - **Test 399:** `ClientDuesDetailDrawer` renders client dues, open invoices, and payment history correctly.
    - **Test 400:** Navigation linking: `/billing/receivables` route is active in navigation (`isImplemented: true`) and mounted in `App.tsx`.
- **TypeScript Strict Compilation (`npx tsc --noEmit`):** 0 errors.
- **Production Build (`npm run build`):** Clean build in 1.67s (`dist/index.html`, `dist/assets/index-Bxajb1QZ.css`, `dist/assets/index-Dfrt2WqD.js`).
- **Local Runtime:** Clean production build confirmed.

---

## Verification Results for Batch 7C.2A

- **Automated Unit & Integration Testing (`npm test` / `npx vitest run`):**
  - **1 test file, 408 tests passed (0 failures, 100% pass rate).**
  - All 8 new Batch 7C.2A credit note, adjustment modal, calculation separation, and invoice settlement tests verified:
    - **Test 401:** `APPLY_CREDIT_NOTE` applies full credit note, reducing invoice total and outstanding to 0, updating status to `PAID`, with zero cash movement (bank accounts and ledger untouched).
    - **Test 402:** `APPLY_CREDIT_NOTE` applies partial credit note, reducing outstanding and total without touching cleared collections or cash balances.
    - **Test 403:** `APPLY_CREDIT_NOTE` strictly rejects credit note on fully settled invoices (`outstandingPaisa <= 0`).
    - **Test 404:** `APPLY_CREDIT_NOTE` rejects credit note exceeding invoice outstanding balance and non-positive amounts.
    - **Test 405:** `APPLY_CREDIT_NOTE` requires mandatory non-empty reason.
    - **Test 406:** Receivables aging schedule updates accurately after credit note application (reduces total outstanding and moves aging buckets).
    - **Test 407:** Receivables calculations strictly separate Cash Collection Rate from Invoice Settlement Rate.
    - **Test 408:** `ApplyCreditNoteModal` renders in DOM with target invoice details, mode options, presets, and authorization.
- **TypeScript Strict Compilation (`npx tsc --noEmit`):** 0 errors.
- **Production Build (`npm run build`):** Clean build in 2.36s (`dist/index.html`, `dist/assets/index-IOPTW9Vv.css`, `dist/assets/index-CBeGvntc.js`).
- **Local Runtime:** Dev server running at `http://localhost:3000/` with HMR active.

---

## Verification Results for Batch 7C.2B

- **Automated Unit & Integration Testing (`npm test` / `npx vitest run`):**
  - **1 test file, 416 tests passed (0 failures, 100% pass rate).**
  - All 8 new Batch 7C.2B refunds, reversals, double-entry reconciliation, and credit interaction tests verified:
    - **Test 409:** `RECORD_REFUND` issues full invoice refund, debits asset account via `CREDIT` ledger entry, restores invoice outstanding balance (`status: 'OVERDUE'`), with double-entry ledger reconciliation (`verifyLedgerReconciliation` 100% balanced with 0 discrepancy).
    - **Test 410:** `RECORD_REFUND` issues partial invoice refund, adjusts paid and outstanding balances, updates status, and logs audit trail.
    - **Test 411:** `RECORD_REFUND` strictly rejects refunding non-cash credit notes and rejects cash refunds exceeding actual cash paid.
    - **Test 412:** `RECORD_REFUND` rejects duplicate/over-refunds exceeding payment balance, non-positive amounts, and empty reasons.
    - **Test 413:** `RECORD_REFUND` rejects refunds when source asset account has insufficient balance.
    - **Test 414:** `RECORD_REFUND` issues customer advance refund, reducing unapplied advance liability and debiting asset account.
    - **Test 415:** `REVERSE_TRANSACTION` execution via UI workflow restores invoice balance and double-entry ledger reconciliation.
    - **Test 416:** `IssueRefundModal` and `ReversePaymentModal` render in DOM with live impact projection, account selector, and authorization checkbox.
- **TypeScript Strict Compilation (`npx tsc --noEmit`):** 0 errors.
- **Production Build (`npm run build`):** Clean build in 1.67s (`dist/index.html`, `dist/assets/index-COXLHTN6.css`, `dist/assets/index-DrDjwF_n.js`).
- **Local Runtime:** Dev server running at `http://localhost:3000/` with HMR active.

---

## Verification Results for Batch 8A

- **Automated Unit & Integration Testing (`npm test` / `npx vitest run`):**
  - **1 test file, 424 tests passed (0 failures, 100% pass rate).**
  - All 8 new Batch 8A client ledger, sub-ledger segregation, running balance, reconciliation, and statement voucher tests verified:
    - **Test 417:** `calculateClientLedger` generates accurate chronological debit/credit entries with cumulative running balance.
    - **Test 418:** Client ledger reconciles 100% against invoice outstanding, cleared payments, credit notes, and advance balances with 0 paisa discrepancy across all seed tenants (`reconcileAllClientLedgers`).
    - **Test 419:** Accounts Receivable and Unapplied Customer Advances are strictly separated and not silently netted (verified on `tnt-adv-06` with 0 receivables and 6,050,000 paisa advance).
    - **Test 420:** `PAYMENT_REVERSAL` creates a Debit entry in the client ledger, restoring valid invoice receivables.
    - **Test 421:** `ADVANCE_REFUND` reduces customer advance liability without touching invoice receivables or creating false customer debt.
    - **Test 422:** Filter options in `calculateClientLedger` correctly isolate `RECEIVABLE` vs `ADVANCE` sub-ledgers and date windows.
    - **Test 423:** `ClientLedgersPage` renders in DOM with client selector, summary cards, reconciliation badge, and chronological transaction rows.
    - **Test 424:** `PrintClientStatementModal` renders in DOM with corporate header, bill-to, segregated balances, and bank details.
- **TypeScript Strict Compilation (`npx tsc --noEmit`):** 0 errors.
- **Production Build (`npm run build`):** Clean build in 1.46s (`dist/index.html`, `dist/assets/index-Ceb8h5mw.css`, `dist/assets/index-BGLVPu3R.js`).
- **Local Runtime:** Dev server running at `http://localhost:3000/` with HMR active.

---

## Verification Results for Batch 8B

- **Automated Unit & Integration Testing (`npm test` / `npx vitest run`):**
  - **1 test file, 432 tests passed (0 failures, 100% pass rate).**
  - All 8 new Batch 8B payment accounts, ledgers, fund transfers, and safeguard tests verified:
    - **Test 425:** `TRANSFER_ACCOUNTS` executes internal fund transfer debiting destination account and crediting source account exactly once with linked `transferId`.
    - **Test 426:** `TRANSFER_ACCOUNTS` preserves platform total liquid balance and 0 revenue/expense impact with 0 paisa discrepancy in double-entry reconciliation (`verifyLedgerReconciliation`).
    - **Test 427:** `TRANSFER_ACCOUNTS` strictly rejects transfer when source and destination are the same account, or when source has insufficient balance, or when accounts are inactive.
    - **Test 428:** `CREATE_PAYMENT_ACCOUNT` creates active account with safe non-negative opening balance and logs audit trail.
    - **Test 429:** `UPDATE_PAYMENT_ACCOUNT` allows title/bank updates but strictly locks and prevents arbitrary balance modification.
    - **Test 430:** `TOGGLE_PAYMENT_ACCOUNT_STATUS` prevents deactivating the only active bank account.
    - **Test 431:** `calculateAccountSummary` and `calculateAllAccountsSummary` compute accurate money-in, money-out, and closing balances with running totals.
    - **Test 432:** `TransferFundsModal`, `AccountFormModal`, and `DeactivateAccountModal` render with input validation and safe prompts.
- **TypeScript Strict Compilation (`npx tsc --noEmit`):** 0 errors.
- **Production Build (`npm run build`):** Clean build in 0.92s (`dist/index.html`, `dist/assets/index-Bjt4gT67.css`, `dist/assets/index-ScxgjkjM.js`).
- **Local Runtime:** Dev server running at `http://localhost:3000/` with HMR active.

---

## Verification Results for Batch 8C

- **Automated Unit & Integration Testing (`npm test` / `npx vitest run`):**
  - **1 test file, 440 tests passed (0 failures, 100% pass rate).**
  - All 8 new Batch 8C company expenses, categories, workflows, safeguards, and voucher tests verified:
    - **Test 433:** `CREATE_EXPENSE` with immediate payment (`status: 'PAID'`) reduces asset account balance and creates CREDIT ledger entry, preserving 0 paisa discrepancy in double-entry reconciliation (`verifyLedgerReconciliation`).
    - **Test 434:** `CREATE_EXPENSE` as approved unpaid bill (`status: 'APPROVED'`) recognizes liability without affecting liquid cash balances or generating ledger entries.
    - **Test 435:** `CREATE_EXPENSE` as draft does not affect recognized P&L expenses until approved via `APPROVE_EXPENSE`.
    - **Test 436:** `PAY_EXPENSE` dispatches full and partial cash disbursements towards approved unpaid expenses with multi-account support.
    - **Test 437:** Safeguards reject overpayment exceeding balance due, overdrafts exceeding account balance, non-positive amounts, and direct edits to paid expenses.
    - **Test 438:** `REVERSE_EXPENSE` restores disbursed funds back to liquid asset account via DEBIT ledger entry with mandatory reason and audit logging.
    - **Test 439:** `calculateExpenseSummary` accurately computes accrual recognition vs cash outflows vs unpaid liabilities and categorical/account distributions.
    - **Test 440:** `CompanyExpensesPage` and `PrintExpenseVoucherModal` render in DOM with verified corporate details (`iSysware Technologies (Pvt) Ltd`, `National Software Technology Park, H-12, Islamabad, Pakistan`, `support@salonsys.pk`) and action controls.
- **TypeScript Strict Compilation (`npx tsc --noEmit`):** 0 errors.
- **Production Build (`npm run build`):** Clean build in 1.83s (`dist/index.html`, `dist/assets/index-BaAl4hPy.css`, `dist/assets/index-Iewx1ZIo.js`).
- **Local Runtime:** Dev server running at `http://localhost:3000/` with HMR active.

---

## Verification Results for Batch 8.5

- **Automated Unit & Integration Testing (`npm test` / `npx vitest run`):**
  - **1 test file, 449 tests passed (0 failures, 100% pass rate).**
  - All 9 new Batch 8.5 Chart of Accounts, General Ledger, Trial Balance, reconciliation, and safeguard tests verified:
    - **Test 441:** `REVERSE_EXPENSE` without cash recovery (`recoveryReceived === false`) reverses expense in P&L but leaves bank account cash balance untouched (0 fake cash restored).
    - **Test 442:** `generateGeneralJournal` produces 100% balanced entries (`sum(debits) === sum(credits)`) across all seed transactions with 0 paisa discrepancy.
    - **Test 443:** `calculateTrialBalance` computes exact equal Total Debits and Total Credits with 0 paisa variance.
    - **Test 444:** `verifyGeneralLedgerReconciliation` confirms Cash/Bank GL control accounts match `selectTotalAccountBalancesPaisa` (0 paisa variance).
    - **Test 445:** `verifyGeneralLedgerReconciliation` confirms Accounts Receivable GL control account matches `selectOutstandingReceivablesPaisa` (0 paisa variance).
    - **Test 446:** `verifyGeneralLedgerReconciliation` confirms Customer Advances GL matches `selectUnappliedAdvancesPaisa` and Accounts Payable GL matches `selectUnpaidExpenseLiabilitiesPaisa`.
    - **Test 447:** `CREATE_GL_ACCOUNT` and `UPDATE_GL_ACCOUNT` store actions create custom accounts while protecting system control accounts.
    - **Test 448:** `ChartOfAccountsPage`, `GeneralLedgerPage`, and `TrialBalancePage` render in DOM with Rose Velvet KPI cards and zero-variance banners.
    - **Test 449:** `PrintTrialBalanceModal` and `AddGLAccountModal` render with verified corporate details and double-underline balance sheet totals.
- **TypeScript Strict Compilation (`npx tsc --noEmit`):** 0 errors.
- **Production Build (`npm run build`):** Clean build in 6.53s (`dist/index.html`, `dist/assets/index-BH21W3Qn.css`, `dist/assets/index-CAmrEZbO.js`).
- **Local Runtime:** Verified on `http://localhost:3000/` with live HMR.

---

## Verification Results for Batch 9A

- **Automated Unit & Integration Testing (`npm test` / `npx vitest run`):**
  - **1 test file, 458 tests passed (0 failures, 100% pass rate).**
  - All 9 new Batch 9A reporting calculations, dedicated views, export utilities, and corporate document modal tests verified:
    - **Test 450:** Income & Expense Overview Report computes exact accrual recognized revenue vs operating expenses and net cash flow without mixing cash collections into accruals.
    - **Test 451:** Detailed Income Report itemizes subscriptions, setup fees, extra branches, commercial discounts, credit notes, and taxes across clients and invoices.
    - **Test 452:** Detailed Expense Report aggregates OPEX across all 9 categories and verifies payment accounts and non-destructive adjustments.
    - **Test 453:** Operating Profit & Loss statement balances gross revenue, contra items, categorical OPEX, margin %, and segregates balance sheet customer advances and tax liabilities.
    - **Test 454:** Salon Growth & Status Report computes opening/closing fleet, new onboardings, churned salons, and plan MRR distribution.
    - **Test 455:** Outstanding & Receivables Aging Report schedules dues across 5 aging buckets (Current, 1–30, 31–60, 61–90, 90+ days) and segregates customer advance Khata.
    - **Test 456:** `buildCSVContent` generates RFC 4180 compliant CSV text with UTF-8 BOM, corporate metadata header, and proper escaping.
    - **Test 457:** All 6 Report Pages render successfully in DOM with Rose Velvet theme and tabular summaries.
    - **Test 458:** `ReportsCenterPage` renders executive overview cards and `ReportExportModal` renders official verified corporate document.
- **TypeScript Strict Compilation (`npx tsc --noEmit`):** 0 errors.
- **Production Build (`npm run build`):** Clean build in 1.48s.
- **Local Runtime:** Verified on `http://localhost:3000/` with live HMR.

---

## Verification Results for Batch 9B

- **Automated Unit & Integration Testing (`npm test` / `npx vitest run`):**
  - **1 test file, 468 tests passed (0 failures, 100% pass rate).**
  - All 10 new Batch 9B Advanced Financial & SaaS Analytics calculations, dedicated report views, and DOM integration tests verified:
    - **Test 459:** `calculateBalanceSheetReport` enforces strict mathematical equilibrium `Assets = Liabilities + Equity` with 0.00 PKR variance (`balanceVariancePaisa === 0`, `isBalanced === true`) and verifies canonical GL codes (`1010-1050` Liquid Cash/Banks, `1100` Accounts Receivable, `2010` Accounts Payable, `2020` Customer Advances Held in Trust, `2030` Deferred Subscription Revenue, `2040` Sales Tax Payable, `3010` Contributed Capital, `3020` Retained Earnings, `3030` Current Period Result).
    - **Test 460:** `calculateCashFlowStatementReport` direct method computes operating cash flows (collections from invoices, customer advance deposits received, customer refunds disbursed, paid operating expenses), baseline capital financing, and proves internal transfers have strictly 0 net cash impact (`netTransfersImpactPaisa === 0`).
    - **Test 461:** `calculateMrrArrReport` computes exact contracted MRR and ARR run rate (`ARR = MRR * 12`), plan tier distribution, ARPU, and MRR movement bridge; strictly excludes one-time setup fees (`4020`) and sales tax (`2040`) from recurring metrics.
    - **Test 462:** `calculateRenewalsPipelineReport` partitions active client subscriptions across 5 horizons (`OVERDUE`, `DUE_7_DAYS`, `DUE_15_DAYS`, `DUE_30_DAYS`, `FUTURE`), tracks auto-renew adoption ratio, pipeline volume, and linked renewal invoice settlement status.
    - **Test 463:** `calculateChurnRetentionReport` computes fleet cohort dynamics (`openingFleetCount`, `closingFleetCount`, `graceSalonsCount`, `suspendedSalonsCount`, `churnedSalonsCount`), Logo Churn Rate %, Revenue Churn Rate % (MRR loss), Net Retention Rate %, and cohort tenure in days.
    - **Test 464:** `calculateCollectionsPerformanceReport` segregates Cash Collection Rate % (cleared liquid cash / gross billed) from Invoice Settlement Rate % (including credit notes and customer advance Khata), pending float proofs, payment channel breakdown (Online Bank Transfer, Cash, JazzCash, EasyPaisa), and receiving deposit accounts.
    - **Test 465:** Batch 9B Report Pages (`BalanceSheetPage`, `CashFlowStatementPage`, `MrrArrReportPage`) render cleanly into DOM with Rose Velvet theme and tabular summaries.
    - **Test 466:** Batch 9B Remaining Report Pages (`RenewalsPipelineReportPage`, `ChurnRetentionReportPage`, `CollectionsPerformancePage`) render cleanly into DOM with Rose Velvet theme and tabular summaries.
    - **Test 467:** `ReportsCenterPage` renders all 12 analytical report family cards with live preview metrics, badges, and deep links.
    - **Test 468:** `NAVIGATION_GROUPS` under `reporting` contains all 12 implemented report routes with `isImplemented: true`.
- **Audit Findings & Resolution:**
  - Standardized GL Account codes across reports to canonical `STANDARD_CHART_OF_ACCOUNTS` (`4080` Commercial Discounts & Waivers, `4090` Credit Note Adjustments, `4095` Sales Returns & Client Refunds, `2020` Customer Advances Held in Trust, `2040` Sales Tax Payable).
  - Explicitly relabeled export button to "Export CSV" to prevent mislabeling RFC 4180 CSV as native multi-sheet Excel, clearly deferring native `.xlsx` and binary `.pdf` export engines to Batch 9C.
- **TypeScript Strict Compilation (`npx tsc --noEmit`):** 0 errors.
- **Production Build (`npm run build`):** Clean build in 1.65s (`dist/index.html`, `dist/assets/index-wUGxYOKR.css`, `dist/assets/index-B366FCYx.js`).
- **Local Runtime:** Verified on `http://localhost:3000/` with live HMR.

---

## Verification Results for Batch 9D

- **Root Cause & Architectural Layout Resolution:**
  - **Persistent Sidebar Breakpoint Collision:** With a permanent 288px sidebar (`w-72`), screens at 1024px width have only $1024 - 288 = 736\text{px}$ available main viewport width. Using `lg:grid-cols-4` forced each KPI card to $\approx 160\text{px}$, causing 9-digit currency values like `PKR 1,490,903.00` ($\approx 230\text{px}$) and subtitles to blow out their containers horizontally.
  - Standardized all 4-KPI rows across the entire application to `grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4`. At 1024px tablet, cards render in an uncluttered 2-column layout ($\approx 350\text{px}$ each), expanding to 4 columns only at $\ge 1280\text{px}$ (`xl`).
  - Standardized compact KPI card padding (`p-4 sm:p-5 rounded-2xl min-w-0`), typography (`text-xl sm:text-2xl font-bold font-mono tracking-tight tabular-nums truncate`), and badge/label truncation.
  - Wrapped `<Outlet />` in `PlatformAppShell.tsx` with `<div className="w-full max-w-[1520px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 min-w-0">` to guarantee uniform gutters and maximum readable content distribution across all ultra-wide displays (1920px+).
  - Added global responsive safety CSS rules to `src/index.css`: `img, svg, video, canvas, audio, iframe, embed, object { max-width: 100%; }` and `input, select, textarea { max-width: 100%; }` plus `.responsive-table-container`.
  - Refactored `ReportFilterToolbar.tsx` to wrap gracefully with `flex flex-col xl:flex-row xl:items-center justify-between gap-3 min-w-0` on narrower viewports.
  - Fixed syntax error in `ReceivablesManagementPage.tsx` caused by previous interrupted edit.
- **Pages Standardized (35+ files):**
  1. `PlatformAppShell.tsx` & `PageContainer.tsx`
  2. `VelvetStatCard.tsx` & `MetricCard.tsx`
  3. `ReportFilterToolbar.tsx`
  4. `ExecutiveDashboard.tsx` & `FinancialSummaryStrip.tsx`
  5. `SubscriptionsRegisterPage.tsx`
  6. `RenewalsCalendarPage.tsx`
  7. `PlansCataloguePage.tsx`
  8. `TenantsDirectoryPage.tsx`
  9. `TenantDetailPage.tsx`
  10. `InvoiceCenterPage.tsx`
  11. `ReceivablesManagementPage.tsx`
  12. `PaymentsDirectoryPage.tsx`
  13. `PaymentProofsDirectoryPage.tsx`
  14. `ClientLedgersPage.tsx`
  15. `PaymentAccountsPage.tsx`
  16. `AccountTransactionsPage.tsx`
  17. `CompanyExpensesPage.tsx`
  18. `ChartOfAccountsPage.tsx`
  19. `GeneralLedgerPage.tsx`
  20. `TrialBalancePage.tsx`
  21. `ReportsCenterPage.tsx`
  22. All 12 Analytical Report Pages (`IncomeExpenseOverviewPage`, `DetailedIncomeReportPage`, `DetailedExpenseReportPage`, `ProfitAndLossReportPage`, `SalonGrowthReportPage`, `OutstandingReceivablesReportPage`, `BalanceSheetPage`, `CashFlowStatementPage`, `MrrArrReportPage`, `RenewalsPipelineReportPage`, `ChurnRetentionReportPage`, `CollectionsPerformancePage`)
- **Automated Unit & Integration Testing (`npm test` / `npx vitest run`):**
  - **1 test file, 475 tests passed (0 failures, 100% pass rate).**
  - All financial invariants, selectors, ledger entries, and test assertions preserved with 0 regressions.
- **TypeScript Strict Compilation (`tsc --noEmit`):**
  - Passed cleanly with 0 errors.
- **Production Build (`npm run build`):**
  - Clean build in 17.95s (`dist/index.html`, `dist/assets/index-D7dbriGe.css`, `dist/assets/index-D3sUurM3.js`).
- **Dev Server Local Runtime:**
  - Running on `http://localhost:3000/` in background task (`task-5399`), verified active with HTTP 200.
- **Automated Browser QA Status:**
  - Automated browser DevTools connection was attempted via Chrome DevTools subagent. Because Google Chrome was not started with `--remote-debugging-port=9222`, automated browser DevTools commands were unavailable. Accurately documented per task rules without claiming false automation pass. Full manual QA checklist provided for 1920/1440/1366 desktop, 1024/768 tablet, and 390px mobile viewports.

---

## Verification Results for Batch 9E

- **Global Typography — Google Inter ONLY:**
  - `index.html` configured with Google Inter `wght@300;400;500;600;700;800;900`.
  - JetBrains Mono completely removed from `index.html` and codebase styling.
  - `src/index.css` configured with `@theme` mapping `--font-sans` and `--font-mono` to `'Inter'`.
  - `.font-mono` and `.tabular-numbers` strictly mapped to `'Inter'` with `font-variant-numeric: tabular-nums` for precise alignment of financial figures and tabular columns.
  - Print styles (`@media print`) enforce Google Inter globally across all printable invoices, statements, vouchers, and reports.

- **Completed 3 Missing Functional Pages (Placeholders Replaced):**
  1. **Client Lifecycle & Access Controls — `/tenants/lifecycle` (`ClientLifecyclePage.tsx`):**
     - 4 Rose Velvet KPI cards: Total Monitored Fleet, Active & Healthy, Grace & Due Risk, Suspended / Holds.
     - Policy engine banner and live policy evaluation action (`evaluateLifecycle()`).
     - Search & filters: text search, status dropdown (`ALL`, `ACTIVE`, `GRACE`, `PAST_DUE`, `SUSPENDED`, `CANCELLED`), manual hold filter, urgency toggle.
     - Table listing monitored contracts with salon name, plan, cycle, period end, status badge, grace countdown, protection hold, and receivables.
     - Action buttons integrated with `SubscriptionLifecycleModal.tsx` (`GRANT_GRACE`, `SUSPEND`, `REACTIVATE`, `TOGGLE_HOLD`) and forensic audit trail modal.
  2. **Generate Invoice & Billing Engine — `/billing/generate` (`GenerateInvoicePage.tsx`):**
     - 4 Rose Velvet KPI cards: Upcoming Renewals (7d), 7-Day Billing Pipeline, Total Invoices Issued, Available Advance Float.
     - Dual-mode console: Single Invoice Generator vs Batch Renewal Billing Engine.
     - Single Invoice Mode: Salon tenant picker, contract plan version details, billing cycle selector, live pricing breakdown, custom discount with mandatory justification, customer advance credit offset, natural billing key duplicate protection (`isAlreadyBilled`), canonical `ISSUE_INVOICE` dispatch, and `PrintInvoiceModal.tsx` integration.
     - Strict renewal invariant: Setup fee is strictly 0 PKR (one-time setup fee is never repeated).
     - Batch Renewal Mode: Lead horizon selector (3d, 7d, 14d, 30d), live eligible salons query (`findDueRenewalSubscriptions`), batch execution dispatch, and detailed run summary report.
  3. **Credits & Financial Adjustments — `/finance/adjustments` (`CreditsAndAdjustmentsPage.tsx`):**
     - 4 Rose Velvet KPI cards: Total Credit Notes, Cash Refunds Disbursed, Payment Reversals, Gross Adjustment Impact.
     - Centralized unified adjustments ledger combining Credit Notes (`CN-...`), Cash Refunds (`REF-...`), and Payment Reversals (`REV-...`).
     - Category tabs (`ALL`, `CREDIT_NOTE`, `REFUND`, `REVERSAL`), salon filter, and search.
     - Action buttons: "+ Apply Credit Note" (opens `ApplyCreditNoteModal.tsx`), "+ Issue Cash Refund" (opens `IssueRefundModal.tsx`), "+ Reverse Payment" (opens `ReversePaymentModal.tsx`).
     - Double-entry ledger integrity banner (Contra-Revenue 4010, Accounts Receivable 1100, Asset Account deduction) and adjustment detail drawer.

- **Navigation Audit & Route Verification:**
  - All 3 new pages registered as active routes in `src/App.tsx`.
  - Updated `src/routes/navigation.ts`:
    - Total navigation items: 37 across 7 navigation groups.
    - Implemented items: 33 (100% of core operational routes).
    - Pending items: 4 clearly documented for future batches (`/analytics` in overview, `/settings`, `/users`, `/audit` in Administration for Batch 10).

- **Automated Regression Testing (`npm test` / `npx vitest run`):**
  - **1 test file, 480 tests passed (0 failures, 100% pass rate).**
  - Added tests 476–480 covering Inter typography configuration, `ClientLifecyclePage`, `GenerateInvoicePage`, `CreditsAndAdjustmentsPage`, and complete navigation route audit.

- **TypeScript Strict Compilation (`tsc --noEmit`):**
  - Passed cleanly with 0 errors.

- **Production Build (`npm run build`):**
  - Clean build in 5.39s (`dist/index.html`, `dist/assets/index-CU3KzEef.css`, `dist/assets/index-CIRNauSw.js`).

- **Dev Server Local Runtime:**
  - Verified active and running at `http://localhost:3000/` returning HTTP 200 OK.

---

## Verification Results for Batch 10A & Batch 10B

- **Navigation Audit & Route Verification:**
  - Registered all new pages as active routes in `src/App.tsx`.
  - Updated `src/routes/navigation.ts`:
    - Total navigation items: 37 across 7 navigation groups.
    - Implemented items: 35 (94.6% of all platform routes).
    - Pending items: 2 clearly documented for future batches (`/analytics` in overview, `/audit` in Administration for Batch 10C).

- **Automated Regression Testing (`npm test` / `npx vitest run`):**
  - **1 test file, 492 tests passed (0 failures, 100% pass rate).**
  - Batch 10A tests 481–486: Default system settings, update/deep-merge, validation safeguards, reset to defaults, verified corporate credentials safeguard, SettingsCenterPage rendering.
  - Batch 10B tests 487–492: Portal users & role permissions initialization, CRUD operations & duplicate rejection, Super Admin protection safeguards & non-Super Admin boundaries, anti-lockout invariant, role permission matrix editing & lockdown, PortalUsersPage rendering.

- **TypeScript Strict Compilation (`tsc --noEmit`):**
  - Passed cleanly with 0 errors.

- **Production Build (`npm run build`):**
  - Clean build in 4.29s (`dist/index.html`, `dist/assets/index-CWxEd10Q.css`, `dist/assets/index-DOb0s2h1.js`).

- **Dev Server Local Runtime:**
  - Verified active and running at `http://localhost:3000/` and `http://localhost:3000/users` returning HTTP 200 OK.

---

## Batch 10A & 10B Implementation Summary

### Batch 10A: Complete Company & System Settings Center (`/settings`)
- Replaced `/settings` placeholder with comprehensive Settings Center (`SettingsCenterPage.tsx`).
- 4 Rose Velvet KPI cards: Corporate Standing, Tax & Discount Policy, Billing Lifecycle, Settlement Routing.
- 7 navigation tabs: Company Profile, Regional & Time, Tax & Discounts, Invoice & Statements, Billing & Lifecycle, Payment Channels, Audit Trail.
- Verified Corporate Credentials Safeguard: Official legal name, NTN, and STRN are strictly optional; unverified corporate details are protected against appearing on external documents and report exports until verified.
- Persistence via `PlatformStore` and `localStorage`, deep-merge updates, reset to factory defaults, and simulated audit attribution.

### Batch 10B: Portal Users, Roles & Permissions Management (`/users`)
- Replaced `/users` placeholder with complete Portal Users & Roles Management page (`PortalUsersPage.tsx`).
- 4 Rose Velvet KPI cards: Platform Roster (Total Accounts), Governance & Custody (Super Admins & Admins), Operations Division (Line Specialists), Security Posture (MFA Adoption %).
- 3 navigation tabs: User Directory & Credentials, Role Permissions Matrix, Super Admin & Security Policies.
- 6 Canonical Platform Roles: `SUPER_ADMIN`, `ADMIN`, `BILLING_FINANCE`, `SALES_ONBOARDING`, `SUPPORT_SPECIALIST`, `AUDITOR`.
- Granular 7-module permission matrix (View, Create, Edit, Approve, Refund, Export, Settings).
- Super Admin Protection Invariants: Super Admin permissions are permanently locked to full access (`isSystemLocked: true`); non-Super Admins cannot provision, modify, deactivate, or demote a Super Admin; root custodian (`usr-super-admin-01`, ★) is permanently protected; anti-lockout safeguard strictly prevents deactivating or demoting the last active Super Admin.
- Simulated Credential Management: One-click ephemeral activation / password reset link generation (`https://salonsys.pk/auth/activate?token=...`); zero plaintext passwords stored, transmitted, or logged.
- Interactive Demo Persona Switcher: Live switching between personas in header to simulate exact portal views and permission states across roles.
- Scope Boundary: Frontend state only, no real backend auth or DB. STOPPED strictly after Batch 10B.

---

## Verification Results for Batch 10S

- **Navigation Audit & Route Verification:**
  - Updated `src/routes/navigation.ts`:
    - Removed `chart-of-accounts`, `general-ledger`, and `trial-balance` from visible navigation in Finance & Accounts (leaving 5 core SaaS items: `client-ledgers`, `payment-accounts`, `account-transactions`, `company-expenses`, `credits-adjustments`).
    - Removed `report-balance-sheet` from visible navigation in Reporting (leaving 12 items: `reports-center` + 11 SaaS reports).
    - Total visible navigation items: 33 across 7 navigation groups.
    - Implemented items: 31 (93.9% of all platform routes).
    - Pending items: 2 clearly documented for future batches (`/analytics` in overview, `/audit` in Administration for Batch 10C).
  - Updated `src/features/reports/ReportsCenterPage.tsx`:
    - Removed Balance Sheet card.
    - Renumbered remaining 11 analytical SaaS reports cleanly.
    - Updated suite description to reflect 11 dedicated read-only analytical and SaaS financial reports.

- **Automated Regression Testing (`npm test` / `npx vitest run`):**
  - **1 test file, 494 tests passed (0 failures, 100% pass rate).**
  - Updated tests 467, 468, 480 to verify clean removal of corporate accounting routes from visible navigation and Reports Center.
  - Added Test 493: Verifies Batch 10S navigation counts (33 total, 31 implemented, 2 pending), exclusion of ERP routes from navigation, and rendering of ReportsCenterPage with 11 reports.
  - Added Test 494: Verifies Product Operating Profit invariant (`totalRev - expenses`), verifies that internal account transfers have zero impact on revenue, expenses, or operating profit, and confirms FinancialSummaryStrip footnote disclaimer.

- **TypeScript Strict Compilation (`tsc --noEmit`):**
  - Passed cleanly with 0 errors.

- **Production Build (`npm run build`):**
  - Clean build in 1.48s (`dist/index.html`, `dist/assets/index-CWxEd10Q.css`, `dist/assets/index-DCEZcB-P.js`).

- **Dev Server Local Runtime:**
  - Verified active and running at `http://localhost:3000/` returning HTTP 200 OK.

---

## Batch 10S Implementation Summary: Final Financial Scope Alignment

### Strategic Product Scope Boundary
- Finalized architectural product alignment: SalonSys is a vertical B2B SaaS platform managing subscriptions, collections, refunds, customer khata receivables, direct product operating expenses, and product profitability. It is **NOT** a full company accounting ERP.
- In accordance with this principle:
  - **REMOVED from visible navigation and business UI:**
    - Owner Capital, Equity, Investments, and Withdrawals.
    - Partner Profit Distribution.
    - Chart of Accounts (`/finance/chart-of-accounts`), General Ledger (`/finance/general-ledger`), and Trial Balance (`/finance/trial-balance`) screens.
    - Full-company Balance Sheet (`/reports/balance-sheet`).
  - **KEPT fully functional:**
    - Invoices, renewals, and collections (full, partial, pending, advance payments).
    - Cash, bank, and wallet receiving accounts.
    - Refunds, voids, payment reversals, and credit notes.
    - Client Khata, outstanding receivables, and receivables aging.
    - SalonSys-specific direct operating expenses (hosting, APIs, SMS, maintenance, tools, marketing).
    - Detailed income, detailed expense, and product operating P&L.
    - MRR/ARR, salon growth, churn, and collections reports.
  - **Internal Engine Preservation:**
    - Calculation engines (`calculateGeneralLedger`, `generateGeneralJournal`, `calculateBalanceSheetReport`, etc.) and test suites are retained internally for double-entry integrity and audit reconciliation, but are unlinked from customer-facing navigation menus and report hubs.
  - **Product Operating Profit Formula & Labeling:**
    - Metric is clearly defined as `Recognized Net SaaS Revenue − SalonSys Direct OPEX`.
    - Labeled strictly as `Product Operating Profit` with explicit footnote clarifying it reflects product-level operating margin and never statutory corporate net profit.
    - Internal fund transfers between receiving accounts remain neutral with zero impact on revenue or expenses.
- **Strict Scope Boundary:** STOPPED strictly after Batch 10S. Did NOT start Batch 10C.

---

## Verification Results for Batch 10S.1

- **Navigation Audit & Route Verification:**
  - Updated `src/routes/navigation.ts`:
    - Removed `company-expenses` from visible navigation in Finance & Accounts (leaving 4 core SaaS items: `client-ledgers`, `payment-accounts`, `account-transactions`, `credits-adjustments`).
    - Removed `report-income-expense`, `report-detailed-expenses`, `report-profit-loss`, and `report-cash-flow` from visible navigation in Reporting (leaving 8 items: `reports-center` + 7 SaaS reports).
    - Total visible navigation items: 28 across 7 navigation groups.
    - Implemented items: 26 (92.9% of all platform routes).
    - Pending items: 2 clearly documented for future batches (`/analytics` in overview, `/audit` in Administration for Batch 10C).
  - Updated `src/features/reports/ReportsCenterPage.tsx`:
    - Cleanly re-architected to feature 7 core SaaS reports.
    - Updated top KPI bar to focus purely on SaaS revenue & collections: Recognized SaaS Revenue, Total Invoiced (Billed), Cleared Collections (Net), and Outstanding Receivables.
    - Zero company expenses, zero P&L profit, and zero cash flow screens.

- **Automated Regression Testing (`npm test` / `npx vitest run`):**
  - **1 test file, 496 tests passed (0 failures, 100% pass rate).**
  - Updated tests 128, 467, 468, 480, 493, 494 to verify clean removal of expense and profit screens from visible navigation and Reports Center.
  - Added Test 495: Verifies `FinancialSummaryStrip` revenue & collections focus (Total Invoiced, Recognized Sub Revenue, Customer Advances, Overdue Receivables, Lost MRR, Net Collections with `Net Realized` badge, zero expense KPIs), weekly date filter resolution (`THIS_WEEK` spanning `currentDate - 6 days` to `currentDate`), and payment method/account/status filter execution.
  - Added Test 496: Verifies future Central Accounting Platform integration readiness manifest generator (`generateAccountingIntegrationManifest`), validating stable transaction IDs (`INV-...`, `RCP-...`, `REF-...`), source system identifier `SALONSYS_SAAS`, amount totals, and non-fabricated reconciled receiving accounts.

- **TypeScript Strict Compilation (`tsc --noEmit`):**
  - Passed cleanly with 0 errors.

- **Production Build (`npm run build`):**
  - Clean build in 4.22s (`dist/index.html`, `dist/assets/index-CWxEd10Q.css`, `dist/assets/index-D8jR1xv5.js`).

- **Dev Server Local Runtime:**
  - Verified active and running at `http://localhost:3000/` returning HTTP 200 OK.

---

## Batch 10S.1 Implementation Summary: Final Revenue & Collections-Only Scope

### Strategic Product Scope Boundary
- SalonSys manages SaaS subscriptions, billing, collections, refunds, client khata outstanding, and business performance ONLY.
- All product expenses, company expenses, payroll, owner equity, and company profitability are segregated into a FUTURE Central Accounting Platform.
- In accordance with this principle:
  - **REMOVED from visible navigation and business UI:**
    - Company Expenses Management (`/finance/expenses`).
    - Detailed Expense Report (`/reports/detailed-expenses`).
    - Operating P&L / Profit Report (`/reports/profit-loss`).
    - Income & Expense Overview (`/reports/income-expense`).
    - Full-company Cash Flow Statement (`/reports/cash-flow`).
    - All expense KPIs, expense categories, and payment workflows.
    - Owner equity, capital, investments, and withdrawals.
  - **RETAINED and FOCUSED on Revenue & Collections:**
    - Total Billed / Invoiced commitments.
    - Recognized SaaS Revenue (accrual earned subscription & setup fees).
    - Cleared Collections (Gross & Net).
    - Cash, Bank, and Digital Wallet collection breakdown.
    - Refunds, reversals, and Net Collections.
    - Client-wise Outstanding and Receivables Aging (5 buckets).
    - Customer Advances Khata held in trust.
    - Contracted MRR/ARR, renewals pipeline, salon growth, and churn dynamics.
  - **7 Dedicated Core SaaS Reports in Reports Center Hub:**
    1. Detailed Income Report (`/reports/detailed-income`)
    2. Salon Growth & Status Report (`/reports/salon-growth`)
    3. Outstanding & Receivables Aging Report (`/reports/receivables-aging`)
    4. MRR & ARR Report (`/reports/mrr-arr`)
    5. Renewals & Subscription Pipeline (`/reports/renewals-forecast`)
    6. Churn & Client Retention Report (`/reports/churn-retention`)
    7. Collections & Payment Performance Report (`/reports/collections-performance`)
  - **Date & Dimension Filter Suite:**
    - Added Weekly (`THIS_WEEK`) date filter preset.
    - Preserved Today, Yesterday, This Month, Last Month, This Year, All Time, and Custom Range.
    - Multi-dimensional filters supported: client salon, plan tier, payment method, settlement account, and payment status.
  - **Future Central Accounting Readiness:**
    - Contract authored in `src/domain/types/accountingIntegration.ts` with stable transaction IDs, `SALONSYS_SAAS` source system, idempotency keys, and reconciliation metadata.
  - **Strict Scope Boundary:** STOPPED strictly after Batch 10S.1. Did NOT start Batch 10C.

---

## Verification Results for Batch 10H (Hosting, Domains & Infrastructure Management)

- **Test Suite Results:**
  - **1 test file, 505 tests passed (0 failures).**
  - Added Tests 497 - 505 verifying:
    - 497: Provider-independent architecture, separation of responsibilities, mock transparency (`isMock: true`), status (`MOCK_CONFIGURED` / `NOT_CONNECTED`), and simulated connection diagnostic.
    - 498: Domain-to-tenant uniqueness validation, FQDN syntax enforcement, duplicate rejection across salons, and system `.salonsys.pk` hijacking protection.
    - 499: Default SaaS subdomain auto-provisioning (`{slug}.salonsys.pk`) for all seed tenants and `CREATE_TENANT` / `ONBOARD_TENANT` workflows.
    - 500: Custom domain mapping, expected DNS records generation (CNAME, A apex, TXT challenge), and automated DNS verification + Let's Encrypt SSL activation.
    - 501: Domain suspension and reactivation lifecycle workflows with SaaS subdomain protection.
    - 502: Custom domain release workflow with strict billing and financial isolation (subscription status, contract MRR, invoice totals, and Khata ledgers remain 100% untouched).
    - 503: Shared multi-tenant application hosting cluster architecture (`env-prod-01`, `env-staging-01`) and deployment rollout execution.
    - 504: Dynamic Roles & Permissions governance on `HOSTING_DOMAINS` module.
    - 505: DOM component rendering of `InfrastructureCenterPage` with 4 Rose Velvet KPI cards, 4 tabs, provider grid, and domain directory.
- **TypeScript Strict Compilation:**
  - `tsc --noEmit` exits with code 0 (0 errors, 0 warnings).
- **Production Build:**
  - `npm run build` succeeds cleanly in 10.55s.
- **Local Dev Server:**
  - Active and serving on `http://localhost:3000/`.
  - HTTP status `200 OK` verified on `http://localhost:3000/infrastructure` and `http://localhost:3000/dashboard`.
- **Strict Scope Boundary:** STOPPED strictly after Batch 10H. Did NOT start Batch 10C.

---

## Verification Results for Batch 10C: Complete Audit Trail & Activity Monitoring

- **Complete Audit Trail Center (`/audit`):**
  - Replaced `RoutePlaceholder` with production-grade `AuditCenterPage.tsx`.
  - 4 Rose Velvet signature KPI cards: Total Audit Records, Security & Governance Actions, Financial Modifications, and Tenant & Infrastructure Operations.
  - Multi-dimensional filtering engine: search query (actor name, ID, action, entity, details), category dropdown (Salon Clients, Subscriptions, Billing, Payments, Accounts, System, Hosting & Domains, Plans), actor role dropdown (Super Admin, System Admin, Billing, Auditor, Support, Sales), date range presets (All Time, Today, Last 7 Days, Last 30 Days, Custom Range with start/end calendar pickers), and active filter reset button.
  - Unified forensic activity table with high density, sortable columns, relative tooltips, and responsive pagination (10, 15, 25, 50, 100 per page).
  - Slide-over forensic inspection drawer (`AuditDetailDrawer.tsx`):
    - Forensic metadata coordinates (Event ID with 1-click copy, localized PKT + ISO 8601 timestamps, actor details with role badges, target entity & ID).
    - Operational justification highlight box (for suspensions, refunds, grace holds, and security changes).
    - Dual payload tabs: Structured Attributes View and Raw JSON Payload View.
    - Cryptographic sensitive secret redaction: automatically masks passwords, tokens, API keys, private keys, and verification secrets as `••••••••`.
    - Contextual deep-linking: 1-click navigation buttons to inspect referenced entities (`/tenants/:id`, `/billing/invoices`, `/billing/payments`, `/settings`, `/users`, `/infrastructure`, etc.).
  - Multi-format forensic reporting exports:
    - Native RFC 4180 CSV export with UTF-8 BOM (`exportToCSV`).
    - Genuine vector binary PDF export with Rose Velvet header and AutoTable pagination (`exportToPDF`).
    - Print-ready statement trigger (`window.print()`).
    - RBAC guarded export buttons (disabled with lock icon if actor lacks `ADMINISTRATION:export`).
- **Actor Attribution & Audit Invariants:**
  - Dynamic attribution to the active portal persona (`state.currentPortalUser`).
  - Active persona switcher in header allows switching between Super Admin, Auditor, and restricted personas to verify access controls.
  - Read-only immutable presentation: audit trail is strictly append-only in local state.
  - Transparent demo disclaimer banner explaining client-side state simulation.
- **Security & Role Permissions Enforcement:**
  - Governed by `hasPermission(role, 'ADMINISTRATION', 'view')` and `'export'`.
  - Super Admin, Admin, and Auditor have full access to `/audit` and export features.
  - Restricted roles (Billing & Finance, Sales & Onboarding, Support Specialist) see a clear "Access Restricted — Audit Inspection Required" card with governance role guidance.
- **Automated Vitest Regression Suite:**
  - 516 automated tests passed (100% pass rate).
  - Tests 506 to 516 covering audit selectors, KPI calculation, filtering engine, cryptographic secret redaction, humanization, deep link routing, RBAC guards, append-only invariants, active persona attribution, component DOM rendering, unauthorized restricted view, and navigation registry.
- **TypeScript Strict Compilation:**
  - `tsc --noEmit` exits with code 0 (0 errors, 0 warnings).
- **Production Build:**
  - `npm run build` succeeds cleanly in 4.75s.
- **Local Dev Server:**
  - Active and serving on `http://localhost:3000/`.
  - HTTP status `200 OK` verified on `http://localhost:3000/audit`.
- **Strict Scope Boundary:** Completed Batch 10C.

---

## Verification Results for Batch 10D: Platform Analytics & SaaS Business Intelligence

- **Complete Platform Analytics Center (`/analytics`):**
  - Replaced `RoutePlaceholder` with production-grade `PlatformAnalyticsPage.tsx`.
  - Mounted route at `/analytics` under `PlatformAppShell`.
  - Updated navigation registry: `/analytics` (`id: 'platform-analytics'`) marked `isImplemented: true`.
  - Invariant verified: **All 29 navigation items across all 8 functional groups are now implemented** (0 pending placeholders remain).
- **Executive KPI Dashboard (`AnalyticsKPIGrid.tsx`):**
  - 4 thematic rows of Rose Velvet glassmorphic cards:
    1. **Salon Fleet Health & Retention:** Total Registered Fleet (8 salons, 6 active branches), Active Subscribers (4 salons), Grace & Past Due (1 salon), Suspended & Churned (2 salons, logo churn rate 12.5%).
    2. **SaaS Billing, Accrual Revenue & Receivables:** Gross Billed / Invoiced (PKR 46,533.33), Recognized SaaS Revenue (PKR 21,467.42 on daily accrual basis), Total Outstanding Receivables (PKR 27,833.33, overdue PKR 17,400.00), Customer Advances / Khata Liabilities (PKR 60,500.00).
    3. **Cash Collections & Realization Performance:** Cleared Net Collections (PKR 79,200.00), Gross Collections (PKR 79,200.00), Refunds & Adjustments (PKR 0.00), Collection Realization Rate (170.2% reflecting cash collected including customer prepaid advance deposits).
    4. **Recurring Contract Velocity & Pipeline:** Contracted MRR (PKR 25,900.00), Annual Run Rate ARR (PKR 310,800.00 = MRR × 12), Fleet Unit ARPU (PKR 6,475.00), 30-Day Renewals Pipeline (PKR 34,100.00).
  - All metrics calculated directly through canonical pure domain selectors (`analytics.ts`) with zero financial engine duplication.
- **Visual Analytics Vector SVG Charts:**
  1. `RevenueTrajectoryChart.tsx`: Responsive vector SVG trajectory tracking triple-series (Invoiced vs Collections vs Accrual Recognized) with 30-day, 90-day, and 12-month cadences, interactive hover crosshair, and period details.
  2. `PaymentChannelsDonutChart.tsx`: Vector SVG donut chart with verified multi-channel distribution (Bank Transfer, Cash in Hand, JazzCash, EasyPaisa), percentage shares, and strict exclusion of internal bank transfers.
  3. `PlanDistributionChart.tsx`: Tier composition progress bar and cards with subscriber counts, MRR contribution, and unit ARPU across Basic Solo, Standard Growth, Pro Flagship, and Enterprise Fleet tiers.
  4. `ReceivablesAgingChart.tsx`: 5 standardized aging intervals (Current, 1–30d, 31–60d, 61–90d, 90+d critical) with direct drilldown link to `/reports/receivables-aging`.
  5. `RenewalsPipelineChart.tsx`: Renewal forecast horizons (Overdue, 7d, 15d, 30d, Future) with pipeline value and auto-renew adoption percentage.
  6. `FleetRetentionCard.tsx`: Logo retention, Net Revenue Retention (NRR), active branch density, and direct drilldown to `/reports/churn-retention`.
- **Dedicated SaaS Reporting Drilldowns (`AnalyticsDrilldownSection.tsx`):**
  - 7 quick-jump cards connecting directly to all canonical SaaS reporting modules:
    1. `/reports/detailed-income` (Accrual Revenue)
    2. `/reports/salon-growth` (Fleet Velocity)
    3. `/reports/receivables-aging` (Dues Aging)
    4. `/reports/mrr-arr` (Contract Run Rate)
    5. `/reports/renewals-forecast` (Renewals Pipeline)
    6. `/reports/churn-retention` (Cohort Retention)
    7. `/reports/collections-performance` (Cash Realization)
- **Multi-Format Reporting Exports:**
  - RFC 4180 CSV export (`exportToCSV`).
  - SheetJS native Excel workbook (`exportToExcel`).
  - jsPDF + AutoTable vector PDF document (`exportToPDF`).
  - Browser print stylesheet (`window.print()`).
  - RBAC permission guards: export enabled for Super Admin, Auditor, and Billing Finance roles; locked with tooltip for restricted operational roles.
- **Strict Scope Discipline & Architectural Invariants:**
  - Strictly distinguishes Billed vs Recognized Accrual vs Cleared Collections vs Outstanding vs Customer Advances vs Net Collections.
  - Zero corporate ERP expenses, company operating expenses, operating profit, owner equity, capital, investments, or partner withdrawals in analytics views or models.
  - Zero counting of internal account transfers as revenue.
  - Inter typography with `tabular-nums` throughout.
- **Automated Vitest Regression Suite:**
  - **527 automated unit tests passed (100% pass rate).**
  - Tests 517 to 527 specifically verifying executive analytics selectors, channel distribution, plan tier distribution, 5-bucket receivables aging reconciliation, renewal horizons, date range filtering, SaaS scope discipline, RBAC permissions, component DOM rendering, canonical drilldown routes, and 100% route completion.
- **TypeScript Strict Compilation:**
  - `tsc --noEmit` exits with code 0 (0 errors, 0 warnings).
- **Production Build:**
  - `npm run build` succeeds cleanly in 1.98s.
- **Local Dev Server:**
  - Active and serving on `http://localhost:3000/`.
  - HTTP status `200 OK` verified on `http://localhost:3000/analytics`.
- **Strict Scope Boundary:** Completed Batch 10D.

---

## Verification Results for Batch 11C: Final Frontend Sign-off, End-to-End QA & Backend Readiness

- **Preflight & Baseline Integrity:**
  - Git baseline confirmed clean (from commit `db33a86`).
  - All 550 existing regression tests in `src/test/financialEngine.test.ts` pass with 100% accuracy.
  - Test suite extended with `src/test/batch11cSignoff.test.ts` (4 comprehensive signoff tests), achieving **554 passed tests across 2 test files**.
  - LocalStorage versioning (`salonsys_platform_state_v2`), historical seed data, and append-only audit trail preserved without disruption.

- **Complete Navigation & UI Verification:**
  - Audited all 29 navigation items across all 8 functional groups in `src/routes/navigation.ts`: 100% marked `isImplemented: true`.
  - Audited router in `src/App.tsx`: all 29 canonical paths + 3 sub-routes mapped to lazy-loaded, Suspense-wrapped components.
  - Active item single-selection contract verified: `getActiveNavItemId(pathname)` guarantees exactly one active navigation item via longest-prefix matching on both desktop sidebar (`PlatformSidebar.tsx`) and mobile drawer (`MobileSidebarDrawer.tsx`). Tested across 31 distinct platform URLs.
  - UI Design System verified: Inter typography throughout with `tabular-nums` for numeric & currency figures, consistent Rose Velvet palette (`#9D2558`, `#851C47`, `#550C2C`, `#FAF8F9`), and standardized shadcn/ui components (`Card`, `Input`, `Badge`, `Button`).

- **Complete Business Workflow Verification:**
  - Salon Onboarding & Lifecycle: Wizard (steps 1–6), atomic provisioning (`ONBOARD_TENANT`), lifecycle transitions (Active, Grace, Suspended, Reactivated, Cancelled).
  - Billing & Invoicing: Strictly 0 PKR setup fee invariant on renewals, anniversary/calendar/custom anchor alignment, leap year and month-end clamping, natural billing key idempotency protection.
  - Payments & Receipts: Split-screen proof verification desk, unallocated advance liability segregation in Customer Khata, double-entry asset account debit posting.
  - Adjustments & Khata: Non-cash credit notes, debit/credit refunds and payment reversals, unnetted Accounts Receivable vs Customer Advance segregation.
  - Subscription Pricing Controls: Plan version adjustments with effective dates, existing contract price protection, individual salon contract overrides, temporary discounts with auto-expiry.

- **Reports & Visual Analytics:**
  - All 7 core SaaS reports + Platform Analytics Center verified across all 5 date presets (`TODAY`, `THIS_WEEK`, `THIS_MONTH`, `THIS_YEAR`, `CUSTOM`).
  - Multi-channel export architecture verified: Native Excel (.xlsx via SheetJS), vector PDF (.pdf via jsPDF/AutoTable), RFC 4180 CSV with UTF-8 BOM, and browser print stylesheet.
  - Canonical financial reconciliation verified with 0 paisa variance:
    - Total Billed / Invoiced: PKR 46,533.33 (4,653,333 paisa)
    - Accrual Recognized Revenue: PKR 21,467.42 (2,146,742 paisa)
    - Cleared Collections: PKR 79,200.00 (7,920,000 paisa)
    - Total Refunds: PKR 0.00 (0 paisa)
    - Outstanding Receivables: PKR 27,833.33 (2,783,333 paisa)
    - Customer Advance Liability (Khata): PKR 60,500.00 (6,050,000 paisa)
    - Contracted MRR: PKR 25,900.00 (2,590,000 paisa)
    - Contracted ARR: PKR 310,800.00 (31,080,000 paisa)
    - Double-Entry Asset Ledger: 100% balanced (`isReconciled === true`)

- **Hosting & Domains Transparency:**
  - Clear "DEMO / SIMULATED" labels on all provider configurations, DNS instructions, and Let's Encrypt SSL certificates.
  - Strictly zero real external API calls or production network requests.

- **Performance & Code-Splitting:**
  - React `lazy()` and `<Suspense>` route code-splitting verified.
  - Initial entry bundle size: 327.44 kB (gzip: 99.43 kB), well within the 330 kB performance threshold.
  - Heavy export libraries (SheetJS, jsPDF, AutoTable) isolated into dynamic async chunks.

- **Backend Readiness Documentation:**
  - Created `BACKEND_READINESS_BLUEPRINT.md` in project root covering:
    - High-performance Node.js/Fastify, PostgreSQL 16, and Redis 7+ architecture.
    - Production-grade PostgreSQL DDL schema with 64-bit integer paisa math, UUID v4 primary keys, and multi-tenant row-level security.
    - Comprehensive Mermaid Entity-Relationship Diagram (ERD).
    - Canonical REST API endpoints (Auth, Tenants, Plans, Subscriptions, Invoices, Payments, Ledgers, Domains).
    - Double-entry ledger invariants, idempotent API headers (`Idempotency-Key`), and ACID transactional boundary definitions.
    - Third-party provider adapter designs (Namecheap, Webuzo/VPS, Cloudflare Anycast edge).
    - Future Central Accounting Platform integration via transactional Outbox pattern (`central_accounting_outbox`).
    - Step-by-step migration runbook from client-side localStorage to PostgreSQL seed.
    - Deployment topology, disaster recovery (RPO < 1 min, RTO < 15 min), and Prometheus/Grafana observability.

- **Automated Vitest Regression Suite:**
  - **554 automated unit tests passing across 2 test files (100% pass rate).**
    - `src/test/financialEngine.test.ts`: 550 tests passed.
    - `src/test/batch11cSignoff.test.ts`: 4 tests passed (Tests 551–554).
- **TypeScript Strict Compilation:**
  - `npx tsc --noEmit` exits cleanly with 0 errors and 0 warnings.
- **Production Build:**
  - `npm run build` succeeds cleanly in 6.46s with zero chunk warnings.
- **Local Dev Server:**
  - Active and serving on `http://localhost:3000/`.
- **Final Frontend Sign-Off Status:** **PASS** (100% complete, ready for backend development).
- **Strict Scope Boundary:** Final Frontend Sign-off complete. STOPPED strictly after Batch 11C.

---

## Verification Results for Final Browser Acceptance Gate: Frontend Sign-off Correction & Backend Handoff

- **Real Browser Automation Execution (Playwright & Google Chrome):**
  - Executed end-to-end browser acceptance suite against live local Vite server (`http://localhost:3000`) using Google Chrome (`v158.0.8127.36`).
  - Total Browser Scenarios Executed: **71**
  - Passed Scenarios: **71** (100% pass rate)
  - Failed Scenarios: **0**
  - Console Errors: **0**
  - Unhandled Page Crashes: **0**
  - Final Browser Acceptance Status: **PASS**

- **Verified Browser Interaction Scenarios:**
  1. **Navigation & Route Integrity:** All 29 routes loaded with HTTP 200, clean headings, and single-active sidebar item matching. All 9 archived corporate expense and company accounting routes (`/reports/income-expense`, `/reports/detailed-expenses`, `/reports/profit-loss`, `/reports/balance-sheet`, `/reports/cash-flow`, `/finance/expenses`, `/finance/chart-of-accounts`, `/finance/general-ledger`, `/finance/trial-balance`) redirect cleanly with `<Navigate replace />` to `/reports` and `/finance/client-ledgers`.
  2. **Salon Onboarding & Editing:** 6-step atomic wizard form interactivity verified, live First Invoice preview rendered, salon search filtering verified ("Glow" found matching salon), and Client Profile tabs (Overview, Subscription & Contract, Branches, Invoices, Payments, Activity) rendered without defects.
  3. **Subscription Pricing & Renewals:** Subscription Register table loaded, row click opens `SubscriptionDetailDrawer` slide-over, and Renewals Calendar pipeline renders 7/15/30-day forecast horizons and Month Calendar.
  4. **Billing, Invoices & Collections:** Master invoice registry loaded, invoice row click opens `InvoiceDetailDrawer`, Generate Invoices engine loaded with 0 PKR setup fee invariant on renewals, Payment Collection directory renders "Receive Payment" action modal, and Payment Proofs Desk renders split-screen inspection desk.
  5. **Receivables, Client Khata & Adjustments:** 5-bucket aging schedule rendered, Client Ledgers dropdown and running balance khata rendered, and Credits & Adjustments modals (Credit Note, Refund, Reversal) verified.
  6. **Settings Save & Reload Persistence:** Form inputs modified on `/settings`, save dispatch triggered, page reloaded, and values restored cleanly from `salonsys_platform_state_v2` in localStorage.
  7. **Role Switching & RBAC Authorization:** User directory rendered. Switched active demo user to Support Specialist (`usr-support-05`) -> `/audit` renders "Access Restricted" alert and sensitive operations locked. Switched back to Super Administrator (`usr-super-admin-01`) -> full administrative access immediately restored.
  8. **Hosting & Domains Demo Workflows:** Multi-Tenant Anycast Edge Architecture banner rendered, Zero-Secret Client Compliance badge verified, simulated cloud provider tabs (Namecheap, Cloudflare, Vercel, cPanel/WHM) verified, and Map Custom Domain modal opened.
  9. **Multi-Format Reports & Exports Comparison:** On `/reports/detailed-income` and `/reports/mrr-arr`, all export triggers (Excel `.xlsx`, PDF `.pdf`, CSV, Print) verified. Data source records match table rows and active filter scope.
  10. **Responsive Viewports & Overflow:** Desktop (1440x900), Tablet (768x1024), and Mobile (375x812) verified. Mobile hamburger toggle (`button[aria-label="Open Navigation Drawer"]`) opens and closes `MobileSidebarDrawer` cleanly. Zero horizontal page overflow confirmed (`scrollWidth <= innerWidth + 2`).

- **Backend Readiness Blueprint Scope Lock:**
  - Updated `BACKEND_READINESS_BLUEPRINT.md` with Section 1.3: "Final Product Scope Boundary & Strict Non-ERP Architecture".
  - Explicitly locked scope: SalonSys SaaS manages subscriptions, billing, cash collections, refunds/reversals, client Khata (advances & receivables), and 7 SaaS reports ONLY.
  - Zero company expenses, owner equity, capital, withdrawals, or company P&L/balance sheet in backend scope.
  - Added PostgreSQL DDL for `central_accounting_outbox` transactional outbox table for future asynchronous integration.
  - Explicitly deferred Namecheap DNS and VPS hosting API automation to backend microservices; frontend remains 100% client-side simulated.

- **Automated Vitest Regression Suite:**
  - **555 automated unit tests passing across 2 test files (100% pass rate).**
    - `src/test/financialEngine.test.ts`: 550 tests passed.
    - `src/test/batch11cSignoff.test.ts`: 5 tests passed (Tests 551–555).
- **TypeScript Strict Compilation:**
  - `npx tsc --noEmit` exits cleanly with 0 errors and 0 warnings.
- **Production Build:**
  - `npm run build` succeeds cleanly in 2.14s.
  - Initial bundle size optimized to **325.89 kB** (gzip: **98.92 kB**), well below the 330 kB performance threshold.
- **Final Frontend Sign-Off Status:** **PASS** (100% verified in real browser automation, production ready for backend handoff).
- **Strict Scope Boundary:** STOPPED strictly after Final Browser Acceptance Gate.

---

## Verification Results for Batch 11D

- **Automated Vitest Regression Suite (`npm test` / `npx vitest run`):**
  - **3 test files, 560 tests passed (0 failures, 100% pass rate) in ~10.8s.**
    - `src/test/financialEngine.test.ts`: 550 tests passed.
    - `src/test/batch11cSignoff.test.ts`: 5 tests passed (Tests 551–555).
    - `src/test/batch11dRefinements.test.ts`: 5 tests passed (Tests 556–560).
  - **Batch 11D New Tests Verified:**
    - **Test 556:** Metric reconciliation: Net Billed Revenue (PKR 46,533.33) vs Accrual Recognized Revenue (PKR 21,467.42) vs Deferred (PKR 25,065.91) and verified 0-variance ledger balance.
    - **Test 557:** `DetailedIncomeReportPage.tsx` renders "Net Billed Revenue" with subtitle "Excl. Sales Tax • Net Invoiced" and backwards-compatible tooltip title preserving legacy test 475.
    - **Test 558:** `ProfileModal.tsx` renders rapid persona simulation switching buttons for all 6 platform roles (SUPER_ADMIN, ADMIN, BILLING_FINANCE, SALES_ONBOARDING, SUPPORT_SPECIALIST, AUDITOR) with active role indicator.
    - **Test 559:** `AuditTable.tsx` reads and persists page size preference in `localStorage['salonsys_audit_page_size']` across sessions.
    - **Test 560:** `MobileSidebarDrawer.tsx` renders touch-accessible backdrop dismiss overlay button and high-contrast close button for mobile viewports.

- **Automated Real Browser Acceptance Testing (`scripts/run-browser-acceptance.mjs`):**
  - **78 scenarios passed across 10 functional suites (100% pass rate, 0 failures, 0 console errors):**
    - Suite 1: Navigation Integrity (29 items, active states, redirects)
    - Suite 2: Salon Lifecycle & Onboarding Wizard (atomic onboarding, validation)
    - Suite 3: Subscription Pricing & Renewals (adjustments, calendar)
    - Suite 4: Billing, Invoices & Collections (invoices, Receive Payment modal, proofs)
    - Suite 5: Receivables, Client Khata & Adjustments (aging, Khata ledger, credit note)
    - Suite 6: Settings Persistence (save, reload, verify `salonsys_platform_state_v2`)
    - Suite 7: Role Switching, Audit Table Page Size & RBAC (switching, restriction, persistence)
    - Suite 8: 7 SaaS Reports & Net Billed Revenue Terminology (filters, metrics, exports)
    - Suite 9: Hosting & Domains Sandbox Workflow ([SIMULATED - PENDING BACKEND API])
    - Suite 10: Responsive Viewports & Mobile Drawer Backdrop (desktop, tablet, mobile touch dismiss)

- **TypeScript Strict Compilation:**
  - `npx tsc --noEmit` exited cleanly with 0 errors and 0 warnings.
- **Production Build:**
  - `npm run build` compiled cleanly in 4.58s (bundle: 327.97 kB / 99.44 kB gzip).
- **Strict Scope Boundary:** STOPPED strictly after Batch 11D. No backend, database, JWT, or external API code started.




















