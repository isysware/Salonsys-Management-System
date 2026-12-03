# SalonSys SaaS Platform Portal — Backend Step 3 Implementation Report

**Phase:** Backend Development — Step 3 of 5 (Plans, Tenants, Onboarding, Subscriptions & Core SaaS Business APIs)  
**Project Root:** `E:\Salonsys Saas Final Portal\salonsys-saas-platform-portal`  
**Backend Workspace:** `backend/` | **Frontend Workspace:** `frontend/` *(Preserved untouched)* | **Docs/PRDs:** `prds/`  
**Completion Status:** **COMPLETE** *(All Step 3 PostgreSQL schema extensions, incremental migration, domain math utilities, Plans, Tenants/Onboarding, Subscriptions, Integration Outbox/Idempotency foundation APIs, dynamic RBAC route wiring, live database integration tests, compiled server smoke checks, and clean dev database checks passed.)*  
**External Isolation Confirmed:** Zero reads, writes, or modifications to `E:\Salon SAAS Final Software` or unrelated PostgreSQL databases.

---

## 1. Executive Summary

Backend Step 3 implements the core commercial SaaS backend APIs for **Plans Catalogue & Versioning**, **Tenants Directory, Owner & Branch Quotas**, **Atomic & Staged Salon Onboarding**, **Subscription Lifecycle & Proration**, and **External App Integration Outbox/Mapping Preparation** on top of the preserved Step 1–2 PostgreSQL 18 + Prisma `6.19.3` + Express `4.22.3` + TypeScript `5.8.3` platform.

Step 3 establishes all business invariants across PostgreSQL (`salonsys_platform_dev` for runtime/dev and isolated `salonsys_platform_test` for automated integration testing) while keeping **Step 4** (`invoices`, `payments`, `khata`, `accounts`, `refunds`) and **Step 5** (`reports`, `infrastructure`, live webhook dispatch, frontend cutover) cleanly deferred (`404 ROUTE_NOT_FOUND` on unimplemented endpoints). After final code edits, **8 / 8 Vitest files (35 / 35 tests)** passed cleanly alongside compiled Express server live checks and repeatable zero-demo-data baseline seeding.

---

## 2. Initial Repository & Baseline Findings (Steps 1–2 Preservation)

Before writing Step 3 code, Step 1 and Step 2 foundations were re-verified:
- `npx prisma validate` passed cleanly against `backend/prisma/schema.prisma` (**51 domain models** across Sections A–I, zero archived non-SaaS accounting models).
- `npx prisma migrate status` confirmed prior migrations (`0001_init`, `20261203094421_step2_auth_dynamic_rbac`) were up to date.
- Backend TypeScript lint (`tsc -p tsconfig.json --noEmit`), build (`tsc -p tsconfig.json`), and Step 1–2 Vitest suites (**6 files / 28 tests**) all exited `0`.
- Dedicated isolated databases remained separated: `salonsys_platform_dev` (seeded clean baseline only) and `salonsys_platform_test` (test isolation).

---

## 3. Frontend Reference Files & Domain Rules Reviewed

Existing authoritative business rules and calculations in `frontend/` and `prds/` were reviewed prior to backend implementation:
- `frontend/src/domain/calculations/planChange.ts`
- `frontend/src/domain/calculations/pricingAdjustments.ts`
- `frontend/src/domain/calculations/firstInvoice.ts`
- `frontend/src/domain/calculations/renewalBilling.ts`
- `frontend/src/domain/calculations/dates.ts`
- `frontend/src/domain/calculations/money.ts`
- `frontend/src/domain/constants/featureModules.ts`
- `frontend/src/domain/constants/plans.ts`
- `frontend/src/store/platformReducer.ts`
- `prds/BACKEND_API_IMPLEMENTATION_SEQUENCE.md` & `prds/BACKEND_STEP2_IMPLEMENTATION_REPORT.md`

Approved SaaS business semantics — integer-paisa calculations, end-exclusive coverage windows `[start, end)`, 20-key feature hierarchy, `BASIC` single-branch restriction, anti-stacking temporary discounts, contract preservation across plan republishes, and Step 3–4 activation boundaries — were brought cleanly into server-side transactional services.

---

## 4. Approved Architectural Boundaries (Step 3 vs. Steps 4–5)

| Area | Step 3 Scope (Implemented) | Deferred to Step 4 / Step 5 |
| :--- | :--- | :--- |
| **Plans & Quotas** | Plans directory, 20-key catalog, draft edit/compare/discard, atomic immutable publish, archive/unarchive | Automated bulk contract price-migration invoice generation (Step 4) |
| **Tenants & Onboarding** | Atomic `POST /onboard`, staged 5-step + review/complete + retry/abandon, tenant profile/owner/branches CRUD, entitlements, status transitions | Automated dunning & billing collection holds (Step 4) |
| **Subscriptions & Pricing** | Pending/trial/active lifecycle (`TRIAL`/`PENDING` gate), agreed pricing adjustments, temporary discount (single active), plan change preview & scheduled change, renewal eligibility inspect | Invoice generation, payment settlement activation webhook, credit notes, Khata advances, refunds, background cron clock worker |
| **Integration Outbox** | `ExternalAppTenantMapping` management, `TransactionalOutboxEvent` persistence (`PENDING`), `GET /api/v1/integration/outbox`, `IdempotencyRecord` | Outgoing HTTP delivery worker to `E:\Salon SAAS Final Software` (Step 5) |

---

## 5. Implementation Scope Summary

Implemented strictly within **Step 3 of 5**:
1. Incremental Prisma schema enhancements and PostgreSQL migration `20261203152000_step3_onboarding_and_subscription_guards`.
2. Calendar-safe end-exclusive date library (`src/lib/dates.ts`) and integer-paisa proration/percentage math (`src/lib/money.ts`).
3. Integration idempotency + transactional outbox + tenant mapping preparation (`src/modules/integration/*`).
4. Commercial Plans & Immutable Versioning module (`src/modules/plans/*`).
5. Atomic & Staged Tenant Onboarding, Owners, Branches & Entitlements module (`src/modules/tenants/*`).
6. Subscription Contract Snapshots, Lifecycle, Discounts, Pricing Adjustments, Scheduled Changes & Renewal Eligibility module (`src/modules/subscriptions/*`).
7. Full dynamic RBAC wiring (`requireAuth`, `requirePagePermission`, `requireAnyPagePermission`) and redacted audit trail across every route.

---

## 6. Files Created

