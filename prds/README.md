# SalonSys SaaS Platform Portal

> **Enterprise Master Administration and SaaS Control Center for SalonSys by iSysware.**

SalonSys SaaS Platform Portal is a standalone company administration application for iSysware, the owner of SalonSys Salon Management Software. It governs salon tenant onboarding, subscription lifecycles, quota enforcement, manual bank payment proof verifications, dynamic plan management, and company-level financial reporting.

---

## Technical Stack

- **Framework:** React 19 (`^19.0.1`)
- **Build System:** Vite 8 (`^8.3.0`)
- **Styling:** Tailwind CSS v4 (`^4.3.3`) with `@tailwindcss/vite`
- **Routing:** React Router v7 (`react-router-dom`)
- **Iconography:** Lucide React (`^0.546.0`)
- **Language:** TypeScript 7 (`^7.0.2`) with strict type-checking
- **Design System:** Ultra-Premium Borderless Frosted Glassmorphism (`newdesign.md`)

---

## Approved Commercial Plans

| Plan | Monthly Subscription | One-time Setup | Included Branches | Additional Branch |
| :--- | :---: | :---: | :---: | :---: |
| **Basic** | PKR 2,700 | PKR 5,000 | 1 Branch | *Not Available* |
| **Standard** | PKR 5,500 | PKR 7,500 | 1 Branch | PKR 1,500 / month |
| **Pro** | PKR 7,500 | PKR 10,000 | 1 Branch | PKR 2,000 / month |

---

## Features Implemented in Batch 0 + Batch 1

1. **Responsive Application Shell (`PlatformAppShell`):**
   - **Expanded Desktop Sidebar (288px):** Brand header, grouped navigation with collapsible sections, active Rose Velvet pills, and administrator profile widget.
   - **Collapsed Capsule Dock (80px):** Floating icon dock with smooth active states, hover tooltips, and badge notifications.
   - **Mobile Drawer (<768px):** Frosted glass drawer overlay with scroll locking and keyboard dismissal.
   - **Sticky Frosted Header (64px):** Sidebar toggle, dynamic breadcrumbs, `Ctrl+K` navigation command palette, demo environment badge, notifications dropdown, and profile menu.

2. **Ultra-Premium Design System:**
   - Ambient lighting mesh with 4 hardware-accelerated blur glow orbs.
   - Frosted glass cards with specular inner reflections (`inset 0 1.5px 2px rgba(255,255,255,1)`).
   - Signature velvet wine gradients (`#9D2558` → `#851C47` → `#550C2C`) with 15% opacity watermark outline icons.
   - High-density table styling (`.platform-records`) with sticky headers and zebra striping.

3. **Executive Dashboard Structure Preview:**
   - 4 Hero KPI Cards: Total Registered Salons, Active MRR, Collections This Month, Outstanding Receivables (with neutral `" — "` placeholders awaiting Batch 2 mock engine).
   - Multi-series trajectory chart preview (Invoiced vs Collected vs Earned).
   - Subscription Status overview (Active, Trial, Grace, Suspended).
   - Pending Payment Verification Desk inbox preview.
   - Upcoming subscription renewals list.
   - Recent salons high-density table preview.
   - Real-time platform audit pulse stream.

4. **Complete Route Matrix with Informational Placeholders:**
   - 14 modular navigation routes mapped and styled with breadcrumbs and empty states.

---

## Features Implemented in Batch 2, 2.1 & 2.2 (Financial Integrity & State Layer)

1. **Integer Minor-Unit Currency Engine (1 PKR = 100 paisa):**
   - Safe integer arithmetic (`assertSafePaisa`).
   - Deterministic half-up integer rounding on percentage and proration math.
   - Separate tracking of cash collections vs recognized earned subscription revenue.
   - Prepayments/advances tracked as liabilities until allocated to issued invoices.

2. **Subscription Date & Proration Engine:**
   - Strict end-exclusive date convention: `[periodStart, periodEnd)`.
   - Handles monthly anniversaries, calendar-month alignment, custom initial proration, leap years, and month-end clamping.

3. **8 Deterministic Seed Commercial Scenarios:**
   - 8 fictional salons covering: Active Basic, Active Standard with partial payment, Active Pro with extra branch, Grace period overdue, Suspended client, 12-month advance payment, Custom 15th-to-1st initial period, and Cancelled client with Lost MRR.

4. **Multi-Tenant Accounting Integrity & Double-Entry Ledger:**
   - Strict tenant isolation preventing cross-tenant advance or credit leakage.
   - Double-entry asset account reconciliation (`accountLedgerEntries`).
   - Single-source payment funds tracking and duplicate advance prevention.
   - True accrual revenue recognition engine and safe financial reversal with downstream advance unwinding.

5. **Developer Simulation & Diagnostics Console:**
   - Accessible by clicking the top header date badge or demo environment badge.
   - Allows advancing the simulation clock by +1 or +7 days, advancing to renewals, resetting date, and triggering demo commands.

---

## Features Implemented in Batch 2.2A (First Invoice & Setup Fee Accounting)

1. **Canonical First Invoice Calculation Engine (`calculateFirstInvoiceBreakdown`):**
   - Independent, immutable line items for One-Time Setup Fee, first subscription period charge, and extra branch charges.
   - Separate charge-category allocation for discounts: setup discount reduces setup fee only; subscription discount reduces subscription charges only.
   - Deterministic tax breakdown supporting tax-exclusive and tax-inclusive regimes with integer paisa precision.
   - Complete `FirstInvoicePricingSnapshot` stored directly on invoices for permanent auditability.

2. **One-Time Setup Fee Invariants:**
   - Guarantees setup fee is billed once per tenant; renewals, upgrades, downgrades, and retries strictly block repeat setup fee lines.
   - Setup fees strictly excluded from MRR and ARR computations.

3. **Configurable Setup Fee Revenue Recognition Policies:**
   - `UPON_ONBOARDING_FULFILLMENT` (default): Recognized immediately when tenant onboarding is fulfilled (`setupFulfilled: true`).
   - `UPON_PAYMENT_COLLECTION`: Recognized proportionally or fully upon cash payment clearance.
   - `DEFERRED`: Held in deferred revenue liability until manually fulfilled.

4. **Deterministic Partial Payment Settlement (`SETUP_FIRST` Priority):**
   - Partial payments clear setup fee liability first, and any remaining payment funds settle subscription receivables.
   - Tracks `setupFeeSettledPaisa` and `subscriptionSettledPaisa` on each invoice.

5. **Atomic Salon Tenant Onboarding (`ONBOARD_TENANT`):**
   - Fully validates tenant, primary branch, subscription, first invoice, and optional initial payment.
   - Commits all entities atomically or rolls back cleanly with detailed error messages.

6. **Reporting Contract Readiness:**
   - Integrated pure accounting selectors conforming to `SalonSys_SaaS_Accounting_Reporting_Blueprint_v1_1.md`:
     `selectSetupFeesInvoicedPaisa`, `selectSetupFeesCollectedPaisa`, `selectSetupFeesOutstandingPaisa`, `selectSetupFeesWaivedOrDiscountedPaisa`, `selectRecognizedSetupRevenuePaisa`, and `selectDeferredSetupRevenuePaisa`.

## Features Implemented in Batch 3A (Recovery & Financial Safety Fixes)

1. **Fixed Viewport App Shell Layout:**
   - Root application container pinned to strict `h-[100dvh]` with `overflow: hidden` on `html, body, #root`.
   - Top application header fixed with `shrink-0`.
   - Desktop sidebar (`h-full shrink-0 flex flex-col`) with independently scrollable navigation list (`flex-1 min-h-0 overflow-y-auto`) and anchored profile badge.
   - Main content container (`flex-1 min-w-0 min-h-0 flex flex-col h-full overflow-hidden`) with dedicated scroll viewport (`flex-1 min-h-0 overflow-y-auto overscroll-contain`).
   - Route transitions trigger automatic scroll-to-top (`window.scrollTo(0, 0)` and viewport reset).

2. **First Invoice Engine Hardening (`calculateFirstInvoiceBreakdown`):**
   - Annual billing multiplier (12x) for additional branches (e.g. Pro annual + 1 extra branch + setup = PKR 124,000).
   - Custom first period takes precedence over annual pricing; extra branch fees are prorated with daily precision (`prorateDailyPaisa`).
   - Strict validation: rejects extra branches on Basic plan, negative/fractional branch counts, negative fees/discounts, invalid tax rates, and reversed or invalid dates.
   - Deterministic invoice number generation and year extraction via `parseISODate`.

3. **Pending Initial Payment Settlement Protection (`ONBOARD_TENANT`):**
   - Unverified initial payments (`PENDING_CLEARANCE`) are preserved in state but do not settle first invoice liabilities, do not credit bank accounts, and do not create asset ledger entries.
   - Subscriptions with pending initial payments transition to `PENDING` status rather than premature `ACTIVE` status.

4. **Sequential Command Processing & Fresh State Execution:**
   - Rapid UI actions calculate against latest in-flight/committed state via `latestStateRef` in `PlatformStore`, eliminating stale closure bugs.
   - Exported pure `executeSequentialCommands` runner for batch command validation and execution.
   - Duplicate expense posting prevention in `RECORD_EXPENSE`.

5. **95 Automated Unit Tests (100% Pass Rate):**
   - 95/95 passing tests in `src/test/financialEngine.test.ts` covering 15 new regression tests (tests 81–95).

---

## Features Implemented in Batch 3B.1 (Executive Dashboard Data Integration)

1. **4 Connected Signature Velvet Hero Cards:**
   - **Total Registered Salons:** Dynamically reads `state.tenants` (8 registered salons), active vs churned counts, and opens `/tenants`.
   - **Active Monthly Recurring Revenue (MRR):** Contracted subscription run-rate via `selectContractedMRRPaisa(state)` (includes contracted extra branch add-ons, excludes setup fees, taxes, and customer advances).
   - **Cleared Collections in Period:** Flow metric respecting period filters (Today, Last 7 Days, Last 30 Days, This Month) via `selectClearedCollectionsInPeriodPaisa`. Excludes pending clearance, reversed payments, and internal transfers.
   - **Outstanding Receivables:** As-of balance via `selectOutstandingReceivablesPaisa(state)` with separate overdue indicator via `selectOverdueReceivablesPaisa(state, currentDate)`.

2. **Secondary Financial Intelligence Strip (`FinancialSummaryStrip`):**
   - Compact frosted overview displaying: Setup Fees Collected, Setup Fees Invoiced, Recognized Subscription Revenue (Accrual), Customer Advances (Liability), Overdue Receivables, Lost MRR (Churned run-rate), and Simulated Operating Result (clearly labeled as a simulated accrual estimate).

3. **Tenant-Aware Subscription Intelligence (`SubscriptionStatusCard`):**
   - Evaluates each registered tenant exactly once, classifying into Active, Trial, Grace, and Suspended states without double-counting.
   - Tracks total active branch capacity, churned clients, and subscriptions expiring within 14 days.

4. **Dynamic Operational Queues & Tables:**
   - **Pending Payment Verification Desk (`PendingProofInbox`):** Live queue from `state.paymentProofs` filtered to `PENDING_VERIFICATION`, resolving salon name, plan, bank, and reference, with clean zero-state.
   - **Upcoming Subscription Renewals (`UpcomingRenewalsCard`):** Client renewal pipeline with dynamic 7/15/30-day window filter and overdue indicators.
   - **Recent Salon Onboardings (`RecentSalonsTable`):** High-density table sorted by `createdAt` descending, with mobile record tiles and live subscription status.
   - **Platform Audit Pulse (`PlatformAuditPulse`):** Real-time administrative forensic timeline sorted newest first with domain icon mapping.

