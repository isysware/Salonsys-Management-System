# SalonSys SaaS Platform Portal — Database Schema & Relationships

**Prisma Schema:** `backend/prisma/schema.prisma`  
**Initial PostgreSQL Migration:** `backend/prisma/migrations/0001_init/migration.sql`  
**Database Engine:** PostgreSQL 16/18 (`BIGINT` minor-unit currency in Pakistani Paisa, `UUID` primary keys, `TIMESTAMPTZ` timestamps, `DATE` service coverage windows).

---

## 1. Entity-Relationship Overview

```mermaid
erDiagram
    Role ||--o{ RolePermission : "has 8 module rules"
    Role ||--o{ PortalUser : "assigned to"
    PortalUser ||--o{ AuthSession : "owns"
    PortalUser ||--o{ UserInvitation : "receives / sends"
    PortalUser ||--o{ PasswordResetToken : "requests"
    PortalUser ||--o{ PlatformAuditEvent : "attributed to"

    Plan ||--o{ PlanVersion : "publishes"
    Plan ||--o| PlanDraftVersion : "stages draft"
    PlanVersion ||--o{ PlanFeatureEntitlement : "enables 20 keys"
    PlanVersion ||--|| PlanUsageQuota : "caps branches/staff/devices"

    Tenant ||--|| TenantOwner : "owned by"
    Tenant ||--|{ TenantBranch : "operates"
    Tenant ||--|| TenantOnboardingState : "tracks provisioning"
    Tenant ||--o| ExternalAppTenantMapping : "maps external salon app"
    Tenant ||--o{ TenantStatusHistory : "logs status changes"
    Tenant ||--o{ Subscription : "subscribes"
    Tenant ||--o{ SalonDomainMapping : "routes custom/subdomain"

    Subscription ||--|| SubscriptionContractSnapshot : "freezes terms"
    Subscription ||--o{ SubscriptionPriceHistory : "tracks adjustments"
    Subscription ||--o{ SubscriptionTemporaryDiscount : "applies promos"
    Subscription ||--o{ SubscriptionScheduledChange : "queues next renewal"
    Subscription ||--o{ SubscriptionLifecycleHistory : "records state shifts"
    Subscription ||--o{ Invoice : "generates"

    Invoice ||--|{ InvoiceLine : "itemizes"
    Invoice ||--o{ InvoiceAllocation : "settled via"
    Invoice ||--o{ CreditNote : "credited by"
    Invoice ||--o{ InvoiceAdjustmentHistory : "audits adjustments"

    Payment ||--o{ InvoiceAllocation : "allocates funds"
    PaymentProof ||--o| Payment : "verifies into"
    CustomerAdvanceAccount ||--o{ CustomerAdvanceEntry : "tracks trust khata"
    Payment ||--o| PaymentReversal : "reversed by"
    PaymentAccount ||--o{ Payment : "receives"
    PaymentAccount ||--o{ AccountLedgerEntry : "DEBIT in / CREDIT out"
    PaymentAccount ||--o{ InternalAccountTransfer : "transfers between"

    TransactionalOutboxEvent ||--o{ IntegrationDeliveryLog : "tracks retries"
```

---

## 2. Complete Table Catalog (48 Models across 9 Domains)

### Domain A — Platform Authentication, RBAC & Administration (9 Tables)
| Prisma Model | Table Name | Key Columns & Constraints | Purpose |
| :--- | :--- | :--- | :--- |
| `Role` | `roles` | `code` (`PortalRole` unique), `isSystemLocked` | Canonical 6 platform roles (`SUPER_ADMIN` locked). |
| `RolePermission` | `role_permissions` | `UNIQUE(roleId, module)` | Dynamic `8 modules × 7 actions` privilege flags (`canView..canSettings`). |
| `PortalUser` | `portal_users` | `email` unique, `username` unique, `isProtected`, `passwordHash?` | Admin staff accounts with Root Super Admin protection. |
| `UserInvitation` | `user_invitations` | `tokenHash` unique, `expiresAt`, `acceptedAt?` | Single-use hashed invite tokens for onboarding operators. |
| `AuthSession` | `auth_sessions` | `refreshTokenHash` unique, `revokedAt?`, `replacedBySessionId?` | Stateful refresh session tracking and revocation support. |
| `PasswordResetToken` | `password_reset_tokens` | `tokenHash` unique, `expiresAt`, `usedAt?` | Hashed single-use password recovery tokens. |
| `SystemSettings` | `system_settings` | `singletonKey` unique (`DEFAULT`), `defaultReceivingAccountId` FK (`SET NULL`) | Corporate profile, tax/discount defaults, billing grace/lead, prefixes. |
| `PlatformAuditEvent` | `platform_audit_events` | `INDEX(timestamp DESC)`, `INDEX(eventType, timestamp DESC)` | Append-only governance/financial audit trail. |
| `PlatformNotification` | `platform_notifications` | `INDEX(recipientUserId, isRead)`, `INDEX(targetRole, isRead)` | Live operational notifications replacing static frontend arrays. |