| File | Responsibility |
| :--- | :--- |
| `backend/prisma/migrations/20261203152000_step3_onboarding_and_subscription_guards/migration.sql` | Incremental Step 3 PostgreSQL DDL + 3 partial unique indexes + 2 `CHECK` constraints |
| `backend/src/lib/dates.ts` | End-exclusive `Asia/Karachi` calendar date math (`parseISODate`, `isoDateToUtcDate`, `utcDateToIsoDate`, `todayIsoKarachi`, `isLeapYear`, `getDaysInMonth`, `addDays`, `addMonthsClamped`, `calculateDaysBetween`, `calculateInitialCoveragePeriod`) |
| `backend/src/modules/integration/outbox.service.ts` | `runWithIdempotency` (`IdempotencyRecord`), `enqueueOutboxEvent` (`TransactionalOutboxEvent`), `listOutboxEvents`, `getTenantIntegrationDetails`, `updateTenantExternalMapping` (`ExternalAppTenantMapping`) |
| `backend/src/modules/integration/integration.routes.ts` | `GET /api/v1/integration/outbox` protected by `CLIENTS_DETAIL.VIEW` or `INFRASTRUCTURE_CENTER.VIEW` |
| `backend/src/modules/plans/plans.service.ts` | `CANONICAL_FEATURE_ORDER` (20 keys), `FEATURE_CATALOG_META`, `FEATURE_DEPENDENCIES_META`, draft workflow, atomic publication, `resolveEffectivePlanVersion`, archive/unarchive |
| `backend/src/modules/plans/plans.controller.ts` | Zod-validated HTTP handlers for `/api/v1/plans/*` |
| `backend/src/modules/plans/plans.routes.ts` | `/api/v1/plans/*` router guarded by `PLANS_BUILDER` permissions |
| `backend/src/modules/tenants/provisioning.helper.ts` | Shared ACID transactional `provisionTenantInsideTransaction` creating `Tenant`, `TenantOwner`, `TenantBranch[]`, `Subscription`, `SubscriptionContractSnapshot`, initial histories, `ExternalAppTenantMapping`, `TenantOnboardingState`, `TransactionalOutboxEvent`, and audit log |
| `backend/src/modules/tenants/onboarding.service.ts` | Staged onboarding lifecycle (`startStagedOnboarding`, `getStagedOnboarding`, `saveOnboardingStage`, `completeStagedOnboarding`, `retryOnboardingProvisioning`, `abandonStagedOnboarding`, `getOnboardingHistory`) |
| `backend/src/modules/tenants/tenants.service.ts` | Tenant directory search/filter, detail, optimistic-locked update, lifecycle transitions, owner CRUD, branch quota CRUD, SaaS entitlement resolver, tenant activity history |
| `backend/src/modules/tenants/tenants.controller.ts` | Zod `.strict()` request schemas and handlers for `/api/v1/tenants/*` |
| `backend/src/modules/tenants/tenants.routes.ts` | `/api/v1/tenants/*` router with safe route ordering (onboarding routes mounted before `/:id`) |
| `backend/src/modules/subscriptions/subscriptions.service.ts` | Subscription listing, create, contract snapshot, pricing/discount/scheduled/lifecycle histories, lifecycle transitions, price adjustment preview/apply, discount apply/remove, plan change preview/schedule/cancel, renewal eligibility check |
| `backend/src/modules/subscriptions/subscriptions.controller.ts` | Zod `.strict()` validators and handlers for `/api/v1/subscriptions/*` |
| `backend/src/modules/subscriptions/subscriptions.routes.ts` | `/api/v1/subscriptions/*` router guarded by `SUBSCRIPTIONS_REGISTER` permissions |
| `backend/src/tests/step3DomainMath.test.ts` | Unit tests for date math, leap-year/month-end clamping, integer-paisa proration & percentage calculation, and 20 canonical features |
| `backend/src/tests/step3LiveDb.test.ts` | 4 comprehensive live PostgreSQL + Supertest integration test suites against isolated `salonsys_platform_test` |

---

## 7. Files Modified

| File | Summary of Modification |
| :--- | :--- |
| `backend/prisma/schema.prisma` | Added `ABANDONED` to `OnboardingProvisioningStatus`; added `version Int @default(1)` on `PlanDraftVersion`; made `TenantOnboardingState.tenantId` nullable (`String? @unique @db.Uuid`) and added `currentStage`, `idempotencyKey @unique`, `draftPayloadJson`, `stageHistoryJson`, `createdAt`; added `createdById` & `createdByName` on `SubscriptionScheduledChange` |
| `backend/src/lib/money.ts` | Added integer `prorateDailyPaisa` and `calculatePercentagePaisa` helpers |
| `backend/src/app.ts` | Mounted `createPlansRouter`, `createTenantsRouter`, `createSubscriptionsRouter`, and `createIntegrationRouter` |
| `backend/src/modules/index.ts` | Marked `plans`, `tenants`, and `subscriptions` modules as `IMPLEMENTED` for `STEP_3`; kept `billing`, `collections-khata`, `accounts`, `reports-analytics`, `infrastructure-integration` `DEFERRED` |
| `backend/src/tests/health.test.ts` | Updated deferred-route 404 check from `/api/v1/tenants` (now implemented) to `/api/v1/invoices` (Step 4) |
| `backend/vitest.config.ts` | Added `fileParallelism: false` so `step2LiveDb.test.ts` and `step3LiveDb.test.ts` run sequentially without racing on `salonsys_platform_test` |
| `prds/BACKEND_API_IMPLEMENTATION_SEQUENCE.md` | Synchronized Step 3 completion details while preserving deferred Step 2 UI & Step 4–5 scopes |

---

## 8. PostgreSQL Schema & Incremental Step 3 Migration

- **Preserved Migrations:** `0001_init` and `20261203094421_step2_auth_dynamic_rbac` remain completely untouched.
- **Step 3 Migration (`backend/prisma/migrations/20261203152000_step3_onboarding_and_subscription_guards/migration.sql`):**
  - `ALTER TYPE "OnboardingProvisioningStatus" ADD VALUE 'ABANDONED';`
  - `ALTER TABLE "plan_draft_versions" ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1;`
  - `ALTER TABLE "subscription_scheduled_changes" ADD COLUMN "createdById" UUID, ADD COLUMN "createdByName" VARCHAR(128);`
  - `ALTER TABLE "tenant_onboarding_states" ADD COLUMN "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, ADD COLUMN "currentStage" INTEGER NOT NULL DEFAULT 1, ADD COLUMN "draftPayloadJson" JSONB, ADD COLUMN "idempotencyKey" VARCHAR(128), ADD COLUMN "stageHistoryJson" JSONB NOT NULL DEFAULT '[]', ALTER COLUMN "tenantId" DROP NOT NULL;`
  - `CREATE UNIQUE INDEX "tenant_onboarding_states_idempotencyKey_key" ON "tenant_onboarding_states"("idempotencyKey");`

