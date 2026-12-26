# SalonSys SaaS Platform Portal — Backend API Implementation Sequence (Steps 1–5)

This roadmap sequences backend work across **Steps 1–5**. **Steps 1–4 are completed**, while **Step 5 remains intentionally deferred**. Every task MUST comply with [`../DEVELOPMENT_RULES.md`](../DEVELOPMENT_RULES.md).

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

## Step 3 (Completed) — Plans Catalogue, Tenant Onboarding & Subscription Lifecycle APIs
1. **Plans & Versioning (`/api/v1/plans/*`):**
   - Full plans directory, feature catalog (`20` keys), version history, `PlanDraftVersion` create/edit/compare/discard, atomic row-locked `publish` preserving existing `PlanVersion` contracts and strict `BASIC` 1-branch / zero extra-branch invariant, archive/unarchive, and audit logging.
2. **Tenants & Staged/Atomic Onboarding (`/api/v1/tenants/*`):**
   - Idempotent atomic `POST /api/v1/tenants/onboard` and 5-stage + review/complete persisted onboarding (`/onboarding/start`, `/:onboardingId`, `/:onboardingId/stage`, `/:onboardingId/complete`, `/:onboardingId/retry`, `/:onboardingId/abandon`, `/:onboardingId/history`), tenant directory/detail/update/lifecycle status, owner management, branch CRUD enforcing `maxBranches` quota & single-primary invariant, SaaS entitlement resolver, and tenant audit history.
   - Emits `TransactionalOutboxEvent` (`tenant.provisioned`, `tenant.status_changed`, `subscription.*`) and manages `ExternalAppTenantMapping` without modifying `E:\Salon SAAS Final Software`.
3. **Subscriptions & Lifecycle (`/api/v1/subscriptions/*`):**
   - Subscription creation/activation (gated behind Step 4 payment clearance or explicit `authorizedOverride` on initial pending onboarding), lifecycle state machine (`ACTIVATE`, `GRANT_GRACE`, `SET_HOLD`, `RELEASE_HOLD`, `SET_PAST_DUE`, `SUSPEND`, `REACTIVATE`, `CANCEL`), agreed/bulk price adjustment preview & apply, single active temporary discount enforcement (anti-stacking index), plan change proration preview & scheduled plan change (`ONE_PENDING` guard + cancel), and Step 4-deferred renewal eligibility inspection.
   - Deferred to Step 4+: automatic payment-settlement activation webhook/trigger, actual invoice generation during renewal or immediate upgrade charge posting, credit notes, and background clock cron worker.

---

## Step 4 (Completed) — Billing, Collections, Customer Khata & Treasury Accounts APIs
1. **Invoicing (`/api/v1/invoices/*`):**
   - Atomic onboarding `FIRST_INVOICE` creation (reading live `SystemSettings` tax configuration), single & advisory-locked batch renewal billing (`BillingBatchRun`), natural deduplication key, credit notes with immutable `grossTotalPaisa` and overpayment Khata/Refund resolution, controlled invoice voiding & replacement tracking, `APPLY_ADVANCE_TO_INVOICE`, and operational receivables aging summary.
2. **Collections & Proofs (`/api/v1/payments/*`, `/api/v1/payment-proofs/*`):**
   - Idempotent payment posting (`CLEARED` & `PENDING_CLEARANCE`), pending payment clearance, canonical `SETUP_FIRST` component settlement (including tax-bearing lines), surplus Khata advance deposit, payment-settled subscription activation/cycle extension, and private magic-byte-verified proof upload/download/verify/reject (honest S3 unconfigured error when `PROOF_STORAGE_DRIVER=s3`).
3. **Refunds, Reversals & Accounts (`/api/v1/refunds/*`, `/api/v1/accounts/*`, `/api/v1/clients/:tenantId/ledger*`):**
   - Separate `RefundRecord` (supporting both direct authorized refund and two-step request/approve with self-approval restriction) vs `PaymentReversal`, canonical server-side client Khata ledger (eliminating `clientLedger.ts` double-debit defect by keeping `PaymentStatus.REFUNDED` distinct from `REVERSED`), asset-based `AccountLedgerEntry`, deadlock-safe `InternalAccountTransfer`, and full double-entry portfolio reconciliation.

---

## Step 5 — Reporting, Infrastructure Domains, Frontend Cutover & Salon App Sync
1. **Reporting & Analytics (`/api/v1/reports/*`, `/api/v1/analytics/*`):**
   - Server-computed 7 active SaaS reports (fixing `SalonGrowthReport` `GRACE` double-count and `RenewalsPipeline` `SUSPENDED` exclusion) + RBAC-enforced server/client exports.
2. **Infrastructure & Domains (`/api/v1/infrastructure/*`):**
   - Custom domain mapping, automated DNS CNAME/TXT verification, hosting environments, and encrypted Vault/KMS provider credentials.
3. **Frontend API Migration & Outbox Sync:**
   - Replace `PlatformStore` `localStorage` simulation with REST API client; fix `TenantsDirectoryPage.tsx:194` & modal `CommandResult` checks; enable controlled webhook sync to Salon Management Software (`E:\Salon SAAS Final Software`).