### Domain B — SaaS Plans & Versioning (6 Tables)
| Prisma Model | Table Name | Key Columns & Constraints | Purpose |
| :--- | :--- | :--- | :--- |
| `Plan` | `plans` | `code` (`BASIC\|STANDARD\|PRO` unique), `currentVersionId` unique FK | Commercial catalogue tiers. |
| `PlanVersion` | `plan_versions` | `UNIQUE(planId, versionNumber)`, `UNIQUE(planCode, effectiveFrom)`, `CHECK >= 0` | Immutable published plan snapshots (zero hardcoded defaults). |
| `PlanDraftVersion` | `plan_draft_versions` | `planId` unique FK | Single staged working draft per plan prior to publish. |
| `PlanFeatureEntitlement` | `plan_feature_entitlements` | `UNIQUE(planVersionId, featureKey)` | Normalized 20-key feature enablement per version. |
| `PlanUsageQuota` | `plan_usage_quotas` | `planVersionId` unique FK, `CHECK >= 1` | Branch/staff/device quota caps (`isProvisional` flagged). |
| `PlanPublicationLog` | `plan_publication_logs` | `INDEX(planId, publishedAt DESC)` | Audit log of version publications & reasons. |

### Domain C — Salon Tenants & Onboarding (6 Tables)
| Prisma Model | Table Name | Key Columns & Constraints | Purpose |
| :--- | :--- | :--- | :--- |
| `Tenant` | `tenants` | `slug` unique, `contractPlanVersionId` FK (`Restrict`), `version` | Master salon account identity & contracted commercial baseline. |
| `TenantOwner` | `tenant_owners` | `tenantId` unique FK, `proposedUsername?` | Primary salon owner contact details captured at onboarding. |
| `TenantBranch` | `tenant_branches` | `INDEX(tenantId, isPrimary)` | Primary & additional branch metadata for quota enforcement. |
| `TenantOnboardingState` | `tenant_onboarding_states` | `tenantId` unique FK, `provisioningStatus` | 6-step onboarding progress & external provisioning readiness. |
| `TenantStatusHistory` | `tenant_status_history` | `INDEX(tenantId, changedAt DESC)` | Immutable record of `TenantStatus` transitions. |
| `ExternalAppTenantMapping` | `external_app_tenant_mappings` | `tenantId` unique FK, `externalTenantId` unique? | Maps Platform `Tenant.id` cleanly to separate Salon Management Software IDs. |

### Domain D — Subscriptions & Lifecycle (6 Tables)
| Prisma Model | Table Name | Key Columns & Constraints | Purpose |
| :--- | :--- | :--- | :--- |
| `Subscription` | `subscriptions` | `INDEX(tenantId, status)`, `CHECK(currentPeriodStart < currentPeriodEnd)` | Active billing cycle, end-exclusive dates, grace/hold, rate. |
| `SubscriptionContractSnapshot` | `subscription_contract_snapshots` | `subscriptionId` unique FK | Immutable frozen copy of contracted rates, setup waiver, & 20 features. |
| `SubscriptionPriceHistory` | `subscription_price_history` | `INDEX(subscriptionId, createdAt DESC)` | Audit trail of custom pricing, migrations, & discount lifecycle. |
| `SubscriptionTemporaryDiscount` | `subscription_temporary_discounts` | `CHECK(startDate <= endDate)` | Date-bounded fixed or % discounts (`1..100`). |
| `SubscriptionScheduledChange` | `subscription_scheduled_changes` | `INDEX(effectiveDate, status)` | Queued next-renewal upgrades, downgrades, or price changes. |
| `SubscriptionLifecycleHistory` | `subscription_lifecycle_history` | `INDEX(subscriptionId, createdAt DESC)` | Audit history for grace, hold, suspension, reactivation, cancellation. |

