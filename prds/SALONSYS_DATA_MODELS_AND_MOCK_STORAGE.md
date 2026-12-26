# SalonSys SaaS Platform Portal — Data Models, Relationships & Mock Storage Audit

This document satisfies **Part 5** of the audit specification: complete inventory of TypeScript entities in `src/domain/types/*`, persistence slices in `PlatformState`, relationships, mock/seed data classification, and future PostgreSQL ownership boundaries.

---

## 1. Local Storage & Runtime State Slices (`PlatformStore`)

All application state currently lives in browser memory (`React.useReducer`) and serializes on every state transition to:
1. **`localStorage['salonsys_platform_state_v2']`** (`src/store/PlatformStore.tsx:23`) — Stores JSON serialization of the entire 22-slice `PlatformState` returned by `getInitialPlatformState()` (`src/store/platformReducer.ts:303-328`):
   `tenants`, `subscriptions`, `invoices`, `payments`, `paymentProofs`, `customerAdvances`, `accounts`, `accountLedgerEntries`, `expenses`, `auditEvents`, `simulationSettings`, `plans`, `refunds`, `customGLAccounts`, `systemSettings`, `portalUsers`, `rolePermissions`, `currentPortalUser`, `infrastructureProviders`, `hostingEnvironments`, `salonDomains`, `infrastructureLogs`.
2. **`localStorage['salonsys_audit_page_size']`** (`src/features/audit/components/AuditTable.tsx`) — Persists table pagination size (`10|15|25|50|100`).
3. **Unused Legacy/Seed Types Not Stored in `PlatformState`:** `SEED_NOTIFICATIONS` (`PlatformNotification[]`, `demoData.ts:1474`), `InternalAccountTransfer` (`domain/types/index.ts:576`), `TenantStatusHistory` (`domain/types/index.ts:112`), and legacy shell types in `src/types/index.ts`.

---

## 2. Canonical Domain Entity Catalog (`src/domain/types/`)

### 2.1 Commercial Plans & Feature Catalogue
- **`Plan` & `PlanVersion`** (`src/domain/types/index.ts:13-84`, seeded in `src/domain/constants/plans.ts`):
  - **Identifiers:** `Plan.id` (`plan-basic`, `plan-standard`, `plan-pro`), `Plan.code` (`'BASIC' | 'STANDARD' | 'PRO'`), `PlanVersion.id` (`ver-basic-v1`, etc.).
  - **Fields (`Plan`):** `id`, `code`, `name`, `description`, `currentVersion: PlanVersion`, `versions: PlanVersion[]`, optional `draftVersion?: PlanVersion | null`, `isArchived?: boolean`.
  - **Fields (`PlanVersion`):** `id`, `planCode`, `versionNumber`, `name`, `description`, `monthlyPricePaisa`, `annualPricePaisa`, `setupFeePaisa`, `includedBranches`, `extraBranchMonthlyPricePaisa`, `allowedModules: FeatureKey[]` (20 union keys), `maxBranches`, `maxStaff`, `maxDevices`, `isActive`, `effectiveFrom` (`YYYY-MM-DD`), optional `changeReason`, `publishedBy`, `publishedAt`.
  - **Constraints & Defaults:** `BASIC` locks `maxBranches = 1`, `extraBranchMonthlyPricePaisa = 0`. Same-date duplicate `effectiveFrom` versions rejected in reducer. `seed` rates: Basic `270000`/`500000`, Standard `550000`/`750000` (`+150000`), Pro `750000`/`1000000` (`+200000`).
  - **CRUD Mechanism:** `CREATE_PLAN_DRAFT`, `UPDATE_PLAN_DRAFT`, `UPDATE_PLAN_ENTITLEMENTS_DRAFT`, `UPDATE_PLAN_QUOTAS_DRAFT`, `DISCARD_PLAN_DRAFT`, `PUBLISH_PLAN_VERSION`, `ARCHIVE_PLAN_FOR_NEW_SIGNUPS` *(no UI)*.
  - **Future DB Ownership:** **PostgreSQL Core** (`plans`, `plan_versions`, normalized `plan_version_features`).