All **51 domain models** remain cleanly organized across PostgreSQL with all monetary fields in exact `BigInt` `*Paisa` minor units.

---

## 9. Database Constraints & Partial Unique Indexes

Engine-level constraints added in Step 3 migration (`20261203152000_step3_onboarding_and_subscription_guards`):
1. `idx_subscriptions_one_open_per_tenant`: Partial `UNIQUE INDEX` on `subscriptions("tenantId")` `WHERE "status" IN ('PENDING', 'TRIALING', 'ACTIVE', 'GRACE', 'PAST_DUE', 'SUSPENDED')` — enforces at most one open subscription per salon tenant even under concurrent requests.
2. `idx_scheduled_changes_one_pending_per_sub`: Partial `UNIQUE INDEX` on `subscription_scheduled_changes("subscriptionId", "changeKind")` `WHERE "status" = 'PENDING'` — enforces one pending scheduled change per kind/subscription.
3. `idx_temp_discounts_one_active_per_sub`: Partial `UNIQUE INDEX` on `subscription_temporary_discounts("subscriptionId")` `WHERE "isActive" = true` — enforces non-stacking temporary discounts in PostgreSQL itself.
4. `chk_onboarding_stage_bounds`: `CHECK ("currentStage" >= 1 AND "currentStage" <= 6 AND "completedStep" >= 0 AND "completedStep" <= 6)`.
5. `chk_plan_draft_versions_bounds`: `CHECK` ensuring non-negative prices/setup/extra-branch rates, quotas `>= 1`, and `"includedBranches" <= "maxBranches"`.

---

## 10. Money, Minor-Unit (`BigInt` Paisa) & Date Math Utilities

- **`backend/src/lib/money.ts`:**
  - Strict `BigInt` minor-unit representation (`serializePaisaDTO`, `toPaisaBigInt`).
  - `prorateDailyPaisa(diffOrPeriodPaisa, activeDays, totalPeriodDays)`: integer division with standard nearest-paisa rounding (`Math.round`-equivalent using pure integer `BigInt` math without float drift). Verified: `550000` paisa over `16 / 30` days = `293333` paisa; `2400000` annual diff over `183 / 365` days = `1203288` paisa.
  - `calculatePercentagePaisa(basePaisa, percentage)`: integer percentage computation (`15%` of `550000` = `82500` paisa).
- **`backend/src/lib/dates.ts`:**
  - `Asia/Karachi` calendar date formatting (`todayIsoKarachi`) and UTC calendar day math (`parseISODate`, `isoDateToUtcDate`, `utcDateToIsoDate`).
  - Leap-year aware `getDaysInMonth` & `addMonthsClamped` (`2026-01-31 + 1m -> 2026-02-28`; `2024-01-31 + 1m -> 2024-02-29`).
  - End-exclusive `[start, end)` day counting (`calculateDaysBetween('2026-11-15', '2026-12-01') === 16`).
  - `calculateInitialCoveragePeriod` supporting both `ANNIVERSARY` and `CALENDAR_MONTH` mid-month alignment (`2026-11-15` -> `2026-12-01`).

---

## 11. SaaS Plans Catalogue & Draft/Publish Architecture (`/api/v1/plans/*`)

Implemented in `backend/src/modules/plans/plans.service.ts`:
- Full plan directory & search/filter across `BASIC`, `STANDARD`, and `PRO`.
- Single unpublished draft invariant per plan (`PlanDraftVersion`): `POST /:code/draft` rejects creation if a draft already exists (`409 PLAN_DRAFT_EXISTS`).
- `PATCH /:code/draft` edits pricing, quotas, feature map, and draft notes using optimistic concurrency (`version`).
- `GET /:code/draft/compare` returns field-by-field pricing/quota/feature diff between the active `PlanVersion` and current `PlanDraftVersion`.
- `DELETE /:code/draft` cleanly discards an unpublished draft.
- `POST /:code/publish` executes inside an ACID row-locked transaction creating a new immutable `PlanVersion`, persisting `PlanFeatureEntitlement` and `PlanUsageQuota` rows, clearing the draft, writing `PlanPublicationLog`, and logging `PLAN_VERSION_PUBLISHED`.
- `POST /:code/archive` and `POST /:code/unarchive` toggle new-signup availability while keeping existing tenants unaffected.

---

## 12. 20-Feature Entitlement Catalog & Dependency Validation

`CANONICAL_FEATURE_ORDER` in `plans.service.ts` preserves all **20 approved feature keys**:
`pos`, `services`, `packages`, `clients`, `client_khata`, `appointments`, `bookings`, `cash`, `expenses`, `attendance`, `payroll`, `commission`, `tips`, `reports_basic`, `reports_advanced`, `inventory`, `vendors`, `loyalty`, `biometrics`, `branded_sms`.

- `GET /api/v1/plans/features/catalog` returns the structured metadata (`key`, `name`, `category`, `isCore`) and dependency rules (`FEATURE_DEPENDENCIES_META`, e.g., `client_khata -> clients`, `appointments -> services`, `packages -> services`, `vendors -> inventory`, `reports_advanced -> reports_basic`).
- Draft saves and publications validate canonical keys, duplicate keys, and mandatory feature dependencies.

---

## 13. Plan Immutability & Existing Contract Preservation

- Published `PlanVersion` records are strictly append-only and never mutated in place.
- Each `Tenant` (`contractPlanVersionId`), `Subscription` (`planVersionId`), and `SubscriptionContractSnapshot` stays bound to the published `PlanVersion` in effect when signed (or explicitly upgraded), ensuring plan price/feature updates never silently alter existing commercial contracts.

---

## 14. Approved Commercial Plan Rules (`BASIC` Branch Limit & Approved Defaults)

