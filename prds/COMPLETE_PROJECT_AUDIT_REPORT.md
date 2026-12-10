# SalonSys SaaS Platform Portal — Complete Backend, Architecture & Frontend Integration Audit

**Audit Date:** 2026-12-07  
**Project Workspace:** `E:\Salonsys Saas Final Portal\salonsys-saas-platform-portal`  
**Separate Operational Application (Untouched):** `E:\Salon SAAS Final Software`  
**Audit Mode:** Independent, non-destructive source-code, database, migration, test, and integration verification.

---

## 1. Executive Summary & Verifiable Progress

| Metric | Verified Value | Evidence |
| :--- | :--- | :--- |
| **Backend Completion (Steps 1–4 of 5)** | **~80%** (13 of 16 core/Step-5 areas complete, 1 partial, 2 not started) | `backend/src/modules/` (14 directories), `backend/prisma/schema.prisma`, `vitest run` |
| **Frontend ↔ Backend Integration** | **~2–5%** (API client & Auth scaffolding only; 0% business data) | `frontend/src/api/`, `frontend/src/store/PlatformStore.tsx` (`salonsys_platform_state_v2`) |
| **Prisma Models / Enums / Migrations** | **52 models / 49 enums / 4 applied migrations** | `backend/prisma/schema.prisma`, `npx prisma migrate status` |
| **Backend Lint / Build / Tests** | **PASS** (`tsc --noEmit`: 0, `tsc`: 0, `vitest`: 10 files / 42 tests) | `task-1186` output |
| **Frontend Lint / Build / Tests** | **LINT & BUILD FAIL** (`App.tsx` JSX error), `vitest`: 3 files / 560 mock tests | `task-1187` output |

### Documentation vs. Actual Codebase
- `prds/IMPLEMENTATION_STATUS.md` is **outdated**: its header still claims `"Strict Scope: Frontend-Only Architecture (No backend, APIs, database, or production auth)"`, whereas `backend/` now contains a full Express + TypeScript + Prisma + PostgreSQL control plane for Steps 1–4.
- `prds/BACKEND_STEP1_IMPLEMENTATION_REPORT.md` through `prds/BACKEND_STEP4_IMPLEMENTATION_REPORT.md` accurately reflect the backend implementation, but **frontend integration has not been completed**.

---

## 2. Automated & Runtime Verification Evidence

### 2.1 Backend (`backend/`)
Executed non-destructively against `salonsys_platform_dev` / test harness:
- `npm run lint` (`tsc -p tsconfig.json --noEmit`): **PASS** (`exit 0`)
- `npm run build` (`tsc -p tsconfig.json`): **PASS** (`exit 0`)
- `npm test` (`vitest run`): **PASS** (`10` test files, `42/42` tests passed in `57.46s`), including:
  - `src/tests/health.test.ts` (5 tests)
  - `src/tests/schemaAndMigration.test.ts` (4 tests)
  - `src/tests/seed.test.ts` (2 tests)
  - `src/tests/configAndMoney.test.ts` (4 tests)
  - `src/tests/permissionResolver.test.ts` (6 tests)
  - `src/tests/step3DomainMath.test.ts` (3 tests)
  - `src/tests/step3LiveDb.test.ts` (4 live PostgreSQL integration tests)
  - `src/tests/step4FinancialMath.test.ts` (3 tests)
  - `src/tests/step4LiveDb.test.ts` (live PostgreSQL billing/collections/khata/refunds integration tests)
- `npx prisma validate`: **PASS** (`The schema at prisma\schema.prisma is valid`)
- `npx prisma migrate status`: **PASS** (`4 migrations found in prisma/migrations`, `Database schema is up to date!`)

### 2.2 Frontend (`frontend/`)
- `npm run lint` (`tsc --noEmit`): **FAIL** (`exit 1`)
  - `src/App.tsx(148,9): error TS17002: Expected corresponding JSX closing tag for 'PlatformProvider'.`
  - `src/App.tsx(149,5): error TS1005: ')' expected.`
