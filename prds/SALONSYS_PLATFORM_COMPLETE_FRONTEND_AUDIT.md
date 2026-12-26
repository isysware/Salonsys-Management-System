# SalonSys SaaS Platform Portal — Complete A–Z Frontend, Module & Design System Audit

**Audit Scope:** Existing frontend codebase in `salonsys-saas-platform-portal/` (Audit-only inspection; zero application files modified).  
**Baseline Date (Simulated):** `2026-11-02` (`BASELINE_DATE` in `src/mock/seeds/demoData.ts`).  
**Primary Purpose:** Complete, evidence-based technical inventory of the *actually implemented* frontend system prior to backend engineering.

---

## Executive Snapshot & Source-of-Truth Verification

| Dimension | Historical Docs Claim | Observed Reality in Current Repository |
| :--- | :--- | :--- |
| **TypeScript Check (`npm run lint` / `tsc --noEmit`)** | "0 errors and 0 warnings" (`FRONTEND_FULL_AUDIT.md`) | **FAILS (1 Error):** `src/features/tenants/TenantsDirectoryPage.tsx(194,35): error TS2345: Argument of type '{ asOfDate: string; }' is not assignable to parameter of type 'string'.` |
| **Unit / Domain Tests (`npm test` / `vitest run`)** | "560" (`FRONTEND_FULL_AUDIT.md`) / "606" (`AGENTS.md`) | **PASSES:** 3 test files, **560 / 560 tests** passed (`financialEngine.test.ts` = 550, `batch11cSignoff.test.ts` = 5, `batch11dRefinements.test.ts` = 5). |
| **Production Build (`npm run build` / `vite build`)** | Succeeds | **PASSES:** Vite v8.3.0 / `vite build` transformed 1,999 modules (4.26s); skips TypeScript type-checking. |
| **Matrix Audit (`npx tsx scripts/audit-financial-matrix.ts`)** | Reconciled | **EXITS 0:** Core double-entry & AR reconcile (`0.00 PKR`), while flagging intentional accrual vs billed variance and `SalonGrowth` double-count bug. |
| **Navigation & Routes** | "29 registered modules" (`FRONTEND_FULL_AUDIT.md`) | **14 sidebar items** (`src/routes/navigation.ts`), **21 active `<Route>` pages** + index `/` redirect + fallback `*` + **16 `<Navigate>` redirects** (`src/App.tsx`). |
| **Backend / Persistence** | Local simulation | **0 HTTP calls**, **0 Express routes**, **0 JWT/auth**, 1 active `localStorage` state key (`salonsys_platform_state_v2`) + 1 table page-size key (`salonsys_audit_page_size`). |

---

## PART 1 — PROJECT FOUNDATION & ARCHITECTURE

### 1.1 Actual Technology Stack & Package Versions
Observed from `salonsys-saas-platform-portal/package.json`:

| Layer | Package | Declared Version | Usage Status in `src/` |
| :--- | :--- | :---: | :--- |
| **UI Framework** | `react`, `react-dom` | `^19.0.1` | Active (`src/main.tsx`, all components) |
| **Routing** | `react-router-dom` | `^7.18.5` | Active (`BrowserRouter`, `Routes`, `Route`, `Navigate`, `NavLink`, `Link`) |
| **Build Tool** | `vite`, `@vitejs/plugin-react` | `^8.3.0`, `^6.1.1` | Active (`vite.config.ts`) |
| **Styling** | `tailwindcss`, `@tailwindcss/vite`, `autoprefixer` | `^4.3.3`, `^4.3.3`, `^10.4.21` | Active (`src/index.css` CSS tokens + utility classes) |
| **Class Utilities** | `clsx`, `tailwind-merge` | `^2.1.1`, `^3.7.0` | Active (`src/lib/utils.ts` `cn()`) |
| **Icons** | `lucide-react` | `^0.546.0` | Active across all pages and UI primitives |
| **Animation** | `motion` | `^12.23.24` | Installed in `package.json` |
| **Exports (PDF/Excel)** | `jspdf`, `jspdf-autotable`, `xlsx` | `^4.2.1`, `^5.0.9`, `^0.18.5` | Active in `src/features/reports/utils/exportUtils.ts` |
| **TypeScript & Test** | `typescript`, `vitest`, `tsx`, `esbuild`, `playwright` | `^7.0.2`, `^5.0.5`, `^4.21.0`, `^0.25.0`, `^1.65.1` | TS + Vitest + tsx executed; Playwright script in `scripts/run-browser-acceptance.mjs` |
| **Unused Server/AI Deps** | `express`, `@google/genai`, `dotenv`, `@types/express` | `^4.21.2`, `^2.4.0`, `^17.2.3`, `^4.17.21` | Declared in `package.json`, **not imported or executed anywhere in `src/`** (`clean` script references `server.js` which does not exist). |

