# SalonSys SaaS Platform Portal — Backend Step 1 Implementation Report

**Phase:** Backend Development — Step 1 of 5 (Infrastructure, PostgreSQL Schema & Prisma Foundation)  
**Project Root:** `E:\Salonsys Saas Final Portal\salonsys-saas-platform-portal`  
**Backend Workspace:** `backend/`  
**Scope Enforcement:** Infrastructure & Schema ONLY — Zero business APIs mounted, zero frontend files modified, zero connections to or changes in `E:\Salon SAAS Final Software`.

---

## 1. Summary of Completed Work

1. **Independent Backend Scaffold (`backend/`):**
   - Configured Node.js (`v24.19.0` verified) + TypeScript (`^5.8.3`, strict `NodeNext` ESM) + Express (`^4.22.3`) + Prisma (`^6.19.3`) + Zod (`^3.24.2`) + Pino (`^9.6.0`).
   - Moved frontend files cleanly into `frontend/` (`package.json`, `tsconfig.json`, `vite.config.ts`, `src/`, `public/`, `scripts/`) while keeping `PlatformStore`, routes, UI, and `localStorage` completely intact (`frontend/src/test/batch11cSignoff.test.ts` updated for `frontend/` relative depth to `BACKEND_READINESS_BLUEPRINT.md`).
2. **Complete Relational PostgreSQL Schema (`backend/prisma/schema.prisma`):**
   - Designed **48 relational models** across 9 business/integration sections (A–I), preserving all approved enums, workflows, integer-paisa precision (`BigInt` / `@db.BigInt`), and audit attribution.
   - Excluded all 6 archived non-SaaS accounting modules (Expenses, GL/COA, Trial Balance, P&L, Balance Sheet, Cash Flow).
   - Zero hardcoded commercial price defaults inside Prisma schema or SQL migration DDL.
3. **PostgreSQL Migration & Engine-Level Constraints (`backend/prisma/migrations/0001_init/migration.sql`):**
   - Generated complete PostgreSQL DDL via `prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script`.
   - Added **3 partial unique indexes** (`idx_invoices_renewal_natural_key`, `idx_payments_account_ref_active`, `idx_salon_domains_primary_active`) and **16 PostgreSQL `CHECK` constraints** enforcing non-negative paisa balances, end-exclusive period ordering (`periodStart < periodEnd`), refund ceiling bounds (`refundedAmountPaisa <= amountPaisa`), and distinct transfer accounts (`fromAccountId <> toAccountId`).
4. **Minimal Infrastructure APIs (`backend/src/modules/health/`):**
   - `GET /api/v1/health` — Returns structured liveness JSON with HTTP `200`, `x-correlation-id`, uptime, and zero sensitive internals.
   - `GET /api/v1/health/database` — Executes `SELECT 1` probe with timeout handling (`DB_CONNECT_TIMEOUT_MS`); returns `200` when connected or `503` degraded JSON with error code & masked connection target (`***:***`) when unconfigured/unreachable.
   - Unknown/unimplemented business routes return structured `404 ROUTE_NOT_FOUND` JSON without fabricated success responses.
5. **Non-Destructive Repeatable Baseline Seed (`backend/prisma/seed.ts`, `backend/prisma/seedConfig.ts`):**
   - Upserts the 6 canonical roles and 48 role-permission entries (`8 modules × 7 actions`), locking `SUPER_ADMIN` while preserving customizations on all other roles.
   - Seeds default singleton `SystemSettings` (`defaultReceivingAccountId: null`, 16% tax config, 3-day grace, 7-day lead) only if absent.
   - Seeds approved `BASIC` (7 modules), `STANDARD` (15 modules), and `PRO` (20 modules) initial immutable v1 versions only if absent.
   - Supports secure operator-provided Argon2id/bcrypt hash or single-use SHA-256 invite-only bootstrap for root `SUPER_ADMIN` (`isProtected: true`) — rejects plaintext passwords and skips cleanly if unconfigured.
   - Strictly **0 demo salons, 0 dummy invoices, 0 mock payments, and 0 mock accounts inserted**.

---

## 2. Database-Design Inconsistencies Explicitly Resolved