- Baseline seed preserves `BASIC`, `STANDARD`, and `PRO` plan defaults without hardcoding business prices in application runtime code.
- Explicit enforcement in `plans.service.ts` & `tenants.service.ts`:
  - `BASIC` plan drafts/publications and tenant branch additions reject `maxBranches > 1`, `includedBranches > 1`, or `extraBranchMonthlyPricePaisa > 0` (`400 BASIC_BRANCH_LIMIT`).
  - Quotas validate `includedBranches <= maxBranches`, `maxBranches >= 1`, `maxStaff >= 1`, `maxDevices >= 1`.

---

## 15. Tenant Atomic Onboarding Flow (`POST /api/v1/tenants/onboard`)

`provisionTenantInsideTransaction` (`src/modules/tenants/provisioning.helper.ts`) executes atomically inside a single PostgreSQL transaction (wrapped in `runWithIdempotency` when `Idempotency-Key` / `idempotencyKey` is supplied):
1. Validates slug format & uniqueness (`409 DUPLICATE_TENANT_SLUG`).
2. Resolves target active published `PlanVersion` and enforces plan eligibility (`400 PLAN_ARCHIVED`) and branch quota / `BASIC` 1-branch limit + single primary branch invariant.
3. Creates `Tenant` with initial `status: 'TRIAL'` (pending payment settlement in Step 4).
4. Creates `TenantOwner` and all `TenantBranch` rows.
5. Calculates initial coverage period (`calculateInitialCoveragePeriod`) and extra branches beyond `includedBranches`, creating `Subscription` (`status: 'PENDING'`) + `SubscriptionContractSnapshot` + initial histories.
6. Creates `TenantOnboardingState` (`COMPLETED`, `PROVISIONED`), `ExternalAppTenantMapping` (`PENDING`), and `TransactionalOutboxEvent` (`tenant.provisioned`).
7. Writes redacted `TENANT_ONBOARDED` audit log.

---

## 16. Staged 5-Step + Review/Complete Onboarding & Retry/Abandon State Machine

`src/modules/tenants/onboarding.service.ts` supports persistent draft onboarding:
- `POST /api/v1/tenants/onboarding/start`: creates `TenantOnboardingState` (`tenantId: null`, `currentStage: 1`, `completedStep: 0`).
- `PATCH /api/v1/tenants/onboarding/:onboardingId/stage`: enforces strict sequential stage saving (`stage <= completedStep + 1`; skipping throws `400 ONBOARDING_STAGE_SKIPPED`) across:
  - Stage 1: Salon business profile & slug availability
  - Stage 2: Branches array (exactly one `isPrimary: true`)
  - Stage 3: Primary owner profile
  - Stage 4: Plan, cycle, anchor, coverage dates & agreed pricing
  - Stage 5: Review confirmation (`{ reviewed: true }`)
- `POST /api/v1/tenants/onboarding/:onboardingId/complete`: runs `provisionTenantInsideTransaction`, links the resulting `tenantId`, and marks `PROVISIONED`.
- `POST /api/v1/tenants/onboarding/:onboardingId/retry`: queues `tenant.provisioning_retry` outbox event on recoverable provisioning states (`PROVISIONING_RETRY_QUEUED`).
- `POST /api/v1/tenants/onboarding/:onboardingId/abandon`: transitions unfinished onboarding sessions cleanly to `ABANDONED`.
- `GET /api/v1/tenants/onboarding/:onboardingId/history`: returns stage progression trace.

---

## 17. Tenant Directory, Profile Update, Lifecycle Transitions & Status History

Implemented in `src/modules/tenants/tenants.service.ts`:
- `GET /api/v1/tenants`: paginated directory with case-insensitive `search`, `status`, and `planCode` filters.
- `GET /api/v1/tenants/:id`: complete tenant profile, owner summary, branches, active/open subscription summary, and integration status.
- `PATCH /api/v1/tenants/:id`: allowlist update (`name`, `timezone`, `notes`, `setupFulfilled`, `setupFulfilledAt`) with optimistic lock check (`expectedVersion`).
- `POST /api/v1/tenants/:id/status`: validates allowed state transitions (`VALID_TENANT_STATUS_TRANSITIONS`), updates `Tenant.status`, inserts `TenantStatusHistory`, emits `tenant.status_changed` outbox event, and records `TENANT_STATUS_CHANGED`. `SUSPENDED` and `CANCELLED` transitions require elevated `CLIENTS_DETAIL.DEACTIVATE` permission.

---

## 18. Tenant Owner & Multi-Branch Quota Management

- `GET /api/v1/tenants/:id/owner` & `PUT /api/v1/tenants/:id/owner`: retrieve and update `TenantOwner` metadata cleanly (`TENANT_OWNER_UPDATED`).
- `GET /api/v1/tenants/:id/branches`: list branches ordered with primary branch first.
- `POST /api/v1/tenants/:id/branches`: enforces plan/subscription `maxBranches` quota and `BASIC` single-branch limit (`400 BASIC_BRANCH_LIMIT` / `400 BRANCH_QUOTA_EXCEEDED`), atomically updates extra branch count if applicable, and emits `TENANT_BRANCH_CREATED`.
- `PATCH /api/v1/tenants/:id/branches/:branchId`: updates branch fields and maintains single-primary-branch invariant.
- `POST /api/v1/tenants/:id/branches/:branchId/deactivate`: blocks deactivating the sole active or primary branch (`400 PRIMARY_BRANCH_PROTECTED`) and logs `TENANT_BRANCH_DEACTIVATED`.

---

## 19. Tenant Entitlement Resolution & SaaS Isolation

- `GET /api/v1/tenants/:id/entitlements` dynamically resolves current SaaS feature flags and usage quotas (`maxBranches`, `maxStaff`, `maxDevices`, active branches, extra branches) from the tenant's active/latest `Subscription`, bound `PlanVersion` entitlements, and `Tenant.status` (suspending/cancelling restricts operational access flags cleanly).
- Entitlement data serves strictly from `salonsys_platform_dev` without touching or querying `E:\Salon SAAS Final Software`.

---

## 20. Subscription Creation, Activation Payment Gate & Lifecycle State Machine (`/api/v1/subscriptions/*`)