### 2.2 Salon Clients (Tenants), Owners & Branches
- **`Tenant`, `TenantOwner`, `TenantBranch`** (`src/domain/types/index.ts:90-146`):
  - **Identifiers:** `Tenant.id` (e.g., `'tnt-basic-01'`), `Tenant.slug` (unique regex `/^[a-z0-9]+(?:-[a-z0-9]+)*$/`), `ownerId`, nested `owner: TenantOwner`, nested `branches: TenantBranch[]`.
  - **Fields (`Tenant`):** Required `id`, `name`, `slug`, `status: TenantStatus` (`'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'SUSPENDED' | 'CANCELLED'`), `ownerId`, `owner`, `branches`, `branchesCount`, `contractPlanCode`, `contractPlanVersionId`, `contractMonthlyPaisa`, `extraBranchPricePaisa`, `agreedSetupFeePaisa`, `discountPaisa`, `currency: 'PKR'`, `timezone: 'Asia/Karachi'`, `createdAt`; Optional `setupFulfilled`, `setupFulfilledAt`, `suspendedAt`, `suspensionReason`, `cancelledAt`, `cancellationReason`.
  - **Relationships:** 1 Tenant → 1 `TenantOwner` (currently embedded), 1 Tenant → N `TenantBranch`, 1 Tenant → N `Subscription` (effective one selected via `getEffectiveSubscriptionForTenant`), 1 Tenant → N `Invoice`, `Payment`, `PaymentProof`, 0..1 `CustomerAdvance`, 0..N `SalonDomainMapping`.
  - **Constraints & Notes:** `TenantDetailPage` uses `(tenant.owner as any)?.cnic`, `(branch as any).branchCode`, `(branch as any).managerName`, none of which exist in the TypeScript interface. Also `SalonOnboardingWizard` collects `business.notes` and `owner.proposedUsername`, which are dropped on submit.
  - **Future DB Ownership:** **PostgreSQL Core (Control Plane + Tenant Provisioning Sync)** (`tenants`, `tenant_owners`, `tenant_branches`).

### 2.3 Subscriptions, Lifecycle, Scheduled Changes & Price History
- **`Subscription`** (`src/domain/types/index.ts:152-333`):
  - **Identifiers & FK:** `id`, `tenantId`, `planVersionId`.
  - **Enums:** `BillingCycle` (`'MONTHLY' | 'ANNUAL'`), `BillingAnchorType` (`'ANNIVERSARY' | 'FIRST_OF_MONTH' | 'CUSTOM' | 'CUSTOM_FIRST_PERIOD' | 'CALENDAR_MONTH'`), `SubscriptionStatus` (`'PENDING' | 'TRIALING' | 'ACTIVE' | 'GRACE' | 'PAST_DUE' | 'SUSPENDED' | 'CANCELLED' | 'EXPIRED'`).
  - **Core & Financial Fields:** `currentPeriodStart`, `currentPeriodEnd` (end-exclusive `YYYY-MM-DD`), optional `graceUntil`, `extraBranches`, `contractMonthlyPaisa`, `autoRenew`, `manualHold`, `isManualOverride`, `manualOverrideReason`, `suspendedAt/Reason`, `cancelledAt/Reason`.
  - **Batch 6C.2 Scheduled Plan Change:** `scheduledPlanCode`, `scheduledPlanVersionId`, `scheduledExtraBranches`, `scheduledEffectiveDate`, `scheduledReason`.
  - **Batch 10P Pricing Adjustments:** `customBasePricePaisa`, `temporaryDiscount: SubscriptionTemporaryDiscount | null`, `scheduledPriceAdjustment: ScheduledPriceAdjustment | null`, `priceHistory: SubscriptionPriceHistoryEntry[]`.
  - **Constraints:** Renewal anchor preserves month-end dates (`Jan 31 -> Feb 28 -> Mar 31`). Notice mismatch: `BillingAnchorType` includes `'CALENDAR_MONTH'`, which the wizard emits, while `onboardingAdapter` checks `'FIRST_OF_MONTH' | 'CALENDAR_FIRST_OF_MONTH'`.
  - **Future DB Ownership:** **PostgreSQL Core** (`subscriptions`, `subscription_price_history`, `subscription_scheduled_changes`).