5. **Dynamic Navigation Badges & Real State Re-evaluation:**
   - Sidebar badges (`all-salons`: 8 Salons, `payment-proofs`: 3 pending) and Header notification counter update in real-time as state mutates.
   - Replaced fake refresh animation with documented `EVALUATE_SUBSCRIPTION_LIFECYCLE` dispatch against simulation clock.

6. **114 Automated Unit Tests (100% Pass Rate):**
   - 114/114 passing tests in `src/test/financialEngine.test.ts` covering 19 new regression and component integration tests (tests 96–114).

---

## Features Implemented in Batch 3B.2 (Final Executive Dashboard & Trajectory Chart)

1. **Dynamic Financial Trajectory Chart (`RevenueCollectionsChart`):**
   - Replaced static placeholder SVG paths with live, calculated multi-series financial chart derived from `PlatformStore`.
   - **3 Named Series:**
     - **Series 1: Invoiced Amount (Debit):** Rose Velvet line (`#B82E69`) with subtle gradient area fill (`url(#roseTrajectoryGradient)`).
     - **Series 2: Cleared Cash Collections:** Emerald line (`#059669`) with distinct dash formatting.
     - **Series 3: Earned Subscription Revenue:** Deep Velvet Wine line (`#550C2C`) strictly reflecting accrual service delivery days.
   - **3 Cadence Windows:**
     - **30 Days:** 30 daily buckets covering the 30-day window ending on `currentDate`.
     - **3 Months (90 Days):** 13 contiguous, non-overlapping weekly buckets (91 days) ending on `currentDate`.
     - **12 Months:** 12 calendar month buckets ending with the current month.
   - **Interactive Hover Experience:**
     - Vertical guide line and data points tracking cursor position.
     - Frosted tooltip card displaying exact date/period and PKR amounts for all 3 series.
     - Dynamic legend totals displaying aggregated Invoiced, Collections, and Earned amounts across the active window.
     - Graceful zero-data state when no transactions exist in the selected window.

2. **Single-Authoritative Effective Subscription Engine (`getEffectiveSubscriptionForTenant`):**
   - Resolves the single authoritative subscription for any tenant based on period boundaries and active status (`currentPeriodStart <= asOfDate && asOfDate < currentPeriodEnd`).
   - Ignores superseded/historical expired subscriptions and correctly selects cancelled records for churned tenants.
   - Guarantees contracted MRR and ARR never double-count duplicate or historical subscription records.

3. **Exhaustive Mutually Exclusive Tenant Lifecycle Partition (`selectTenantLifecycleCounts`):**
   - Partition invariant: `active + trial + grace + suspended + cancelled + pendingActivation + pastDue === state.tenants.length`.
   - Evaluates every tenant exactly once.
   - Integrated `pendingActivation` and `pastDue` indicators in `SubscriptionStatusCard`.

4. **Polished Upcoming vs Overdue Renewal Pipelines (`UpcomingRenewalsCard`):**
   - Cleanly separates forward upcoming renewals (`daysRemaining >= 0 && daysRemaining <= window`) from past-due overdue renewals (`daysRemaining < 0`).
   - Excludes cancelled and suspended salons.
   - Clarified simulation scheduling policy copy (removing background cron claims).

5. **Audited Date Semantics & Metric Stock/Flow Taxonomy (`FinancialSummaryStrip`):**
   - Explicit category badges for all 7 secondary financial metrics: Cash Inflow, Cumulative, Accrual Earned, Liability Stock, Overdue Stock, Churn Run-Rate, and Simulated P&L.
   - Clearly displays End of Day cutoff for accurate as-of accrual matching.

6. **130 Automated Unit Tests (100% Pass Rate):**
   - 130/130 passing tests in `src/test/financialEngine.test.ts` covering 16 new comprehensive tests (tests 115–130).

---

## Features Implemented in Batch 3B.2R (Financial Accuracy & Subscription Selector Hotfix)

1. **Cumulative Accrual Proration Zero-Drift Reconciliation:**
   - Evaluates cumulative earned difference $Earned_i = Cum(End_i) - Cum(Start_i)$ eliminating discrete daily rounding truncation drift.
   - 30-day cumulative earned revenue equals exactly 1,418,322 paisa across all 30 daily buckets (0 paisa discrepancy).
   - 90-day cumulative earned revenue equals exactly 1,490,903 paisa across all 13 contiguous weekly buckets (0 paisa discrepancy).
   - 90-day bucket window spans exactly 90 calendar days (bucket 0 = 6 days, buckets 1–12 = 7 days).

2. **Hardened Contracted MRR Baseline & Exclusions:**
   - Contracted MRR baseline on 2026-11-02 equals PKR 25,900 (2,590,000 paisa).
   - Future-starting subscriptions (`sub-07` starting Nov 15) are strictly excluded from baseline MRR until the simulation clock reaches their start date.

3. **Lifecycle Re-evaluation & PastDue Transition:**
   - Subscriptions whose coverage expires without active grace or manual hold automatically transition to `pastDue`.
   - MRR automatically excludes past-due expired subscriptions (decreasing from 25,900 to 23,200).
   - Synchronized `selectActiveSalons(state)` with `selectTenantLifecycleCounts(state).active`.
   - Strict mutual exclusivity preserved: `active + trial + grace + suspended + cancelled + pendingActivation + pastDue === total` (8/8).
   - Manual override (`manualHold: true` or `isManualOverride: true`) restores active status.

4. **Accounting Terminology & Chart Clarity:**
   - Series 1 renamed to **Gross Invoiced Amount** in chart legend, tooltip, and header description.
   - Current calendar month bucket displays `(Through {date})` indicator in tooltip to communicate partial-month accrual cutoff.
   - Upcoming renewals card footer disclaims demo preview status and clarifies absence of background billing cron.

5. **144 Automated Unit Tests (100% Pass Rate):**
   - 144/144 passing tests in `src/test/financialEngine.test.ts` covering 14 new hotfix and regression tests (tests 131–144).

---

## Features Implemented in Batch 4A (SaaS Plans Catalogue & Commercial Versioning)

1. **Single Shared Plan Catalogue in State:**
   - Canonical `plans` array stored directly in `PlatformState` (`PlatformStore`).
   - Deep-copied from `SEED_PLANS` for mutable staging.
   - Non-destructive backwards-compatible localStorage hydration: older persisted state without `plans` hydrates the 3 approved plans without losing tenants, invoices, payments, subscriptions, or audit events.

2. **Approved Commercial Pricing Baseline:**
   - **Basic:** PKR 2,700/mo, PKR 32,400/yr (undiscounted 12x), PKR 5,000 setup, 1 included branch, extra branches disallowed.
   - **Standard:** PKR 5,500/mo, PKR 66,000/yr, PKR 7,500 setup, 1 included branch, PKR 1,500/mo extra branch.
   - **Pro:** PKR 7,500/mo, PKR 90,000/yr, PKR 10,000 setup, 1 included branch, PKR 2,000/mo extra branch.
   - One-time onboarding setup fees remain strictly separated from recurring subscription revenue.

3. **Immutable Versioning Lifecycle (`CREATE_DRAFT`, `UPDATE_DRAFT`, `DISCARD_DRAFT`, `PUBLISH_VERSION`, `ARCHIVE_PLAN`):**
   - Published versions are strictly immutable historical records.
   - Controlled draft workflow isolates pricing edits in staging until published.
   - Publishing requires a non-empty audit rationale, validates safe integer prices and branch counts, enforces unique version numbers and IDs, and logs a forensic `PLAN_VERSION_PUBLISHED` audit event.

4. **Inviolable Existing Salon Contract Protection:**
   - Updating catalogue pricing applies strictly to future new salon signups.
   - Existing salon clients retain their original agreed contracted rates, setup fee snapshots, MRR, ARR, and historical invoices without mutation.

5. **Read-Only 20-Feature Capability Matrix (Prep for Batch 4B):**
   - Clean grouping of all 20 granular domain features across 11 functional categories (POS, Services, Khata, Appointments, Cash, Staff, Commissions, Reports, Inventory, Loyalty, Hardware).
   - Clear visual indicators for included vs locked modules per tier.

6. **Interactive Plans Management Screen (`/plans`):**
   - 4 Top Summary KPI cards (Commercial Plans, Published Versions, Subscribed Fleet, Contracted MRR).
   - Real-time search by tier name/code/description and status filtering (All, Active, Archived).
   - 3 Signature Plan Cards with Rose Velvet frosted glass styling.
   - Plan Detail Drawer with 4 tabbed sections: Commercial Pricing & Editor, Version History, Module Entitlements, and Subscribed Salons.
   - Compact read-only First Invoice breakdown calculation preview.

7. **167 Automated Unit Tests (100% Pass Rate):**
   - 167/167 passing tests in `src/test/financialEngine.test.ts` covering 23 new commercial catalogue, versioning, and contract protection tests (tests 145–167).

---

## Features Implemented in Batch 4A.1 (Plan Versioning Integrity, Pricing Validation & Canonical Invoice Preview)

1. **Staged Draft Preservation:**
   - Calling `CREATE_PLAN_DRAFT` when a draft already exists safely returns state unchanged, preserving all user modifications in staging until explicit update, discard, or publish.

2. **Protection of Plan Version Identity Fields:**
   - Introduced strict `PlanDraftChanges` contract.
   - Unauthorized identity and capability fields (`id`, `planCode`, `versionNumber`, `publishedBy`, `publishedAt`, `isActive`, `allowedModules`, `maxBranches`, `maxStaff`, `maxDevices`) are rejected at both compile-time and runtime.
   - Allowed commercial update fields: `monthlyPricePaisa`, `annualPricePaisa`, `setupFeePaisa`, `includedBranches`, `extraBranchMonthlyPricePaisa`, `effectiveFrom`, `changeReason`.

3. **Future-Effective Plan Version Governance:**
   - Publishing a version with `effectiveFrom` in the future stores it as an immutable published version in `plan.versions` and visibly flags it as "Scheduled".
   - Scheduled versions do not become `plan.currentVersion` until the simulation date reaches or passes `effectiveFrom`.
   - Single authoritative selectors: `getEffectivePlanVersion(plan: Plan, asOfDate: string): PlanVersion` and `selectEffectivePlanVersion(state: PlatformState, planCode: PlanCode, asOfDate?: string): PlanVersion | undefined`.
   - `SET_SIMULATION_DATE`, `ADVANCE_SIMULATION_DAYS`, and `EVALUATE_SUBSCRIPTION_LIFECYCLE` automatically synchronize `plan.currentVersion` using `getEffectivePlanVersion`.
   - Duplicate same-effective-date conflicting versions for the same plan are strictly rejected.

4. **Non-Destructive Plan Archiving:**
   - Archiving a commercial tier sets `plan.isArchived = true` without mutating the `isActive` flag of published historical versions (`version.isActive` remains true for auditability and existing contract preservation).
   - `selectActivePlansForNewSignups(state)` selector cleanly filters out archived tiers for onboarding.

5. **Strict Pricing Input Parsing:**
   - Implemented `parseStrictPKRInput` in `PlanDetailDrawer`, using regex `/^\d+(\.\d{1,2})?$/` to reject malformed strings with non-numeric suffixes (e.g. `'6000abc'`) and negative numbers.

6. **Single Atomic Publishing Command:**
   - `PUBLISH_PLAN_VERSION` accepts optional `draftChanges?: PlanDraftChanges`. Merges, validates, and commits all changes in a single atomic reducer state transition. If validation fails, state and draft remain untouched and no phantom audit event is recorded.

