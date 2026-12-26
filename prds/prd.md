# SalonSys SaaS Platform Portal — Product Requirements Document (PRD)

**Project:** SalonSys SaaS Platform Portal (iSysware company master-control application)  
**Handoff baseline:** 12 November 2026 — latest supplied Google AI Studio source ZIP  
**Current delivery phase:** **Frontend only**, existing React/Vite/TypeScript application; no live backend, database or external integration  
**Document status:** Antigravity continuation specification, not a claim of production readiness  
**Companion files:** `trd.md`, `skills.md`, `agent.md`, `formula & calculation.md`, existing `AGENTS.md`, `README.md`, `IMPLEMENTATION_STATUS.md`

## 1. Vision and product identity

SalonSys Platform Portal is the **iSysware-operated SaaS control plane** for onboarding salon companies, managing their contracted plans, feature entitlements, subscription coverage, SaaS invoices, collections, customer ledgers, payment accounts, iSysware operating expenses and professional management/accounting reports.

It is **not** a salon's operational POS application. A salon's retail sales, appointments, employees, payroll, salon customer credit and stock live in a **separate Salon Operations product**. A tenant's subscription payment to iSysware is platform revenue; salon POS receipts are not platform revenue.

**Current objective:** preserve and finish the entire existing Platform Portal **frontend** with real working forms, tables, drawers, filters, previews and deterministic mock transactions before starting backend/database/auth integrations.

## 2. Locked project decisions

1. Reuse the uploaded existing project at `salonsys-saas-platform-portal/`. **Do not initialize a new app, change stacks or recreate completed modules.**
2. Approved UI: **Rose Velvet / Wine / warm frosted-glass**, Inter, Lucide, clean dense administration tables; keep the 288px expanded / 80px collapsed sidebar, fixed header, independent main scroll and mobile drawer.
3. Currency is **PKR**; all posted/stored amounts are **integer paisa** (`1 PKR = 100 paisa`), not floating rupees.
4. The canonical business date is `state.simulationSettings.currentDate` (seed `2026-11-02`), not an arbitrary real-world date; dates for coverage use `[start, end)` (end exclusive).
5. Plans are versioned. Existing salons keep contracted **price, version and entitlements** even after published catalogue updates. No silent migration.
6. Setup fee is **one-time per salon onboarding**, billed on the **same first invoice** with the first subscription period but as a **separate charge line**. Setup fee is excluded from MRR/ARR.
7. Invoices, cleared payments, advances, credits, cash/bank movements, earned revenue and MRR are different financial concepts; never combine them to make dashboards look populated.
8. Historical postings are retained. Corrections use audit-backed reversals/credits, not destructive edits.
9. All present “payment verified”, “account”, “authorization” and “provisioning” operations are **simulated frontend records**, not bank verification, real accounts or deployed tenants.
10. **Frontend completion before backend.** Do not add Express endpoints, Prisma, MongoDB, PostgreSQL, live SMS/email/WhatsApp, payment gateway, Namecheap/DNS or real scheduled workers.

## 3. Commercial catalogue — authoritative seed

| Tier | Monthly | Annual (12 months, undiscounted) | One-time setup | Included branches | Additional branch per month |
|---|---:|---:|---:|---:|---:|
| Basic | PKR 2,700 | PKR 32,400 | PKR 5,000 | 1 | **Not permitted** |
| Standard | PKR 5,500 | PKR 66,000 | PKR 7,500 | 1 | PKR 1,500 |
| Pro | PKR 7,500 | PKR 90,000 | PKR 10,000 | 1 | PKR 2,000 |

Baseline first invoice before taxes/discounts: **Basic PKR 7,700; Standard PKR 13,000; Pro PKR 17,500**. Example of an expressly negotiated contract: setup PKR 10,000 + monthly PKR 2,000 = first invoice PKR 12,000. This **does not** change any standard plan's master price. Annual Pro + one extra branch + setup = `90,000 + 24,000 + 10,000 = PKR 124,000`.

Current source has 20 granular feature keys grouped in 11 functional categories; maintain exactly these typed keys rather than legacy 14-module lists: `pos`, `services`, `packages`, `clients`, `client_khata`, `appointments`, `bookings`, `cash`, `inventory`, `expenses`, `attendance`, `payroll`, `commission`, `tips`, `reports_basic`, `reports_advanced`, `vendors`, `loyalty`, `biometrics`, `branded_sms`. Default enabled counts: Basic **7/20**, Standard **15/20**, Pro **20/20**.