### 2.4 Invoices, Lines, Allocations, Credit Notes & Refunds
- **`Invoice`, `InvoiceLine`, `InvoicePaymentAllocation`, `CreditNote`, `RefundRecord`, `FirstInvoicePricingSnapshot`** (`src/domain/types/index.ts:339-473`):
  - **Identifiers & Uniqueness:** `Invoice.id`, unique `invoiceNumber`, unique `idempotencyKey`, and natural billing key `(tenantId + purpose + periodStart + periodEnd)` enforced in `ISSUE_INVOICE` for monthly/annual renewals (`VOIDED` excluded).
  - **Statuses:** `InvoiceStatus`: `'DRAFT' | 'ISSUED' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE' | 'VOIDED'`.
  - **Purposes:** `InvoicePurpose`: `'SETUP_FEE' | 'MONTHLY_RENEWAL' | 'ANNUAL_SUBSCRIPTION' | 'EXTRA_BRANCH' | 'CUSTOM_PRORATION' | 'ADJUSTMENT' | 'FIRST_INVOICE'`.
  - **Financial Fields (All integer Paisa):** `subtotalPaisa`, `discountPaisa`, `setupDiscountPaisa?`, `subscriptionDiscountPaisa?`, `taxPaisa`, `setupTaxPaisa?`, `subscriptionTaxPaisa?`, `taxRatePercent`, `isTaxInclusive`, `totalPaisa`, `paidAmountPaisa`, `setupFeeSettledPaisa?`, `subscriptionSettledPaisa?`, `outstandingPaisa`.
  - **Nested Arrays:** `lines: InvoiceLine[]`, `allocations: InvoicePaymentAllocation[]` (`'CLEARED_PAYMENT' | 'CUSTOMER_ADVANCE' | 'CREDIT_NOTE'`), `creditNotes: CreditNote[]`, `refunds?: RefundRecord[]`, plus optional `pricingSnapshot?: FirstInvoicePricingSnapshot`.
  - **Refund Storage Duplication:** `RefundRecord` objects exist BOTH inside top-level `state.refunds[]` AND embedded inside `Invoice.refunds[]` and `Payment.refunds[]` (denormalized copies).
  - **Future DB Ownership:** **PostgreSQL Core** (`invoices`, `invoice_lines`, `invoice_allocations`, `credit_notes`, `refunds` as normalized tables with foreign keys, avoiding nested JSON mutation).

### 2.5 Payments, Proofs & Customer Advances (Khata)
- **`Payment`** (`src/domain/types/index.ts:504-525`):
  - `id`, unique `receiptNumber`, `tenantId`, `accountId`, `amountPaisa`, `paymentDate`, `method: PaymentMethod` (`CASH | BANK_TRANSFER | JAZZCASH | EASYPAISA | GATEWAY | CHEQUE`), `referenceNumber` (unique per `accountId` among non-`REVERSED` payments), `proofId?`, `status: 'CLEARED' | 'PENDING_CLEARANCE' | 'REVERSED'`, `isAdvanceDeposit`, `idempotencyKey?`, `reversedAt/Reason/By?`, `refundedAmountPaisa?`, `refunds?`, `createdAt`.
- **`PaymentProof`** (`src/domain/types/index.ts:487-502`):
  - `id`, `tenantId`, `paymentId?`, `claimedAmountPaisa`, `bankName`, `referenceNumber`, `slipUrl`, `submittedAt`, `status: 'PENDING_VERIFICATION' | 'VERIFIED' | 'REJECTED'`, `verifiedAt/By?`, `rejectionReason?`.
- **`CustomerAdvance` & `CustomerAdvanceEntry`** (`src/domain/types/index.ts:527-543`):
  - Keyed by `tenantId` in `Record<string, CustomerAdvance>`. Fields: `unappliedBalancePaisa`, `entries[]` (`type: 'DEPOSIT' | 'CONSUMPTION'`, `amountPaisa`, `balanceAfterPaisa`, `paymentId?`, `invoiceId?`, `date`, `description`).
  - **Important Constraint:** Unapplied advances are tracked strictly separately as client trust liabilities and NEVER silently netted against AR balances.
  - **Future DB Ownership:** **PostgreSQL Core** (`payments`, `payment_proofs`, `customer_advance_accounts` / `customer_advance_entries`).