- `npm run build` (`vite build`): **FAIL** (`exit 1`, same `src/App.tsx` JSX closing tag error).
- `npm test` (`vitest run`): **PASS** (`3` test files, `560/560` tests passed — all 560 tests run against the local mock `PlatformStore` / `financialEngine.ts`, **not** against the backend API).

---

## 3. Backend Architecture Review

- **Runtime & Stack (`backend/package.json`):** Node.js `>=22.0.0`, TypeScript `5.8.3`, Express `4.22.3`, Prisma `6.19.3`, Zod `3.24.2`, Argon2 `0.45.2`, Jose `6.2.19`, Pino `9.6.0`, Helmet `8.1.0`, CORS `2.8.6`, Cookie-Parser `1.4.7`.
- **Application Bootstrap (`backend/src/app.ts`):**
  - Security middleware: `helmet`, `cors` (configured via `CORS_ORIGINS`), `cookieParser`, `express.json`.
  - Request logging: `requestLogger.ts` (Pino structured JSON with `correlationId`).
  - Centralized error handling: `errorHandler.ts` + `notFoundHandler.ts` + typed `lib/errors.ts` (`ForbiddenError`, `ConflictError`, `NotFoundError`, etc.).
  - Mounted routers under `/api/v1`: `health`, `rbac`, `audit`, `auth`, `users`, `settings`, `plans`, `tenants`, `subscriptions`, `integration`, `invoices` (`billing`), `payments`, `payment-proofs`, `refunds` (`collections`), `clients` (Khata), `accounts`.
- **Separation:** Cleanly separated from `frontend/` and completely isolated from `E:\Salon SAAS Final Software`.

---

## 4. Database & Prisma Integrity (`backend/prisma/schema.prisma`)

- **Scale:** **52** models, **49** enums, **4** applied migrations:
  1. `0001_init`
  2. `20261203094421_step2_auth_dynamic_rbac`
  3. `20261203152000_step3_onboarding_and_subscription_guards`
  4. `20261203154000_step4_billing_khata_proofs_refunds`
- **Key Integrity Guarantees:**
  - **Integer Paisa Precision:** All monetary columns use integer paisa (`BigInt`/`Int`) — no floating-point currency drift.
  - **Immutable Plan Versions:** `PlanVersion` is locked once published; `Subscription` links to `planVersionId` so active salon contracts are protected from future catalogue price changes.
  - **Double-Entry Asset Ledger:** `PaymentAccount`, `AccountLedgerEntry`, and `AccountTransfer` enforce debit/credit ledger posting.
  - **Idempotency & Uniqueness:** Unique constraints on invoice numbers/billing keys, payment references, and `IntegrationOutboxEvent` idempotency keys.
  - **RBAC Separation:** `Role`, `RolePermission`, `PagePermissionDefinition`, and `UserPagePermissionOverride` cleanly separate role defaults from per-user page/action overrides.

---

## 5. Module-by-Module Backend & Frontend Status