**Unapproved policies:** existing seed `maxStaff`, `maxDevices`, and Standard/Pro `maxBranches` are *demo/provisional technical values*, not formally approved sales commitments. Do not invent new prices, annual discounts, unlimited usage claims or quota tiers.

## 4. Users and authorization concept

- **iSysware Super Admin:** ultimately full control over company portal, commercial catalogue, salons, billing, finances, users and audit.
- **iSysware Admin / authorized finance operator:** later scope-controlled access for onboarding, collections, accounts, expenses and reporting.
- **iSysware read-only/auditor role:** later scoped viewing/export where explicitly permitted.
- **Salon owner:** owns the downstream separate Salon Operations tenant experience; the current platform wizard captures *proposed* login identity only. No real salon login has been provisioned.

The current frontend has simulated actors and role previews, **not production RBAC/security**. Backend will eventually enforce all permissions and tenant boundaries. Preserve protected Super Admin semantics when implementing future role UI; do not pretend a frontend toggle secures data.

## 5. Current code-reviewed implementation baseline

The latest supplied source has working code for the following areas (the prior Gemini run **reported** 270 passing tests; 270 `it(...)` definitions are present, but these handoff documents do not independently certify Vitest execution):

| Status | Product area | Current actual source |
|---|---|---|
| Implemented frontend | Responsive platform shell, sidebar/header, demo context | `src/components/layout/*`, `src/App.tsx` |
| Implemented frontend | Executive Dashboard, real mock KPIs, earned/invoiced/collected chart, renewals, proof inbox, audit pulse | `src/features/dashboard/*` |
| Implemented frontend | Plans catalogue, draft/publish/version history, 20-feature editor, comparison, quota preview | `src/features/plans/*` |
| Implemented frontend | Salon directory, multi-filter list, six-tab salon profile, tenant-scoped financial history | `src/features/tenants/TenantsDirectoryPage.tsx`, `TenantDetailPage.tsx` |
| **UI steps 1–5 + preview; not posted** | New salon six-step wizard: business, branches, owner, contract, first invoice, draft confirmation | `src/features/tenants/onboarding/SalonOnboardingWizard.tsx` |
| Existing financial engine | First invoice, subscription lifecycle, payment/advance/ledger calculations, plan versioning, `ONBOARD_TENANT` reducer command | `src/domain/*`, `src/store/*` |
| **Pending functional page** | Final wizard payment and atomic onboarding UI | **Batch 5B.2 — next** |
| Pending functional pages | Lifecycle register, subscriptions, renewals, invoices, payments, proofs, receivables | Batches 6–7 |
| Pending functional pages | Client ledgers, payment accounts, transactions, expenses, adjustments | Batch 8 |
| Pending foundation | Balanced company Chart of Accounts / journals / Trial Balance | Suggested Batch 8.5 before statements |
| Pending functional pages | Professional accountant-style Reports Center, settings, user/role preview, audit administration | Batches 9–10 |
| Pending | End-to-end frontend accessibility/responsive/reconciliation QA | Batch 11 |
| **Not started** | Backend, database, real auth, hosting, bank/payment APIs, DNS and notifications | Later explicit phase |

The project has **22 top-level navigation items** (excluding the separate tenant detail route), mostly placeholders beyond Dashboard, Plans, All Salons, Onboard New Salon. `Onboard New Salon` is **wizard preview only** until 5B.2. The code's `isImplemented` navigation flag means *a page is mounted*, not that real provisioning is finished.

## 6. Functional requirements by workstream

### 6.1 Executive Dashboard — preserve

Four primary KPIs: registered salons, eligible contracted MRR, cleared collections for a selected period, outstanding receivables. Supporting metrics include status partition, advances, overdue, setup billed/collected, recognized subscription revenue, lost MRR, operating-result **estimate**. Trend chart shows **gross invoiced amount**, **cleared collections** and **earned subscription revenue** separately. 30-day, exact 90-day and 12-month windows must reconcile to domain selectors. Pending proofs, upcoming/overdue renewals, recent salons and audit items come from shared state, not hardcoded arrays.