### 2.6 Company Payment Accounts & Account Ledger Entries
- **`PaymentAccount` & `AccountLedgerEntry`** (`src/domain/types/index.ts:549-584`):
  - `PaymentAccount`: `id`, `name`, `type` (`CASH | BANK | JAZZCASH | EASYPAISA | CLEARING | OTHER`), `accountNumberMasked`, `bankName?`, `openingBalancePaisa`, `balancePaisa`, `currency: 'PKR'`, `isActive`. (Constraint: cannot deactivate last active `BANK` account).
  - `AccountLedgerEntry`: `id`, `accountId`, `type` (`'DEBIT' | 'CREDIT'` where Asset Account `DEBIT` = money IN, `CREDIT` = money OUT), `amountPaisa`, `balanceAfterPaisa`, `referenceType` (`'PAYMENT' | 'EXPENSE' | 'TRANSFER' | 'ADJUSTMENT' | 'REVERSAL' | 'REFUND'`), `referenceId`, `description`, `postedAt`, `actor`.
  - **Note on Transfers:** `TRANSFER_ACCOUNTS` writes two `AccountLedgerEntry` rows (`CREDIT` on source, `DEBIT` on dest) without appending to a top-level `transfers` array (the `InternalAccountTransfer` interface has no `PlatformState` array).
  - **Future DB Ownership:** **PostgreSQL Core** (`payment_accounts`, immutable `account_ledger_entries`, normalized `account_transfers`).

### 2.7 Hosting, Providers & Salon Domain Mappings
- **`InfrastructureProvider`, `HostingEnvironment`, `SalonDomainMapping`, `InfrastructureActivityLog`** (`src/domain/types/infrastructure.ts`):
  - `InfrastructureProvider`: Non-secret demo metadata only (`isMock: true` literal type!), `providerType` (`NAMECHEAP | CPANEL_WHM | VERCEL | CLOUDFLARE | CUSTOM_MANUAL`), `roles: ProviderRole[]`, `status` (`MOCK_CONFIGURED | NOT_CONNECTED | ERROR | VERIFYING`), `apiEndpoint`, `configMetadata`.
  - `HostingEnvironment`: `PRODUCTION | STAGING`, `healthStatus` (`HEALTHY | DEGRADED | MAINTENANCE`), `providerId`, `deploymentReference`, `primaryHostname`, `tenantCount`, `region`.
  - `SalonDomainMapping`: `tenantId`, `domain` (globally unique), `domainType` (`SAAS_SUBDOMAIN | CUSTOM_DOMAIN`), `isPrimary`, `verificationStatus`, `expectedDnsRecords: ExpectedDnsRecord[]`, `sslStatus`, `status` (`ACTIVE | SUSPENDED | INACTIVE`).
  - **Future DB Ownership:** **PostgreSQL Core** (for `hosting_environments`, `salon_domains`, `infrastructure_logs`, and `infrastructure_providers` metadata) + **Server-Side Encrypted Secret Vault / KMS** for real API tokens (never returned to frontend).

### 2.8 Governance: Users, RBAC, Settings, Audit & Notifications
- **`PortalUser` & `RolePermissionConfig`** (`src/domain/constants/portalUsers.ts:13-77`):
  - 6 roles (`SUPER_ADMIN`, `ADMIN`, `BILLING_FINANCE`, `SALES_ONBOARDING`, `SUPPORT_SPECIALIST`, `AUDITOR`), statuses (`ACTIVE | INVITED | DEACTIVATED | RESTRICTED`), `isProtected?: boolean` (root Super Admin), `mfaEnabled`, `invitationToken`.
- **`SystemSettings` & `CompanyProfile`** (`src/domain/constants/systemSettings.ts`, `companyProfile.ts`):
  - Nested objects: `companyProfile`, `regional`, `taxAndDiscounts`, `billingDefaults`, `invoicePreferences`, `paymentPreferences` *(Note: default `defaultReceivingAccountId` `'acc-bank-01'` does not match any seeded account in `SEED_ACCOUNTS`)*.
- **`PlatformAuditEvent`** (`src/domain/types/index.ts:642-665`):
  - `id`, `timestamp`, `actorId`, `actorName`, `actorRole`, `action`, `entity`, `entityId`, `details: Record<string, unknown>`, `type` (`10` union values).
- **`SimulationSettings`** (`src/domain/types/index.ts:678-689`): Frontend-only time-travel controls (`currentDate`, `baselineDate`, `gracePeriodDays`, `invoiceLeadDays`, `setupFeeRecognitionPolicy?`).

