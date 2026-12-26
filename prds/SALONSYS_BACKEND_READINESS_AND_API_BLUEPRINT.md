# SalonSys SaaS Platform Portal — Backend Readiness & Salon Software Integration Blueprint

> **Advisory Notice:** All database schemas, REST endpoints, service modules, and integration contracts in this document are **architectural recommendations derived from the existing frontend specification (`PlatformStore` / `platformActions.ts` / `domain/*`)**. The existing frontend currently runs 100% in browser simulation with zero backend code.

This document addresses **Part 9 (Future Salon Management Software Integration)** and **Part 10 (Backend Readiness Assessment)**.

---

## PART 9 — FUTURE SALON MANAGEMENT SOFTWARE INTEGRATION

### 9.1 Strict Ownership Boundary
The separate **Salon Management Software** uses a multi-tenant operational hierarchy (`Tenant → Branches → Users / Operational Records`). Ownership must remain cleanly partitioned across an explicit control-plane/data-plane boundary:

| Concern Domain | Owner System | Authoritative Entities & Rules |
| :--- | :--- | :--- |
| **SaaS Commercial Plane** | **SalonSys Platform Portal** *(this app)* | `Plan`, `PlanVersion`, 20 `FeatureKey` entitlements, `Tenant` account status, `Subscription` lifecycle & dates, SaaS `Invoice`s, `Payment`s, `PaymentProof`s, `CustomerAdvance`, `Refund`s, `PaymentAccount`s, `SalonDomainMapping`. |
| **Salon Operations Plane** | **Salon Management Software** *(separate product)* | Branch POS terminals, service menus, packages, appointments/bookings, salon customer Khata, retail inventory, vendor payables, stylist attendance/commission/payroll/tips, salon store accounting. |

### 9.2 What SalonSys Platform Must Expose / Synchronize to Salon Software

1. **Tenant, Default Branch & Initial Owner Provisioning Contract (`ONBOARD_TENANT` Outbox):**
   Currently, Step 3 (`SalonOnboardingWizard.tsx`) collects `owner.proposedUsername`, `owner.name`, `owner.email`, `owner.phone`, `branches[]`, `tenant.slug`, and `planVersion` limits — and warns users that credentials are simulated. Future onboarding requires an **idempotent transactional outbox event** `tenant.provisioned` carrying:
   - `platformTenantId` (`Tenant.id`), `slug`, `name`, `timezone: 'Asia/Karachi'`, `currency: 'PKR'`
   - `initialBranches[]` (`branchId`, `name`, `isPrimary`, `city`, `address`, `phone`)
   - `ownerUser` (`name`, `email`, `username`, `phone`, `temporaryInviteFlow` — never transmit plain passwords from platform admin)
   - `contractEntitlements`: `planCode`, `planVersionId`, `allowedModules: FeatureKey[]` (all 20 feature keys from `featureModules.ts`), `maxBranches`, `maxStaff`, `maxDevices`
   - `subscriptionState`: `status` (`ACTIVE` | `PENDING` if initial payment is unpaid/pending_clearance), `currentPeriodStart`, `currentPeriodEnd`.
   - *Provisioning Feedback Loop:* Platform should store `provisioningStatus` (`PENDING_PROVISION | PROVISIONED | FAILED`) on `Tenant` + retry/callback webhook from Salon App confirming tenant DB/schema readiness.

2. **Real-Time Entitlement & Limit Synchronization (`plan_entitlements.updated`):**
   - Triggered on `CHANGE_SUBSCRIPTION_PLAN`, `BULK_MIGRATE_PLAN_PRICING`, `MANAGE_SUBSCRIPTION_LIFECYCLE`, `VERIFY_PAYMENT_PROOF` (activation), or `EVALUATE_SUBSCRIPTION_LIFECYCLE` (`GRACE` / `SUSPENDED` / `CANCELLED` / `REACTIVATE`).
   - Synchronized payload: `{ platformTenantId, externalAppTenantId, effectiveStatus, allowedModules: FeatureKey[], quotas: { maxBranches: included + extraBranches (capped by planVersion.maxBranches), maxStaff, maxDevices }, graceUntil, versionEpoch }`.
   - **Important Quota Rule Found in Code:** Currently, `TenantDetailPage` and `firstInvoice.ts` check `planVersion.maxBranches` (`1` for Basic, `5` Standard, `20` Pro), plus purchased `extraBranches`. Backend must enforce that Salon Software cannot create branches exceeding `min(planVersion.maxBranches, planVersion.includedBranches + subscription.extraBranches)` (or clearly standardize whether `maxBranches` is hard ceiling vs purchased allowance).