Implemented in `src/modules/subscriptions/subscriptions.service.ts`:
- `POST /api/v1/subscriptions`: creates a new open subscription (guarded by partial unique index `idx_subscriptions_one_open_per_tenant`) with initial contract snapshot.
- **Step 3 -> Step 4 Activation Gate:** Activating a `PENDING` initial subscription via `POST /api/v1/subscriptions/:id/lifecycle` (`action: 'ACTIVATE'`) checks payment clearance and rejects activation with `409 PAYMENT_SETTLEMENT_REQUIRED` unless `authorizedOverride: true` is supplied with `manualOverrideReason` (preserving honest separation until Step 4 payment posting settles invoices).
- **Lifecycle Actions Supported (`POST /api/v1/subscriptions/:id/lifecycle`):**
  - `ACTIVATE`, `GRANT_GRACE` (blocked on `SUSPENDED` without `authorizedOverride` -> `409 AUTHORIZED_OVERRIDE_REQUIRED`), `SET_HOLD`, `RELEASE_HOLD`, `SET_PAST_DUE`, `SUSPEND`, `REACTIVATE`, `CANCEL`.
- Destructive `SUSPEND` / `CANCEL` actions enforce `SUBSCRIPTIONS_REGISTER.DEACTIVATE`, while operational lifecycle actions enforce `SUBSCRIPTIONS_REGISTER.MANAGE`. Every transition logs `SubscriptionLifecycleHistory`, updates `Tenant.status` where synced, emits `entitlements.updated`, and records audit events.

---

## 21. Temporary Discounts, Agreed Pricing Adjustments & Proration Engine

- **Temporary Discounts (`POST /api/v1/subscriptions/:id/discounts`, `DELETE /api/v1/subscriptions/:id/discounts/:discountId`):**
  - Supports `FIXED_AMOUNT` (`amountPaisa`) and `PERCENTAGE` (`percentage`), duration cycle limits, and reason.
  - Enforces **anti-stacking** in both service logic (`409 ACTIVE_DISCOUNT_ALREADY_EXISTS`) and PostgreSQL (`idx_temp_discounts_one_active_per_sub`).
- **Agreed / Bulk Pricing Adjustments (`POST /api/v1/subscriptions/:id/price-adjustments/preview`, `POST /api/v1/subscriptions/:id/price-adjustments`):**
  - Computes delta impact safely in `BigInt` paisa (`customBasePricePaisa`, `extraBranchPricePaisa`), updates `Subscription` + `SubscriptionContractSnapshot`, and appends `SubscriptionPriceHistory`.
- **Daily Proration Engine (`prorateDailyPaisa`):** Computes exact remaining-day charges/credits over `[today/effectiveDate, currentPeriodEnd)` against total period length `[currentPeriodStart, currentPeriodEnd)`.

---

## 22. Plan Upgrades, Downgrades & Scheduled Plan Changes

- `POST /api/v1/subscriptions/:id/plan-change/preview`: calculates tier direction (`UPGRADE` / `DOWNGRADE` via `PLAN_TIER_RANK`), cycle-aware prorated delta (`IMMEDIATE` vs. `END_OF_CYCLE`), extra branch compatibility against target plan `maxBranches`, and feature gain/loss diff.
- `POST /api/v1/subscriptions/:id/scheduled-changes`:
  - Supports `IMMEDIATE` plan changes (updating `Subscription.planCode`, `planVersionId`, contract snapshot, emitting `plan_entitlements.updated`, recording `SUBSCRIPTION_PLAN_CHANGED`) or `END_OF_CYCLE` scheduling (`SubscriptionScheduledChange` with `status: 'PENDING'`).
  - Rejects conflicting second pending scheduled change (`409 SCHEDULED_CHANGE_CONFLICT` backed by `idx_scheduled_changes_one_pending_per_sub`).
- `DELETE /api/v1/subscriptions/:id/scheduled-changes/:changeId`: cancels pending scheduled change (`SCHEDULED_CHANGE_CANCELLED`).

---

## 23. Renewal Eligibility Inspection & Step 4 Billing Handoff

- `GET /api/v1/subscriptions/:id/renewal-eligibility` inspects subscription status (`ACTIVE`, `TRIALING`, `GRACE`, `PAST_DUE`), `autoRenew`, `manualHold`, pending scheduled plan changes, active non-stacking discount deduction, current cycle window (`currentPeriodStart`..`currentPeriodEnd`), and projected next renewal amount in paisa — explicitly reporting Step 4 invoice generation boundary without creating premature Step 4 `Invoice` rows.

---

## 24. Integration Preparation (`ExternalAppTenantMapping`, `TransactionalOutboxEvent`, `IdempotencyRecord`)

- `src/modules/integration/outbox.service.ts`:
  - `runWithIdempotency` prevents duplicate execution on network/client retries by storing request hash & serialized JSON response in `idempotency_records`.
  - `enqueueOutboxEvent` records `tenant.provisioned`, `tenant.provisioning_retry`, `tenant.status_changed`, `entitlements.updated`, and `plan_entitlements.updated` inside the exact same ACID PostgreSQL transaction as business mutations (`deliveryStatus: 'PENDING'`).
- Tenant & global inspection/management endpoints:
  - `GET /api/v1/tenants/:id/integration` & `PATCH /api/v1/tenants/:id/integration` manage external salon IDs and sync metadata safely without external network calls.
  - `GET /api/v1/integration/outbox` allows paginated filtering by `status`, `aggregateType`, and `aggregateId`.

---

## 25. Step 2 Dynamic User/Page RBAC Integration across All Step 3 Endpoints

All Step 3 endpoints reuse Step 2's live DB `requireAuth(prisma)` + `requirePagePermission(pageKey, action)` / `requireAnyPagePermission(...)` middleware:
- **Plans Routes (`/api/v1/plans/*`):** `PLANS_BUILDER.VIEW`, `.CREATE`, `.EDIT`, `.PUBLISH`, `.DEACTIVATE`.
- **Tenants & Onboarding Routes (`/api/v1/tenants/*`):** `CLIENTS_ONBOARDING.VIEW`, `.CREATE`, `CLIENTS_DIRECTORY.VIEW`, `CLIENTS_DETAIL.VIEW`, `.EDIT`, `.DEACTIVATE` (enforced dynamically when `status === 'SUSPENDED' || status === 'CANCELLED'`).
- **Subscriptions Routes (`/api/v1/subscriptions/*`):** `SUBSCRIPTIONS_REGISTER.VIEW`, `.CREATE`, `.MANAGE`, `.DEACTIVATE` (enforced dynamically when `action === 'SUSPEND' || action === 'CANCEL'`).
- **Integration Outbox Route (`/api/v1/integration/outbox`):** `CLIENTS_DETAIL.VIEW` or `INFRASTRUCTURE_CENTER.VIEW`.