### 6.2 Plans and entitlements — preserve

Three default plans; searchable catalogue and side-by-side matrix; current/scheduled/archived version distinction; independent drafts; strictly validated atomic publish; version and entitlement audit; attached quota values marked provisional; first-invoice previews **must call canonical calculator**. Existing contracted salon prices/features are immutable absent an explicitly authorized future contract change.

### 6.3 Salon Client Directory — preserve

Search by salon/slug/owner/contact, status/plan/billing cycle filters, sortable dense tables and mobile tiles; client profile tabs: Overview, Subscription & Contract, Branches, Invoices & Receivables, Payments & Advances, Activity & Audit. Every financial/audit item must be tenant scoped; unresolved plan-version IDs must not silently receive privileges.

### 6.4 New Salon Onboarding — finish next

Six connected steps:

1. Business details + unique lower-case slug + valid contacts.
2. At least one primary branch; Basic permits only one; paid branch extras on Standard/Pro.
3. Owner identity/proposed username (no plaintext password; no real user generated).
4. Eligible published effective plan version, cycle (monthly/annual), anchor (anniversary/calendar/custom), contract start, negotiated prices, discounts, setup waiver and authorized reason.
5. Transparent first invoice **preview** with immutable setup/subscription/extra branch lines and price/tax snapshot.
6. **Batch 5B.2:** optional initial payment (unpaid, partial, full, pending clearance), receiving mock account, final review, explicit simulation confirmation and **one** atomic `ONBOARD_TENANT` command, success receipt, navigation to new client profile.

**Acceptance:** no tenant/invoice/account ledger mutation during preview; after confirmed posting, count +1, one first invoice, optional cleared payment posted once, correct AR/account/advance/lifecycle, and an audit event. Repeated submit cannot duplicate tenant or setup fee. Pending proof/cheque **never** settles invoice until cleared.

### 6.5 Subscription Lifecycle — build next

Subscription register; agreement details and billing anchors; current period and next renewal; trial/pending activation/active/grace/past-due/suspended/cancelled; reasoned admin overrides; date simulation; 7/15/30-day renewals, overdue queue; extension only on valid eligible fully settled renewal. Future start must not count as Active MRR. Renewal generation, upgrade/downgrade and branch changes must preserve price snapshots and original invoices; no fake background automation.

### 6.6 Billing & Collections — build after subscriptions

Invoice Center and detail/print preview; issue/generate invoice with natural billing identity (tenant/purpose/start/end); first vs renewal vs adjustment distinguishable; part-payment, unpaid, overdue, credit notes and void/reversal references. Collection entry with source account, unique receipt/reference/idempotency, cleared vs pending, invoice allocation and excess customer advance. Proof verification/rejection desk, scanned slip zoom/rotate **in frontend** where supported, explicit verification operator and reason. Do not invent real bank verification or email delivery.

### 6.7 Finance & Accounts — build after billing

Client statement/khata with opening, invoice debit, cleared allocation/credit-note credits, running receivable, advance separately; account statements for cash/bank/JazzCash/Easypaisa with debit (asset in), credit (asset out), opening and closing, internal transfers neutral to income. Company operating expenses belong to **iSysware**, not salons. Authorize adjustment/reversal with reason, actor and audit. No untracked direct balance edits.

### 6.8 Professional Reports — accountant-grade, later

Keep **one** `Reports & Analytics Center` navigation item with grouped in-page reports:

- **SaaS Intelligence:** portfolio, renewals, MRR/ARR bridge, churn/retention, plan/branch performance.
- **Billing & Receivables:** invoice register, AR ageing, client ledgers, advances/deferred income, credits/refunds/write-offs.
- **Collections & Treasury:** collections, account statements, reconciliation, cash flow.
- **Accounting & Tax:** company expense register, P&L, General Ledger/Trial Balance, Balance Sheet, tax/discount register, audit/exceptions.

This is the agreed **20 report views** grouped under 12 legacy report families. Report pages are read-only analytical/history pages, not duplicate collection controls. Export **Print/PDF/Excel** from active filters with totals and simulated watermark. A complete Balance Sheet/Trial Balance requires **actual balanced mock journals**, not merely asset account movements. Build separate accountant-read model first (suggested Batch 8.5). No fake “balanced” success badges.