### Domain E — SaaS Billing & Invoicing (5 Tables)
| Prisma Model | Table Name | Key Columns & Constraints | Purpose |
| :--- | :--- | :--- | :--- |
| `Invoice` | `invoices` | `invoiceNumber` unique, `idempotencyKey` unique, **Partial Unique Index** `idx_invoices_renewal_natural_key`, `CHECK` bounds | Immutable `grossTotalPaisa` + tracked `creditNotesTotalPaisa`, `paidAmountPaisa`, `setupFeeSettledPaisa`, `subscriptionSettledPaisa`, `outstandingPaisa`. |
| `InvoiceLine` | `invoice_lines` | `UNIQUE(invoiceId, lineOrder)`, `CHECK >= 0` | Separate setup fee, subscription, extra branch, & proration lines. |
| `InvoiceAllocation` | `invoice_allocations` | `CHECK(amountPaisa > 0)` | Canonical `SETUP_FIRST` settlement breakdown by payment/advance/credit note. |
| `CreditNote` | `credit_notes` | `creditNoteNumber` unique, `CHECK(amountPaisa > 0)` | Non-cash invoice concessions targeting setup or subscription. |
| `InvoiceAdjustmentHistory` | `invoice_adjustment_history` | `INDEX(invoiceId, createdAt DESC)` | Historical audit trail for credit notes & voiding. |

### Domain F — Collections & Customer Khata (6 Tables)
| Prisma Model | Table Name | Key Columns & Constraints | Purpose |
| :--- | :--- | :--- | :--- |
| `Payment` | `payments` | `receiptNumber` unique, `idempotencyKey` unique?, **Partial Unique Index** `idx_payments_account_ref_active`, `CHECK` refund ceiling | Cash/bank/wallet/gateway/cheque collections + clearance status. |
| `PaymentProof` | `payment_proofs` | `CHECK(claimedAmountPaisa > 0)` | Bank transfer slip queue (`PENDING_VERIFICATION \| VERIFIED \| REJECTED`). |
| `CustomerAdvanceAccount` | `customer_advance_accounts` | `tenantId` unique FK, `CHECK(unappliedBalancePaisa >= 0)` | Unnetted client trust liability balance (Khata). |
| `CustomerAdvanceEntry` | `customer_advance_entries` | `CHECK(amountPaisa > 0)`, `CHECK(balanceAfterPaisa >= 0)` | Append-only advance deposits, invoice consumptions, & refunds. |
| `RefundRecord` | `refund_records` | `refundNumber` unique, `CHECK(amountPaisa > 0)` | Outbound cash/bank refunds (`PAYMENT_REFUND \| INVOICE_REFUND \| ADVANCE_REFUND`). |
| `PaymentReversal` | `payment_reversals` | `paymentId` unique FK, `reversalNumber` unique | Strictly separated dishonored/recalled transaction reversals (fixes `GAP-06`). |

### Domain G — Payment Accounts & Ledgers (3 Tables)
| Prisma Model | Table Name | Key Columns & Constraints | Purpose |
| :--- | :--- | :--- | :--- |
| `PaymentAccount` | `payment_accounts` | `name` unique, `CHECK(openingBalancePaisa >= 0 AND balancePaisa >= 0)` | Company bank, JazzCash, EasyPaisa, and cash settlement registers. |
| `AccountLedgerEntry` | `account_ledger_entries` | `INDEX(accountId, postedAt, createdAt)`, `CHECK(amountPaisa > 0)` | Non-destructive asset ledger (`DEBIT` = money in, `CREDIT` = money out). |
| `InternalAccountTransfer` | `internal_account_transfers` | `transferNumber` unique, `CHECK(fromAccountId <> toAccountId)` | Zero-revenue transfers between active accounts. |

### Domain H — Infrastructure & Domains (4 Tables)
| Prisma Model | Table Name | Key Columns & Constraints | Purpose |
| :--- | :--- | :--- | :--- |
| `InfrastructureProvider` | `infrastructure_providers` | `name` unique, `credentialVaultRef?` | Registrar/DNS/hosting adapters (opaque Vault ref only; zero plaintext secrets). |
| `HostingEnvironment` | `hosting_environments` | `name` unique, `providerId` FK (`Restrict`) | Multi-tenant production/staging hosting environment descriptors. |
| `SalonDomainMapping` | `salon_domain_mappings` | `domain` unique, Partial Unique Index `idx_salon_domains_primary_active` | `{slug}.salonsys.pk` & custom domain DNS/SSL tracking. |
| `InfrastructureActivityLog` | `infrastructure_activity_logs` | `INDEX(category, timestamp DESC)` | Provider ping, deployment, DNS verification, & domain suspension audit log. |