Verified end-to-end in integration tests: dynamically granting custom per-user overrides (`ALLOW`), explicit `DENY` on specific operations (`SUBSCRIPTIONS_REGISTER.DEACTIVATE`), and resetting user privileges immediately revoke or enable Step 3 access on active tokens.

---

## 26. Complete Step 3 API Endpoints Reference & Request/Response Contracts

All routes preserve the Step 1–2 JSON envelope (`{ success: true, data }` / `{ success: false, error: { code, message, details? } }`).

| Group | Method & Path | Permission Guard | Purpose |
| :--- | :--- | :--- | :--- |
| **Plans** | `GET /api/v1/plans/features/catalog` | `PLANS_BUILDER.VIEW` | Canonical 20-feature catalog & dependency graph |
| **Plans** | `GET /api/v1/plans` | `PLANS_BUILDER.VIEW` | Plans catalogue directory & active versions |
| **Plans** | `GET /api/v1/plans/:code` | `PLANS_BUILDER.VIEW` | Plan detail, active version, quotas & features |
| **Plans** | `GET /api/v1/plans/:code/versions` | `PLANS_BUILDER.VIEW` | Immutable version & publication log history |
| **Plans** | `GET /api/v1/plans/:code/draft` | `PLANS_BUILDER.VIEW` | Current unpublished `PlanDraftVersion` |
| **Plans** | `GET /api/v1/plans/:code/draft/compare` | `PLANS_BUILDER.VIEW` | Diff between draft & active published version |
| **Plans** | `POST /api/v1/plans/:code/draft` | `PLANS_BUILDER.CREATE` | Create draft cloned from active version |
| **Plans** | `PATCH /api/v1/plans/:code/draft` | `PLANS_BUILDER.EDIT` | Update draft pricing, quotas, or feature toggles |
| **Plans** | `DELETE /api/v1/plans/:code/draft` | `PLANS_BUILDER.EDIT` | Discard unpublished draft |
| **Plans** | `POST /api/v1/plans/:code/publish` | `PLANS_BUILDER.PUBLISH` | Atomically publish draft into new `PlanVersion` |
| **Plans** | `POST /api/v1/plans/:code/archive` | `PLANS_BUILDER.DEACTIVATE` | Archive plan for new signups |
| **Plans** | `POST /api/v1/plans/:code/unarchive` | `PLANS_BUILDER.DEACTIVATE` | Restore archived plan for new signups |
| **Onboarding** | `POST /api/v1/tenants/onboard` *(also `POST /api/v1/tenants`)* | `CLIENTS_ONBOARDING.CREATE` | Idempotent atomic full tenant provisioning |
| **Onboarding** | `POST /api/v1/tenants/onboarding/start` | `CLIENTS_ONBOARDING.CREATE` | Start staged onboarding session |
| **Onboarding** | `GET /api/v1/tenants/onboarding/:onboardingId` | `CLIENTS_ONBOARDING.VIEW` | Retrieve staged onboarding draft & progress |
| **Onboarding** | `PATCH /api/v1/tenants/onboarding/:onboardingId/stage` | `CLIENTS_ONBOARDING.CREATE` | Save sequential stage 1..5 payload |
| **Onboarding** | `POST /api/v1/tenants/onboarding/:onboardingId/complete` | `CLIENTS_ONBOARDING.CREATE` | Provision tenant from completed stages 1..5 |
| **Onboarding** | `POST /api/v1/tenants/onboarding/:onboardingId/retry` | `CLIENTS_ONBOARDING.CREATE` | Queue `tenant.provisioning_retry` outbox event |
| **Onboarding** | `POST /api/v1/tenants/onboarding/:onboardingId/abandon` | `CLIENTS_ONBOARDING.CREATE` | Mark draft session `ABANDONED` |
| **Onboarding** | `GET /api/v1/tenants/onboarding/:onboardingId/history` | `CLIENTS_ONBOARDING.VIEW` | Inspect onboarding stage transition log |
| **Tenants** | `GET /api/v1/tenants` | `CLIENTS_DIRECTORY.VIEW` | Paginated, searchable, filterable salon directory |
| **Tenants** | `GET /api/v1/tenants/:id` | `CLIENTS_DETAIL.VIEW` | Full salon detail, owner, branches & subscription |
| **Tenants** | `PATCH /api/v1/tenants/:id` | `CLIENTS_DETAIL.EDIT` | Optimistic-locked tenant metadata update |
| **Tenants** | `POST /api/v1/tenants/:id/status` | `CLIENTS_DETAIL.EDIT` / `.DEACTIVATE` | Validate transition, log history & outbox |
| **Tenants** | `GET /api/v1/tenants/:id/owner` | `CLIENTS_DETAIL.VIEW` | Get salon owner details |
| **Tenants** | `PUT /api/v1/tenants/:id/owner` | `CLIENTS_DETAIL.EDIT` | Update salon owner details |
| **Tenants** | `GET /api/v1/tenants/:id/branches` | `CLIENTS_DETAIL.VIEW` | List salon branches |
| **Tenants** | `POST /api/v1/tenants/:id/branches` | `CLIENTS_DETAIL.EDIT` | Add branch enforcing `maxBranches` & `BASIC` limit |
| **Tenants** | `PATCH /api/v1/tenants/:id/branches/:branchId` | `CLIENTS_DETAIL.EDIT` | Update branch & single-primary invariant |
| **Tenants** | `POST /api/v1/tenants/:id/branches/:branchId/deactivate` | `CLIENTS_DETAIL.DEACTIVATE` | Deactivate non-primary secondary branch |
| **Tenants** | `GET /api/v1/tenants/:id/entitlements` | `CLIENTS_DETAIL.VIEW` | Resolve effective features & quotas for tenant |
| **Tenants** | `GET /api/v1/tenants/:id/history` | `CLIENTS_DETAIL.VIEW` | Status & platform audit history for tenant |
| **Tenants** | `GET /api/v1/tenants/:id/integration` | `CLIENTS_DETAIL.VIEW` | Inspect `ExternalAppTenantMapping` & sync status |
| **Tenants** | `PATCH /api/v1/tenants/:id/integration` | `CLIENTS_DETAIL.EDIT` | Update external mapping IDs safely |
| **Subscriptions** | `GET /api/v1/subscriptions` | `SUBSCRIPTIONS_REGISTER.VIEW` | Paginated, filterable subscription register |
| **Subscriptions** | `POST /api/v1/subscriptions` | `SUBSCRIPTIONS_REGISTER.CREATE` | Create open subscription (1-open guard) |
| **Subscriptions** | `GET /api/v1/subscriptions/:id` | `SUBSCRIPTIONS_REGISTER.VIEW` | Subscription detail & contract summary |
| **Subscriptions** | `GET /api/v1/subscriptions/:id/contract` | `SUBSCRIPTIONS_REGISTER.VIEW` | Bound immutable `SubscriptionContractSnapshot` |
| **Subscriptions** | `GET /api/v1/subscriptions/:id/pricing-history` | `SUBSCRIPTIONS_REGISTER.VIEW` | `SubscriptionPriceHistory` log |
| **Subscriptions** | `GET /api/v1/subscriptions/:id/discounts` | `SUBSCRIPTIONS_REGISTER.VIEW` | Active & past temporary discounts |
| **Subscriptions** | `GET /api/v1/subscriptions/:id/scheduled-changes` | `SUBSCRIPTIONS_REGISTER.VIEW` | Pending/applied/cancelled scheduled plan changes |
| **Subscriptions** | `GET /api/v1/subscriptions/:id/lifecycle-history` | `SUBSCRIPTIONS_REGISTER.VIEW` | `SubscriptionLifecycleHistory` trail |
| **Subscriptions** | `GET /api/v1/subscriptions/:id/renewal-eligibility` | `SUBSCRIPTIONS_REGISTER.VIEW` | Projected renewal readiness & pricing check |
| **Subscriptions** | `POST /api/v1/subscriptions/:id/lifecycle` | `SUBSCRIPTIONS_REGISTER.MANAGE` / `.DEACTIVATE` | Execute lifecycle transition with payment gate |
| **Subscriptions** | `POST /api/v1/subscriptions/:id/price-adjustments/preview` | `SUBSCRIPTIONS_REGISTER.VIEW` | Preview recurring price delta in paisa |
| **Subscriptions** | `POST /api/v1/subscriptions/:id/price-adjustments` | `SUBSCRIPTIONS_REGISTER.MANAGE` | Apply agreed pricing adjustment + history |
| **Subscriptions** | `POST /api/v1/subscriptions/:id/discounts` | `SUBSCRIPTIONS_REGISTER.MANAGE` | Apply single non-stacking temporary discount |
| **Subscriptions** | `DELETE /api/v1/subscriptions/:id/discounts/:discountId` | `SUBSCRIPTIONS_REGISTER.MANAGE` | Remove active temporary discount |
| **Subscriptions** | `POST /api/v1/subscriptions/:id/plan-change/preview` | `SUBSCRIPTIONS_REGISTER.VIEW` | Compute prorated upgrade/downgrade & branch impact |
| **Subscriptions** | `POST /api/v1/subscriptions/:id/scheduled-changes` | `SUBSCRIPTIONS_REGISTER.MANAGE` | Apply immediate or schedule end-of-cycle change |
| **Subscriptions** | `DELETE /api/v1/subscriptions/:id/scheduled-changes/:changeId` | `SUBSCRIPTIONS_REGISTER.MANAGE` | Cancel pending scheduled change |
| **Integration** | `GET /api/v1/integration/outbox` | `CLIENTS_DETAIL.VIEW` or `INFRASTRUCTURE_CENTER.VIEW` | Filterable read-only transactional outbox feed |