| # | Module | Backend Path | Key Prisma Models | Backend Status | Frontend Integration |
| :-: | :--- | :--- | :--- | :--- | :--- |
| 1 | Health & Bootstrap | `modules/health/` | — | **COMPLETE & VERIFIED** | Not wired |
| 2 | Authentication & Sessions | `modules/auth/` | `PortalUser`, `RefreshSession`, `PasswordResetToken`, `UserInvitation` | **COMPLETE & VERIFIED** | **PARTIAL** (`api/auth.ts`, `AuthContext.tsx`, `LoginPage.tsx`; `App.tsx` broken) |
| 3 | Platform Users | `modules/users/` | `PortalUser`, `UserInvitation` | **COMPLETE & VERIFIED** | **FRONTEND MOCK ONLY** (`PortalUsersPage.tsx`) |
| 4 | Dynamic Roles & Permissions | `modules/rbac/` | `Role`, `RolePermission`, `PagePermissionDefinition`, `UserPagePermissionOverride` | **COMPLETE & VERIFIED** | **FRONTEND MOCK ONLY** |
| 5 | Audit Trail | `modules/audit/` | `AuditEvent` | **COMPLETE & VERIFIED** | **FRONTEND MOCK ONLY** (`AuditCenterPage.tsx`) |
| 6 | System Settings | `modules/settings/` | `SystemSetting` | **COMPLETE & VERIFIED** | **FRONTEND MOCK ONLY** (`SettingsCenterPage.tsx`) |
| 7 | SaaS Plans & Versioning | `modules/plans/` | `Plan`, `PlanVersion`, `PlanFeatureEntitlement` | **COMPLETE & VERIFIED** | **FRONTEND MOCK ONLY** (`PlansCataloguePage.tsx`) |
| 8 | Salon Directory & 6-Step Onboarding | `modules/tenants/` | `Tenant`, `TenantBranch`, `TenantOnboardingDraft` | **COMPLETE & VERIFIED** | **FRONTEND MOCK ONLY** (`TenantsDirectoryPage.tsx`, `SalonOnboardingWizard.tsx`) |
| 9 | Subscriptions & Lifecycle | `modules/subscriptions/` | `Subscription`, `SubscriptionPriceHistory` | **COMPLETE & VERIFIED** | **FRONTEND MOCK ONLY** (`SubscriptionsRegisterPage.tsx`) |
| 10 | SaaS Invoice Management | `modules/billing/` | `Invoice`, `InvoiceLine`, `CreditNote` | **COMPLETE & VERIFIED** | **FRONTEND MOCK ONLY** (`InvoiceCenterPage.tsx`, `GenerateInvoicePage.tsx`) |
| 11 | Payment Collections & Proofs | `modules/collections/` | `Payment`, `PaymentAllocation`, `PaymentProof` | **COMPLETE & VERIFIED** | **FRONTEND MOCK ONLY** (`PaymentsDirectoryPage.tsx`, `PaymentProofsDirectoryPage.tsx`) |
| 12 | Customer Khata, Refunds & Reversals | `modules/collections/`, `accounts/` | `CustomerAdvance`, `Refund`, `PaymentReversal` | **COMPLETE & VERIFIED** | **FRONTEND MOCK ONLY** (`ClientLedgersPage.tsx`, `CreditsAndAdjustmentsPage.tsx`) |
| 13 | Payment Accounts & Transfers | `modules/accounts/` | `PaymentAccount`, `AccountLedgerEntry`, `AccountTransfer` | **COMPLETE & VERIFIED** | **FRONTEND MOCK ONLY** (`PaymentAccountsPage.tsx`) |
| 14 | Reconciliation | `modules/reconciliation/` | — | **IMPLEMENTED BUT UNVERIFIED** | Not wired |
| 15 | Integration / Outbox | `modules/integration/` | `IntegrationOutboxEvent`, `TenantExternalMapping` | **PARTIAL** | Not wired (Step 5B) |
| 16 | 7 Active SaaS Reports & Analytics | — | — | **NOT STARTED** | **FRONTEND MOCK ONLY** (Step 5A) |
| 17 | Hosting, Domains & Infrastructure | — | — | **NOT STARTED** | **FRONTEND MOCK ONLY** (Step 5B) |

---

## 6. Authentication, RBAC & Individual User Privileges

