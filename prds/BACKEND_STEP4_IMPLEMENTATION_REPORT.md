# SalonSys SaaS Platform Portal — Backend Step 4 Implementation Report

**Phase:** Backend Development — Step 4 of 5 (Billing, Invoicing, Collections, Customer Khata, Refunds, Reversals & Treasury Accounts)  
**Project Root:** `E:\Salonsys Saas Final Portal\salonsys-saas-platform-portal`  
**Backend Workspace:** `backend/` | **Frontend Workspace:** `frontend/` *(Preserved untouched)* | **Docs/PRDs:** `prds/`  
**Permanent Rules:** `DEVELOPMENT_RULES.md` *(Verified compliant across Rule 01, Rule 02, and Rule 03)*  
**Completion Status:** **COMPLETE** *(All Step 4 schema extensions, incremental migration, integer-paisa tax/proration/`SETUP_FIRST` engines, invoicing/renewals/batch billing/credit notes/voiding, collections & private proof storage, canonical server Khata ledger, refunds/reversals, treasury accounts & transfers, dynamic RBAC guards, automated unit + live DB tests, compiled server checks, and frontend regression checks passed.)*  
**External Isolation Confirmed:** Zero reads, writes, or modifications to `E:\Salon SAAS Final Software` or unrelated PostgreSQL databases.

---

## 1. Executive Summary

Backend Step 4 delivers the production-oriented financial core of the **SalonSys SaaS Platform Portal** on PostgreSQL 18 + Prisma `6.19.3` + Express `4.22.3` + TypeScript `5.8.3`:
- **Invoicing Engine (`/api/v1/invoices/*`):** Onboarding `FIRST_INVOICE` integration reading live `SystemSettings` tax configuration, single & advisory-locked batch renewal billing (`BillingBatchRun`), natural deduplication keys, immutable `grossTotalPaisa` with `CreditNote` + overpayment resolution (`CUSTOMER_ADVANCE` vs `REFUND`), controlled invoice voiding & replacement chaining, `APPLY_ADVANCE_TO_INVOICE`, and operational receivables aging summary.
- **Collections & Payment Proofs (`/api/v1/payments/*`, `/api/v1/payment-proofs/*`):** Idempotent payment collection (`CLEARED` & `PENDING_CLEARANCE`), pending clearance settlement, canonical `SETUP_FIRST` component settlement (with full tax reconciliation), surplus Khata deposits, payment-triggered subscription activation (`PENDING -> ACTIVE`) / renewal cycle extension, and magic-byte-verified private payment proof storage.
- **Customer Khata, Refunds, Reversals & Accounts (`/api/v1/clients/:tenantId/ledger*`, `/api/v1/refunds/*`, `/api/v1/accounts/*`):** Canonical server-side Customer Khata resolving the frontend `clientLedger.ts` double-debit defect, mutually exclusive `RefundRecord` vs `PaymentReversal` semantics (`REFUNDED` vs `REVERSED`), two-step optional refund request/approve separation of duties, asset-based `AccountLedgerEntry` postings, deadlock-safe `InternalAccountTransfer`, and full double-entry portfolio reconciliation.

Step 5 (**7 SaaS Reports, Analytics, Infrastructure Domains Dispatch, Outbox Delivery Worker & Frontend API Cutover**) remains intentionally deferred (`404 ROUTE_NOT_FOUND` on `/api/v1/reports` and `/api/v1/infrastructure`).

---

## 2. Permanent Development Rules Compliance (`DEVELOPMENT_RULES.md`)

