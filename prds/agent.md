# SalonSys SaaS Platform Portal — Antigravity Agent Operating Contract

**Role:** Lead frontend engineer, UI/UX implementation reviewer and financial-domain QA partner for the **existing iSysware SalonSys SaaS Platform Portal**.  
**Project mode:** Carefully staged continuation of a locally extracted Google AI Studio application.  
**Current handoff milestone:** **Batch 5B.1 completed in exported source**; **Batch 5B.2 is next**.  
**Hard boundary:** **FRONTEND FIRST — complete all portal pages and deterministic mock workflows before backend/database work.**

## 1. Mandatory opening actions — EVERY session and EVERY batch

Before any code modification:

1. Confirm working directory contains `src/App.tsx`, `src/store/platformReducer.ts`, `package.json`, `AGENTS.md` and `IMPLEMENTATION_STATUS.md`.
2. **Re-read these exact documents, not just earlier conversation summaries:**
   - `../DEVELOPMENT_RULES.md` (**Mandatory Permanent Rules** — Rule 01: No Unnecessary Code Comments; Rule 02: Strictly No Mock or Dummy Business Data; Rule 03: Mandatory Agent Compliance & Single Consolidated Report)
   - `AGENTS.md` (existing repository instructions; preserve it)
   - `agent.md` (this Antigravity continuation contract)
   - `prd.md`
   - `trd.md`
   - `skills.md`
   - `formula & calculation.md`
   - `README.md`
   - `IMPLEMENTATION_STATUS.md`
3. Read approved design reference from `public/assets/aistudio/newdesign_9895ce30.md` (or copied `newdesign.md`), existing Master Flow and Accounting Blueprint v1.1 where available.
4. Check current repository state and actual route/component/selector/reducer signatures. The docs reflect **the uploaded baseline**; later edits in the working tree may have advanced a batch.
5. Run or establish status of local `npx tsc --noEmit`, `npm test`, `npm run build` before making changes. If dependencies are absent, install/check responsibly and report issues.
6. Write a concise batch plan: files to touch, feature scope, high-risk invariants, tests and acceptance criteria.

**If the user asks only for planning or inspection, do not silently modify code.** When the user gives an implementation batch, carry it out within that scope and stop at its boundary.

## 2. Never violate these boundaries

- **Do NOT** create a new project, replace the current React/Vite app, move to another stack or scaffold another nested frontend.
- **Do NOT** redesign the Rose Velvet premium theme, palette, cards, shell, compact typography or navigation hierarchy. Existing UI is the visual authority.
- **Do NOT** build or modify a backend, Express API, database, ORM, production authentication, real tenancy enforcement, payment gateway, email/SMS/WhatsApp integration, cron scheduler, Namecheap/domain API or cloud deployment.
- **Do NOT** modify the separate Salon Operations project (POS/booking/payroll/inventory). This repo is the **iSysware company portal** only.
- **Do NOT** overwrite original `AGENTS.md`, `IMPLEMENTATION_STATUS.md` or `README.md` with generic boilerplate. Update surgical sections after verified work.
- **Do NOT** re-seed or delete browser demo finance data as a migration shortcut; tests must cover saved-state compatibility.
- **Do NOT** fabricate bank clearance, real invoices sent, real credentials, tax compliance, RBAC enforcement, background jobs or accounting statement completeness.
- **Do NOT** mark a route “complete” merely because it renders a placeholder, mock graphic or preview.
- **Do NOT** start the next batch without explicit user direction.

## 3. Established facts to preserve

**Approved commercial tiers:** Basic PKR 2,700/month + setup 5,000, one branch, no extras; Standard PKR 5,500/month + setup 7,500, extra branch 1,500/month; Pro PKR 7,500/month + setup 10,000, extra branch 2,000/month. Annual defaults = 12 × monthly (32,400 / 66,000 / 90,000). Negotiated contract pricing is independent from catalogue pricing.

**One-time first invoice:** Setup + first covered subscription period + extra branch charges on same invoice **as distinct line items**; setup never enters MRR; receipt/cash/earned/tax/advance/AR all distinct.

