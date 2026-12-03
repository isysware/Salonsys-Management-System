# SalonSys SaaS Platform Portal — Backend API Implementation Sequence (Steps 1–5)

This roadmap sequences remaining backend work strictly after **Step 1 (Foundation & Schema)**. Business APIs listed under Steps 2–5 are **NOT implemented yet**.

---

## Step 1 (Completed) — Foundation, PostgreSQL Schema & Health APIs
- Backend workspace (`backend/`), Express + Zod + Pino + Prisma `6.19.3` setup.
- Complete 48-model Prisma schema + `0001_init` migration SQL + partial unique indexes & `CHECK` constraints.
- Non-destructive baseline seed (`roles`, `role_permissions`, `system_settings`, approved `plans`, secure Super Admin bootstrap).
- Infrastructure routes ONLY:
  - `GET /api/v1/health`
  - `GET /api/v1/health/database`

---

## Step 2 (Completed) — Authentication, Session Security, Dynamic User/Page RBAC & Administration APIs
1. **Step 1 Database Readiness Resolved:**
   - Dedicated `salonsys_platform_dev` and isolated `salonsys_platform_test` PostgreSQL databases provisioned, `0001_init` and `20261203094421_step2_auth_dynamic_rbac` applied, and repeatable non-destructive baseline seed verified (6 roles, 48 role permissions, 24 active page definitions, 3 approved plans, singleton settings, 0 demo tenants/invoices/payments).
2. **Auth Module (`/api/v1/auth/*`):**
   - `POST /login` (Argon2id verification, `ACTIVE` check after password validation for enumeration resistance), `POST /refresh` (rotation + reuse detection revoking all sessions via `auth_sessions`), `POST /logout`, `POST /logout-all`, `GET /me`, `POST /change-password` (session invalidation), `POST /forgot-password`, `POST /reset-password`, `POST /accept-invitation`.
3. **RBAC & Dynamic Custom User/Page Privileges (`/api/v1/roles/*`, `/api/v1/permissions/*`, `/api/v1/users/:id/privileges*`):**
   - Preserved 6 roles & 8×7 `RolePermission` matrix (`SUPER_ADMIN` locked).
   - Added `PagePermissionDefinition` (24 active routes across 8 modules), `UserPagePermissionOverride` (`ALLOW`/`DENY` per user+page+action), `PermissionAuditHistory`, deterministic effective permission resolver, protected root Super Admin invariants, last-active Super Admin anti-lockout, and delegation ceiling checks.
4. **Users, Settings & Audit (`/api/v1/users/*`, `/api/v1/settings*`, `/api/v1/audit-events`):**
   - Full paginated user lifecycle, session listing/revocation, field-validated `SystemSettings` preserving `defaultReceivingAccountId: null`, and redacted append-only `PlatformAuditEvent` feed.
5. **Mandatory Deferred Frontend Batch Requirement:**
   - Future frontend integration step MUST implement **User Management**, **User Privileges** (module/submodule/page/operation checkboxes, Select/Clear All & Module, search, granted counts, reset to defaults, protected indicators), and **Dynamic Workspace** (permission-driven sidebar, navigation, routes, dashboard widgets, reports, and quick actions) wired to Step 2 APIs.

---

## Step 3 — Plans Catalogue, Tenant Onboarding & Subscription Lifecycle APIs
1. **Plans & Versioning (`/api/v1/plans/*`):**
   - Draft creation/editing/discard (`PlanDraftVersion`), 20-feature entitlement flags, provisional quota limits, atomic `publish` to immutable `PlanVersion`, plan archiving (`ARCHIVE_PLAN_FOR_NEW_SIGNUPS`), and bulk price migration.
2. **Tenants & 6-Step Onboarding (`/api/v1/tenants/*`):**
   - Atomic `POST /api/v1/tenants/onboard` transaction (fixing frontend `CALENDAR_MONTH` anchor & `systemSettings` tax rate disconnect).
   - Store `ExternalAppTenantMapping` and emit `TransactionalOutboxEvent` (`tenant.provisioned`) without calling external app yet.
3. **Subscriptions & Lifecycle (`/api/v1/subscriptions/*`):**
   - Lifecycle transitions (`GRANT_GRACE`, `TOGGLE_HOLD`, `SET_PAST_DUE`, `SUSPEND`, `REACTIVATE`, `CANCEL`, `CHANGE_BILLING_CYCLE`).
   - Plan upgrade/downgrade proration (`calculatePlanChangePreview`), scheduled changes, temporary discounts, and background clock evaluation worker.

---

## Step 4 — Billing, Collections, Customer Khata & Treasury Accounts APIs
1. **Invoicing (`/api/v1/invoices/*`):**
   - Single & batch renewal billing honoring natural deduplication key, credit notes (keeping `grossTotalPaisa` immutable), invoice voiding, and advance credit application (`APPLY_ADVANCE_TO_INVOICE`).
2. **Collections & Proofs (`/api/v1/payments/*`, `/api/v1/payment-proofs/*`):**
   - Idempotent payment posting with `SETUP_FIRST` allocation split, surplus Khata advance deposit, and proof verification/rejection with object storage slip URLs.
3. **Refunds, Reversals & Accounts (`/api/v1/refunds`, `/api/v1/accounts/*`, `/api/v1/clients/:id/ledger`):**
   - Separate `RefundRecord` vs `PaymentReversal` (fixing `clientLedger.ts` double-debit bug), asset-based `AccountLedgerEntry` postings, internal transfers, and reconciliated client Khata statements.

---

## Step 5 — Reporting, Infrastructure Domains, Frontend Cutover & Salon App Sync
1. **Reporting & Analytics (`/api/v1/reports/*`, `/api/v1/analytics/*`):**
   - Server-computed 7 active SaaS reports (fixing `SalonGrowthReport` `GRACE` double-count and `RenewalsPipeline` `SUSPENDED` exclusion) + RBAC-enforced server/client exports.
2. **Infrastructure & Domains (`/api/v1/infrastructure/*`):**
   - Custom domain mapping, automated DNS CNAME/TXT verification, hosting environments, and encrypted Vault/KMS provider credentials.
3. **Frontend API Migration & Outbox Sync:**
   - Replace `PlatformStore` `localStorage` simulation with REST API client; fix `TenantsDirectoryPage.tsx:194` & modal `CommandResult` checks; enable controlled webhook sync to Salon Management Software (`E:\Salon SAAS Final Software`).