3. **Subscription Lifecycle Webhooks / Access Enforcement:**
   - **`ACTIVE` / `TRIALING`:** Full operational access for contracted `allowedModules`.
   - **`GRACE` / `PAST_DUE`:** Full access + in-app renewal warning banner until `graceUntil`.
   - **`SUSPENDED` / `CANCELLED` / `EXPIRED`:** Salon Software blocks POS & operational mutations (read-only export or locked screen) until `REACTIVATE` / `RECORD_PAYMENT` settles dues.

4. **Domain / Subdomain Routing Synchronization:**
   - Currently `SalonOnboardingWizard` creates a `Tenant` without auto-creating `{slug}.salonsys.pk` in `salonDomains` (only the 8 seed tenants have domain rows in `infrastructure.ts`).
   - Backend must auto-create the primary `SAAS_SUBDOMAIN` (`{slug}.salonsys.pk`) during tenant provisioning and publish host header lookup mappings (`domain -> platformTenantId -> active status`) consumed by Salon Software edge middleware / Ingress.

5. **Usage Metering & Payment Proof Submission Ingestion (Inbound from Salon App to Platform):**
   - **Telemetry / Usage Reporting Endpoint:** Salon Software periodically reports `{ platformTenantId, activeBranchesCount, activeStaffCount, activeDevicesCount, reportedAt }` so the Platform Portal can detect overages instead of relying solely on onboarding `branchesCount`.
   - **Self-Service Payment Proof Upload:** Salon owners inside Salon Software upload bank transfer slips/references directly into Platform's `PaymentProof` queue (`PENDING_VERIFICATION`) with S3/object storage `slipUrl`.

---

## PART 10 — BACKEND READINESS ASSESSMENT

### 10.1 Recommended Backend Architecture & Service Boundaries
- **Stack Recommendation:** Node.js / TypeScript backend (Express or NestJS — note `express` is already in `package.json`) + **PostgreSQL** + **Prisma ORM** + Redis/BullMQ (for cron lifecycle evaluation, renewal invoicing, and DNS/webhook workers).
- **Suggested Backend Modules (Mapped 1:1 to Verified Frontend Domains):**
  1. `auth-rbac`: Session/JWT, MFA, portal user lifecycle, role permission matrix (`8 × 7`).
  2. `catalog-plans`: Plans, immutable `PlanVersion`s, drafts, 20-feature flags, branch/staff/device quotas.
  3. `tenants-provisioning`: Tenant directory, branches, owner records, 6-step onboarding orchestrator + SaaS App provisioning outbox.
  4. `subscriptions-lifecycle`: Contracts, renewals calendar, plan changes/proration, temporary discounts, scheduled changes, price migration, automated cron expiry/grace job.
  5. `billing-invoices`: First invoice & renewal invoice issuance, tax & separate discounts, natural billing identity deduplication, credit notes, voiding.
  6. `collections-khata`: Direct payments, payment proofs (`S3` pre-signed slip upload), FIFO/explicit `SETUP_FIRST` allocations, unapplied Customer Advances, refunds, reversals, payment accounts, internal transfers, immutable `AccountLedgerEntry` double-entry checks.
  7. `reporting-analytics`: Read-only SQL/service aggregations matching the 7 active SaaS reports + server-side PDF/XLSX/CSV export authorization.
  8. `infrastructure-domains`: Registrar/DNS/Hosting adapters (encrypted provider secrets stored strictly server-side), DNS verification worker (`dns.resolveCname`/`resolveTxt`), SSL status sync.
  9. `governance-audit`: `SystemSettings`, immutable append-only `AuditEvent` stream, dynamic `Notifications` generator (derived from pending proofs, expiring/grace subs, overdue invoices).

### 10.2 Proposed Prisma / PostgreSQL Entity Mapping
*(Normalize frontend nested JSON arrays into relational ACID tables with `BigInt` or `Int` integer paisa columns):*