- **Backend Enforcement (COMPLETE & VERIFIED):**
  - **Auth:** Argon2id password hashing, JWT access tokens, HttpOnly refresh cookie rotation (`RefreshSession`), CSRF token validation, password reset, and invite-only Super Admin bootstrap.
  - **A. Role-Based Permission Matrix:** 6 roles (`SUPER_ADMIN`, `ADMIN`, `BILLING_FINANCE`, `SALES_ONBOARDING`, `SUPPORT_SPECIALIST`, `AUDITOR`) × 8 modules × 7 actions (`view`, `create`, `edit`, `approve`, `refund`, `export`, `settings`) in `RolePermission`.
  - **B. Individual User-Specific Page Privileges:** Implemented in `backend/src/modules/rbac/permissionResolver.ts` (`EffectivePermissionsResult`) and `UserPagePermissionOverride` across all 24 `PORTAL_PAGE_REGISTRY` pages (`ROOT_PROTECTED`, `ROLE_DEFAULT`, `CUSTOM_OVERRIDE`, `INACTIVE_DENIED`). Verified by `step3LiveDb.test.ts` (grants, explicit `DENY`, and immediate revocation).
- **Frontend Enforcement (PARTIAL / MOCK):**
  - `AuthContext.tsx` and `LoginPage.tsx` exist, but `App.tsx` is currently broken, and `PortalUsersPage.tsx` + sidebar/route guards still read from `PlatformStore` mock personas rather than `/api/v1/auth/me` and `/api/v1/users/:id/privileges`.

---

## 7. Financial & Reporting Backend Audit

- **Backend Financial Engine (Steps 3–4):**
  - `SETUP_FIRST` partial payment allocation, separate setup/subscription discounts, configured tax rate, zero setup fee invariant on renewals, canonical client Khata (`GET /api/v1/clients/:tenantId/ledger`), refunds, reversals, and double-entry `AccountLedgerEntry` are implemented inside Prisma `$transaction` blocks and verified by `step4LiveDb.test.ts`.
- **Frontend Financial Risk:**
  - Because `frontend/` is not yet wired to the backend, the UI still executes local `PlatformStore` / `clientLedger.ts` reducer logic and stores state in `localStorage` (`salonsys_platform_state_v2`).
- **Reporting & Analytics (Step 5A — NOT STARTED):**
  - All 7 active SaaS reports (`Detailed Income`, `Salon Growth`, `Receivables Aging`, `MRR & ARR`, `Renewals Pipeline`, `Churn & Retention`, `Collections Performance`) and `PlatformAnalyticsPage` remain **FRONTEND MOCK ONLY** (`PlatformStore` + `calculations/reports.ts`). No `/api/v1/reports*` backend endpoints exist yet.

---

## 8. External Salon Management Software Compatibility

- `backend/src/modules/integration/` and Prisma models `IntegrationOutboxEvent` + `TenantExternalMapping` provide the foundational contract for mapping Platform tenants to operational salon tenants in `E:\Salon SAAS Final Software`, idempotent provisioning retries, and entitlement/status sync.
- Actual outbound webhook/worker delivery is **deferred to Step 5B**.

---

## 9. Architectural Direction, Risks & Remaining Roadmap

- **Architectural Judgment:** Sound. Clean modular Express + TypeScript + Prisma + PostgreSQL architecture with strict separation between the SaaS Control Plane and the operational Salon Management Software.
- **Critical Blockers:**
  1. `frontend/src/App.tsx` has an incomplete JSX edit that breaks `npm run lint` and `npm run build`.
  2. Frontend business modules (0% wired to backend) still run on `localStorage` (`salonsys_platform_state_v2`).
- **Remaining Implementation Roadmap:**
  1. **Immediate:** Fix `frontend/src/App.tsx` JSX closing tags so `npm run lint` and `npm run build` pass.
  2. **Intermediate Batch (Frontend Integration Steps 1–4):** Wire `AuthProvider`, permission-driven sidebar/routes, `PortalUsersPage` + Individual User Privileges UI, and replace `PlatformStore` across all Steps 1–4 modules; show honest unavailable states on deferred Step 5A/5B pages; run browser E2E against `salonsys_platform_test`.
  3. **Backend Step 5A:** Implement canonical PostgreSQL-backed Reporting & Analytics APIs (`/api/v1/reports/*`).
  4. **Backend Step 5B:** Implement Hosting/Domains & External SalonSys Integration (`IntegrationOutboxEvent` worker / webhooks).