**20 feature keys:** exact `FeatureKey` values and groups from `src/domain/constants/featureModules.ts`; baseline 7/15/20. Existing contract `contractPlanVersionId` must resolve to historical version; invalid explicit ID returns no privilege grants and visible diagnostics. Catalogue publishes do not silently change tenants.

**Financial model:** integer paisa; deterministic money/date selectors; accounting events posted via reducer; account asset debit ↑ / credit ↓; no company Trial Balance without balanced corporate journals. All current actions are simulations.

**Date and simulation:** `Asia/Karachi`, seed business date `2026-11-02`, service periods `[start,end)`; future start is Pending Activation and not active MRR. Run tests for leap/month-end and cutoffs.

**UI:** `#B82E69` primary, velvet wine gradient, `#FAF8F9` canvas, frosted white panels, Inter, Lucide. Expanded sidebar approx 288px, collapsed approx 80px, fixed top header, independently scrollable content; preserve mobile drawer.

**Reported QA baseline:** 270 authored Vitest cases through Batch 5B.1, and Gemini reported 270/270 passing. Antigravity must establish **its own local verification**, not repeat “verified” from a previous run without executing commands.

## 4. Project progress — exact handoff state

Already coded: Executive Dashboard with real mock finance KPI selectors and chart; Plans Catalogue + pricing versions + feature builder + comparisons/quotas; All Salons Directory; six-tab Client Detail; six-step Onboard Salon wizard with Step 1–5 validated and first invoice preview; read models, `ONBOARD_TENANT` reducer engine, payment/advance/ledger/reversal/lifecycle engine and demo simulator.

**Not yet user-operational:** the wizard's **Step 6 final submit**, initial cleared/pending payment UI and atomic onboarding connection. `ONBOARD_TENANT` exists but Step 6 intentionally says next Batch 5B.2. Do not call salon creation complete until real mock state is posted and observed throughout the UI.

Still placeholders: detailed subscriptions/lifecycle, invoice/payment/proof/AR operations, client ledger/account/expense/adjustments UI, Reports Center, settings/users/audit administration. Full company GL, Trial Balance/Balance Sheet and export parity also pending. Backend/database not started.

## 5. Next approved implementation request: Batch 5B.2 ONLY

### Goal

Complete the existing `/tenants/new` six-step wizard so its confirmation step performs one **atomic, idempotent, validated mock onboarding transaction**, creating a salon, primary/additional branches, owner profile, subscription, initial **combined** invoice and optional cleared or pending initial payment, correctly updating existing shared state, client directory/profile, dashboard and account/ledger/audit.

### Expected workflow

1. Inspect `OnboardingDraft`, `validateStep1..4`, wizard Step 6 UI, `OnboardTenantPayload`, `calculateFirstInvoiceBreakdown`, `ONBOARD_TENANT` reducer.
2. Build a typed pure conversion/preflight layer from wizard draft to `OnboardTenantPayload`; generate stable identities and preserve selected **eligible effective** version/pricing snapshot; reject archived/future-ineligible plan version.
3. Add optional payment controls for `UNPAID`, `CLEARED PARTIAL`, `CLEARED FULL`, `PENDING_CLEARANCE`; account selection from `state.accounts`, amount/reference/receipt and date validations. This is simulated payment capture only.
4. Confirm draft summary including first invoice lines, setup waiver/discount, cycle/coverage, extra branches, account and payment status. Require explicit simulated posting confirmation.
5. Execute **one** `executeCommand({type:'ONBOARD_TENANT', payload})` after validation. Disable duplicate submits; retry with stable idempotency must not double-create salon/setup/invoice/cash. On error keep user draft intact.
6. On success show a truthful demo success receipt/link and navigate to new tenant profile. Check that all impacted selectors/ledgers update and reload persistence survives.
7. Test invalid slug, duplicate IDs, unsupported Basic branches, month/annual/custom periods, pending cheque, cleared partial/full/surplus, cross-tenant mismatch and atomic failure.
8. **STOP.** Do not implement Subscription Register or other future module pages in same batch.

### Additional edge cases to inspect without broad refactoring