7. **Canonical First Invoice Breakdown Preview:**
   - Integrated `calculateFirstInvoiceBreakdown` from `firstInvoice.ts` into `PlanFirstInvoicePreview.tsx`, replacing raw JSX math with deterministic canonical totals: Basic = PKR 7,700, Standard = PKR 13,000, Pro = PKR 17,500, and Pro Annual with 1 extra branch = PKR 124,000.
   - Handles typing errors and invalid inputs gracefully without throwing uncaught exceptions.

8. **182 Automated Unit Tests (100% Pass Rate):**
   - 182/182 passing tests in `src/test/financialEngine.test.ts` covering 15 new focused tests (tests 168–182).

---

## Features Implemented in Batch 4B.1 (Interactive Feature Entitlement Builder & Plan Permission Versioning)

1. **Resolution of Commercial Draft Validation Gaps:**
   - **Defect A (Basic Included Branches):** Strictly enforced that the Basic plan has exactly 1 included branch (`includedBranches === 1`), `maxBranches === 1`, and `extraBranchMonthlyPricePaisa === 0`. Invalid drafts attempting to increase branches are rejected during draft update and version publishing.
   - **Defect B (Fractional Branch Counts):** Guaranteed `Number.isInteger(includedBranches)` and `>= 1` during both update and publish, rejecting fractional counts (e.g. `1.5`).
   - **Defect C (Exact Commercial Draft Allowlist):** Replaced forbidden-fields-only check with an exact allowlist: `['monthlyPricePaisa', 'annualPricePaisa', 'setupFeePaisa', 'includedBranches', 'extraBranchMonthlyPricePaisa', 'effectiveFrom', 'changeReason']`. Unknown/arbitrary properties (e.g. `{ description: "..." }`) are strictly rejected.
   - **Defect D (Standard Invoice Preview Identity):** Eliminated fallback ternary `planCode: isBasic ? 'BASIC' : 'PRO'`. Passed real `planCode` and tier metadata into `PlanFirstInvoicePreview.tsx`, ensuring Basic, Standard, and Pro use their true identities.

2. **Interactive Feature Entitlement Builder in `PlanDetailDrawer`:**
   - Transformed read-only entitlements tab into an interactive module editor across all 20 `FeatureKey` modules grouped under 11 `FEATURE_CATEGORIES`.
   - Real-time search filter and collapsible category panels.
   - Entitlement metric counters (`X / 20 Included`, `Y Disabled`, and `Z Changes vs Published`).
   - Individual interactive toggle switches with smooth animations.
   - Core vs Optional capability badges.
   - Draft difference indicators (`+ Draft Added`, `- Draft Removed`).
   - Technical dependency warning advisories using centralized `FEATURE_DEPENDENCIES` (e.g. `client_khata` requires `clients`, `appointments` requires `services`, `commission` requires `pos`) without silently mutating other switches.
   - Sticky bottom action dock with "Save Draft Entitlements" (`UPDATE_PLAN_ENTITLEMENTS_DRAFT`), "Reset Toggles", and "Publish Version".
   - Read-only display when no draft exists, with prominent "Start Draft to Edit Entitlements" CTA.

3. **Canonical Feature Draft Command & Audit Event Enrichment:**
   - Reducer command `UPDATE_PLAN_ENTITLEMENTS_DRAFT` validates array of valid `FeatureKey` items, rejects unknown/duplicate keys, and sorts modules into canonical deterministic order according to `ALL_FEATURE_MODULES`.
   - `PUBLISH_PLAN_VERSION` analyzes differences between previous and new version entitlements, emitting enriched audit details: `previousFeatureCount`, `newFeatureCount`, `addedFeatures`, and `removedFeatures`.

4. **Inviolable Existing Salon Contract Entitlement Protection:**
   - Implemented pure selectors `selectTenantContractedPlanVersion` and `selectTenantContractedFeatures`.
   - Subscribed salons remain permanently bound to their agreed `contractPlanVersionId` and contracted features even when the catalogue version is edited or upgraded. Missing tenants safely return empty array (`[]`).

5. **204 Automated Unit Tests (100% Pass Rate):**
   - 204/204 passing tests in `src/test/financialEngine.test.ts` covering 22 new regression tests (tests 183–204).

---

## Features Implemented in Batch 4B.2 (Final Plans Management: Comparison Matrix, Quotas, Publishing Integrity & QA)

1. **Priority Fix 1: Single Atomic Publishing with Staged Entitlements & Quotas:**
   - Unified `PUBLISH_PLAN_VERSION` into a single atomic reducer state transition accepting `draftChanges`, `entitlementChanges`, and `quotaChanges`.
   - Eliminates race conditions where local toggle selections (`draftModules`) or quota adjustments would be bypassed if the user did not click "Save" before publishing.
   - Enhanced the Publish Confirmation Modal to present a comprehensive variance breakdown:
     - Commercial Pricing: Current vs Proposed (Monthly, Annual, Setup, Extra Branch Add-on).
     - Feature Entitlements: Total count change (`X → Y`), detailed list of added modules, and list of removed modules.
     - Resource Quotas: Current vs Proposed (Max Branches, Max Staff Headcount, Max Active Devices).
     - Publication Schedule (Effective Date) and mandatory audit change reason.

2. **Priority Fix 2: Strict Historical Contract Version Resolution & Safe Error Fallback:**
   - Fixed `selectTenantContractedPlanVersion` so that an explicit but unresolvable `contractPlanVersionId` (e.g. `'ver-std-MISSING'`) returns `undefined` rather than silently falling back to `plan.versions[0]`.
   - `selectTenantContractedFeatures` returns empty array `[]` (safe error state) to prevent unauthorized access.
   - Built pure diagnostic helper `getTenantContractVersionDiagnostic(state, tenantId)` returning explicit diagnostic statuses: `RESOLVED`, `UNRESOLVED_EXPLICIT_ID_MISSING`, `UNRESOLVED_NO_VERSION_SPECIFIED`, and `UNRESOLVED_TENANT_OR_PLAN_NOT_FOUND`.

3. **Commercial & 20-Feature Comparison Matrix (`PlanComparisonMatrix.tsx`):**
   - Integrated full side-by-side comparison of Basic, Standard, and Pro tiers accessible via a View Mode toggle (`Plan Cards` vs `Comparison Matrix`) on `/plans`.
   - Top commercial specification rows: Monthly Subscription, Annual Subscription (12m baseline), One-Time Setup Fee, Base Included Branches (1 branch), and Extra Branch Add-on rate.
   - Resource Quotas section: Maximum Branches, Maximum Staff Headcount, Maximum Active Devices with "Demo Policy" designation.
   - Complete 20-feature matrix grouped into the 11 `FEATURE_CATEGORIES`, with search filtering, collapsible categories, and real Lucide `Check` (emerald) and `Lock` (slate) indicators.
   - Dynamically resolves current active features using `getEffectivePlanVersion(plan, currentDate)` (future-scheduled releases do not appear prematurely).
   - "Inspect" and "Simulate Access" quick-action triggers on each column header.

4. **Resource Quotas & Operational Limits Editor (`Usage & Limits` tab):**
   - Added dedicated "Usage & Limits" tab in `PlanDetailDrawer` with prominent callout badge: `Demo Policy — Pending Commercial Approval`.
   - Enforces Basic tier branch invariant (`maxBranches === 1`, extra branch not permitted).
   - Validates positive integers for `maxBranches`, `maxStaff`, and `maxDevices`.
   - Local input staging with "Save Quota Adjustments" (`UPDATE_PLAN_QUOTAS_DRAFT`), "Reset Quotas", and unsaved changes tracking.

5. **Plan Access & Entitlement Simulation Preview Modal (`PlanAccessPreviewModal.tsx`):**
   - Interactive preview sandbox simulating a salon's exact operational experience.
   - Perspective Switcher:
     - Effective Version for New Signups (`getEffectivePlanVersion`)
     - Unpublished Staged Draft
     - Historical Catalogue Releases
     - Actual Contracted Salon Tenant Snapshot (`selectTenantContractedFeatures`)
   - Full 20-feature access breakdown, quota summary, pricing breakdown, and automated `FEATURE_DEPENDENCIES` technical advisory alerts.

6. **Unsaved Local Changes Guard:**
   - Implemented `handleCloseAttempt` on `PlanDetailDrawer` preventing accidental loss of unsaved feature toggles or quota inputs when closing the drawer.

---

## Features Implemented in Batch 5A: All Salons Directory & Tenant Profiles

1. **Targeted Plans Governance Corrections:**
   - **Quota Consistency:** Rejects any published or draft configuration where `includedBranches > maxBranches` across `UPDATE_PLAN_DRAFT`, `UPDATE_PLAN_QUOTAS_DRAFT`, and `PUBLISH_PLAN_VERSION`.
   - **Preview Modal Sync:** Added synchronization in `PlanAccessPreviewModal.tsx` on modal open and `initialPlan` changes, resetting stale perspective states.
   - **Navigation Metadata:** Updated SaaS Plans builder navigation item to explicitly state "20-feature entitlement flags" and marked `/tenants` route as active.

2. **Tenant-Scoped Financial Selectors:**
   - `selectTenantInvoices`: Strictly isolated tenant invoices, sorted by issue date.
   - `selectTenantPayments`: Strictly isolated tenant payments, sorted by payment date.
   - `selectTenantOutstandingReceivablesPaisa`: Aggregates non-voided open receivables.
   - `selectTenantOverdueReceivablesPaisa`: Isolates past-due open balances as of simulated date.
   - `selectTenantAvailableAdvancePaisa`: Resolves unapplied customer advance Khata liability.
   - `selectTenantCurrentSubscription`: Single authoritative effective subscription resolution.
   - `selectTenantFinancialSummary`: Comprehensive tenant financial overview excluding pending clearance collections and voided invoices.

3. **All Salons & Tenants Directory (`/tenants`):**
   - 4 Signature Velvet KPI Cards: Total Registered Salons, Active Client Fleet, Grace & Risk Pipeline, and Total Open Receivables.
   - Fleet Status Breakdown Strip: Active, Grace, Suspended, Cancelled, and Trial counters.
   - Instant Search & Multi-Filters: Search by name, slug, owner, phone, email; filters by Plan Tier, Lifecycle Status, and Billing Cycle; sorting by newest, oldest, name, amount, and renewal date.
   - High-density table (`.platform-records`) and responsive mobile card tiles (<768px).

4. **Dedicated Client Profile Route (`/tenants/:tenantId`):**
   - Header with salon entity details, status badge, owner information, and quick contract indicators.
   - 4 Financial KPI summary cards (Invoiced, Settled Collections, Outstanding Balance, Available Advance).
   - 6 Tabbed Sub-Views:
     1. **Overview:** Legal identity, owner information, subscription health snapshot, and ledger summary.
     2. **Subscription & Contract:** Contract version diagnostic banner (`RESOLVED` / `UNRESOLVED`), baseline pricing terms, and full 20-Feature Entitlements Matrix.
     3. **Branches:** Physical salon locations with head office / primary badges, addresses, and branch codes.
     4. **Invoices & Receivables:** Scoped invoice ledger with issue/due dates, purposes, settled amounts, and outstanding balances.
     5. **Payments & Advances:** Cleared cash receipts and Customer Advance Khata account entries.
     6. **Activity & Audit:** Forensic security audit trail filtered specifically to this salon tenant.

5. **250 Automated Unit Tests (100% Pass Rate):**
   - 250/250 passing tests in `src/test/financialEngine.test.ts` covering 25 new regression tests (tests 226–250).

---

## Features Implemented in Batch 5B.1 (Salon Onboarding Wizard & First Invoice Preview)