| PostgreSQL Table (Recommended) | Replaces Frontend State Slice / Nested Field | Key Constraints & Indexes |
| :--- | :--- | :--- |
| `portal_users`, `role_permissions` | `portalUsers`, `rolePermissions` | `UNIQUE(email)`, `UNIQUE(username)`, `CHECK(role)` |
| `system_settings` | `systemSettings` | Singleton config row + `updated_by` FK |
| `plans`, `plan_versions` | `plans`, `plans[].versions`, `draftVersion` | `UNIQUE(plan_id, version_number)`, immutable once published (`is_draft = false`) |
| `tenants`, `tenant_branches`, `tenant_owners` | `tenants[]`, nested `branches[]`, `owner` | `UNIQUE(tenants.slug)`, FK `contract_plan_version_id` |
| `subscriptions`, `subscription_price_history` | `subscriptions[]`, nested `priceHistory[]` | `INDEX(tenant_id, status)`, `INDEX(current_period_end)` |
| `invoices`, `invoice_lines`, `invoice_allocations`, `credit_notes` | `invoices[]`, nested `lines[]`, `allocations[]`, `creditNotes[]` | `UNIQUE(invoice_number)`, `UNIQUE(idempotency_key)`, partial `UNIQUE(tenant_id, purpose, period_start, period_end) WHERE status != 'VOIDED'` (renewals) |
| `payments`, `payment_proofs`, `refunds` | `payments[]`, `paymentProofs[]`, `refunds[]` | `UNIQUE(receipt_number)`, `UNIQUE(idempotency_key)`, partial `UNIQUE(account_id, reference_number) WHERE status != 'REVERSED'` |
| `customer_advances`, `customer_advance_entries` | `customerAdvances[tenantId]` | `UNIQUE(tenant_id)`, append-only entries with `balance_after_paisa` |
| `payment_accounts`, `account_ledger_entries`, `account_transfers` | `accounts[]`, `accountLedgerEntries[]` | `REVOKE UPDATE, DELETE` on `account_ledger_entries`; `CHECK(from_account_id != to_account_id)` |
| `infrastructure_providers`, `hosting_environments`, `salon_domains`, `infrastructure_logs` | `infrastructureProviders`, `hostingEnvironments`, `salonDomains`, `infrastructureLogs` | `UNIQUE(salon_domains.domain)`; encrypted credential ref external to table |
| `audit_events`, `outbox_events`, `idempotency_records` | `auditEvents[]` *(+ new backend infra)* | Append-only audit log; outbox pattern for Salon App sync |

*(Note: Excluded non-SaaS accounting slices `expenses` and `customGLAccounts` should NOT be included in initial SalonSys Platform PostgreSQL rollout unless specifically re-enabled later.)*

### 10.3 Proposed REST API Endpoint Inventory