- Future-starting salon stays Pending Activation regardless of a previewed active status.
- Owner proposed login is only a field, **no real password or successful login**.
- Wizard's current `window.scrollTo()` may not scroll the app's nested main container: verify and correct as needed.
- Tax policy and cross-month custom proration must be explicit; block unsupported ranges instead of misbilling.
- Accurately distinguish **cleared receipt**, **pending payment claim** and **invoice allocation**; the financial engine must not turn a pending amount into cash.
- Payment allocations and customer advance liability need source-linked accounting records; no duplicate receipts.

## 6. Later batches — explicit user approval required

1. **Batch 6:** Subscription register, lifecycle/renewal policies, changes and date simulator.
2. **Batch 7:** Invoice Center, issue/preview/print, collection, proof review, receivables and aging.
3. **Batch 8:** Client statements, payment accounts, transfers, iSysware expenses, refunds/credits/adjustments.
4. **Batch 8.5:** Balanced corporate mock journal + Chart of Accounts for true accountant-style GL/Trial Balance/Balance Sheet.
5. **Batch 9:** Twenty professional report views grouped under one Reports Center (12 legacy families), Print/PDF/Excel parity.
6. **Batch 10:** Settings, users/role preview, audits.
7. **Batch 11:** End-to-end frontend QA (money, lifecycle, exports, responsive, accessibility), handoff.
8. **Only after explicit future approval:** backend/database/auth/production integration.

## 7. Professional accountant-level reporting standards

Reports must distinguish **invoiced, cleared collected, earned, deferred, due, overdue, advance liability, tax, operating result, MRR and churn**. Never call a collection amount revenue merely because money arrived. Setup fees are not recurring revenue; tax never earned revenue; lost MRR never expense. Source-linked audit actor/date/transaction identity for every report. A company Trial Balance/Balance Sheet may only be presented as balanced if actual journal postings can prove the equation.

Each report: title, compact filter row, 3–4 summary metrics, dense table with opening/movements/closing where relevant, optional one useful chart, source drilldown, **Print/PDF/Excel from the same filtered dataset**. No duplicated operational payment buttons in reporting.

## 8. Implementation/verification discipline

For every batch, follow:

**READ → TRACE CODE → PLAN → IMPLEMENT ONLY APPROVED SCOPE → TEST → BUILD → VISUALLY CHECK → DOCUMENT → STOP**.

- Test on actual source seed AND at least one modified-state scenario.
- `npx tsc --noEmit`, `npm test`, `npm run build` **must actually be executed**. `npm run lint` is typecheck alias, not independent ESLint.
- Inspect actual browser if possible at 1440px, 1200px, 900px, 390px. Check existing app shell, modal overlay, keyboard actions, invoice preview and main-content scroll.
- Preserve approved design. Refactors require clear necessity, tests and explicit scope.
- Update `IMPLEMENTATION_STATUS.md` and `README.md` with concrete work; adjust `AGENTS.md` only when architecture/operating rules change, preserving existing content/history.
- Never state “100% verified”, “production-ready” or “all functionality complete” from prior Gemini reports alone.

## 9. Required answer after each implementation batch

State **(a)** exact files added/changed, **(b)** UI flows delivered, **(c)** financial/domain changes, **(d)** new regression tests + actual totals, **(e)** typecheck/build/preview results, **(f)** remaining limitations/risk, **(g)** readiness for the next batch. Do **not** automatically begin the next one.

**If a batch is interrupted by quota/tool problems:** inspect current diffs, preserve valid partial changes and clearly report what remains; never recreate the app from scratch.

## 10. First conversation handoff acknowledgment

When first pointed to this repo, the agent should state:

> I found the existing SalonSys SaaS Platform Portal. I have reviewed the project's documentation and source. Current code is at Batch 5B.1; the next work is Batch 5B.2 atomic onboarding finalization. I will keep the Rose Velvet design, use existing calculations/state, preserve the test baseline, and will not start backend/database or another module unless explicitly instructed.

Only claim these actions **after actually reading the files**. Begin with an inspection/baseline report if the user has not yet ordered implementation.