### 1.2 Folder & File Structure Overview
Root directory (`e:\Salonsys Saas Final Portal\`) contains:
- Historical design/scope docs: `prd.md`, `formula & calculation.md`
- Application workspace: `salonsys-saas-platform-portal/`
  - Root configs & docs: `package.json`, `tsconfig.json`, `vite.config.ts`, `.env`, `.env.example`, `.gitignore`, `index.html`, `metadata.json`, `AGENTS.md`, `BACKEND_READINESS_BLUEPRINT.md`, `FRONTEND_FULL_AUDIT.md`, `IMPLEMENTATION_STATUS.md`, `README.md`, sample generated exports (`Test_Expense_Export.xlsx`, `Test_P_L_Statement.pdf`).
  - `public/assets/aistudio/`: Architecture specs (`PLATFORM_PORTAL_IMPLEMENTATION_GUIDE.md`, `SalonSys_SaaS_Accounting_Reporting_Blueprint_v1_1.md`, `SalonSys_SaaS_Platform_Frontend_Master_Flow.md`, `newdesign_9895ce30.md`) and design PNGs (`image_2d42ae74.png`, `image_a2cf05b0.png`).
  - `scripts/`: `audit-financial-matrix.ts` (152 lines), `run-browser-acceptance.mjs` (598 lines).
  - `src/`:
    - `App.tsx` (136 lines), `main.tsx` (5 lines), `index.css` (208 lines)
    - `types/index.ts` (59 lines) — legacy shell types (`NavItem`, `NavGroup`, etc.)
    - `routes/navigation.ts` (283 lines) — sidebar nav definition & route matching
    - `store/`: `PlatformStore.tsx` (209 lines), `platformActions.ts` (362 lines), `platformReducer.ts` (6,030 lines)
    - `mock/seeds/demoData.ts` (1,505 lines) — deterministic seed dataset
    - `domain/types/`: `index.ts` (724), `onboarding.ts` (273), `infrastructure.ts` (202), `reports.ts` (503), `accountingIntegration.ts` (219), `chartOfAccounts.ts` (150)
    - `domain/constants/`: `plans.ts`, `featureModules.ts`, `portalUsers.ts`, `systemSettings.ts`, `companyProfile.ts`, `infrastructure.ts`, `chartOfAccounts.ts`
    - `domain/calculations/`: `money.ts`, `dates.ts`, `firstInvoice.ts`, `renewalBilling.ts`, `planChange.ts`, `pricingAdjustments.ts`, `clientLedger.ts`, `accountLedger.ts`, `receivablesAging.ts`, `onboardingAdapter.ts`, `companyExpenses.ts`, `generalLedger.ts`, `reports.ts`
    - `domain/selectors/`: `index.ts` (1,834), `analytics.ts` (468), `audit.ts` (476)
    - `domain/services/`: `infrastructureAdapters.ts` (181)
    - `components/layout/` (7 files) & `components/ui/` (19 files)
    - `features/` across 13 sub-folders (`dashboard`, `analytics`, `tenants` + `onboarding`, `plans`, `subscriptions`, `billing`, `finance`, `reports`, `infrastructure`, `settings`, `users`, `audit`, `developer`)
    - `test/`: `financialEngine.test.ts`, `batch11cSignoff.test.ts` (145), `batch11dRefinements.test.ts` (188).

### 1.3 Frontend Framework & Routing (`src/App.tsx` & `src/routes/navigation.ts`)
Routing uses `BrowserRouter` wrapping `PlatformProvider`, lazy-loading page modules under `PlatformAppShell`:
- **Active Routed Pages (21 distinct screens excluding `/` & `*`):**
  - `/dashboard` → `ExecutiveDashboard` (supports `?tab=overview|analytics`, embedding `PlatformAnalyticsPage`)
  - `/tenants` → `TenantsDirectoryPage`
  - `/tenants/new` → `SalonOnboardingWizard`
  - `/tenants/:tenantId` → `TenantDetailPage`
  - `/plans` → `PlansCataloguePage`
  - `/subscriptions` → `SubscriptionsRegisterPage` (supports `?tab=contracts|renewals`, embedding `RenewalsCalendarPage`)
  - `/billing/invoices` → `InvoiceCenterPage` (supports `?tab=invoices|payments|receivables`, embedding `PaymentsDirectoryPage` & `ReceivablesManagementPage`)
  - `/billing/generate` → `GenerateInvoicePage`
  - `/billing/proofs` → `PaymentProofsDirectoryPage`
  - `/finance/client-ledgers` → `ClientLedgersPage`
  - `/finance/accounts` → `PaymentAccountsPage` (supports `?tab=accounts|transactions`, embedding `AccountTransactionsPage`)
  - `/reports` → `ReportsCenterPage`
  - 7 Active SaaS Report routes: `/reports/detailed-income`, `/reports/salon-growth`, `/reports/receivables-aging`, `/reports/mrr-arr`, `/reports/renewals-forecast`, `/reports/churn-retention`, `/reports/collections-performance`
  - `/infrastructure` → `InfrastructureCenterPage`
  - `/settings`, `/users`, `/audit` → `SettingsCenterPage`, `PortalUsersPage`, `AuditCenterPage`
- **Hub Consolidation Redirects (7 routes):**
  - `/analytics` → `/dashboard?tab=analytics`
  - `/tenants/lifecycle` → `/tenants`
  - `/subscriptions/renewals` → `/subscriptions?tab=renewals`
  - `/billing/payments` → `/billing/invoices?tab=payments`
  - `/billing/receivables` → `/billing/invoices?tab=receivables`
  - `/finance/transactions` → `/finance/accounts?tab=transactions`
  - `/finance/adjustments` → `/finance/client-ledgers` (**Notice:** `CreditsAndAdjustmentsPage` is lazy-imported at `App.tsx:28` and completely orphaned/unreachable!)
- **Archived / Excluded Non-SaaS Accounting & Report Redirects (9 routes):**
  - `/finance/expenses`, `/finance/chart-of-accounts`, `/finance/general-ledger`, `/finance/trial-balance` → `/finance/client-ledgers` (`App.tsx:99-102`)
  - `/reports/income-expense`, `/reports/detailed-expenses`, `/reports/profit-loss`, `/reports/balance-sheet`, `/reports/cash-flow` → `/reports` (`App.tsx:115-119`)
- **Unrouted / Dead Components Found on Disk:**
  - `ClientLifecyclePage.tsx` (lazy-imported at `App.tsx:17`, unused)
  - `CreditsAndAdjustmentsPage.tsx` (lazy-imported at `App.tsx:28`, unused)
  - Four dashboard component files (`PendingProofInbox.tsx`, `PlatformAuditPulse.tsx`, `RecentSalonsTable.tsx`, `UpcomingRenewalsCard.tsx`) are unmounted in `ExecutiveDashboard.tsx`.

### 1.4 State Management Architecture (`src/store/`)
- Central React Context (`PlatformStore.tsx`) built on `useReducer(platformReducer, ...)`.
- Exposes `{ state, dispatch, executeCommand, resetDemoData, advanceDemoDays, setDemoDate, evaluateLifecycle }`.
- **`executeCommand(action)` pattern:** Uses `latestStateRef.current` so sequential dispatches within the same React tick evaluate against the prior computed state, wraps `platformReducer(...)` in `try/catch`, commits via `COMMIT_VALIDATED_STATE`, and returns `CommandResult { success, message?, error?, actionType, timestamp }`.
- **Critical Implementation Divergence:** Several pages/modals (`PortalUsersPage`, `SettingsCenterPage`, `Infrastructure` modals, `AccountFormModal`, `DeactivateAccountModal`, `TransferFundsModal`) call raw `dispatch(...)` inside `try/catch` instead of `executeCommand(...)` — reducer throws are NOT caught synchronously there and crash React render. Conversely, `GenerateRenewalInvoiceModal`, `SubscriptionLifecycleModal`, and `BatchRenewalBillingModal` call `executeCommand(...)` inside `try/catch` and **ignore `result.success === false`**, showing fake success UI on validation failure.

### 1.5 Mock Service Architecture & External Integrations
- Zero HTTP requests (`fetch`, `axios`, REST, GraphQL, or WebSocket do not exist anywhere in `src/`).
- Only service module: `src/domain/services/infrastructureAdapters.ts`, which provides pure deterministic syntax validation (`validateCustomDomainInput`), template DNS record generation (`generateDomainDnsInstructions`), and simulated provider connectivity diagnostics (`simulateProviderDiagnostic`).
- Notifications (`NotificationsModal.tsx`) are static component-local mock alerts (`INITIAL_NOTIFICATIONS`), completely disconnected from `state.notifications` in `PlatformStore` (`SEED_NOTIFICATIONS`) and live store counts.

### 1.6 Browser Storage (`localStorage` / `sessionStorage`)
- Zero `sessionStorage` usage.
- `localStorage` keys:
  1. **`salonsys_platform_state_v2`** (`PlatformStore.tsx:23`): Serializes the entire `PlatformState` JSON on every state change via `useEffect`. Silent `catch` ignores quota errors.
  2. **`salonsys_audit_page_size`** (`src/features/audit/components/AuditTable.tsx`): Persists the selected audit table page size (`10|15|25|50|100`).

### 1.7–1.8 Authentication Simulation & RBAC Architecture
- No login page, logout flow, password verification, session expiry, or CSRF/JWT tokens.
- Default session boots directly into `DEFAULT_PORTAL_USERS[0]` (`usr-super-admin-01`, `SUPER_ADMIN`).
- `SWITCH_ACTIVE_DEMO_USER` changes `state.currentPortalUser` client-side (`ProfileModal`, `PlatformAnalyticsPage`, `PortalUsersPage`, `AuditCenterPage`).
- `hasPermission(role, module, action, customRolePermissions)` evaluates an `8 modules × 7 actions` matrix (`ModulePermissionKey × PermissionAction`), but **only `AuditCenterPage.tsx` and `PlatformAnalyticsPage.tsx` (for exports) enforce `selectHasPermission`**. Every other route and mutation handler ignores RBAC, and `platformReducer.ts` hardcodes `actorId: 'usr-admin-01'` and `actorRole: 'SUPER_ADMIN'` in almost all audit events.

### 1.9 Data Persistence, Initialization & Hydration
- `loadPersistedState()` (`PlatformStore.tsx`) parses `salonsys_platform_state_v2` and verifies required core arrays (`tenants`, `subscriptions`, `invoices`, `payments`, `accounts`, `accountLedgerEntries`). It performs backward-compatible lazy hydration for newer slices (`plans`, `refunds`, `systemSettings`, `portalUsers`, `rolePermissions`, `currentPortalUser`, `infrastructureProviders`, `hostingEnvironments`, `salonDomains`, `infrastructureLogs`) if absent.
- Malformed JSON falls back to `getInitialPlatformState()` from `src/mock/seeds/demoData.ts`.

### 1.10–1.12 Validation, Calculations, Design System & Export Libraries
- Monetary values use safe integer **paisa** (`1 PKR = 100 paisa`) via `money.ts` (`addPaisa`, `subtractPaisa`, `prorateDailyPaisa`, `calculateTaxExclusive`, `calculateTaxInclusive`, `assertSafePaisa`).
- Dates use `YYYY-MM-DD` strings in `Asia/Karachi` with end-exclusive `[startDate, endDate)` semantics (`dates.ts`).
- Charts (`RevenueCollectionsChart`, `RevenueTrajectoryChart`, `PaymentChannelsDonutChart`, CSS bar meters) are hand-coded SVG/Tailwind components with **no third-party charting library**.
- Exports use `xlsx` (`.xlsx`), `jspdf` + `jspdf-autotable` (`.pdf`), RFC 4180 UTF-8 BOM CSV, and `window.print()`.

### 1.13–1.15 Environment Config, Tooling & Historical Documentation
- `.env` and `.env.example` declare `GEMINI_API_KEY` and `APP_URL` (neither is consumed by frontend `src/`).
- `tsconfig.json`: `"strict": true`, `"target": "ES2022"`, `"moduleResolution": "bundler"`, `"noEmit": true`.
- `vite.config.ts`: `@vitejs/plugin-react` + `@tailwindcss/vite`, `@` alias pointing to root, `chunkSizeWarningLimit: 1200`, conditional `DISABLE_HMR`.
- Existing docs (`AGENTS.md`, `FRONTEND_FULL_AUDIT.md`, `IMPLEMENTATION_STATUS.md`, `BACKEND_READINESS_BLUEPRINT.md`, `prd.md`, `formula & calculation.md`, `README.md`) reflect earlier Batch 1–10P milestones and contain stale claims (e.g., 29 nav items, 0 TS errors, active GL/Expenses) relative to Batch 11 pruning and the `TenantsDirectoryPage.tsx:194` regression.

### Source of Truth Mapping by Business Entity

| Business Entity | Current Frontend Source of Truth | Persistence Type |
| :--- | :--- | :--- |
| Commercial SaaS Plans & Versions | `state.plans` (seeded from `SEED_PLANS`) | Local simulation (`salonsys_platform_state_v2`) |
| 20 Feature Entitlement Definitions | `ALL_FEATURE_MODULES`, `FEATURE_DEPENDENCIES` (`featureModules.ts`) | Static hardcoded constant |
| Salons / Tenants, Owners & Branches | `state.tenants` (seeded from `SEED_TENANTS`) | Local simulation |
| Subscriptions & Price History | `state.subscriptions` (seeded from `SEED_SUBSCRIPTIONS`) | Local simulation |
| SaaS Invoices, Lines, Credit Notes | `state.invoices` (seeded from `SEED_INVOICES`) | Local simulation |
| Payments & Customer Advances | `state.payments`, `state.customerAdvances` | Local simulation |
| Refunds | `state.refunds` (seeded empty `[]`) | Local simulation |
| Payment Proofs (Bank Slips) | `state.paymentProofs` (seeded from `SEED_PAYMENT_PROOFS`) | Local simulation |
| Payment Accounts, Ledger & Transfers | `state.accounts`, `state.accountLedgerEntries`, `state.transfers` | Local simulation |
| Infrastructure, Environments & Domains | `state.infrastructureProviders`, `state.hostingEnvironments`, `state.salonDomains`, `state.infrastructureLogs` | Local simulation (demo non-secret metadata) |
| Portal Users & Role Permissions | `state.portalUsers`, `state.rolePermissions`, `state.currentPortalUser` | Local simulation |
| System Settings & Company Profile | `state.systemSettings` (seeded from `DEFAULT_SYSTEM_SETTINGS`) | Local simulation |
| Notifications Bell Modal | Component-local `INITIAL_NOTIFICATIONS` (`NotificationsModal.tsx`) | Ephemeral React state (NOT wired to `state.notifications`) |
| Audit Events | `state.auditEvents` (seeded from `SEED_AUDIT_EVENTS`) | Local simulation |
| Archived Non-SaaS Accounting (`expenses`, `glAccounts`) | `state.expenses`, `state.glAccounts` | Dormant in store/seed; routes archived/redirected |

---

## PART 2 — COMPLETE DISCOVERED MODULE INVENTORY

| # | Module Name | Routes / Embedded Location | Key Source Files (Lines) | Status Classification | Summary of Gaps / Bugs |
| :---: | :--- | :--- | :--- | :--- | :--- |
| 1 | **App Shell & Global Utilities** | Always mounted layout | `PlatformAppShell.tsx` (110), `PlatformSidebar.tsx` (244), `PlatformHeader.tsx` (178), `MobileSidebarDrawer.tsx` (171), `CommandPalette.tsx` (201), `NotificationsModal.tsx` (190), `ProfileModal.tsx` (171), `DevSimulationModal.tsx` (399) | **PARTIALLY FUNCTIONAL / MOCK OR SIMULATED** | `NotificationsModal` uses static `INITIAL_NOTIFICATIONS`; Sidebar/Header hardcode `'Super Administrator'` / `'SA'` instead of `selectCurrentPortalUser`; Sidebar ignores RBAC visibility; `DevSimulationModal` mixes hardcoded seed labels & raw `dispatch`. |
| 2 | **Executive Dashboard** | `/dashboard` (`?tab=overview\|analytics`) | `ExecutiveDashboard.tsx` (284), `FinancialSummaryStrip.tsx` (161), `RevenueCollectionsChart.tsx` (416), `SubscriptionStatusCard.tsx` (107)<br>*(Unmounted: `PendingProofInbox.tsx`, `PlatformAuditPulse.tsx`, `RecentSalonsTable.tsx`, `UpcomingRenewalsCard.tsx`)* | **FULLY FUNCTIONAL IN FRONTEND** *(active view)* / **ORPHANED** *(4 unused cards)* | 4 sub-components exist on disk unmounted; no RBAC gate on `"Re-evaluate State"` or `"Onboard Salon"`. |
| 3 | **Platform Analytics** | Embedded in `/dashboard?tab=analytics` (`/analytics` redirects) | `PlatformAnalyticsPage.tsx` (407) + 9 `analytics/components/*` files | **PARTIALLY FUNCTIONAL** | `planCode` Tier filter (inc. `ENTERPRISE`) never filters selectors or exports; `selectExecutiveAnalyticsSummary` ignores `startDate`/`endDate`; `AnalyticsDrilldownSection` hidden when embedded; `RevenueTrajectoryChart` duplicates `RevenueCollectionsChart`. |
| 4 | **Salon / Tenant Directory & Profile** | `/tenants`, `/tenants/:tenantId` (`/tenants/lifecycle` redirects) | `TenantsDirectoryPage.tsx` (670), `TenantDetailPage.tsx` (1,411)<br>*(Unrouted: `ClientLifecyclePage.tsx` 734)* | **BROKEN** *(`evaluateLifecycle` bug)* / **PARTIALLY FUNCTIONAL** | `TenantsDirectoryPage.tsx:194` passes `{ asOfDate }` object to `evaluateLifecycle(string?)` causing TS2345 compile error & no-op; `TenantDetailPage` calls `useMemo` after early `return`; unrouted `ClientLifecyclePage` inverts `calculateDaysRemaining` args. |
| 5 | **Salon Onboarding Wizard** | `/tenants/new` | `SalonOnboardingWizard.tsx` (2,330), `onboardingAdapter.ts` (431), `onboarding.ts` (273) | **PARTIALLY FUNCTIONAL** | `CALENDAR_MONTH` anchor not supported by adapter/firstInvoice (falls back to `ANNIVERSARY`); Step 6 `useEffect` blocks clearing receipt/ref/amount fields; `notes`/`proposedUsername`/`overrideReason` dropped; Wizard forgets `taxRatePercent` from `systemSettings`; actor hardcoded. |
| 6 | **SaaS Plans & Versioning Catalogue** | `/plans` | `PlansCataloguePage.tsx` (360) + 5 `plans/components/*` (`PlanDetailDrawer.tsx` 1,737, etc.) | **PARTIALLY FUNCTIONAL** | `ARCHIVE_PLAN_FOR_NEW_SIGNUPS` has no UI button; `PlanDetailDrawer` `PRO` quota fallback mismatch (`20` vs `5`) triggers false dirty state; `PlanAccessPreviewModal` omits `PRO` fallback (`20`); zero RBAC checks; actor hardcoded. |
| 7 | **Subscriptions & Renewals** | `/subscriptions` (`?tab=contracts\|renewals`; `/subscriptions/renewals` redirects) | `SubscriptionsRegisterPage.tsx` (847), `RenewalsCalendarPage.tsx` (795) + 8 `subscriptions/components/*` | **PARTIALLY FUNCTIONAL / BROKEN FLOWS** | `BatchRenewalBillingModal` unreachable from embedded tab & ignores `CommandResult.success === false`; `GenerateRenewalInvoiceModal` & `SubscriptionLifecycleModal` also ignore `result.success === false`; `GRANT_GRACE` on `SUSPENDED` & `CHANGE_BILLING_CYCLE` UI broken/dead; `BulkPriceMigrationModal` `timing` radio ignored; `PlanChangeModal` shows hardcoded static card prices; `REMOVE_TEMPORARY_DISCOUNT` has no UI. |
| 8 | **Invoicing, Proofs, Payments & Receivables** | `/billing/invoices` (`?tab=invoices\|payments\|receivables`), `/billing/generate`, `/billing/proofs` | `InvoiceCenterPage.tsx` (1,004), `GenerateInvoicePage.tsx` (866), `PaymentProofsDirectoryPage.tsx` (670), `PaymentsDirectoryPage.tsx` (970), `ReceivablesManagementPage.tsx` (1,118) + 8 `billing/components/*` | **PARTIALLY FUNCTIONAL** | `InvoiceCenterPage` hardcodes `'2026-11'` date filters; `ApplyCreditNoteModal` & `IssueRefundModal` & `PaymentProofsDirectoryPage` hit stale React state closures post-command; `GenerateInvoicePage` ignores `APPLY_ADVANCE_TO_INVOICE` errors & hardcodes `Tax (16% Standard)`; `ClientDuesDetailDrawer` `"Apply Advance"` just opens `ReceivePaymentModal`; `ReceivePaymentModal` drops `notes` on invoice-only payments. |
| 9 | **Client Ledgers (Khata) & Payment Accounts** | `/finance/client-ledgers`, `/finance/accounts` (`?tab=accounts\|transactions`) | `ClientLedgersPage.tsx` (841), `PaymentAccountsPage.tsx` (709), `AccountTransactionsPage.tsx` (690) + `AccountFormModal`, `DeactivateAccountModal`, `TransferFundsModal`, `PrintClientStatementModal`<br>*(Orphaned: `CreditsAndAdjustmentsPage.tsx` 816)* | **PARTIALLY FUNCTIONAL** *(Active)* / **NOT MOUNTED** *(`CreditsAndAdjustmentsPage`)* | Active finance modals use raw `dispatch` inside `try/catch`; `AccountTransactionsPage` omits `'REVERSAL'` filter pill; `PrintClientStatementModal` hardcodes company/contact strings; `CreditsAndAdjustmentsPage` is unrouted (`App.tsx:94` redirects `/finance/adjustments`). |
| 10 | **Archived Non-SaaS Accounting** | Redirected to `/finance/client-ledgers` (`App.tsx:99-102`) | `CompanyExpensesPage`, `ChartOfAccountsPage`, `GeneralLedgerPage`, `TrialBalancePage` + 7 finance modals/drawers | **ARCHIVED / DEPRECATED** | Intentionally excluded from active SaaS control-plane routes; still present on disk with broken `dispatch` `try/catch` and hardcoded balance/date banners. |
| 11 | **SaaS Reporting Center (7 Active Reports)** | `/reports` + 7 sub-routes (`/reports/detailed-income`, `salon-growth`, `receivables-aging`, `mrr-arr`, `renewals-forecast`, `churn-retention`, `collections-performance`) | `ReportsCenterPage.tsx` (351), 7 active report pages, `ReportFilterToolbar.tsx` (206), `ReportExportModal.tsx` (245), `exportUtils.ts` (347) | **PARTIALLY FUNCTIONAL** | Reports reconcile cleanly for active invoices/AR, but `DetailedIncome`, `SalonGrowth`, `MrrArr`, `OutstandingReceivables`, `RenewalsPipeline` render unfiltered `grandTotals`/KPIs alongside filtered search rows; `SalonGrowth` double-counts `GRACE` into `closingActiveSalons`; `RenewalsPipeline` includes `SUSPENDED`; CSV omits `grandTotals`; `ReportExportModal` hardcodes `Super Administrator`; no RBAC export checks. |
| 12 | **Archived Non-SaaS Reports (5 Reports)** | Redirected to `/reports` (`App.tsx:115-119`) | `IncomeExpenseOverviewPage`, `DetailedExpenseReportPage`, `ProfitAndLossReportPage`, `BalanceSheetPage`, `CashFlowStatementPage` | **ARCHIVED / DEPRECATED** | Excluded company-level P&L, Balance Sheet, Cash Flow, and Expenses reports. (`P&L` also has a credit-note double-subtraction bug in `reports.ts`). |
| 13 | **Hosting, Providers & Domains** | `/infrastructure` | `InfrastructureCenterPage.tsx` (825) + 5 `infrastructure/*.tsx` modals + `infrastructureAdapters.ts` (181) | **MOCK OR SIMULATED** | Simulated DNS checks, mock provider ping diagnostics, mock environment deploys; `DeployEnvironmentModal` discards `notes` textarea; modals wrap raw `dispatch` in `try/catch`; zero `selectHasPermission('HOSTING_DOMAINS')` enforcement; `ADD/UPDATE_INFRASTRUCTURE_PROVIDER` have no UI. |
| 14 | **System Settings** | `/settings` | `SettingsCenterPage.tsx` (1,291) | **PARTIALLY FUNCTIONAL / BROKEN RESET** | `handleResetToDefaults` fails to reset `draftSettings`; `operatingPortal` `*` not validated; Tab 7 leaks user/role events into system log and lacks `redactSensitiveAuditDetails`; omitted `GATEWAY` payment method; zero RBAC checks; actor hardcoded. |
| 15 | **Portal Users & Role Permissions** | `/users` | `PortalUsersPage.tsx` (1,407) | **PARTIALLY FUNCTIONAL / BROKEN ERROR HANDLING** | Imports `selectHasPermission` unused; raw `dispatch` inside `try/catch` (reducer rejections crash render after showing toast); `RESTRICTED` filter has no action button; `"Reset to Defaults"` not locked for `SUPER_ADMIN`; `notes` fields in state have no inputs. |
| 16 | **Forensic Platform Audit Logs** | `/audit` | `AuditCenterPage.tsx` (362) + 4 `audit/components/*` | **FULLY FUNCTIONAL IN FRONTEND** *(best RBAC adherence)* | Enforces `ADMINISTRATION.view` and `ADMINISTRATION.export` for CSV/PDF (though `Print` is unguarded); `AuditFilterToolbar` omits `'expense'` category; `getAuditEntityRoute` points `paymentproof` to `/billing/payments` instead of `/billing/proofs`. |

---

## PART 8 — UI/UX & DESIGN SYSTEM AUDIT

### 8.1 Color Palette, Fonts & Global Styling (`src/index.css` & `index.html`)
- **Brand Tokens (CSS Custom Properties in `:root`):**
  - Primary Accent Rose: `#B82E69` (`--brand-rose`), Hover: `#851C47`, Active: `#6F1339`, Deep Wine: `#9D2558`, Plum: `#550C2C`
  - Surfaces & Backgrounds: Canvas `#FAF8F9`, Blush `#FDF2F5`, Soft Pink `#FCE8EC`
  - Text Hierarchy: Heading `#18191B`, Body `#23151D`, Muted `#78616C`, Subtle `#A38D98`
  - `.glass-surface`: `rgba(255, 255, 255, 0.78)`, `backdrop-filter: blur(24px) saturate(150%)`, `1px solid rgba(255, 255, 255, 0.9)`.
- **Typography:** Strict single font family **`Inter`** (`index.html` Google Fonts link + universal `*` CSS override `!important`), weight normalization capping `.font-black`/`.font-extrabold` to `700`, tabular numerals (`font-variant-numeric: tabular-nums; font-feature-settings: "tnum" 1`) enforced on `.font-mono` and `.tabular-nums`.
- **Light Mode Enforcement:** `color-scheme: light` plus `@custom-variant dark (&:where(.dark, .dark *));` prevents OS dark mode from overriding surfaces, though several feature files (e.g., `PlansCataloguePage`, `PlanDetailDrawer`) include `dark:` classes that are currently inert.

### 8.2 Shell, Layout & Responsive Structure
- **Viewport Lock:** Root container `h-[100dvh] w-full overflow-hidden flex flex-col` with 4 decorative blurred gradient orbs (`fixed pointer-events-none z-0`).
- **Sidebar (`PlatformSidebar.tsx`):** Desktop expanded width `288px` (`w-72`), collapsed capsule dock `80px` (`w-20`), floating dark tooltips in collapsed mode, dynamic proof count badge (`selectDynamicNavBadges`), collapsible groups.
- **Mobile Drawer (`MobileSidebarDrawer.tsx`):** Visible `< 768px` (`md:hidden`), frosted overlay.
- **Header (`PlatformHeader.tsx`):** `64px` (`h-16`) sticky top bar with collapse toggle, dynamic breadcrumb from `findNavItemByPath()`, `Ctrl+K` / `⌘K` Command Palette trigger, Simulation Date pill + pulsing `DEMO ENVIRONMENT` button (both launch `DevSimulationModal`), Notification bell with `selectPendingProofsCount` badge, and Profile trigger.

### 8.3 Reusable UI Primitive Library (`src/components/ui/`)
18 exported primitives (`index.ts`) + `RouteLoadingFallback.tsx`:
- **Layout & Surfaces:** `PageContainer`, `PageHeader`, `SectionHeading`, `GlassCard`, `Card`
- **KPI & Data Display:** `VelvetStatCard` (4 gradients: `rose`, `wine`, `deep`, `plum`), `MetricCard`, `StatusBadge`, `Badge`, `.platform-records` sticky-header CSS tables with responsive horizontal containers (`.responsive-table-container`) + mobile card stacks on key directories (`TenantsDirectoryPage`, `InvoiceCenterPage`, `PaymentsDirectoryPage`, `PaymentProofsDirectoryPage`).
- **Controls & Inputs:** `Button`, `PrimaryButton`, `SecondaryButton`, `IconButton`, `FilterPill`, `Input`
- **Feedback & States:** `EmptyState`, `LoadingSkeleton`, `RouteLoadingFallback`, `RoutePlaceholder`
- **Icons:** Strictly `lucide-react`.

### 8.4 UX / UI Consistency Observations (No Redesign Authorized)
- **Async/Simulated Feedback:** Almost all financial & lifecycle modals implement clean inline validation banners, confirmation checkboxes, and success receipts. Because no real HTTP calls exist, zero network loading spinners or HTTP retry error handlers exist on mutations (only synthetic `setTimeout` delays in `ConfigureProviderModal`, `DnsInstructionsModal`, `DeployEnvironmentModal`).
- **Hardcoded Persona Chrome:** Header/Sidebar display `Super Administrator` / `SA` statically even after switching `currentPortalUser` in `ProfileModal`. Backend integration must read `selectCurrentPortalUser(state)` dynamically across shell chrome while preserving all Rose Velvet glassmorphism visual patterns.

---

## PART 11 — VERIFICATION SUMMARY

| Verification Check | Command Run | Exact Outcome |
| :--- | :--- | :--- |
| TypeScript Type Check | `npm run lint` (`tsc --noEmit`) | **FAILED (Exit 1):** 1 error at `src/features/tenants/TenantsDirectoryPage.tsx(194,35)` (`TS2345`). |
| Automated Test Suite | `npm test` (`vitest run`) | **PASSED:** 3 files, 560 tests passed in 8.26s (`financialEngine.test.ts` 550, `batch11cSignoff.test.ts` 5, `batch11dRefinements.test.ts` 5). Zero skipped. |
| Production Bundler | `npm run build` (`vite build`) | **PASSED:** 1,999 modules transformed, bundle built in 4.26s (Rolldown/esbuild ignores TS error). |
| Financial Matrix Audit | `npx tsx scripts/audit-financial-matrix.ts` | **COMPLETED (Exit 0):** Verified integer paisa AR (`PKR 27,833.33`), MRR (`PKR 25,900.00`), Cleared Collections (`PKR 79,200.00`), Client Advances (`PKR 60,500.00`), Asset Double-Entry (`0.00 PKR`), and surfaced Accrual vs Billed & `SalonGrowth` variance. |
| Live Browser E2E (`Playwright`) | `scripts/run-browser-acceptance.mjs` | **NOT RUN in this session:** Requires a running server on `http://localhost:3000`; documented as a verification gap (runtime browser checks were not executed). |