1. **Batch 5A Corrections & Enhancements:**
   - **Canonical Lifecycle Resolution:** Implemented `getTenantEffectiveLifecycleStatus` aligning with `selectTenantLifecycleCounts`. Future-starting subscriptions (e.g. `tnt-custom-07` on Nov 02 starting Nov 15) accurately evaluate to `PENDING_ACTIVATION` across directory badges, status filters, profile headers, and financial summaries.
   - **Payment Collection Cutoff:** Enforced `paymentDate <= asOfDate` and `status === 'CLEARED'` in `selectTenantFinancialSummary`, strictly excluding future-dated payments from historical collection totals.
   - **Relational Entity Audit Linking:** Replaced loose name-matching in `TenantDetailPage` with canonical relational entity ID sets (`tenantId`, `tenantInvoiceIds`, `tenantPaymentIds`, `tenantSubIds`, `tenantBranchIds`, `tenantProofIds`), ensuring zero cross-tenant leakage.

2. **6-Step Interactive Salon Onboarding Wizard (`/tenants/new`):**
   - **Step 1 (Salon Business Details):** Real-time URL slug generator from name, strict lowercase alphanumeric regex validation, case-insensitive duplicate slug check against registered tenants, contact information, city selection, and address.
   - **Step 2 (Primary Branch & Locations):** Primary branch location configuration, multi-branch adding/removal, and strict Basic tier 1-branch quota enforcement.
   - **Step 3 (Owner & Administrative Login Identity):** Full name, email, phone, city, proposed username, and safe simulation notice disclaimer.
   - **Step 4 (Plan Selection & Commercial Contract):** Active signup plans (`selectActivePlansForNewSignups`), effective plan versions (`selectEffectivePlanVersion`), Monthly vs Annual billing cycles, anniversary / calendar / custom first period anchor selection, and commercial override accordion (negotiated monthly rate, setup fee waiver, separate setup and subscription discounts, override justification notes).
   - **Step 5 (Live First Invoice Preview):** Real-time execution of `calculateFirstInvoiceBreakdown()`. Itemized breakdown showing setup fee, subscription charges, extra branch add-ons, category-isolated discounts, and total first invoice due.
   - **Step 6 (Confirmation & Draft Validation):** Comprehensive review card and clear Batch 5B.2 reservation banner indicating final payment processing and account provisioning are scheduled for Batch 5B.2.
   - **Live Draft Summary Sidebar:** Persistent desktop overview showing salon identity, selected tier, branch quota, and live calculated first invoice total.

3. **270 Automated Unit Tests (100% Pass Rate):**
   - 270/270 passing tests in `src/test/financialEngine.test.ts` covering 20 new tests (tests 251–270).

---

## Features Implemented in Batch 5B.2 (Initial Payment, Account Settlement & Atomic Provisioning)

1. **Step 6 Initial Payment & Contract Finalization (`/tenants/new`):**
   - **Contract & First Invoice Review:** Displays salon details, selected plan tier, contracted billing cycle, and itemized first invoice summary.
   - **4 Initial Payment Modes:**
     - **Option A (No Payment / UNPAID):** Issues first invoice with 100% outstanding balance; no cash/bank transaction created, no false payment confirmation.
     - **Option B (Fully Paid / CLEARED_FULL):** Settle first invoice 100%, mark invoice `PAID`, credit selected receiving asset account, generate asset account ledger entry, and activate subscription.
     - **Option C (Partially Paid / CLEARED_PARTIAL):** Settle invoice partially using deterministic `SETUP_FIRST` allocation (one-time setup fee covered first, remaining balance to subscription), mark invoice `PARTIALLY_PAID`, and preserve open accounts receivable balance.
     - **Option D (Pending Clearance / PENDING_CLEARANCE):** Record initial payment as `PENDING_CLEARANCE` for manual review (Payment Verification Desk compatibility); does NOT increase cleared cash balances, does NOT mark invoice paid, and holds subscription in `PENDING` status.
   - **Active Receiving Account Selection:** Reactive selector displaying only active payment accounts from `state.accounts` (Cash, Meezan Bank, HBL, JazzCash, Easypaisa) with current balance and masked account numbers.
   - **Payment Method & Reference Safeguards:** Method selector (`BANK_TRANSFER`, `CASH`, `JAZZCASH`, `EASYPAISA`, `CHEQUE`), prefilled unique receipt numbers, and account-scoped transaction reference number validation.
   - **Surplus Advance Handling:** Payment amounts exceeding the invoice total are automatically classified as customer advance liability (`customerAdvances`) rather than unallocated revenue.
   - **Post-Submission Success Card:** Displays confirmed salon name, slug, generated tenant ID, first invoice ID, payment settlement status, and deep-link actions (`View New Salon Profile` -> `/tenants/:tenantId`, `Return to Directory` -> `/tenants`).

2. **Canonical Draft Conversion Adapter (`convertDraftToOnboardPayload`):**
   - Pure, idempotent conversion utility in `src/domain/calculations/onboardingAdapter.ts`.
   - Comprehensive pre-flight validation of Steps 1–4, active plan verification, non-future version eligibility, and integer-paisa monetary math.
   - Generates deterministic, relational entities (`Tenant`, `TenantBranch[]`, `TenantOwner`, `Subscription`, `Invoice`, optional `Payment` and allocation).

3. **Strengthened Atomic `ONBOARD_TENANT` Reducer:**
   - Single-transition validation in `platformReducer.ts` rejecting duplicate idempotency keys, case-insensitive slug collisions, ID mismatches, branch count violations, archived plans, and inactive accounts.
   - Atomic rollback: if any pre-condition fails, state remains completely untouched.

4. **298 Automated Unit Tests (100% Pass Rate):**
   - 298/298 passing tests in `src/test/financialEngine.test.ts` covering 28 new tests (tests 271–298).

---

## Features Implemented in Batch 6A (Subscription Register & Renewal Calendar)

1. **Functional Subscription Register (`/subscriptions`):**
   - **4 Signature Velvet Glass KPI Cards:** Contracted Active MRR (`selectContractedMRRPaisa`), Active Client Fleet count, Grace & Risk pipeline counter, and Annual prepaid contracts tally.
   - **Flexible Fleet & Record Scoping:** Instant toggle between "Current Active Fleet" (resolves single authoritative effective subscription per registered salon via `getEffectiveSubscriptionForTenant`) and "All Subscription Records" (revealing all historical and cancelled contracts).
   - **Multi-Filter & Instant Search Bar:** Real-time search across salon name, URL slug, subscription ID (`sub-01`), and owner details; multi-filters for Plan Tier (Basic, Standard, Pro), Lifecycle Status (Active, Grace, Suspended, Cancelled, Pending Activation), Billing Cycle (Monthly, Annual), and Billing Anchor (Anniversary, 1st of Month, Custom); multi-option sorting.
   - **High-Density Table (`.platform-records`):** Displays subscription ID, salon entity, plan version, included/extra branch count, contracted monthly run-rate (PKR), billing anchor, service coverage dates, renewal relative countdown, and action deep links.
   - **Slide-Over Detail Drawer (`SubscriptionDetailDrawer.tsx`):** Slide-over drawer presenting commercial contract terms, base price, extra branch fees, auto-renewal flag, grace period deadline, linked invoices, and direct link to salon profile.
   - **Responsive Mobile Cards (<768px):** Clean stacked cards with touch-friendly actions.

2. **Functional Renewals & Billing Calendar (`/subscriptions/renewals`):**
   - **4 Forecast KPI Cards:** Overdue & Grace count with overdue value, Next 7 Days forecast, Next 15 Days forecast, and Next 30 Days monthly billing forecast volume.
   - **Horizon Filtering Tabs:** Instant filtering by "All Renewals", "Next 7 Days", "Next 15 Days", "Next 30 Days", and "Overdue & Grace Pipeline".
   - **Dual Presentation Views:**
     - **Pipeline Queue View:** Categorized into Urgent Attention (Past Due & Grace), Immediate Renewals (Next 7 Days), Upcoming Pipeline (8–30 Days), and Extended / Prepaid Agreements.
     - **Interactive Month Calendar Grid:** Visual 30-day November 2026 calendar agenda with simulation baseline (`Nov 02`) prominently highlighted in Rose Velvet, displaying renewal badges per day.
   - **Cross-Module Deep Links:** Direct links to Salon Profile (`/tenants/:tenantId`) and invoice references.

3. **313 Automated Unit Tests (100% Pass Rate):**
   - 313/313 passing tests in `src/test/financialEngine.test.ts` covering 15 new tests (tests 299–313).

---

## Features Implemented in Batch 6B (Renewal Billing Engine & Invoice Operations)

1. **Canonical Renewal Calculation Engine (`renewalBilling.ts`):**
   - **Canonical Next Renewal Period (`calculateNextRenewalPeriod`):** Computes exact end-exclusive `[periodStart, periodEnd)` coverage period based on billing anchor types (`ANNIVERSARY`, `FIRST_OF_MONTH`, `CALENDAR_MONTH`, `CUSTOM`, `CUSTOM_FIRST_PERIOD`).
   - **Month-End Date & Leap Year Preservation:** Preserves 31st month-end anniversary dates across shorter months (e.g., Jan 31 -> Feb 28 -> Mar 31) and leap years (Feb 29).
   - **Strict Zero Setup Fee Invariant:** Prohibits setup fee line items on subscription renewals (setup fee is strictly 0 PKR).
   - **Multi-Branch Recurring Add-On:** Computes extra branches at contracted unit rates (monthly unit price or 12x unit price for annual agreements).
   - **Authorized Renewal Discounts & Tax:** Supports explicit renewal discounts and sales tax policies without cross-contamination.

2. **Preview & Generate Renewal Invoice Modal (`GenerateRenewalInvoiceModal.tsx`):**
   - Accessible from the **Subscription Register** table row actions, **Renewals & Billing Calendar** cards, and **Subscription Detail Drawer**.
   - Displays live reactive invoice preview, line item breakdown, next coverage range, and zero setup fee invariant notice.
   - **Natural Billing Identity Protection:** Checks for existing invoices covering the same period; if already billed, disables issuance with deep link to existing invoice.
   - **Customer Advance Credit Application:** Allows applying unapplied advance credit to the issued renewal invoice without creating duplicate cash or bank entries.

3. **Batch Renewal Billing Simulator (`BatchRenewalBillingModal.tsx`):**
   - Allows administrators to simulate scheduled renewal billing runs across all eligible salons expiring within configurable horizons (3, 7, 14, 30 days; default 7 days).
   - Automatically skips already billed, cancelled, or suspended salons.
   - Issues canonical renewal invoices in one atomic operation with full audit trail logging.

4. **Hardened Reducer Financial Invariants:**
   - Strengthened `ISSUE_INVOICE` natural billing identity check covering both `MONTHLY_RENEWAL` and `ANNUAL_SUBSCRIPTION` purposes.
   - Strengthened `APPLY_ADVANCE_TO_INVOICE` to advance subscription period when next-period renewal invoice is fully settled.
   - Prohibits premature subscription extension: issuing an invoice does NOT mark it paid or extend entitlement.

5. **330 Automated Unit & Integration Tests (100% Pass Rate):**
   - 330/330 passing tests in `src/test/financialEngine.test.ts` covering 17 new tests (tests 314–330).

---

## Features Implemented in Batch 6C.1 (Subscription Lifecycle & Access Controls)