### Domain I — System Integration Foundation (3 Tables)
| Prisma Model | Table Name | Key Columns & Constraints | Purpose |
| :--- | :--- | :--- | :--- |
| `TransactionalOutboxEvent` | `transactional_outbox_events` | `INDEX(status, nextRetryAt)`, `INDEX(aggregateType, aggregateId)` | Reliable async events (`tenant.provisioned`, `entitlements.updated`, lifecycle sync). |
| `IdempotencyRecord` | `idempotency_records` | `idempotencyKey` unique, `INDEX(expiresAt)` | Replay protection for financial & onboarding write endpoints. |
| `IntegrationDeliveryLog` | `integration_delivery_logs` | `outboxEventId` FK (`Cascade`) | Attempt-level HTTP/webhook delivery diagnostics for future integration. |

---

## 3. Financial Transaction Boundaries & Concurrency Strategy (For Future Steps)

Every monetary/stateful write below MUST execute inside a single PostgreSQL ACID transaction (`prisma.$transaction`) paired with `IdempotencyRecord` lock checking and optimistic `version` / row-level `SELECT ... FOR UPDATE`:

1. **Tenant Onboarding:** Creates `Tenant`, `TenantOwner`, `TenantBranch[]`, `TenantOnboardingState`, `ExternalAppTenantMapping`, `Subscription`, `SubscriptionContractSnapshot`, first `Invoice` + `InvoiceLine[]`, optional `Payment` + `InvoiceAllocation` + `CustomerAdvanceAccount` + `AccountLedgerEntry`, primary subdomain row, `TransactionalOutboxEvent`, and `PlatformAuditEvent`.
2. **Invoice Issuance:** Verifies renewal natural key (`idx_invoices_renewal_natural_key`), snapshots pricing/tax, creates `Invoice` + `InvoiceLine[]` + `PlatformAuditEvent`.
3. **Payment Posting (`RECORD_PAYMENT`):** Locks target `PaymentAccount` + `Invoice` (if allocated), writes `Payment` (unique `receiptNumber` & `idx_payments_account_ref_active`), `InvoiceAllocation` (`SETUP_FIRST`), updates `Invoice.setupFeeSettledPaisa`/`subscriptionSettledPaisa`/`outstandingPaisa`, credits surplus to `CustomerAdvanceAccount` + `CustomerAdvanceEntry`, posts `AccountLedgerEntry` (`DEBIT`), and updates subscription entitlement + `TransactionalOutboxEvent` if activated/renewed.
4. **Payment Proof Verification:** Locks `PaymentProof` (`PENDING_VERIFICATION`), prevents double verification, runs FIFO `SETUP_FIRST` allocation across open invoices, deposits surplus to `CustomerAdvanceAccount`, writes `Payment` + `AccountLedgerEntry`, activates eligible subscriptions + `TransactionalOutboxEvent`.
5. **Advance Allocation:** Locks `CustomerAdvanceAccount` & `Invoice`, inserts `CustomerAdvanceEntry` (`CONSUMPTION`), inserts `InvoiceAllocation` (`CUSTOMER_ADVANCE` with `SETUP_FIRST`), zero bank/cash change.
6. **Refunds & Reversals:**
   - **Refund:** Locks source `Payment`/`Invoice`/`CustomerAdvanceAccount` + disbursement `PaymentAccount`, asserts `balancePaisa >= amountPaisa`, inserts `RefundRecord` + `AccountLedgerEntry` (`CREDIT`), sets `PARTIALLY_REFUNDED`/`REFUNDED` (distinct from `REVERSED`), reopens `Invoice.outstandingPaisa` or reduces advance.
   - **Reversal:** Locks `CLEARED` `Payment` + `PaymentAccount`, rejects if `refundedAmountPaisa > 0` or advance already spent, creates `PaymentReversal`, reverses `AccountLedgerEntry` (`CREDIT`), unwinds `InvoiceAllocation`s.
7. **Account Transfers:** Locks both `fromAccountId` and `toAccountId` ordered deterministically by UUID (deadlock avoidance), verifies `fromAccount.balancePaisa >= amountPaisa`, creates `InternalAccountTransfer` + paired `CREDIT` & `DEBIT` `AccountLedgerEntry` rows.
8. **Subscription Plan/Price/Lifecycle Changes:** Locks `Subscription`, creates `SubscriptionLifecycleHistory` / `SubscriptionPriceHistory` / `SubscriptionScheduledChange` / upgrade `CUSTOM_PRORATION` `Invoice` / downgrade `CustomerAdvanceEntry`, and queues `TransactionalOutboxEvent` for external app sync.