### 6.9 Administration — later

Company profile/invoice branding, taxation/billing/grace/recognition policy settings, payment account masters, company users/roles preview, audit explorer, developer simulation controls. No real platform authentication/security claims.

## 7. Financial acceptance principles

- Each cleared payment's allocated + advance-reserved funds cannot exceed its amount.
- A pending payment cannot settle invoice AR or debit a bank/cash account.
- Invoice outstanding equals valid issued total minus settled valid allocations and credits; partial + overdue classifications can coexist.
- Customer advances are liabilities, and applying them is not another cash receipt.
- Earned revenue uses service delivery date coverage, not cash receipt; deferred revenue is distinct from unapplied customer deposits.
- Setup fee invoiced, setup fee collected, setup fee earned and setup fee outstanding are separate selectors; setup never belongs to MRR/ARR.
- Tax liabilities never become operating revenue. Lost MRR is churn analytics, not an expense.
- Plan catalogue versions do not retroactively change contracts, invoices or feature entitlements.
- Account opening + debits − credits = closing; internal transfers cannot create company revenue.
- Reports, dashboard and exports must derive from the same canonical source and reconcile to the paisa.

Full formulas, examples and unresolved policy caveats are in **`formula & calculation.md`**.

## 8. UX and acceptance rules

- Preserve premium visual language and UI structure; no unrelated template/theme changes.
- Fixed 64px topbar, anchored sidebar; scroll only independent sidebar navigation and main view. Expanded approx. 288px, collapsed approx. 80px; mobile independent drawer.
- Desktop compact filter row, dense financial table with right-aligned tabular figures, responsive mobile tiles; meaningful working buttons, empty and validation states.
- Page implementations should be verified at approximately **1440, 1200, 900 and 390px**; keyboard focus, Escape-close dialogs and correct overlay layering.
- Clearly label simulated operations, provisional quotas, unsupported production integrations and accounting estimates.
- Changes must not break the previous **270 authored test cases**; each new batch adds scenario tests for new workflows and runs typecheck, tests and build.

## 9. Continuation roadmap and milestone gates

| Next batch | Scope | Gate |
|---|---|---|
| **5B.2 (FIRST)** | Finish Step 6, validation, initial payment and `ONBOARD_TENANT` posting | New salon and first invoice actually appear across Directory, Profile, Dashboard, ledgers |
| 6A/6B | Subscription register, lifecycle, renewal/plan-change workflows | Price/period boundaries, override and idempotency tests |
| 7A/7B | Invoice Center, issue/print, payments, proof review, receivables | All receipt/AR/cash and pending/advance cases reconcile |
| 8A/8B | Client ledger, payment accounts, expenses, adjustments | Debit/credit and tenant/account balances reconcile |
| **8.5** | Mock Chart of Accounts and balanced journals | Debits = credits; opening equity and statements sourced from real postings |
| 9 | 20 professional report views & exports | Filter/table/chart/export parity; no fabricated statements |
| 10 | Settings, account/role previews, audit | Working validation and actor attribution |
| 11 | Full frontend audit, regression, responsive/accessibility, handoff | All functional page workflows end-to-end verified |
| Later | Backend, database, auth, production integrations | **Only after user explicitly approves new phase** |

Do not automatically execute the next batch. Break large modules into **3–4 related screens per batch** and stop with a code-change/test report after each. If AI quota interrupts, preserve partial diffs, validate them and resume rather than rewrite.

## 10. Open decisions — do not fabricate policy

Exact jurisdiction/tax treatment; setup-fee recognition trigger; grace/hold extension authority; whether suspended/trial contracts enter MRR; detailed refund/credit allocation; use of company accrual expenses vs cash-only; demo max staff/devices/Standard-Pro branch caps; renewal scheduler/notification behavior; production tenancy and hosting. Current code may contain demo defaults, but they are **not** unconditional approved policies.

## 11. Definition of complete

**Frontend-complete** means every planned module's actual page and mock workflow works, canonical calculations reconcile, UI meets existing design and accessibility standards, all tests and build pass, and no production capability is falsely claimed. **Production-ready** additionally requires a separate future backend/auth/security/integration phase.