1. **Canonical Subscription Lifecycle Command (`MANAGE_SUBSCRIPTION_LIFECYCLE`):**
   - Implemented in `src/store/platformReducer.ts` supporting 7 typed lifecycle actions:
     - `GRANT_GRACE`: Grants or extends grace period deadline (+3, +5, +7, +14 days or custom ISO date); reactivates suspended tenant access; rejects past dates relative to simulation date.
     - `SET_PAST_DUE`: Explicitly marks subscription as past due with mandatory audit explanation.
     - `TOGGLE_HOLD`: Sets or releases manual protection hold (`manualHold: true/false`); shields subscription from automated grace-period suspension during `EVALUATE_SUBSCRIPTION_LIFECYCLE`.
     - `SUSPEND`: Halts salon software access with non-empty reason; sets `suspendedAt` and `suspensionReason`; excludes salon from active MRR; preserves 100% of historical invoices, payments, and ledger balances.
     - `REACTIVATE`: Restores active status; enforces strict authorized administrative override (`authorizedOverride: true`) if unpaid overdue invoices exist; logs override authorization details.
     - `CANCEL`: Permanently terminates subscription agreement with mandatory "CANCEL" confirmation text match and reason; routes contracted run-rate to Lost MRR (churn); strictly preserves invoices and ledgers; blocks subsequent lifecycle mutations.
     - `CHANGE_BILLING_CYCLE`: Seamlessly switches commercial billing cycle (`MONTHLY` vs `ANNUAL`) with audit history; rejects changes on cancelled subscriptions.

2. **Interactive Subscription Lifecycle Modal (`SubscriptionLifecycleModal.tsx`):**
   - Accessible across the SaaS Portal:
     - **Subscription Register (`/subscriptions`):** Table row action button with `RefreshCw` icon.
     - **Subscription Detail Drawer (`SubscriptionDetailDrawer.tsx`):** Dedicated "Lifecycle & Access Controls" card with live action buttons.
     - **Salon Client Profile (`/tenants/:tenantId`):** "Subscription & Contract" tab lifecycle card and header action button.
   - Dynamic UI supporting grace duration presets, custom date picker, manual hold switches, overdue arrears warnings with authorized exception checkbox, irreversible cancel safety input, and operator audit signature (`Super Administrator`).

3. **Batch Renewal Partial Failure Isolation (`BatchRenewalBillingModal.tsx`):**
   - Individual salon failure handling ensuring partial progress in batch runs; displays informative partial-failure summary with specific salon names and rejection reasons.

4. **346 Automated Unit & Integration Tests (100% Pass Rate):**
   - 346/346 passing tests in `src/test/financialEngine.test.ts` covering 16 new tests (tests 331–346).

---

## Features Implemented in Batch 6C.2 (Subscription Upgrade, Downgrade & Contract Changes)

1. **Lifecycle Inconsistencies Audited & Hardened:**
   - `GRANT_GRACE`: Rejects attempts to grant grace to a suspended subscription unless explicit `authorizedOverride: true` is provided, preventing silent circumvention of manual suspensions.
   - `REACTIVATE`: Enforces coverage validity check; if coverage has expired relative to simulation date without grace, requires `authorizedOverride: true`. Also enforces overdue invoice authorization.
   - `CHANGE_BILLING_CYCLE`: Requires a mandatory commercial reason, rejects identical billing cycles, and strictly preserves contracted pricing, billing dates, and existing historical invoices.

2. **Canonical Plan Change Engine (`planChange.ts`):**
   - Pure functional `calculatePlanChangePreview`:
     - Compares current vs target commercial plans (`BASIC`, `STANDARD`, `PRO`).
     - Evaluates 20-feature entitlements (added modules highlighted in green, de-provisioned modules in amber).
     - Computes monthly base and total run-rate differences including extra branch add-on pricing.
     - Supports `IMMEDIATE` (effective today with mid-cycle proration) and `NEXT_RENEWAL` (scheduled for period end) timing.
     - End-exclusive mid-cycle proration using `prorateDailyPaisa(monthlyDifferencePaisa, daysRemaining, totalDaysInPeriod)`.
     - Strictly enforces the **Zero Setup Fee Invariant**: one-time setup fee is never repeated or charged on plan upgrades/downgrades.
     - Enforces **Basic Plan Branch Quota**: rejects downgrades to Basic tier if a salon operates more than 1 branch (`branchesCount > 1`).

3. **Financial Proration & Adjustment Mechanics in State Reducer:**
   - `CHANGE_SUBSCRIPTION_PLAN`:
     - **Immediate Upgrade:** Generates mid-cycle `ADJUSTMENT` invoice for the prorated amount with `SETUP_FEE = 0`, updates subscription and tenant contracted terms, and updates contracted MRR.
     - **Immediate Downgrade:** Deposits the prorated credit for unused high-tier service into the salon's Customer Advance liability account (`customerAdvances[tenantId]`) via a `DEPOSIT` entry, preventing negative receivables.
     - **Scheduled at Renewal:** Preserves current billing terms and period, sets `scheduledPlanCode`, `scheduledPlanVersionId`, `scheduledExtraBranches`, and `scheduledEffectiveDate` on the subscription, and issues zero mid-cycle invoices.
   - `CANCEL_SCHEDULED_PLAN_CHANGE`: Clears scheduled plan change parameters and logs a structured audit event.
   - **Renewal Billing Integration:** `calculateRenewalInvoicePreview` and `findDueRenewalSubscriptions` automatically detect and honor scheduled plan upgrades/downgrades when forecasting or generating upcoming renewal invoices at period boundary.

4. **Interactive Plan Change UI Modal (`PlanChangeModal.tsx`):**
   - Accessible across all primary subscription surfaces:
     - **Subscription Register (`/subscriptions`):** Table row action button with `SlidersHorizontal` icon.
     - **Subscription Detail Drawer (`SubscriptionDetailDrawer.tsx`):** Dedicated "Upgrade / Downgrade" button in actions footer and active scheduled plan change banner.
     - **Salon Client Profile (`/tenants/:tenantId`):** "Change Plan" header button, "Upgrade / Downgrade Plan" button in Contract tab, and scheduled change card.
   - Live plan tier selector cards with pricing and upgrade/downgrade badges, Basic branch quota warnings, extra branch counter controls, commercial run-rate comparison, feature diff pill badges, timing selector with live proration preview, mandatory reason input, and executive override controls for suspended subscriptions.

5. **360 Automated Unit & Integration Tests (100% Pass Rate):**
   - 360/360 passing tests in `src/test/financialEngine.test.ts` covering 14 new tests (tests 347–360).

---

## Features Implemented in Batch 7A (Professional Invoice Center & Invoice Details)

1. **Plan Change Audits & Financial Invariant Fixes:**
   - **Unfunded Downgrade Advance Prevention:** When a subscription downgrades mid-cycle immediately, any prorated credit first offsets any outstanding balance on the current period's invoice (via a formal Credit Note), reducing receivables. Only excess credit funded by actual cash paid is deposited to Customer Advance (Khata).
   - **Annual Term Proration Accuracy:** Fixed annual mid-cycle proration in `planChange.ts` to compute the term difference across all 12 months (`termDifferencePaisa = monthlyDifferencePaisa * 12`), eliminating the 1/12th under-billing defect.
   - **Scheduled Plan Activation at Renewal:** When a subscription coverage period advances to the next renewal period (via `APPLY_ADVANCE_TO_INVOICE`, `VERIFY_PAYMENT_PROOF`, or `evaluateSubscriptionLifecycleInternal`), any scheduled plan code, version, and extra branches activate automatically onto the subscription and tenant contract snapshots, clearing the scheduled fields and logging an audit event.

2. **Master Invoice Center (`/billing/invoices`):**
   - Replaced placeholder with full functional Invoice Center.
   - **4 Signature Velvet KPI Cards:** Total Invoiced Amount, Cleared Collections (with efficiency %), Outstanding Receivables, and Overdue Receivables.
   - **Search & Multi-Filter Suite:** Search by Invoice #, salon name, or slug; status tabs (`ALL`, `PAID`, `PARTIALLY_PAID`, `UNPAID`, `OVERDUE`, `VOIDED`); purpose dropdown (`MONTHLY_RENEWAL`, `ANNUAL_SUBSCRIPTION`, `FIRST_INVOICE`, `ADJUSTMENT`, `SETUP_FEE`); date range presets (`All Time`, `This Month`, `Last 30 Days`, `Last 90 Days`); and reset button.
   - **High-Density Responsive Invoices Table:** Sortable by Issue Date, Invoice #, Total Amount, Outstanding, and Due Date. Displays invoice numbers, client names, purpose badges, coverage dates, totals, settlement progress, and status badges.
   - **Mobile Tile View:** Clean, readable card layout for viewport widths $< 768px$.

3. **Slide-Over Invoice Detail Drawer (`InvoiceDetailDrawer.tsx`):**
   - Detailed breakdown accessible by clicking any table row or action button.
   - Salon Client Profile card with link to `/tenants/:tenantId`.
   - Invoicing Dates & Coverage terms (Issue date, due date, coverage days, plan tier).
   - Itemized Commercial Lines table (Setup fee, subscription charge, extra branches, adjustment).
   - Commercial Totals, Discounts & Tax section with settlement progress bar.
   - Settlement Allocations & Applied Credit Notes section with receipt numbers and receiving accounts.
   - Forensic Contract Snapshot & Audit Event history.

4. **Professional Print Invoice Modal (`PrintInvoiceModal.tsx`):**
   - Branded corporate printable tax invoice with iSysware header, NTN registration, and official styling.
   - Billed To client information with branch address and contact details.
   - Full line item breakdown, financial summary, and bank settlement instructions (Meezan Bank, HBL).
   - Print media CSS (`@media print`) enabling seamless browser printing and PDF generation without web navigation chrome.

5. **370 Automated Unit & Integration Tests (100% Pass Rate):**
   - 370/370 passing tests in `src/test/financialEngine.test.ts` covering 10 new tests (tests 361–370).

---

## Features Implemented in Batch 7B.1 (Payment Collection & Receipts)

1. **Printable Invoice Corporate Audit:**
   - Audited `PrintInvoiceModal.tsx` and removed unverified/hardcoded NTN registration and fake bank account numbers.
   - Dynamically renders active settlement accounts (`state.accounts.filter(a => a.isActive && (a.type === 'BANK' || a.type === 'JAZZCASH' || a.type === 'EASYPAISA'))`).
   - Safe company details fallback: `NTN / Tax Registration: Registered SaaS Operator | support@salonsys.pk`.

2. **Functional Payment Collection Directory (`/billing/payments`):**
   - Replaced placeholder route at `/billing/payments` with full functional `PaymentsDirectoryPage.tsx`.
   - **4 Rose Velvet Glassmorphic KPI Cards:**
     - **Total Cleared Collections:** `selectClearedCollectionsPaisa(state)` (settled collections across all accounts).
     - **Collections This Month:** `selectClearedCollectionsInPeriodPaisa(state, currentMonthStart, currentMonthEnd)`.
     - **Pending Uncleared Float:** Total unverified payments awaiting bank verification (`status === 'PENDING_CLEARANCE'`).
     - **Customer Advance Liabilities:** `selectUnappliedAdvancesPaisa(state)` (customer khata prepayments).
   - **Multi-Filter Toolbar:** Search by receipt #, reference #, client name, or slug; Status tabs (`ALL`, `CLEARED`, `PENDING_CLEARANCE`, `REVERSED`); Receiving Account filter; Salon Client filter; Date filter (`This Month`, `Last 30 Days`, `Last 90 Days`); and reset controls.
   - **High-Density Table & Mobile Responsive Cards:** Displays Receipt #, payment date, salon client, receiving account, method, allocation target (Invoice #, Customer Advance, or Uncleared Float), amount in PKR, clearance status badge, and receipt voucher drawer modal.