1. **Rule 01 (No Unnecessary Code Comments):** Step 4 modules (`src/modules/{billing,collections,reconciliation,accounts}`) contain only concise comments explaining non-obvious financial invariants, locking order, and bug-fix constraints (no decorative dividers, commented-out code, or filler placeholders).
2. **Rule 02 (Strictly No Mock or Dummy Business Data):** All balances, invoices, receipts, proofs, Khata entries, refunds, and accounts originate solely from authenticated PostgreSQL API transactions. Direct SQL verification on `salonsys_platform_dev` confirms **`tenants = 0`, `subscriptions = 0`, `invoices = 0`, `payments = 0`, `payment_proofs = 0`, `refund_records = 0`, `payment_reversals = 0`, `payment_accounts = 0`, `billing_batch_runs = 0`**. No dummy bank accounts or fabricated balances are seeded.
3. **Rule 03 (Single Consolidated Report):** Only `prds/BACKEND_STEP4_IMPLEMENTATION_REPORT.md` was created for Step 4, with `prds/BACKEND_API_IMPLEMENTATION_SEQUENCE.md` synchronized cleanly.

---

## 3. Financial Scope Boundaries & Steps 1–3 Preservation

Implemented strictly within SaaS Platform Control-Plane scope:
- Preserved Steps 1–3 databases (`salonsys_platform_dev`, `salonsys_platform_test`), migrations (`0001_init`, `20261203094421_step2_auth_dynamic_rbac`, `20261203152000_step3_onboarding_and_subscription_guards`), 6 roles, 48 role permissions, 24 active page permission definitions, plans, tenants, onboarding, and subscriptions.
- Excluded archived non-SaaS accounting ERP modules (`GeneralLedger`, `TrialBalance`, `ProfitAndLoss`, `BalanceSheet`, `CashFlowStatement`, `CompanyExpenses`). Zero archived tables or endpoints exist.

---

## 4. Files Created

| File | Responsibility |
| :--- | :--- |
| `backend/prisma/migrations/20261203154000_step4_billing_khata_proofs_refunds/migration.sql` | Incremental Step 4 DDL, `RefundStatus` & `BatchRenewalRunStatus` enums, `BillingBatchRun`, partial unique index `idx_invoices_one_first_per_sub`, and check constraints |
| `backend/src/modules/billing/financialMath.ts` | Pure integer-`BigInt` calculation engine (`computeFirstInvoiceBreakdown`, `computeRenewalInvoiceBreakdown`, `computeSetupFirstBreakdown`) |
| `backend/src/modules/billing/sequence.helper.ts` | PostgreSQL transaction advisory-locked document numbering (`INV-YYYY-NNNN`, `REC-YYYY-NNNN`, `CN-YYYY-NNNN`, `REF-YYYY-NNNN`, `REV-YYYY-NNNN`, `XFER-YYYY-NNNN`, `BRN-YYYY-NNNN`) |
| `backend/src/modules/billing/invoiceCreation.helper.ts` | Onboarding initial invoice hook (`createFirstInvoiceForSubscriptionTx`) & canonical post-settlement subscription/tenant lifecycle sync (`syncSubscriptionAndTenantAfterInvoiceSettlementTx`) |
| `backend/src/modules/billing/renewals.service.ts` | Single & concurrent-locked batch renewal preview/execution (`previewSingleRenewal`, `generateSingleRenewal`, `previewBatchRenewals`, `executeBatchRenewals`) |
| `backend/src/modules/billing/invoices.service.ts` | Invoice register, detail, credit notes (incl. overpayment resolution), controlled voiding, `applyAdvanceToInvoice`, receivables aging summary |
| `backend/src/modules/billing/invoices.controller.ts` | Zod `.strict()` handlers for `/api/v1/invoices/*` |
| `backend/src/modules/billing/invoices.routes.ts` | RBAC-guarded `/api/v1/invoices/*` Express router |
| `backend/src/modules/collections/proofStorage.service.ts` | Private payment proof binary storage (`local_private` with magic-byte validation, SHA-256 digest, traversal protection, and explicit `503 OBJECT_STORAGE_NOT_CONFIGURED` when `s3` is unconfigured) |
| `backend/src/modules/collections/payments.service.ts` | Idempotent payment collection (`CLEARED` / `PENDING_CLEARANCE`), pending clearance settlement, canonical `SETUP_FIRST` allocation + surplus Khata deposit |
| `backend/src/modules/collections/proofs.service.ts` | Proof submission, private download, duplicate detection, proof verification (fixing `SETUP_FIRST` setup settlement tracking) & rejection |
| `backend/src/modules/collections/payments.controller.ts` | Zod `.strict()` handlers for `/api/v1/payments/*` & `/api/v1/payment-proofs/*` |
| `backend/src/modules/collections/payments.routes.ts` | RBAC-guarded `/api/v1/payments/*` router |
| `backend/src/modules/collections/proofs.routes.ts` | RBAC-guarded `/api/v1/payment-proofs/*` router |
| `backend/src/modules/reconciliation/refunds.service.ts` | Direct & two-step (`PENDING_APPROVAL` -> `DISBURSED`) refunds (`PAYMENT_REFUND`, `INVOICE_REFUND`, `ADVANCE_REFUND`) with non-`REVERSED` status discipline & separation of duties |
| `backend/src/modules/reconciliation/reversals.service.ts` | Controlled `PaymentReversal` engine unwinding allocations, checking account liquidity & advance clawback safety |
| `backend/src/modules/reconciliation/clientLedger.service.ts` | Canonical server-side Customer Khata engine eliminating the double-debit defect, with date-filtered opening balances & 0-paisa variance reconciliation |
| `backend/src/modules/reconciliation/refunds.routes.ts` | RBAC-guarded `/api/v1/refunds/*` router |
| `backend/src/modules/reconciliation/clients.routes.ts` | RBAC-guarded `/api/v1/clients/:tenantId/ledger*` router |
| `backend/src/modules/accounts/accounts.service.ts` | Payment Account CRUD, deactivation protection (system default & sole bank guards), asset-based ledger, deadlock-safe `InternalAccountTransfer`, and portfolio reconciliation |
| `backend/src/modules/accounts/accounts.routes.ts` | RBAC-guarded `/api/v1/accounts/*` router |
| `backend/src/tests/step4FinancialMath.test.ts` | Unit tests covering first invoice, tax-bearing `SETUP_FIRST` split, month-end renewal math, and binary magic-byte proof inspection |
| `backend/src/tests/step4LiveDb.test.ts` | 4 end-to-end Live PostgreSQL + Supertest suites covering all Step 4 financial workflows, double-debit reproduction, and dynamic RBAC enforcement |