---

## 27. Audit Logging & Redaction Coverage

Every Step 3 state-changing operation writes server-attributed `PlatformAuditEvent` entries (`actorId`, `actorName`, `actorRole` derived exclusively from verified `req.auth`) with correlation IDs and Pino/service redaction:
- `PLAN_DRAFT_CREATED`, `PLAN_DRAFT_UPDATED`, `PLAN_DRAFT_DISCARDED`, `PLAN_VERSION_PUBLISHED`, `PLAN_ARCHIVED`, `PLAN_UNARCHIVED`
- `ONBOARDING_STARTED`, `ONBOARDING_STAGE_SAVED`, `ONBOARDING_COMPLETED`, `ONBOARDING_ABANDONED`, `ONBOARDING_RETRY_QUEUED`
- `TENANT_ONBOARDED`, `TENANT_UPDATED`, `TENANT_STATUS_CHANGED`, `TENANT_OWNER_UPDATED`, `TENANT_BRANCH_CREATED`, `TENANT_BRANCH_UPDATED`, `TENANT_BRANCH_DEACTIVATED`
- `SUBSCRIPTION_CREATED`, `SUBSCRIPTION_LIFECYCLE_CHANGED`, `SUBSCRIPTION_PRICE_ADJUSTED`, `TEMPORARY_DISCOUNT_APPLIED`, `TEMPORARY_DISCOUNT_REMOVED`, `SUBSCRIPTION_PLAN_CHANGED`, `SUBSCRIPTION_PLAN_CHANGE_SCHEDULED`, `SCHEDULED_CHANGE_CANCELLED`

---

## 28. Automated Test Suites & Actual Execution Results

All backend verification runs executed cleanly after final code edits (`fileParallelism: false`):

| Suite / Command | Outcome | Observed Coverage |
| :--- | :---: | :--- |
| `backend`: `npm run lint` (`tsc -p tsconfig.json --noEmit`) | **PASSED (0 errors)** | All backend TypeScript modules & test suites |
| `backend`: `npm run build` (`tsc -p tsconfig.json`) | **PASSED (0 errors)** | Compiled JS emitted to `backend/dist/` |
| `src/tests/step3DomainMath.test.ts` | **PASSED (3 / 3)** | Leap years, month-end clamping, end-exclusive day math, integer-paisa proration & percentages, 20 canonical feature keys |
| `src/tests/step3LiveDb.test.ts` | **PASSED (4 / 4)** | Live PostgreSQL + Supertest (`salonsys_platform_test`): Plans draft/compare/publish/BASIC limit + contract preservation; Atomic idempotent & sequential 5-stage onboarding, retry/abandon, branches/owner; Subscription payment gate, grace/suspend overrides, non-stacking discount, price adjustment, proration preview, scheduled change conflict/cancel, renewal eligibility; Dynamic custom per-user RBAC `ALLOW`/`DENY`/reset across Step 3 routes |
| `src/tests/step2LiveDb.test.ts` | **PASSED (7 / 7)** | Full Step 2 auth, refresh rotation/reuse, dynamic privileges, Super Admin invariants, settings & audit verification |
| `src/tests/permissionResolver.test.ts` | **PASSED (6 / 6)** | Page registry, resolver precedence, Argon2id & redaction |
| `src/tests/health.test.ts` | **PASSED (5 / 5)** | `/health`, `/health/database`, deferred `/api/v1/invoices` `404 ROUTE_NOT_FOUND` |
| `src/tests/configAndMoney.test.ts` | **PASSED (4 / 4)** | Env validation, secret redaction, `BigInt` paisa precision |
| `src/tests/schemaAndMigration.test.ts` | **PASSED (4 / 4)** | 51 models verified, zero archived accounting models, constraints & indexes |
| `src/tests/seed.test.ts` | **PASSED (2 / 2)** | Repeatable baseline seed & invite-only Super Admin bootstrap |
| **Combined `backend`: `npm test` (`vitest run`)** | **PASSED (8 files, 35 / 35 tests)** | `41.43s`, `0` failed, `0` skipped |