| Inconsistency Identified in Frontend Audit | Resolution Implemented in Backend Schema (`prisma/schema.prisma`) |
| :--- | :--- |
| **`BillingAnchorType` mismatch** (`CALENDAR_MONTH` vs `FIRST_OF_MONTH`) | Added all 5 frontend enum values (`ANNIVERSARY`, `FIRST_OF_MONTH`, `CUSTOM`, `CUSTOM_FIRST_PERIOD`, `CALENDAR_MONTH`) so ingestion never drops anchors, while normalizing calendar-1st calculation behavior. |
| **Mutable `Invoice.totalPaisa` on `APPLY_CREDIT_NOTE`** | Preserved immutable `grossTotalPaisa` separately from `creditNotesTotalPaisa`, `paidAmountPaisa`, and `outstandingPaisa` + `CreditNote` + `InvoiceAdjustmentHistory`. |
| **Full `PAYMENT_REFUND` collided with `PaymentStatus.REVERSED` in `clientLedger.ts`** | Added distinct `PARTIALLY_REFUNDED` and `REFUNDED` values to `PaymentStatus` and separated `RefundRecord` from `PaymentReversal`, reserving `REVERSED` exclusively for bounced/recalled payments. |
| **Missing setup settlement tracking on proofs & advance applications** | Stored explicit `setupFeeSettledPaisa` & `subscriptionSettledPaisa` on `Invoice` and `setupFeePaisa`/`subscriptionPaisa`/`extraBranchPaisa` on `InvoiceAllocation` for all allocation paths (`CLEARED_PAYMENT`, `CUSTOMER_ADVANCE`, `CREDIT_NOTE`). |
| **Dangling `defaultReceivingAccountId: 'acc-bank-01'` in `SystemSettings`** | Modeled `SystemSettings.defaultReceivingAccountId` as nullable UUID FK to `payment_accounts(id)` (`ON DELETE SET NULL`), seeded initially as `null`. |
| **Hardcoded `usr-admin-01` / `SUPER_ADMIN` audit actors** | Linked `PlatformAuditEvent`, `Invoice`, `Payment`, `PaymentProof`, `RefundRecord`, `PaymentReversal`, `InternalAccountTransfer`, `PlanPublicationLog`, etc. via nullable FKs to `PortalUser` alongside `actorName`/`actorRole` snapshots. |
| **Plaintext/unprotected admin & invitation handling** | Added `passwordHash`, `mfaSecretEnc`, `UserInvitation.tokenHash` (SHA-256 hashed), `AuthSession.refreshTokenHash`, `PasswordResetToken.tokenHash`, and `isProtected` flag on `PortalUser`. |
| **Provider credentials & Salon App tenant separation** | Added `credentialVaultRef` (Vault/KMS reference only, zero raw API tokens) on `InfrastructureProvider`, plus `ExternalAppTenantMapping` keeping Platform `Tenant.id` cleanly separated from external `externalTenantId`. |

---

## 3. Unresolved Decisions / Environment Blockers

1. **Local PostgreSQL Migration Execution (`BLOCKED`):** Local `postgresql-x64-18` service is running on `127.0.0.1:5432`, but requires operator authentication (`psql: error: connection to server at "127.0.0.1", port 5432 failed: fe_sendauth: no password supplied`). `backend/.env` has intentionally **not** been created with guessed credentials, and live `prisma migrate deploy` / `prisma migrate status` / live DB seed execution against PostgreSQL remain **BLOCKED** until the operator creates a dedicated database (e.g. `salonsys_platform_dev`) and sets `DATABASE_URL` and `DIRECT_URL` in `backend/.env`.
2. **Pre-Existing Frontend Issue Preserved (Untouched per Scope):** Root `npm run lint` still reports the pre-existing `TS2345` error in `src/features/tenants/TenantsDirectoryPage.tsx(194,35)` (`evaluateLifecycle({ asOfDate: currentDate })`), documented during audit and left untouched in Step 1.
3. **Open Domain Policies Ahead of Steps 3–5:** Multi-month custom proration rules, GST/PRA tax applicability rules per province, provisional vs approved quotas on `STANDARD`/`PRO`, and whether overdue `GRACE` vs `PAST_DUE` retains SaaS app access must be confirmed with stakeholders before Step 3–4 business logic coding.