3. **Interactive Payment Collection Modal (`ReceivePaymentModal.tsx`):**
   - **Client & Destination Selector:** Choose any salon client; select between "Settle Open Invoice" (shows open invoices with balances due) or "Customer Advance (Khata Deposit)".
   - **Multi-Method Support:** Cash Counter, Bank Transfer (IBFT/RTGS), Mobile Wallets (JazzCash/Easypaisa), and Cheque.
   - **Full, Partial & Surplus Advance Allocation:**
     - Allocates up to invoice outstanding balance.
     - Automatically calculates and routes any excess surplus payment directly to Customer Advance Khata (`RECORD_ADVANCE`) without over-allocating invoices.
   - **Account-Scoped Reference Uniqueness:** Enforces uniqueness of reference/cheque numbers per receiving account for non-cash transactions.
   - **Uncleared Float Invariant:** Supports `PENDING_CLEARANCE` without touching account balances or settling invoices until verified.
   - **Atomic Ledger Posting:** Dispatches canonical `RECORD_PAYMENT` with double-entry debit `AccountLedgerEntry`, preserving 100% ledger reconciliation.

4. **Wired Surfaces:**
   - Added "Receive Payment" action button in `InvoiceDetailDrawer.tsx` when `invoice.outstandingPaisa > 0`.
   - Added "Record Payment" action button in `TenantDetailPage.tsx` under the Payments & Receipts tab.
   - Marked `/billing/payments` as implemented in `src/routes/navigation.ts`.

---

## Features Implemented in Batch 7B.2 (Payment Proof Verification Desk)

1. **Functional Payment Proofs Directory (`/billing/proofs`):**
   - Replaced route placeholder at `/billing/proofs` with full functional `PaymentProofsDirectoryPage.tsx`.
   - **4 Rose Velvet Glassmorphic KPI Cards:**
     - **Pending Queue:** Real-time count of submissions requiring verification (`selectPendingProofsCount`).
     - **Verified & Credited:** Count and cumulative amount of successfully verified and deposited bank receipts.
     - **Rejected Submissions:** Count of declined submissions with non-destructive audit history.
     - **Verification Pass Rate:** Verified submissions divided by total decided proofs.
   - **Multi-Filter Toolbar:** Search by proof ID, reference #, client name, or slug; Status tabs (`ALL`, `PENDING_VERIFICATION`, `VERIFIED`, `REJECTED`); Claimed Bank filter; Salon Client filter; and reset controls.
   - **High-Density Table & Mobile Responsive Cards:** Displays Submission ID, date, salon client, claimed bank & account, reference #, claimed amount in PKR, status badge with reviewer attribution, and Review / View button.

2. **Split-Screen Proof Review & Inspection Modal (`PaymentProofReviewModal.tsx`):**
   - **Left Pane (Bank Transfer Slip Inspection):**
     - Interactive document preview with Zoom controls (50% to 250% in 25% increments), Rotation (90° clockwise), and 1-click Reset (100% / 0°).
     - Realistic High-Fidelity Bank Voucher fallback component rendered when external slip image fails or is unavailable.
     - Claimed metadata card displaying claimed deposit amount, claimed bank, transaction reference, and submission timestamp.
   - **Right Pane (Verification & Allocation Desk):**
     - Salon client payer information and current outstanding balance / Khata balance.
     - **Live Automated Invoice Allocation Preview:** Lists tenant's unpaid invoices in due-date order with amounts that will settle upon approval, or displays Customer Advance Khata surplus routing.
     - **Duplicate Reference Warning Banner:** Detects if the reference number is already recorded in the target receiving account.
     - **Deposit Receiving Account Selector:** Dropdown of active accounts (`state.accounts.filter(a => a.isActive)`).
     - **Approve Workflow:** Dispatches canonical `VERIFY_PAYMENT_PROOF` to debit selected receiving account, create single `DEBIT` `AccountLedgerEntry`, settle open invoices, credit excess to Customer Advance, and extend subscription if renewal invoice is cleared.
     - **Reject Workflow:** Expandable rejection drawer with preset quick buttons ("Reference not found in bank portal", "Amount mismatch", "Illegible receipt", "Duplicate submission") and custom explanation input. Dispatches canonical `REJECT_PAYMENT_PROOF` leaving ledger, accounts, and invoices 100% untouched.

3. **Cross-Surface Synchronization & Navigation:**
   - Proof Verified badge in `PaymentsDirectoryPage.tsx` and `TenantDetailPage.tsx`.
   - Real-time sidebar navigation badge counter for "Payment Proofs" via `selectPendingProofsCount`.
   - Marked `/billing/proofs` as implemented in `src/routes/navigation.ts`.

4. **392 Automated Unit & Integration Tests (100% Pass Rate):**
   - 392/392 passing tests in `src/test/financialEngine.test.ts` covering 8 new tests (tests 385–392).

---

## Features Implemented in Batch 7C.1 (Receivables & Outstanding Management)

1. **Functional Receivables Management Page (`/billing/receivables`):**
   - Mounted `ReceivablesManagementPage.tsx` at `/billing/receivables` and marked `isImplemented: true` in `navigation.ts`.
   - **4 Rose Velvet Glassmorphic KPI Cards:**
     - **Total Outstanding Receivables:** Active unpaid invoice balances across all clients (`selectOutstandingReceivablesPaisa`).
     - **Overdue Amount (Past Due):** Balance of invoices with `dueDate < currentDate` (`selectOverdueReceivablesPaisa`).
     - **Current (Not Yet Due):** Active balances within payment terms.
     - **Collection Rate:** Overall collection efficiency percentage (`(Invoiced - Outstanding) / Invoiced * 100`).

2. **Interactive Aging Schedule Distribution Bar & Buckets:**
   - Canonical 5-tier aging engine (`receivablesAging.ts`):
     - **Current:** Due today or in future.
     - **1–30 Days Past Due:** Overdue by 1–30 calendar days.
     - **31–60 Days Past Due:** Overdue by 31–60 calendar days.
     - **61–90 Days Past Due:** Overdue by 61–90 calendar days.
     - **90+ Days Past Due:** Overdue by 91+ calendar days.
   - Multi-segment proportional progress bar with color-coded segments (Emerald, Amber, Orange, Rose, Velvet).
   - 5 interactive filter cards displaying count and amount; clicking any card filters the view.

3. **Dual View Modes (Client Portfolio vs Detailed Invoices):**
   - **By Salon Client:** Aggregates total invoiced, total collected, available Customer Advance (Khata), net outstanding, overdue balance, oldest due date, and primary aging classification. Includes "View Dues", "Receive Payment", and "Client Profile" actions.
   - **By Open Invoice:** High-density schedule showing invoice #, purpose, client, issue date, due date, days overdue, invoice total, paid amount, and net balance due.

4. **Client Dues Detail Drawer (`ClientDuesDetailDrawer.tsx`):**
   - Slide-over drawer presenting comprehensive salon accounts receivable profile.
   - Salon owner contacts (name, phone, email).
   - Itemized open invoices with balance due, aging classification, and direct payment buttons.
   - Available Customer Advance (Khata) notification with 1-click advance application trigger.
   - Complete payment and allocation history for the salon client.

5. **Cross-Surface Navigation:**
   - Seamlessly integrated with `InvoiceDetailDrawer` (details, line items, print).
   - Pre-fills `ReceivePaymentModal` with client and invoice parameters.
   - Deep links to Client Profile (`/tenants/:tenantId`) and Invoice Center.

6. **400 Automated Unit & Integration Tests (100% Pass Rate):**
   - 400/400 passing tests in `src/test/financialEngine.test.ts` covering 8 new tests (tests 393–400).

---

## Features Implemented in Batch 7C.2A (Credit Notes & Invoice Adjustments)

1. **Strict Accounting Audit & Separation of Rates:**
   - **Cash Collection Rate:** `clearedCollections / totalInvoiced * 100` (tracks actual cash received).
   - **Invoice Settlement Rate:** `(totalInvoiced - totalOutstanding) / totalInvoiced * 100` (includes cash payments and non-cash credit note adjustments).
   - Unapplied customer advance balances (Khata) are strictly excluded from open receivables and aging schedules.

2. **Interactive Credit Note Modal (`ApplyCreditNoteModal.tsx`):**
   - Rose Velvet styling with real-time financial impact projections.
   - **Full Credit Note:** 1-click waiver settling 100% of remaining invoice balance.
   - **Partial Adjustment:** Quick percentage chips (25%, 50%, 75%, Max) or custom PKR numeric inputs.
   - **Mandatory Justification Reason:** Selection from commercial presets with optional audit note, or custom justification (minimum 5 characters).
   - **Simulated Authorized Approver:** Attribution to Super Administrator, Finance Controller, Senior Billing & Audit Officer, or Head of Customer Accounts.
   - **Compliance Confirmation:** Explicit legal and accounting authorization checkbox.

3. **Canonical Reducer Invariants (`APPLY_CREDIT_NOTE`):**
   - Reduces `targetInvoice.outstandingPaisa` and `targetInvoice.totalPaisa` by exact adjustment amount.
   - Automatically transitions status to `PAID` if remaining balance reaches PKR 0.
   - Generates sequential credit note reference: `CN-2026-XXXX`.
   - Records invoice payment allocation with `sourceType: 'CREDIT_NOTE'`.
   - Records forensic platform audit event (`action: 'CREDIT_NOTE_APPLIED'`).
   - **Strict Zero Cash Movement Invariant:** Zero bank account debits/credits and zero ledger entries.
   - **Settled Invoice Protection:** Strictly rejects issuing credit notes to fully paid invoices (`outstandingPaisa <= 0`).

4. **Multi-Surface Integration:**
   - **`InvoiceDetailDrawer`:** "Issue Credit Note" button in footer; applied credit notes listed in allocation section; reactive state updating.
   - **`ReceivablesManagementPage`:** KPI 4 updated to clearly display Cash Collection Rate alongside Invoice Settlement Rate; "Credit Note" button in "By Open Invoice" table; modal mounted.
   - **`ClientDuesDetailDrawer`:** Credit adjustment lines rendered on invoice cards; "Credit / Adjust" action button; modal mounted.
   - **`TenantDetailPage`:** Invoices tab displays credit note badges (`CN-2026-XXXX`), adjusted total amounts, and detail navigation.

5. **408 Automated Unit & Integration Tests (100% Pass Rate):**
   - 408/408 passing tests in `src/test/financialEngine.test.ts` covering 8 new tests (tests 401–408).

---

## Features Implemented in Batch 7C.2B (Refunds, Reversals & Financial Reconciliation)

1. **Interactive Refund Modal (`IssueRefundModal.tsx`):**
   - Full vs Partial refund toggle with quick percentage buttons (25%, 50%, 75%, Max).
   - Dynamic payout source account picker with live balance validation (checks insufficient account liquidity).
   - Real-time financial impact projections: cash disbursement, source account balance deduction, and receivable restoration.
   - Mandatory justification reason with commercial presets, custom text note, authorized approver selector, and legal confirmation checkbox.
   - Sequential `REF-2026-XXXX` reference generator.

2. **Interactive Payment Reversal Modal (`ReversePaymentModal.tsx`):**
   - 100% cancellation modal for cleared payments (e.g. chargeback, bounced cheque).
   - Summarizes salon payer, receipt number, payment date, receiving account to be credited/debited.
   - Forensic impact notice warning of downstream invoice and customer advance unwinding.
   - Reversal reason presets, approver selector, confirmation checkbox, and status updates to `REVERSED`.