| Module | Method & Endpoint | Replaces Frontend Action (`platformActions.ts`) |
| :--- | :--- | :--- |
| **Auth** | `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me` | Replaces `SWITCH_ACTIVE_DEMO_USER` |
| **Dashboard/Analytics** | `GET /api/v1/analytics/overview`, `GET /api/v1/analytics/trajectory` | Replaces selectors in `ExecutiveDashboard` & `PlatformAnalyticsPage` |
| **Plans** | `GET /api/v1/plans`, `POST /api/v1/plans/:code/draft`, `PATCH /api/v1/plans/:code/draft`, `DELETE /api/v1/plans/:code/draft`, `POST /api/v1/plans/:code/publish`, `POST /api/v1/plans/:code/archive`, `POST /api/v1/plans/:code/bulk-migrate` | `CREATE/UPDATE/DISCARD_PLAN_DRAFT`, `UPDATE_PLAN_QUOTAS/ENTITLEMENTS_DRAFT`, `PUBLISH_PLAN_VERSION`, `ARCHIVE_PLAN_FOR_NEW_SIGNUPS`, `BULK_MIGRATE_PLAN_PRICING` |
| **Tenants** | `GET /api/v1/tenants`, `POST /api/v1/tenants/onboard`, `GET /api/v1/tenants/:id`, `POST /api/v1/tenants/:id/branches` *(future)* | `ONBOARD_TENANT` |
| **Subscriptions** | `GET /api/v1/subscriptions`, `POST /api/v1/subscriptions/:id/lifecycle`, `POST /api/v1/subscriptions/:id/change-plan`, `DELETE /api/v1/subscriptions/:id/scheduled-plan`, `POST /api/v1/subscriptions/:id/adjust-price`, `POST /api/v1/subscriptions/:id/discounts`, `DELETE /api/v1/subscriptions/:id/discounts`, `POST /api/v1/subscriptions/evaluate-lifecycle` | `MANAGE_SUBSCRIPTION_LIFECYCLE`, `CHANGE_SUBSCRIPTION_PLAN`, `CANCEL_SCHEDULED_PLAN_CHANGE`, `ADJUST_SUBSCRIPTION_PRICE`, `APPLY/REMOVE_TEMPORARY_DISCOUNT`, `EVALUATE_SUBSCRIPTION_LIFECYCLE` |
| **Billing & Proofs** | `GET /api/v1/invoices`, `POST /api/v1/invoices`, `POST /api/v1/invoices/batch-renewals`, `POST /api/v1/invoices/:id/void`, `POST /api/v1/invoices/:id/credit-notes`, `POST /api/v1/invoices/:id/apply-advance`, `GET /api/v1/payment-proofs`, `POST /api/v1/payment-proofs/:id/verify`, `POST /api/v1/payment-proofs/:id/reject` | `ISSUE_INVOICE`, `VOID_INVOICE`, `APPLY_CREDIT_NOTE`, `APPLY_ADVANCE_TO_INVOICE`, `VERIFY_PAYMENT_PROOF`, `REJECT_PAYMENT_PROOF` |
| **Payments & Treasury** | `GET /api/v1/payments`, `POST /api/v1/payments`, `POST /api/v1/payments/:id/reverse`, `POST /api/v1/refunds`, `GET /api/v1/clients/:tenantId/ledger`, `GET/POST/PATCH /api/v1/accounts`, `PATCH /api/v1/accounts/:id/status`, `POST /api/v1/accounts/transfers` | `RECORD_PAYMENT`, `RECORD_ADVANCE`, `REVERSE_TRANSACTION`, `RECORD_REFUND`, `CREATE/UPDATE/TOGGLE_PAYMENT_ACCOUNT`, `TRANSFER_ACCOUNTS` |
| **Reports** | `GET /api/v1/reports/{detailed-income\|salon-growth\|receivables-aging\|mrr-arr\|renewals-forecast\|churn-retention\|collections-performance}`, `POST /api/v1/reports/:slug/export` | `domain/calculations/reports.ts` + `exportUtils.ts` |
| **Infra, Settings, Users, Audit** | `GET/POST /api/v1/infrastructure/*`, `GET/PUT/POST /api/v1/settings(/reset)`, `GET/POST/PATCH /api/v1/users`, `PUT/POST /api/v1/roles/:role/permissions(/reset)`, `GET /api/v1/audit-events`, `GET/PATCH /api/v1/notifications` | Infra actions, `UPDATE/RESET_SYSTEM_SETTINGS`, `ADD/UPDATE_PORTAL_USER`, `UPDATE_USER_STATUS`, `REISSUE_USER_INVITATION`, `UPDATE/RESET_ROLE_PERMISSIONS` |

### 10.4 Transactions, Concurrency, Ledger & Idempotency Requirements
1. **Atomic Database Transactions (`SERIALIZABLE` or row-level `SELECT ... FOR UPDATE`):**
   - `ONBOARD_TENANT`, `RECORD_PAYMENT` (+ surplus advance), `VERIFY_PAYMENT_PROOF`, `APPLY_ADVANCE_TO_INVOICE`, `RECORD_REFUND`, `REVERSE_TRANSACTION`, `TRANSFER_ACCOUNTS`, and `CHANGE_SUBSCRIPTION_PLAN` MUST run inside single DB transactions locking `payment_accounts` / `invoices` / `customer_advances` rows in deterministic order to prevent lost updates and race conditions.
2. **Idempotency Keys:** Every financial write (`POST /invoices`, `POST /payments`, `POST /refunds`, `POST /credit-notes`, `POST /transfers`, `POST /tenants/onboard`) must require an `Idempotency-Key` header persisted with request hash + response body.
3. **Immutable Historical Records:** Never mutate `invoice.totalPaisa` via `APPLY_CREDIT_NOTE` (keep `gross_total_paisa` immutable and compute `net_billable = gross - credit_notes` cleanly, or store `credit_notes_total_paisa` separately so reporting never double-subtracts!). Never overwrite `AccountLedgerEntry`, `CustomerAdvanceEntry`, `RefundRecord`, or `PlatformAuditEvent`.
4. **Migration Path (`localStorage` → API):**
   - Keep existing `src/domain/calculations/*` types/helpers as shared validation & UI preview DTOs while migrating `PlatformStore.tsx` incrementally to async React Query / command API calls.
   - Remove `salonsys_platform_state_v2` hydration and `DevSimulationModal` state-mutating simulation clock from production builds behind an explicit `VITE_DEMO_MODE` compile flag.