### 2.9 Dormant / Archived Entities (Excluded from Active Control Plane Routes)
- `CompanyExpense` & `ExpensePaymentRecord` (`expenses` in `PlatformState`, 3 seeded rows in `demoData.ts`).
- `GLAccount`, `GeneralJournalEntry`, `GeneralLedgerAccount`, `TrialBalanceSummary` (`src/domain/types/chartOfAccounts.ts`, `chartOfAccounts.ts`, `generalLedger.ts`).
- `CentralAccountingSyncEvent` & `AccountingIntegrationManifest` (`src/domain/types/accountingIntegration.ts`) — outbound accounting export schema if company GL lives in an external accounting suite.

---

## 3. Canonical Entity Relationship Map

```mermaid
erDiagram
    PLAN ||--o{ PLAN_VERSION : "publishes immutable"
    PLAN_VERSION ||--o{ SUBSCRIPTION : "governs pricing & features"
    TENANT ||--|| TENANT_OWNER : "owned by"
    TENANT ||--o{ TENANT_BRANCH : "operates"
    TENANT ||--o{ SUBSCRIPTION : "has contract"
    TENANT ||--o{ INVOICE : "billed"
    TENANT ||--o{ PAYMENT : "pays"
    TENANT ||--o{ PAYMENT_PROOF : "submits bank slip"
    TENANT ||--o| CUSTOMER_ADVANCE : "holds khata trust"
    TENANT ||--o{ SALON_DOMAIN_MAPPING : "routes traffic"

    INVOICE ||--|{ INVOICE_LINE : "itemizes"
    INVOICE ||--o{ INVOICE_PAYMENT_ALLOCATION : "settled by"
    INVOICE ||--o{ CREDIT_NOTE : "adjusted by"
    INVOICE ||--o{ REFUND_RECORD : "refunded from"

    PAYMENT ||--o{ INVOICE_PAYMENT_ALLOCATION : "allocates to"
    PAYMENT ||--o{ CUSTOMER_ADVANCE_ENTRY : "deposits surplus"
    PAYMENT ||--o{ REFUND_RECORD : "refunded from"
    PAYMENT_PROOF ||--o| PAYMENT : "creates on verify"

    CUSTOMER_ADVANCE ||--o{ CUSTOMER_ADVANCE_ENTRY : "logs movements"
    CUSTOMER_ADVANCE_ENTRY }o--o| INVOICE : "consumes on"

    PAYMENT_ACCOUNT ||--o{ PAYMENT : "receives"
    PAYMENT_ACCOUNT ||--o{ ACCOUNT_LEDGER_ENTRY : "posts DEBIT/CREDIT"
    PAYMENT_ACCOUNT ||--o{ REFUND_RECORD : "disburses"

    INFRASTRUCTURE_PROVIDER ||--o{ HOSTING_ENVIRONMENT : "hosts"
    HOSTING_ENVIRONMENT ||--o{ SALON_DOMAIN_MAPPING : "serves"

    PORTAL_USER }o--|| ROLE_PERMISSION_CONFIG : "assigned role"
    PORTAL_USER ||--o{ PLATFORM_AUDIT_EVENT : "performs"
```

---

## 4. Complete Classification of All Mock Data & Hardcoded Values