3. **Canonical Reducer Invariants (`RECORD_REFUND` & `REVERSE_TRANSACTION`):**
   - **Double-Entry Reconciliation:** Posts approved refunds as `CREDIT` entries in asset accounts, decrements `account.balancePaisa`, and reconciles with 0 discrepancy (`verifyLedgerReconciliation`).
   - **Credit Note Safeguard:** Strictly blocks cash refunds against invoices with zero cash payments (`paidAmountPaisa <= 0`); non-cash credit notes can never be refunded in cash.
   - **Over-Refund Protection:** Strictly rejects refunds exceeding payment or invoice balances, negative/zero amounts, and accounts with insufficient funds.
   - **Accurate Downstream Unwinding:** Automatically unwinds invoice allocations, restores open receivables (`status: 'OVERDUE'` or `'PARTIALLY_PAID'`), and decrements customer advance liabilities for advance refunds.

4. **Multi-Surface UI Synchronization:**
   - **`InvoiceDetailDrawer.tsx`:** "Issue Refund" button rendered when `paidAmountPaisa > 0`, Section 5 itemizes disbursed refunds with `REF-2026-XXXX`, modal mounted.
   - **`PaymentsDirectoryPage.tsx`:** Action column quick "Refund" and "Reverse" buttons, payment receipt modal displays refund summary and reversal metadata, modals mounted.
   - **`ClientDuesDetailDrawer.tsx`:** Invoices show applied refund lines, payment rows show `REVERSED` or `Refunded PKR XXX` badges.
   - **`TenantDetailPage.tsx`:** Invoices tab displays `REF: REF-2026-XXXX` badges, Payments tab displays refund badges.

5. **416 Automated Unit & Integration Tests (100% Pass Rate):**
   - 416/416 passing tests in `src/test/financialEngine.test.ts` covering 8 new tests (tests 409–416).

---

## Features Implemented in Batch 8A (Complete Client Ledger / Khata)

1. **Client Ledger & Khata Calculation Engine (`clientLedger.ts`):**
   - Strict adherence to SaaS accounting invariants: Accounts Receivable (client debt) and Customer Advance Khata (prepayments on deposit) are independent sub-ledgers and strictly **never silently netted**.
   - Chronological Debit/Credit transaction log with running balance calculation.
   - Intelligent same-date transaction ordering (Invoices & Advance Deposits → Payment Receipts & Consumptions → Credit Notes → Reversals & Refunds).
   - Reversal vs Refund behavior: Payment reversals (`REVERSE_TRANSACTION`) create a Debit entry restoring valid invoice receivables, while legitimate customer refunds (`RECORD_REFUND`) disburse cash without creating false customer debt.
   - Comprehensive reconciliation check (`reconcileAllClientLedgers`) verifying 100% agreement against invoice outstanding, cleared collections, credit notes, and customer advances with 0 paisa discrepancy across all seed tenants.

2. **Client Ledgers & Khata Page (`ClientLedgersPage.tsx` mounted at `/finance/client-ledgers`):**
   - Replaced route placeholder with fully functional double-entry client ledger desk.
   - Client selector toolbar with search, quick tenant summary, and deep links to Client Profile, Invoices, and Receivables.
   - 4 Signature Rose Velvet Hero KPI Cards: Accounts Receivable Due, Unapplied Customer Advance (Khata), Cleared Collections, and Credit Notes Applied.
   - SaaS Compliance & Reconciliation Banner verifying 0 paisa discrepancy.
   - Sub-ledger tabs: Combined Khata, Accounts Receivable Ledger, Customer Advance Khata.
   - Date range filters: All Time, This Month, Last 30 Days, Last 90 Days, Custom Date Range.
   - Real-time search, chronological sorting (newest/oldest), high-density transaction table with Debit/Credit columns, running balances, and action links.

3. **Printable Client Statement Voucher Modal (`PrintClientStatementModal.tsx`):**
   - Formal client statement layout with iSysware corporate header, NTN, client bill-to, and plan tier.
   - Segregated summary cards: Accounts Receivable Dues vs Unapplied Customer Advance (held on deposit).
   - Itemized chronological transaction table with Debit, Credit, and Running Balance.
   - Official bank settlement details (bank name, account title, masked IBAN, payment instructions).
   - Authorized Signatory signoff block and 1-click `window.print()` trigger.

4. **Multi-Surface Navigation & Deep Linking:**
   - `navigation.ts`: `client-ledgers` route active with `isImplemented: true`.
   - `TenantDetailPage.tsx`: Deep-link buttons to `/finance/client-ledgers?tenantId=...` in Quick Ledger Summary (Tab 1) and Payments & Advances (Tab 5).
   - `ClientDuesDetailDrawer.tsx`: Direct "Khata Ledger" button in header navigating to client statement.

5. **424 Automated Unit & Integration Tests (100% Pass Rate):**
   - 424/424 passing tests in `src/test/financialEngine.test.ts` covering 8 new tests (tests 417–424).

---

## Features Implemented in Batch 8B (Payment Accounts, Ledgers & Fund Transfers)

1. **Audited Corporate Statement & Active Bank Configuration:**
   - Audited `PrintClientStatementModal.tsx` to eliminate unverified NTN and sales tax registrations.
   - Dynamic account settlement referencing active bank and wallet accounts from configured platform state instead of static placeholders.

2. **Payment Accounts Master (`PaymentAccountsPage.tsx` mounted at `/finance/accounts`):**
   - 4 Signature Rose Velvet Hero KPI Cards: Total Liquid Assets, Bank Deposits, Digital Wallets, and Petty Cash on Hand.
   - Dual View switcher: Responsive Grid cards view and High-Density Table view.
   - Double-Entry Asset Ledger Reconciliation Banner displaying continuous 0 paisa discrepancy validation across all accounts.
   - Multi-filter toolbar (Account Type, Status tabs: Active/Inactive/All, and live Search).
   - Dedicated action modals: `TransferFundsModal.tsx`, `AccountFormModal.tsx` (Add & Edit), and `DeactivateAccountModal.tsx`.

3. **Internal Account-to-Account Fund Transfers (`TRANSFER_ACCOUNTS`):**
   - True non-revenue, non-expense, non-collection asset rebalancing.
   - Debits the destination asset account and credits the source asset account by the exact same amount.
   - Net change to company liquid cash: **PKR 0.00**.
   - Net change to recognized subscription revenue: **PKR 0.00**.
   - Both double-entry ledger entries linked via a shared `transferId` for immutable audit traceability.
   - Quick percentage buttons (25%, 50%, Max) and live before/after balance projection.

4. **Account Transactions & Running Ledgers (`AccountTransactionsPage.tsx` mounted at `/finance/transactions`):**
   - Account selection tab bar with URL state synchronization (`?accountId=...`).
   - 4 Dynamic KPI Cards: Period Inflows (Debits), Period Outflows (Credits), Net Cash Flow, and Closing Balance.
   - Real-time search, transaction direction filter (All / Money In / Money Out), reference type filter (Collections, Proofs, Advances, Refunds, Reversals, Transfers), and date range presets.
   - Chronological double-entry transaction ledger with color-coded Debits (+), Credits (-), and running balances.

5. **Financial Integrity & Safeguards:**
   - Account balance protection: direct modification of `balancePaisa` through account editing forms is strictly prevented.
   - Business continuity protection: deactivating the last active bank account is strictly prevented to safeguard subscription settlement.
   - Validation against negative balances, inactive accounts, same-account transfers, and non-numeric inputs.

6. **432 Automated Unit & Integration Tests (100% Pass Rate):**
   - 432/432 passing tests in `src/test/financialEngine.test.ts` covering 8 new tests (tests 425–432).

---

## Features Implemented in Batch 8C (Company Expenses & Financial Adjustments)

1. **Company Expenses Management Hub (`CompanyExpensesPage.tsx` mounted at `/finance/expenses`):**
   - 4 Signature Rose Velvet Hero KPI Cards: Recognized Expenses (P&L Accrual), Cash Disbursed (Paid Outflows), Accrued Payables (Unpaid Balance Sheet Liabilities), and Top Spending Area.
   - Categorical distribution strip displaying live percentages and PKR volume per category.
   - Double-entry asset account reconciliation banner with live 0 paisa variance status.
   - Multi-filter suite: Search, Category dropdown, Status tabs (`ALL`, `PAID`, `PARTIALLY_PAID`, `APPROVED`, `DRAFT`, `REVERSED`), Paying Account filter, Date presets (All Time, This Month, Last 30 Days, Last 90 Days, Custom), and Multi-field Sorting.
   - High-density table (`.platform-records`) with itemized columns and quick action triggers.

2. **Accrual Recognition vs Cash Disbursements vs Liabilities:**
   - **Accrual Recognition:** Approved and paid expenses are recognized as effective SaaS operating costs in `selectCompanyExpensesPaisa`.
   - **Cash Disbursed:** Cash outflows reduce the selected liquid asset account exactly once with an immutable `CREDIT` `AccountLedgerEntry`.
   - **Accrued Payables:** Approved unpaid expenses (`status: 'APPROVED'` or `'PARTIALLY_PAID'`) represent short-term liabilities without prematurely deducting cash balances.
   - **Drafts:** Staged review records (`status: 'DRAFT'`) produce zero financial impact until approved.

3. **Complete Workflow Actions:**
   - `CREATE_EXPENSE`: Creates draft, approved unpaid liability, or immediately disbursed payment.
   - `UPDATE_EXPENSE_DRAFT`: Allows editing draft/unpaid fields while locking paid expenses against direct mutation.
   - `APPROVE_EXPENSE`: Transitions draft expenses to approved operating liabilities with audit timestamp.
   - `PAY_EXPENSE`: Disburses full or partial payments towards approved liabilities, enforcing account liquidity checks.
   - `REVERSE_EXPENSE`: Safely cancels an expense and automatically restores disbursed funds back to liquid accounts via offsetting `DEBIT` `AccountLedgerEntry` records.

4. **Printable Expense Payment Voucher (`PrintExpenseVoucherModal.tsx`):**
   - Official voucher format utilizing verified corporate identity:
     `iSysware Technologies (Pvt) Ltd`, `National Software Technology Park, H-12, Islamabad, Pakistan`, `support@salonsys.pk`.
   - Details payee, cost category, description, gross incurred amount, cash disbursed, remaining balance due, paying account, and dual signature blocks.

5. **440 Automated Unit & Integration Tests (100% Pass Rate):**
   - 440/440 passing tests in `src/test/financialEngine.test.ts` covering 8 new tests (tests 433–440).

---

## Features Implemented in Batch 8.5 (Chart of Accounts, General Ledger & Trial Balance)

1. **Enterprise Chart of Accounts (`/finance/chart-of-accounts`):**
   - 24 standardized system accounts across 5 root categories: Assets (1000s), Liabilities (2000s), Equity (3000s), Revenue (4000s), and Operating Expenses (5000s).
   - Protected system control accounts (`1100 Accounts Receivable`, `2010 Accounts Payable`, `2020 Customer Advances`, `3010 Contributed Capital`, etc.) with immutable code locks and deactivation safeguards.
   - Custom GL account creation and management via `CREATE_GL_ACCOUNT` and `UPDATE_GL_ACCOUNT` store actions and `AddGLAccountModal.tsx`.

2. **Balanced Double-Entry General Journal & General Ledger (`/finance/general-ledger`):**
   - Pure calculation engine (`generalLedger.ts`) generating 100% balanced journal entries (`sum(debits) === sum(credits)`) across all canonical transactions: invoices, cleared collections, Khata advance applications, credit notes, sales returns & client refunds, advance refunds, operating expenses, and internal transfers.
   - Chronological general ledger with opposing counter-party account attribution, source transaction links, and sequential running balance calculation.
   - Live control accounts reconciliation indicator confirming 0 paisa variance against operational sub-ledgers.