---

## 29. Live PostgreSQL Verification & Clean Dev DB Isolation (`salonsys_platform_dev` vs. `salonsys_platform_test`)

- **Migration Status (`salonsys_platform_dev`):** `npx prisma migrate status` reports **`3 migrations found in prisma/migrations`** and **`Database schema is up to date!`** (`0001_init`, `20261203094421_step2_auth_dynamic_rbac`, `20261203152000_step3_onboarding_and_subscription_guards`).
- **Repeatable Dev Seed (`npm run prisma:seed` x2):** Both runs completed identically with `{"rolesEnsured":6,"permissionsCreatedOrLocked":48,"pagesEnsured":24,"plansCreated":0,"plansPreserved":3,"systemSettingsAction":"preserved","superAdminBootstrap":"skipped_unconfigured","demoTenantsSeeded":0}`.
- **Direct PostgreSQL Count Audit (`salonsys_platform_dev`):** `roles=6`, `role_permissions=48`, `pages=24`, `plans=3`, `plan_versions=3`, `system_settings=1`, **`tenants=0`, `subscriptions=0`, `invoices=0`, `payments=0`, `external_mappings=0`, `outbox_events=0`**. Zero demo or test records pollute development storage.
- **Compiled Production App Live Smoke Check (`dist/app.js` against `salonsys_platform_dev`):**
  - `GET /api/v1/health` -> `200`
  - `GET /api/v1/health/database` -> `200` (`PostgreSQL connection healthy.`, masked URI `postgresql://***:***@127.0.0.1:5432/salonsys_platform_dev`)
  - `GET /api/v1/plans`, `/api/v1/tenants`, `/api/v1/subscriptions`, `/api/v1/integration/outbox` -> `401 UNAUTHORIZED`
  - `GET /api/v1/invoices` -> `404 ROUTE_NOT_FOUND` (honest Step 4 boundary)

---

## 30. Frontend Regression Preservation & Known Limitations / Deferred Scope

- **Frontend Regression Verification (inside `frontend/`):**
  - `npm test` (`vitest run`): **PASSED — 3 test files, 560 / 560 tests passed** (`8.23s`).
  - `npm run build` (`vite build`): **PASSED — 1,999 modules transformed** (`4.64s`).
  - `npm run lint` (`tsc --noEmit`): **Pre-existing baseline failure preserved untouched** exclusively on `src/features/tenants/TenantsDirectoryPage.tsx(194,35): error TS2345: Argument of type '{ asOfDate: string; }' is not assignable to parameter of type 'string'.`
- **Known Scope Intentionally Deferred to Steps 4–5:**
  1. First/renewal invoice generation, credit notes, payment posting (`SETUP_FIRST`), customer Khata advance ledger, refunds/reversals, and settlement-triggered `PENDING -> ACTIVE` subscription hooks belong strictly to **Step 4**.
  2. Scheduled end-of-cycle transition workers, automated grace/past-due expiry cron jobs, and outgoing HTTP delivery from `TransactionalOutboxEvent` to `E:\Salon SAAS Final Software` belong to **Step 5**.
  3. Frontend `PlatformStore` cutover (including dynamic User Privileges UI and live REST client integration) remains cleanly deferred until frontend integration after Step 5.

---

## 31. Final Step 3 Acceptance Checklist & Step 4 Readiness

- [x] Steps 1–2 PostgreSQL databases (`salonsys_platform_dev` & `salonsys_platform_test`), auth, session revocation, and 24-page dynamic RBAC preserved cleanly.
- [x] Incremental Step 3 migration applied with partial unique indexes and check constraints (`3` migrations up to date).
- [x] Exact integer `BigInt` paisa math & end-exclusive calendar date math implemented without float drift.
- [x] Plans catalogue, 20-feature catalog, draft compare/discard, immutable publish, `BASIC` single-branch enforcement, and contract preservation verified.
- [x] Atomic idempotent onboarding, 5-stage + review/complete + retry/abandon flows, tenant profile/owner/branch quota CRUD, and SaaS entitlements verified.
- [x] Subscription lifecycle, Step 4 payment-settlement activation gate, non-stacking temporary discounts, agreed price adjustments, proration preview, scheduled changes, and renewal eligibility verified.
- [x] `ExternalAppTenantMapping`, `TransactionalOutboxEvent`, and `IdempotencyRecord` persistence verified without modifying `E:\Salon SAAS Final Software`.
- [x] All Step 3 routes protected by `requireAuth` + `requirePagePermission` and live custom user privileges (`ALLOW`/`DENY`/reset) verified.
- [x] `backend/` lint (`0` errors), build (`0` errors), and Vitest suites (**8 files / 35 tests passed**) verified cleanly.
- [x] `DEVELOPMENT_RULES.md` (Rule 01 No Unnecessary Code Comments, Rule 02 Strictly No Mock or Dummy Business Data, Rule 03 Single Consolidated Report) created at project root and referenced in `prds/AGENTS.md`, `prds/agent.md`, and `prds/BACKEND_API_IMPLEMENTATION_SEQUENCE.md`; zero dummy data present in `salonsys_platform_dev`.
- [x] Consolidated report written solely to `prds/BACKEND_STEP3_IMPLEMENTATION_REPORT.md` and `prds/BACKEND_API_IMPLEMENTATION_SEQUENCE.md` synchronized.

**READINESS FOR STEP 4:** **READY.** Step 4 (Invoicing, Payment Collections, Customer Khata Advances, Refunds, Reversals & Treasury Payment Accounts) can now build directly upon Step 3's `Subscription`, `SubscriptionContractSnapshot`, `PlanVersion`, `TransactionalOutboxEvent`, and `IdempotencyRecord` foundations.