| Category | Exact Examples & Source Locations | Production Disposition |
| :--- | :--- | :--- |
| **1. Initial Demo Data** | `SEED_PLANS` (3 plans), `SEED_ACCOUNTS` (5 accounts: Meezan, HBL, JazzCash, EasyPaisa, Cash), `SEED_TENANTS` (8 scenarios `tnt-basic-01`..`tnt-canc-08`), `SEED_SUBSCRIPTIONS` (8), `SEED_INVOICES` (8), `SEED_PAYMENTS` (4), `SEED_PAYMENT_PROOFS` (3), `SEED_CUSTOMER_ADVANCES` (`tnt-adv-06`), `SEED_COMPANY_EXPENSES` (3, archived), `SEED_ACCOUNT_LEDGER_ENTRIES` (7), `SEED_AUDIT_EVENTS` (17), `SEED_NOTIFICATIONS` (3), `DEFAULT_PORTAL_USERS` (8), `DEFAULT_ROLE_PERMISSIONS` (6 roles), `DEFAULT_INFRASTRUCTURE_*` (4 providers, 2 envs, 12 domains, 5 logs), `DEFAULT_SYSTEM_SETTINGS`. | Replace with PostgreSQL database migrations + controlled seed script for plans/default admin/settings (`plans`, `accounts`, `portal_users`, `role_permissions`, `system_settings`). Purge 8 demo salons in prod. |
| **2. Operational Mock Records** | Runtime records created inside `PlatformStore` via reducer commands (`ONBOARD_TENANT`, `ISSUE_INVOICE`, `RECORD_PAYMENT`, etc.) saved in `localStorage['salonsys_platform_state_v2']`. Simulated DNS checks & `simulateProviderDiagnostic()` latency (`600-800ms`). Simulated invite URL `https://salonsys.pk/auth/activate?token=sim_...` (`PortalUsersPage.tsx:350`). | Move completely to PostgreSQL ACID transactions + real background job workers / DNS resolver / email mailer. |
| **3. Hardcoded UI Presentation Values** | • `PlatformSidebar`, `PlatformHeader`, `MobileSidebarDrawer`: `'Super Administrator'` / `'SA'` regardless of switched persona.<br>• `NotificationsModal.tsx`: Static `INITIAL_NOTIFICATIONS` (references Batch 1 & Nov 04 static text).<br>• `PlanChangeModal.tsx`: Hardcoded `AVAILABLE_PLANS` prices (`2700`, `5500`, `7500`) diverging from `state.plans`.<br>• `GenerateInvoicePage.tsx:635`: `"Tax (16% Standard):"`.<br>• `PrintClientStatementModal.tsx`: Hardcoded corporate legal name/email.<br>• `ReportExportModal.tsx`: Hardcoded `'Prepared By'` / `'Approved By'` signatures & `'Super Administrator'`.<br>• `InvoiceCenterPage.tsx`: `'This Month (Nov 2026)'` & `'2026-11'` prefix.<br>• `RenewalsCalendarPage.tsx`: `'November 2026 Billing Agenda'` & `'Nov 02'`.<br>• `DevSimulationModal.tsx`: Hardcoded seed tenant scenario descriptions (`tnt-basic-01`..`tnt-canc-08`) & `'Across 5 Accounts'`.<br>• `SalonOnboardingWizard.tsx`: Step 1 7-city dropdown & Step 2 `'PKR 1,500/mo'` / `'PKR 2,000/mo'`.<br>• `AUTHORIZED_APPROVERS` & `PRESET_*_REASONS` arrays in Billing/Finance modals. | Bind all headers/actor labels to authenticated session user; bind pricing/tax/company labels dynamically from DB settings/catalog; replace static notifications with persisted alert feed. |
| **4. Calculated / Derived Values** | `selectContractedMRRPaisa`, `selectARRPaisa`, `selectOutstandingReceivablesPaisa`, `selectOverdueReceivablesPaisa`, `selectRecognizedSubscriptionRevenuePaisa`, `selectClearedCollectionsPaisa`, `selectTenantLifecycleCounts`, `calculateClientLedger`, `calculateAllAccountsSummary`, `calculateReceivablesAgingSummary`, 7 active report generators in `reports.ts`, `calculatePlanChangePreview`, `calculateFirstInvoiceBreakdown`, `filterAuditEvents`. | Authoritative computation & totals verification must execute on the backend / PostgreSQL SQL views or services; frontend selectors remain as typed UI display/preview helpers. |
| **5. Temporary UI State** | `searchTerm`, `statusTab`, `sortField`, `sortDirection`, `currentPage`, active drawer/modal open booleans, `collapsedGroups`, `isSidebarCollapsed`, form draft inputs (`SalonOnboardingWizard` local state), `CommandPalette` open state, temporary toast/feedback messages, `activeTab` query parameters. | **Remain strictly frontend-only UI state** (URL query params + React component state). |
| **6. Persistent Browser Storage Records** | `localStorage['salonsys_platform_state_v2']` (entire `PlatformState`), `localStorage['salonsys_audit_page_size']`. | `salonsys_platform_state_v2` MUST be completely eliminated upon backend launch (replaced by API calls + React Query / store hydration). `salonsys_audit_page_size` (and optional sidebar collapse state) can remain client preference in `localStorage`. |