3. **General Trial Balance & Sub-Ledger Control Reconciliation (`/finance/trial-balance`):**
   - Double-entry Trial Balance sheet verifying mathematical symmetry across all debit and credit balances with exact 0 paisa variance.
   - Comprehensive control account reconciliation audit suite actively validating:
     1. Liquid Cash & Bank Accounts (`1010-1050`) === `selectTotalAccountBalancesPaisa`
     2. Accounts Receivable (`1100`) === `selectOutstandingReceivablesPaisa`
     3. Customer Advances & Khata (`2020`) === `selectUnappliedAdvancesPaisa`
     4. Accounts Payable (`2010`) === `selectUnpaidExpenseLiabilitiesPaisa`
     5. Trial Balance Double-Entry Symmetry: Debits === Credits (0.00 PKR variance)
   - Printable official Trial Balance statement (`PrintTrialBalanceModal.tsx`) with verified corporate header and double-underline balance sheet grand totals.

4. **449 Automated Unit & Integration Tests (100% Pass Rate):**
   - 449/449 passing tests in `src/test/financialEngine.test.ts` covering 9 new tests (tests 441–449).

---

## Features Implemented in Batch 9A (Professional Business & Financial Reporting)

1. **Reports & Analytics Center Hub (`/reports`):**
   - Master executive hub with 4 top KPI cards (Recognized Income, Cash Flow, Fleet MRR, Outstanding AR).
   - 6 Interactive Report Navigation Cards with live metric previews, purpose badges, and deep-link routing:
     1. Income & Expense Overview (`/reports/income-expense`)
     2. Detailed Income Report (`/reports/detailed-income`)
     3. Detailed Expense Report (`/reports/detailed-expenses`)
     4. Operating Profit & Loss (`/reports/profit-loss`)
     5. Salon Growth & Status Report (`/reports/salon-growth`)
     6. Outstanding & Receivables Aging Report (`/reports/receivables-aging`)

2. **6 Dedicated Enterprise Report Views:**
   - **Report 1: Income & Expense Overview (`/reports/income-expense`):** Accrual recognized revenue vs operating expenses vs operating profit; liquid cash collected vs disbursed vs net cash flow; monthly trajectory breakdown and comparison.
   - **Report 2: Detailed Income Report (`/reports/detailed-income`):** Client-wise and invoice-wise income audit; subscription portions, setup fees, extra branch add-ons, discounts, and sales tax liabilities; cash paid, advances applied, credit notes, and outstanding balances; multi-filter suite (Salon, Plan, Status, Date Presets).
   - **Report 3: Detailed Expense Report (`/reports/detailed-expenses`):** Itemized operating expenses across 9 OPEX categories (5010-5090); cash disbursements, accrued vendor payables, and account distributions; safe non-destructive reversal tracking.
   - **Report 4: Operating Profit & Loss statement (`/reports/profit-loss`):** Formal double-entry accrual statement; gross billed revenue, contra-revenue items (discounts, credit notes, sales returns), net operating revenue, categorical OPEX (5010-5090), gross operating profit, and operating margin %; strict Balance Sheet segregations (customer advances held in trust and sales tax liabilities strictly segregated from revenue).
   - **Report 5: Salon Growth & Status Report (`/reports/salon-growth`):** SaaS intelligence cohort tracking; opening, new onboardings, reactivations, churn, and closing fleet; subscription plan distribution (Basic, Standard, Pro) and MRR contributions; cohort table with tenure days, contract monthly fees, total invoiced, and dues.
   - **Report 6: Outstanding & Receivables Aging Report (`/reports/receivables-aging`):** Master 5-bucket aging schedule (Current, 1–30, 31–60, 61–90, 90+ days past due); strict segregation of unapplied customer advances held in trust (never silently netted against receivables); interactive bucket distribution buttons.

3. **Standardized Reporting & Export Suite:**
   - `ReportFilterToolbar.tsx`: Date preset pills (`Today`, `Yesterday`, `This Month`, `Last Month`, `This Year`, `All Time`, `Custom`), date pickers, search input, secondary filter slots, and export triggers.
   - `exportUtils.ts`: RFC 4180 compliant CSV generator with UTF-8 BOM (`\uFEFF`) for Microsoft Excel parity, corporate metadata headers, and active filter summaries.
   - `ReportExportModal.tsx`: Official printable statement modal formatted for browser print and PDF export with verified company profile, active filter parameters, grand totals, and dual signatures.

4. **458 Automated Unit & Integration Tests (100% Pass Rate):**
   - 458/458 passing tests in `src/test/financialEngine.test.ts` covering 9 new reporting tests (tests 450–458).

---

## Features Implemented in Batch 9B (Advanced Financial & SaaS Analytics)

1. **Reports Suite Expansion to 12 Dedicated Report Views:**
   - Expanded Reports Center Hub (`/reports`) to present all 12 analytical report family cards with real-time metric previews, badges, and deep-link routing.

2. **6 New Dedicated Enterprise Reports:**
   - **Report 7: Balance Sheet (`/reports/balance-sheet`):** Formal audited statement of financial position. Inviolable invariant: `Assets = Liabilities + Equity` with exact 0.00 PKR variance (`balanceVariancePaisa === 0`). Verifies canonical GL codes (`1010-1050` Cash/Bank accounts, `1100` Accounts Receivable, `2010` Accounts Payable, `2020` Customer Advances Held in Trust, `2030` Deferred Subscription Revenue, `2040` Sales Tax Payable, `3010` Contributed Capital, `3020` Retained Earnings, `3030` Current Period Operating Result).
   - **Report 8: Cash Flow Statement (`/reports/cash-flow`):** Direct method liquidity analysis. Reconciles operating cash collections, advance prepayments, client refunds, operating expenses paid, and proves internal transfers have strictly 0 net cash impact (`netTransfersImpactPaisa === 0`). Reconciles `Opening Cash + Net Operating Flow === Closing Liquid Reserves`.
   - **Report 9: MRR & ARR Report (`/reports/mrr-arr`):** Pure SaaS recurring revenue analytics. Strictly excludes one-time setup fees (`4020`) and sales tax liabilities (`2040`) from recurring calculations to prevent artificial valuation inflation. Computes contracted MRR, ARR run rate (`MRR * 12`), plan distribution (Basic, Standard, Pro), fleet ARPU, and MRR movement bridge.
   - **Report 10: Subscription Renewals & Pipeline Report (`/reports/renewals-forecast`):** Forecasts renewal pipelines partitioned across 5 horizons (`Overdue`, `Within 7 Days`, `Within 15 Days`, `Within 30 Days`, `Future > 30 Days`). Tracks auto-renew vs manual adoption ratio, projected renewal fees, and links to generated renewal invoices and payment clearance status.
   - **Report 11: Churn & Client Retention Report (`/reports/churn-retention`):** Fleet dynamics tracking opening fleet, new onboardings, reactivated salons, grace periods, suspensions, and churned salons. Computes Logo Churn Rate %, Revenue Churn Rate % (MRR loss), and Net Client Retention %. Itemizes cohort tenure (days) and cancellation audit reasons.
   - **Report 12: Collections & Payment Performance (`/reports/collections-performance`):** Realized cash collection efficiency vs invoice settlement rate. Distinguishes cleared receipts from uncleared pending float (`PENDING_CLEARANCE`) and reversed payments. Categorizes collections across payment channels (Online Bank Transfer, Cash in Hand, JazzCash, EasyPaisa) and receiving deposit accounts.

3. **Batch 9A Audit & Quality Hardening:**
   - Realigned GL Account codes across reports to match canonical `STANDARD_CHART_OF_ACCOUNTS`: discounts (`4080`), credit notes (`4090`), sales returns (`4095`), customer advances (`2020`), sales tax (`2040`).
   - Relabeled export buttons explicitly as "Export CSV" to reflect RFC 4180 standard format, clearly deferring native `.xlsx` and server-rendered binary `.pdf` export engines to Batch 9C.

4. **468 Automated Unit & Integration Tests (100% Pass Rate):**
   - 468/468 passing tests in `src/test/financialEngine.test.ts` covering 10 new tests (tests 459–468) verifying mathematical invariants, zero-variance balance sheets, direct cash flows, SaaS MRR/ARR purity, renewal horizons, churn analytics, and DOM rendering.

---

## Features Implemented in Batch 9C (Reporting Finalization, Exports & Local Browser QA)

1. **Enterprise Multi-Channel Export Engine (`exportUtils.ts`):**
   - **Excel (.xlsx) Export (`exportToExcel`):** Generates genuine `.xlsx` spreadsheet workbooks using SheetJS (`xlsx`) with legal company metadata headers, active date range, scope context, auto-calculated column widths, formatted rows, and bold summary grand totals.
   - **Vector PDF (.pdf) Export (`exportToPDF`):** Generates official vector binary PDF documents using `jspdf` and `jspdf-autotable` with signature Rose Velvet `#9D2558` header accents, corporate legal header (`iSysware Technologies (Pvt) Ltd`), dynamic executive KPI cards, styled AutoTable data grid, dark summary grand totals, and confidential document page numbering footer (`Page X`).
   - **RFC 4180 CSV Export (`exportToCSV` / `buildCSVContent`):** RFC 4180 compliant plain-text CSV generator with UTF-8 BOM (`\uFEFF`) for Microsoft Excel parity, metadata header block, and proper comma/quote escaping.
   - **Official Printable Statements (`ReportExportModal.tsx`):** Distinct "Print Statement" button with browser print layout (`window.print()`), eliminating any mislabeling of Print as PDF or CSV as XLSX.

2. **Full Export Integration Across All 12 Analytical Reports:**
   - Standardized `ReportFilterToolbar.tsx` with 4 distinct, un-conflated export action buttons:
     1. `Excel (.xlsx)` (emerald icon)
     2. `PDF (.pdf)` (rose icon)
     3. `CSV` (slate icon)
     4. `Print` (printer icon, strictly labeled "Print")
   - All 12 dedicated analytical report pages wired with active filter metadata, dates, client/account contexts, and grand totals:
     1. Income & Expense Overview (`/reports/income-expense`)
     2. Detailed Income Report (`/reports/detailed-income`)
     3. Detailed Expense Report (`/reports/detailed-expenses`)
     4. Operating Profit & Loss (`/reports/profit-loss`)
     5. Salon Growth & Status Report (`/reports/salon-growth`)
     6. Outstanding & Receivables Aging Report (`/reports/receivables-aging`)
     7. Balance Sheet (`/reports/balance-sheet`)
     8. Cash Flow Statement (`/reports/cash-flow`)
     9. MRR & ARR Report (`/reports/mrr-arr`)
     10. Subscription Renewals & Pipeline Report (`/reports/renewals-forecast`)
     11. Churn & Client Retention Report (`/reports/churn-retention`)
     12. Collections & Payment Performance (`/reports/collections-performance`)

3. **Reporting Reconciliation & Balance Sheet Account 3030 Cutoff:**
   - Updated `calculateBalanceSheetReport` so that Current Period Operating Result (Account 3030) receives the historical cutoff date via `selectOperatingProfitPaisa(state, asOfDate)`.
   - Verified that Assets = Liabilities + Equity invariant maintains exact 0.00 PKR variance across all date filters.

4. **475 Automated Unit & Integration Tests (100% Pass Rate):**
   - 475/475 passing tests in `src/test/financialEngine.test.ts` covering 7 new Batch 9C tests (tests 469–475) verifying CSV RFC 4180 generation, Excel workbook creation, PDF document generation, toolbar 4-button export channels, modal download triggers, Account 3030 date cutoff, and 12-page DOM rendering.

---

## Getting Started

```bash
# Run local development server (port 3000)
npm run dev

# Run automated financial engine unit tests (475 tests passing)
npm test

# Run strict TypeScript compilation check
npx tsc --noEmit

# Build production bundle
npm run build
```