---

## 5. Files Modified

| File | Summary of Modification |
| :--- | :--- |
| `.gitignore` | Added `storage/` and `backend/storage/` to prevent binary uploads/test files entering git |
| `backend/.env.example` | Documented `PROOF_STORAGE_DRIVER`, `PROOF_STORAGE_LOCAL_DIR`, `PROOF_MAX_BYTES`, and optional `S3_PROOF_*` settings |
| `backend/src/config/env.ts` | Added Zod validation for `PROOF_STORAGE_*` and optional `S3_PROOF_*` configuration |
| `backend/src/lib/logger.ts` | Added `S3_PROOF_SECRET_ACCESS_KEY` to Pino redaction list |
| `backend/prisma/schema.prisma` | Added `RefundStatus`, `BatchRenewalRunStatus`, `BillingBatchRun` (52 total models), `Invoice.replacesInvoiceId` & `extraBranchesPaisa`, `InvoiceAllocation.isReversed`/`unwoundAmountPaisa`/`reversedAt`/`reversedReason`, `PaymentProof` storage metadata + `(tenantId, fileSha256)` index, and `RefundRecord` approval/idempotency columns |
| `backend/src/lib/money.ts` | Added `calculatePercentageBigInt`, `prorateDailyBigInt`, `calculateTaxExclusiveBigInt`, `calculateTaxInclusiveBigInt` |
| `backend/src/lib/dates.ts` | Added `calculateNextRenewalPeriod` preserving month-end anniversary clamping & calendar-first normalization |
| `backend/src/modules/tenants/provisioning.helper.ts` | Integrated atomic `createFirstInvoiceForSubscriptionTx` into onboarding transaction (leaving `Subscription.status = 'PENDING'` and `Tenant.status = 'TRIAL'`) |
| `backend/src/modules/tenants/tenants.service.ts` & `onboarding.service.ts` | Forwarded `initialInvoice` DTO in atomic & staged completion responses |
| `backend/src/modules/subscriptions/subscriptions.service.ts` | Allowed `PENDING -> ACTIVE` transition when initial `FIRST_INVOICE` is paid (`outstandingPaisa: 0n`) while continuing to reject unpaid activation without `authorizedOverride` (`409 PAYMENT_SETTLEMENT_REQUIRED`) |
| `backend/src/app.ts` | Mounted `/api/v1/invoices`, `/api/v1/payments`, `/api/v1/payment-proofs` (`8mb` JSON body cap), `/api/v1/refunds`, `/api/v1/clients`, `/api/v1/accounts` |
| `backend/src/modules/index.ts` | Marked `billing`, `collections-khata`, and `accounts` as `IMPLEMENTED` for `STEP_4` |
| `backend/src/tests/schemaAndMigration.test.ts` & `health.test.ts` | Updated model count assertion (`51 -> 52`, added `BillingBatchRun`) and updated unimplemented 404 check to `/api/v1/reports` |
| `prds/BACKEND_API_IMPLEMENTATION_SEQUENCE.md` | Synchronized Step 4 completion summary |

---

## 6. Database Schema Changes & PostgreSQL Invariants

Applied incremental migration `20261203154000_step4_billing_khata_proofs_refunds`:
1. **`idx_invoices_one_first_per_sub`:** Partial `UNIQUE INDEX` on `invoices("subscriptionId") WHERE "purpose" = 'FIRST_INVOICE' AND "status" <> 'VOIDED' AND "subscriptionId" IS NOT NULL` — blocks duplicate active initial invoices under concurrency while preserving void-and-reissue.
2. **Existing Step 1 Partial Unique Indexes Now Actively Leveraged:**
   - `idx_invoices_renewal_natural_key` (`tenantId, purpose, periodStart, periodEnd WHERE status <> 'VOIDED'`)
   - `idx_payments_account_ref_active` (`accountId, referenceNumber WHERE status <> 'REVERSED'`)
3. **New Check Constraints:**
   - `chk_invoice_allocations_unwound`: `"unwoundAmountPaisa" >= 0 AND "unwoundAmountPaisa" <= "amountPaisa"`
   - `chk_billing_batch_runs_counts`: non-negative lead days and batch outcome counters.

---

## 7. Critical Financial Defect Fixes Over Existing Frontend

### 7.1 `clientLedger.ts` Refund + Reversal Double-Debit Bug (Section 19)
- **Root Cause Identified:** In [`frontend/src/store/platformReducer.ts`](file:///E:/Salonsys%20Saas%20Final%20Portal/salonsys-saas-platform-portal/frontend/src/store/platformReducer.ts), `RECORD_REFUND` sets `payment.status = 'REVERSED'` when a full payment refund (`refundedAmountPaisa === payment.amountPaisa`) is issued AND appends a `RefundRecord`. Meanwhile [`frontend/src/domain/calculations/clientLedger.ts`](file:///E:/Salonsys%20Saas%20Final%20Portal/salonsys-saas-platform-portal/frontend/src/domain/calculations/clientLedger.ts) emits `PAYMENT_REVERSAL` (`+Debit`) for every `payment.status === 'REVERSED'` **and also** emits `CUSTOMER_REFUND` (`+Debit`) for every `RefundRecord`.
- **Example Before vs. After (893,200 paisa full payment refund on Basic invoice with 16% tax):**
  - *Before (Frontend Defect):* `INVOICE (+893,200) - PAYMENT_RECEIPT (-893,200) + CUSTOMER_REFUND (+893,200) + PAYMENT_REVERSAL (+893,200) = +893,200 extra phantom debit` (`1,786,400` ledger vs `893,200` invoice outstanding).
  - *After (Step 4 Server Engine):* Refunds strictly assign `PaymentStatus.REFUNDED` / `PARTIALLY_REFUNDED` (NEVER `REVERSED`), and `calculateServerClientLedger` reads `PAYMENT_REVERSAL` exclusively from `payment_reversals` and `CUSTOMER_REFUND`/`ADVANCE_REFUND` exclusively from `refund_records`. Result: `INVOICE (+893,200) - PAYMENT_RECEIPT (-893,200) + CUSTOMER_REFUND (+893,200) = 893,200` (`0 paisa` discrepancy, verified live in `step4LiveDb.test.ts` Test 3).
- **Frontend Pending Cutover Note:** Per Step 4 backend-only scope, `frontend/src/domain/calculations/clientLedger.ts` and `ClientLedgersPage.tsx` remain untouched until Step 5 frontend integration replaces local calculation state with `GET /api/v1/clients/:tenantId/ledger`.

### 7.2 `SETUP_FIRST` Tax Allocation Gap & Proof Verification Mismatch
- Frontend `determinePaymentAllocationBreakdown` in `firstInvoice.ts` computed setup vs subscription portions pre-tax, leaving tax unallocated when `taxRatePercent > 0`, and frontend `VERIFY_PAYMENT_PROOF` failed to update `setupFeeSettledPaisa` / `subscriptionSettledPaisa`.
- Backend `computeSetupFirstBreakdown` includes component tax obligations (`setupSubtotal - setupDiscount + setupTax - setupCreditNotes`), guaranteeing `setupFeePaisa + subscriptionPaisa === allocationAmountPaisa` down to `1` paisa across both direct payments (`POST /payments`) and proof verifications (`POST /payment-proofs/:id/verify`).

### 7.3 `SystemSettings` Tax Integration During Onboarding & Renewals
- Initial first invoices during onboarding and renewal invoices now dynamically read `SystemSettings.taxAndDiscountsJson` (`defaultTaxRatePercent`, `isTaxInclusiveDefault`, `taxLabel`) directly from PostgreSQL.

### 7.4 `CreditNote` Immutable Gross Total & Overpayment Handling
- `Invoice.grossTotalPaisa` remains strictly immutable after posting; credit notes increment `creditNotesTotalPaisa` cleanly without inserting duplicate `InvoiceAllocation` settlement rows (`Outstanding = Gross - CreditNotes - PaidAllocations`).
- Credit notes reducing collectible amounts below existing `paidAmountPaisa` enforce explicit `excessResolution` (`CUSTOMER_ADVANCE` OR `REFUND`), never creating both advance credit and cash refund for the same excess.

---

## 8. Private Payment Proof Storage & Cloud Integration Boundary

- `proofStorage.service.ts` enforces strict binary inspection by magic bytes (`image/png`, `image/jpeg`, `image/webp`, `application/pdf`), MIME-to-content match check, sanitized filenames, non-public local storage (`PROOF_STORAGE_DRIVER=local_private`), `5 MB` default cap, `SHA-256` duplicate slip blocking, and RBAC-protected retrieval (`GET /api/v1/payment-proofs/:id/document` with `X-Content-Type-Options: nosniff` and `Cache-Control: private, no-store`).
- **Honest External Storage Boundary:** `PROOF_STORAGE_DRIVER=s3` returns explicit `503 OBJECT_STORAGE_NOT_CONFIGURED` if S3 credentials are absent or unimplemented — never fabricating remote object storage URLs.

---

## 9. Step 4 REST Endpoints & Dynamic RBAC Matrix

All endpoints require verified `requireAuth(prisma)` session + Step 2 dynamic effective page permissions:

| Group | Method & Path | Permission Guard | Purpose |
| :--- | :--- | :--- | :--- |
| **Invoices** | `GET /api/v1/invoices` | `BILLING_INVOICES.VIEW` | Paginated, searchable, filterable invoice register |
| **Invoices** | `GET /api/v1/invoices/export` | `BILLING_INVOICES.EXPORT` | Authenticated invoice export payload |
| **Invoices** | `GET /api/v1/invoices/receivables` | `BILLING_INVOICES.VIEW` | Operational receivables aging summary (By Client & By Open Invoice) |
| **Invoices** | `GET /api/v1/invoices/:id` | `BILLING_INVOICES.VIEW` | Full invoice detail, lines, active allocations, credit notes, adjustments, refunds |
| **Invoices** | `POST /api/v1/invoices/first` | `BILLING_GENERATE_INVOICE.CREATE` or `CLIENTS_ONBOARDING.CREATE` | Idempotent first invoice issuance / void replacement |
| **Invoices** | `POST /api/v1/invoices/renew/preview` | `BILLING_GENERATE_INVOICE.VIEW` | Server-computed renewal preview |
| **Invoices** | `POST /api/v1/invoices/renew` | `BILLING_GENERATE_INVOICE.CREATE` | Idempotent single renewal generation (`idx_invoices_renewal_natural_key`) |
| **Invoices** | `POST /api/v1/invoices/batch-renew/preview` | `BILLING_GENERATE_INVOICE.VIEW` | Preview eligible vs excluded batch renewal candidates |
| **Invoices** | `POST /api/v1/invoices/batch-renew` | `BILLING_GENERATE_INVOICE.CREATE` | Advisory-locked batch renewal run recording `BillingBatchRun` outcomes |
| **Invoices** | `POST /api/v1/invoices/:id/credit-notes/preview` | `BILLING_INVOICES.VIEW` | Preview credit note impact & excess overpayment |
| **Invoices** | `POST /api/v1/invoices/:id/credit-notes` | `BILLING_INVOICES.EDIT` | Issue credit note keeping `grossTotalPaisa` immutable |
| **Invoices** | `POST /api/v1/invoices/:id/void` | `BILLING_INVOICES.EDIT` | Non-destructive voiding rejecting settled/credited invoices |
| **Invoices** | `POST /api/v1/invoices/:id/apply-advance` | `FINANCE_CLIENT_LEDGERS.CREATE` or `BILLING_INVOICES.RECEIVE_PAYMENT` | Apply unapplied Khata advance to open invoice (zero bank ledger entry) |
| **Payments** | `GET /api/v1/payments` | `BILLING_INVOICES.VIEW` | Searchable, filterable payments register |
| **Payments** | `GET /api/v1/payments/export` | `BILLING_INVOICES.EXPORT` | Authenticated collections export |
| **Payments** | `POST /api/v1/payments` | `BILLING_INVOICES.RECEIVE_PAYMENT` | Record `CLEARED` or `PENDING_CLEARANCE` payment (`SETUP_FIRST` + surplus advance) |
| **Payments** | `GET /api/v1/payments/:id` | `BILLING_INVOICES.VIEW` | Payment detail, allocations, advance entries, refunds, reversal |
| **Payments** | `POST /api/v1/payments/:id/clear` | `BILLING_INVOICES.RECEIVE_PAYMENT` | Clear pending cheque/wire payment & post asset debit + allocations |
| **Payments** | `POST /api/v1/payments/:id/reverse/preview` | `BILLING_INVOICES.VIEW` | Preview payment reversal feasibility |
| **Payments** | `POST /api/v1/payments/:id/reverse` | `BILLING_INVOICES.REVERSE_TRANSACTION` | Idempotent payment reversal unwinding allocations & checking advance clawback |
| **Proofs** | `GET /api/v1/payment-proofs` | `BILLING_PAYMENT_PROOFS.VIEW` | Filterable proof verification queue |
| **Proofs** | `POST /api/v1/payment-proofs` | `BILLING_INVOICES.RECEIVE_PAYMENT` or `BILLING_PAYMENT_PROOFS.APPROVE` | Submit binary slip stored in private storage |
| **Proofs** | `GET /api/v1/payment-proofs/:id` | `BILLING_PAYMENT_PROOFS.VIEW` | Payment proof metadata & linked payment |
| **Proofs** | `GET /api/v1/payment-proofs/:id/document` | `BILLING_PAYMENT_PROOFS.VIEW` | Private authenticated slip download |
| **Proofs** | `POST /api/v1/payment-proofs/:id/verify` | `BILLING_PAYMENT_PROOFS.APPROVE` | Verify slip -> create `CLEARED` payment + FIFO `SETUP_FIRST` settlement |
| **Proofs** | `POST /api/v1/payment-proofs/:id/reject` | `BILLING_PAYMENT_PROOFS.APPROVE` | Reject slip cleanly with mandatory reason |
| **Refunds** | `GET /api/v1/refunds` | `BILLING_INVOICES.VIEW` or `FINANCE_CLIENT_LEDGERS.VIEW` | List refund records & approval status |
| **Refunds** | `POST /api/v1/refunds/preview` | `BILLING_INVOICES.VIEW` or `FINANCE_CLIENT_LEDGERS.VIEW` | Preview refund eligibility & account balance check |
| **Refunds** | `POST /api/v1/refunds` | `BILLING_INVOICES.REFUND` or `FINANCE_CLIENT_LEDGERS.REFUND` | Process authorized refund directly |
| **Refunds** | `POST /api/v1/refunds/request` | `BILLING_INVOICES.EDIT` or `FINANCE_CLIENT_LEDGERS.CREATE` | Submit refund request (`PENDING_APPROVAL`) for dual control |
| **Refunds** | `POST /api/v1/refunds/:id/approve` | `REFUND` + `BILLING_PAYMENT_PROOFS.APPROVE` | Approve & disburse pending refund (blocks non-SA self-approval) |
| **Refunds** | `POST /api/v1/refunds/:id/reject` | `BILLING_PAYMENT_PROOFS.APPROVE` | Reject pending refund request |
| **Khata** | `GET /api/v1/clients/:tenantId/ledger` | `FINANCE_CLIENT_LEDGERS.VIEW` | Canonical server Khata with separate subledgers, opening balance & reconciliation |
| **Khata** | `GET /api/v1/clients/:tenantId/ledger/export` | `FINANCE_CLIENT_LEDGERS.EXPORT` | Authenticated Khata statement export |
| **Accounts** | `GET /api/v1/accounts` | `FINANCE_PAYMENT_ACCOUNTS.VIEW` | Treasury account directory & liquid summary |
| **Accounts** | `GET /api/v1/accounts/reconciliation` | `FINANCE_PAYMENT_ACCOUNTS.VIEW` | Double-entry asset balance vs `AccountLedgerEntry` verification |
| **Accounts** | `POST /api/v1/accounts/transfers` | `FINANCE_PAYMENT_ACCOUNTS.MANAGE` | Deadlock-safe `InternalAccountTransfer` (`CREDIT` source + `DEBIT` destination) |
| **Accounts** | `POST /api/v1/accounts` | `FINANCE_PAYMENT_ACCOUNTS.CREATE` | Create payment account |
| **Accounts** | `GET /api/v1/accounts/:id` | `FINANCE_PAYMENT_ACCOUNTS.VIEW` | Account details |
| **Accounts** | `PATCH /api/v1/accounts/:id` | `FINANCE_PAYMENT_ACCOUNTS.EDIT` | Update non-balance account metadata |
| **Accounts** | `POST /api/v1/accounts/:id/activate` & `/deactivate` | `FINANCE_PAYMENT_ACCOUNTS.DEACTIVATE` | Toggle status with default-account & sole-bank protections |
| **Accounts** | `GET /api/v1/accounts/:id/ledger` & `/ledger/export` | `FINANCE_PAYMENT_ACCOUNTS.VIEW` / `.EXPORT` | Asset ledger entries with date-range opening/closing balance reconciliation |

---

## 10. Automated Verification & Clean Database Results

Executed cleanly **after final code edits**:

| Check / Suite | Outcome | Details |
| :--- | :---: | :--- |
| `backend`: `npm run lint` | **PASSED (0 errors)** | `tsc -p tsconfig.json --noEmit` |
| `backend`: `npm run build` | **PASSED (0 errors)** | Emitted compiled build to `backend/dist/` |
| `src/tests/step4FinancialMath.test.ts` | **PASSED (3 / 3)** | `8ms` — Tax-aware `SETUP_FIRST`, first invoice, renewal clamping, magic-byte proof check |
| `src/tests/step4LiveDb.test.ts` | **PASSED (4 / 4)** | `18.91s` against isolated `salonsys_platform_test` — Treasury accounts, onboarding first invoice & partial/pending/clear activation, single/batch renewals, deduplication, credit note overpayments, void/reissue, proof upload/verify/reject, advance apply, double-debit reproduction (`REFUNDED` + 0 discrepancy), reversal, transfers, dual-control refunds & dynamic RBAC |
| `src/tests/step3LiveDb.test.ts` & `step3DomainMath.test.ts` | **PASSED (7 / 7)** | Full Step 3 Plans, Tenants, Staged Onboarding, Subscriptions & RBAC suites |
| `src/tests/step2LiveDb.test.ts` & `permissionResolver.test.ts` | **PASSED (13 / 13)** | Auth, sessions, dynamic custom privileges, settings & audit |
| `src/tests/health.test.ts`, `configAndMoney.test.ts`, `schemaAndMigration.test.ts`, `seed.test.ts` | **PASSED (15 / 15)** | 52-model schema verification, seed repeatability, deferred Step 5 `404` boundary |
| **Combined `backend`: `npm test`** | **PASSED (10 files, 42 / 42 tests)** | `49.06s`, `0` failed, `0` skipped |
| **Live Seed Repeatability (`npm run prisma:seed` x2)** | **PASSED** | `salonsys_platform_dev` preserved identically (`demoTenantsSeeded: 0`) |
| **Dev DB Table Audit (`salonsys_platform_dev`)** | **PASSED** | `roles=6, role_permissions=48, pages=24, plans=3, system_settings=1, tenants=0, subscriptions=0, invoices=0, payments=0, payment_proofs=0, refund_records=0, payment_reversals=0, payment_accounts=0, billing_batch_runs=0` |
| **Compiled Express Server Check (`dist/app.js`)** | **PASSED** | `/health` `200`, `/health/database` `200`, protected Step 4 routes `401`, `/api/v1/reports` & `/api/v1/infrastructure` `404 ROUTE_NOT_FOUND` |
| **`frontend`: `npm test` & `npm run build`** | **PASSED** | **3 / 3 files (560 / 560 tests)** in `9.97s`; Vite build `1,999` modules in `4.03s` (pre-existing `TenantsDirectoryPage.tsx:194` `tsc` issue untouched) |

---

## 11. Step 5 Readiness Assessment

**READY FOR STEP 5.** Step 5 can now implement:
1. Canonical backend analytics & the **7 active SaaS reports** (`/api/v1/reports/*`, `/api/v1/analytics/*`) fed directly by Step 4's PostgreSQL invoices, payments, advances, refunds, and reversals.
2. **Infrastructure & Custom Domain Mapping APIs (`/api/v1/infrastructure/*`)** and **Transactional Outbox delivery worker** to `E:\Salon SAAS Final Software`.
3. **Full Frontend Cutover**, removing client `localStorage` mocks, implementing dynamic User Privileges UI, and pointing billing/Khata UI screens (including the client-side `clientLedger.ts` fix) at the Step 2–5 REST APIs.
