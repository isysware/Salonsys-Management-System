# SalonSys SaaS Platform — Backend Readiness Blueprint
**Production Architecture, Database Schema, REST API Contracts & Integration Guide**

---

## 1. Executive Architecture Overview

### 1.1 Architectural Philosophy
The SalonSys SaaS Platform Portal is designed as a multi-tenant subscription management and billing system. This blueprint defines the server-side architecture to transition the verified frontend application into a production cloud backend without changing existing domain contracts, UI behaviors, or financial calculations.

```
                           ┌─────────────────────────────────────────┐
                           │      SalonSys Platform Frontend         │
                           │   React 19 / TypeScript / Vite / Tailwind│
                           └───────────────────┬─────────────────────┘
                                               │ HTTPS / TLS 1.3
                                               │ (Bearer JWT / Idempotency-Key)
                                               ▼
                           ┌─────────────────────────────────────────┐
                           │       API Gateway / Reverse Proxy       │
                           │       (Nginx / Cloudflare Anycast)      │
                           └───────────────────┬─────────────────────┘
                                               │
                                               ▼
                           ┌─────────────────────────────────────────┐
                           │         Modular Monolith Backend        │
                           │         (Node.js / Fastify or Go)       │
                           │                                         │
                           │  ┌───────────────┬───────────────────┐  │
                           │  │ Auth & RBAC   │ Tenant Management │  │
                           │  ├───────────────┼───────────────────┤  │
                           │  │ Subscriptions │ Billing & Invoices│  │
                           │  ├───────────────┼───────────────────┤  │
                           │  │ Ledgers & Khata│ Domains & Infra  │  │
                           │  └───────────────┴───────────────────┘  │
                           └────────┬───────────────────┬────────────┘
                                    │                   │
                     ┌──────────────▼─────────┐        ┌▼─────────────────────────┐
                     │   PostgreSQL 16 (ACID)  │        │   Redis Cluster 7+       │
                     │  - Integer Paisa Math   │        │  - Session/Token Store   │
                     │  - Strict Ledger Tables │        │  - Idempotency Locks     │
                     │  - Row-Level Security   │        │  - Rate Limiting Cache   │
                     └─────────────────────────┘        └──────────────────────────┘
```

### 1.2 Technology Stack Recommendations
- **Application Runtime**: Node.js 22 LTS with **Fastify** (or Go 1.22+ with Gin/Fiber) for maximum throughput, low overhead, and native JSON schema validation.
- **Primary Relational Store**: **PostgreSQL 16+** with strictly enforced foreign key constraints, check constraints, immutable write-only ledger tables, and transactional concurrency controls (`SERIALIZABLE` or `READ COMMITTED` with row-level locks).
- **In-Memory Cache & Distributed Lock**: **Redis 7+** for idempotency token validation (`SET key val NX EX 120`), rate limiting, active token blacklisting, and session invalidation.
- **Secrets Management**: **AWS Secrets Manager** or **HashiCorp Vault** for provider credentials (Namecheap API keys, Webuzo tokens, Cloudflare tokens). No secrets in application memory longer than necessary.
- **Asynchronous Task Workers**: **BullMQ** (Redis-backed) or **Temporal** for scheduled renewal invoice generation, grace period evaluation, DNS verification polling, and webhook delivery.

### 1.3 Final Product Scope Boundary & Strict Non-ERP Architecture
In accordance with official product governance decisions locked across Batches 10S, 10S.1, 11C, and the Final Browser Acceptance Gate:
1. **SalonSys SaaS Domain Scope (IN-SCOPE)**:
   - **Tenants & Lifecycle**: Salon onboarding wizard, tenant profile, branch quota management, active/grace/suspended/cancelled contract states.
   - **Plans & Versioning**: Commercial plan tiers (Basic, Standard, Pro), 20-feature entitlements, pricing version history, contract price protection, and custom negotiated fees.
   - **Subscriptions & Billing**: Monthly/annual recurring billing anchors, renewal forecasting pipeline, strictly 0 PKR setup fee on renewals, proration, and upgrade/downgrade adjustments.
   - **Revenue & Collections**: Accrual revenue recognition, deferred subscription revenue, gross invoiced totals, cash collections across bank/cash/wallet registers, and split-screen proof verification.
   - **Receivables & Client Khata**: Unnetted Accounts Receivable vs Customer Advance liability segregation, 5-bucket aging schedules, debit/credit running balances, refunds, and non-cash credit notes.
   - **SaaS Reporting**: 7 dedicated SaaS reports (Detailed Income, Salon Growth, Receivables Aging, MRR/ARR, Renewals Pipeline, Churn & Retention, Collections Performance) and Platform Analytics.
2. **Corporate Accounting & ERP Scope (STRICTLY EXCLUDED)**:
   - **No Corporate Operating Expenses**: SalonSys does NOT manage internal company operating expenses, vendor bills, payroll, utility costs, or travel expenses.
   - **No Owner Equity & Capital Workflows**: Zero owner capital, equity contributions, partner profit distribution, investor dividends, or partner withdrawals.
   - **No Corporate P&L, Balance Sheet, or Trial Balance**: All full-company financial statements, Chart of Accounts, General Ledger, and Balance Sheets are strictly excluded from SalonSys.
   - **Central Accounting Integration Only**: All corporate financial data, expense tracking, and owner equity will reside in a future, separate Central Accounting Platform. SalonSys communicates with this future platform exclusively via an asynchronous transactional outbox (`central_accounting_outbox`).
3. **Infrastructure Connectivity Boundary**:
   - **Deferred External API Calls**: Real Namecheap XML/REST DNS automation, live cPanel/Webuzo hosting server provisioning, and Cloudflare API calls are strictly deferred to backend microservice workers. The frontend maintains zero external credentials and interacts with infrastructure via simulated/sandbox state.

---

## 2. Database Strategy & Multi-Tenant Schema Design

### 2.1 Multi-Tenancy Architecture
- **Isolation Model**: Multi-tenant database with discriminator column (`tenant_id UUID`).
- **Row-Level Security (RLS)**: PostgreSQL RLS policies applied to all tenant-partitioned tables. When requests execute on behalf of a tenant or administrative operator, `SET LOCAL app.current_tenant_id = '...'` guarantees zero cross-tenant data leakage at the database engine level.
- **Sovereign Currency Invariant**: All monetary values are strictly represented as **`BIGINT` in Pakistani Paisa** (`1 PKR = 100 Paisa`). Floating-point currency types (`FLOAT`, `DOUBLE`, `REAL`) are strictly prohibited in database columns, queries, and serialized responses.

### 2.2 Canonical Entity-Relationship Diagram (ERD)

```mermaid
erDiagram
    PORTAL_USER ||--o{ AUDIT_EVENT : triggers
    PORTAL_USER }o--|| ROLE : assigned
    ROLE ||--o{ ROLE_PERMISSION : contains

    TENANT ||--o{ BRANCH : operates
    TENANT ||--o{ SUBSCRIPTION : holds
    TENANT ||--o{ INVOICE : billed
    TENANT ||--o{ PAYMENT : tenders
    TENANT ||--o{ CLIENT_LEDGER_ENTRY : records
    TENANT ||--o{ DOMAIN_MAPPING : owns

    PLAN ||--o{ PLAN_VERSION : versioned
    PLAN_VERSION ||--o{ SUBSCRIPTION : contracted

    INVOICE ||--o{ INVOICE_LINE_ITEM : contains
    INVOICE ||--o{ PAYMENT_ALLOCATION : settled_by
    PAYMENT ||--o{ PAYMENT_ALLOCATION : allocates_to
    PAYMENT }o--|| PAYMENT_ACCOUNT : deposits_into
    PAYMENT_ACCOUNT ||--o{ ACCOUNT_TRANSACTION : logs

    INFRASTRUCTURE_PROVIDER ||--o{ DOMAIN_MAPPING : routes
```

### 2.3 PostgreSQL DDL Specifications (Core Tables)

```sql
-- 1. Portal Users & RBAC
CREATE TABLE roles (
    id VARCHAR(32) PRIMARY KEY,
    name VARCHAR(64) NOT NULL,
    description TEXT,
    is_system_reserved BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE role_permissions (
    role_id VARCHAR(32) REFERENCES roles(id) ON DELETE CASCADE,
    module VARCHAR(32) NOT NULL,
    action VARCHAR(32) NOT NULL,
    PRIMARY KEY (role_id, module, action)
);

CREATE TABLE portal_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    name VARCHAR(128) NOT NULL,
    role_id VARCHAR(32) NOT NULL REFERENCES roles(id),
    status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE', 'SUSPENDED')),
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Tenants & Branches
CREATE TABLE tenants (
    id VARCHAR(32) PRIMARY KEY, -- e.g. 'tnt-glow-01'
    slug VARCHAR(64) UNIQUE NOT NULL,
    name VARCHAR(128) NOT NULL,
    business_type VARCHAR(64) NOT NULL DEFAULT 'SALON',
    owner_name VARCHAR(128) NOT NULL,
    owner_email VARCHAR(255) NOT NULL,
    owner_phone VARCHAR(32) NOT NULL,
    contract_plan_code VARCHAR(32) NOT NULL,
    contract_plan_version_id VARCHAR(32) NOT NULL,
    branch_quota INTEGER NOT NULL DEFAULT 1,
    status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'GRACE', 'SUSPENDED', 'CANCELLED', 'TRIAL', 'PENDING_ACTIVATION')),
    grace_until DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE branches (
    id VARCHAR(32) PRIMARY KEY,
    tenant_id VARCHAR(32) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name VARCHAR(128) NOT NULL,
    city VARCHAR(64) NOT NULL,
    address TEXT NOT NULL,
    phone VARCHAR(32) NOT NULL,
    is_primary BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Commercial Plans & Versions
CREATE TABLE plans (
    code VARCHAR(32) PRIMARY KEY, -- 'BASIC', 'STANDARD', 'PRO'
    name VARCHAR(64) NOT NULL,
    description TEXT,
    tier_level INTEGER NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE plan_versions (
    id VARCHAR(32) PRIMARY KEY, -- 'plan-std-v1'
    plan_code VARCHAR(32) NOT NULL REFERENCES plans(code),
    version_number INTEGER NOT NULL,
    effective_from DATE NOT NULL,
    monthly_price_paisa BIGINT NOT NULL CHECK (monthly_price_paisa >= 0),
    annual_price_paisa BIGINT NOT NULL CHECK (annual_price_paisa >= 0),
    setup_fee_paisa BIGINT NOT NULL CHECK (setup_fee_paisa >= 0),
    included_branches INTEGER NOT NULL DEFAULT 1,
    max_branches INTEGER NOT NULL DEFAULT 1,
    extra_branch_monthly_price_paisa BIGINT NOT NULL DEFAULT 0,
    entitlements_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_archived BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (plan_code, version_number)
);

-- 4. Subscriptions
CREATE TABLE subscriptions (
    id VARCHAR(32) PRIMARY KEY,
    tenant_id VARCHAR(32) NOT NULL REFERENCES tenants(id),
    plan_code VARCHAR(32) NOT NULL REFERENCES plans(code),
    plan_version_id VARCHAR(32) NOT NULL REFERENCES plan_versions(id),
    billing_cycle VARCHAR(16) NOT NULL CHECK (billing_cycle IN ('MONTHLY', 'ANNUAL')),
    billing_anchor_type VARCHAR(24) NOT NULL CHECK (billing_anchor_type IN ('ANNIVERSARY', 'FIRST_OF_MONTH', 'CUSTOM')),
    custom_anchor_day INTEGER CHECK (custom_anchor_day BETWEEN 1 AND 31),
    contract_monthly_paisa BIGINT NOT NULL CHECK (contract_monthly_paisa >= 0),
    contract_setup_fee_paisa BIGINT NOT NULL DEFAULT 0,
    custom_base_price_paisa BIGINT,
    discount_paisa BIGINT NOT NULL DEFAULT 0,
    current_period_start DATE NOT NULL,
    current_period_end DATE NOT NULL,
    status VARCHAR(24) NOT NULL CHECK (status IN ('ACTIVE', 'GRACE', 'SUSPENDED', 'CANCELLED', 'PAST_DUE')),
    auto_renew BOOLEAN NOT NULL DEFAULT TRUE,
    branches_count INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Invoices & Line Items
CREATE TABLE invoices (
    id VARCHAR(32) PRIMARY KEY,
    invoice_number VARCHAR(32) UNIQUE NOT NULL, -- e.g. 'INV-2026-001'
    tenant_id VARCHAR(32) NOT NULL REFERENCES tenants(id),
    subscription_id VARCHAR(32) REFERENCES subscriptions(id),
    issue_date DATE NOT NULL,
    due_date DATE NOT NULL,
    period_start DATE NOT NULL,
    period_end DATE NOT NULL,
    subtotal_paisa BIGINT NOT NULL CHECK (subtotal_paisa >= 0),
    discount_paisa BIGINT NOT NULL DEFAULT 0,
    tax_paisa BIGINT NOT NULL DEFAULT 0,
    total_paisa BIGINT NOT NULL CHECK (total_paisa >= 0),
    paid_amount_paisa BIGINT NOT NULL DEFAULT 0 CHECK (paid_amount_paisa >= 0),
    outstanding_paisa BIGINT NOT NULL CHECK (outstanding_paisa >= 0),
    status VARCHAR(24) NOT NULL CHECK (status IN ('UNPAID', 'PARTIALLY_PAID', 'PAID', 'VOID', 'OVERDUE')),
    is_overdue BOOLEAN NOT NULL DEFAULT FALSE,
    billing_cycle VARCHAR(16) NOT NULL,
    purpose VARCHAR(32) NOT NULL DEFAULT 'RENEWAL' CHECK (purpose IN ('FIRST_INVOICE', 'RENEWAL', 'MID_CYCLE_UPGRADE', 'MANUAL')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE invoice_line_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id VARCHAR(32) NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    description TEXT NOT NULL,
    line_type VARCHAR(32) NOT NULL CHECK (line_type IN ('SETUP_FEE', 'BASE_SUBSCRIPTION', 'EXTRA_BRANCHES', 'DISCOUNT', 'TAX')),
    unit_price_paisa BIGINT NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 1,
    total_paisa BIGINT NOT NULL
);

-- 6. Payment Accounts & Receipts
CREATE TABLE payment_accounts (
    id VARCHAR(32) PRIMARY KEY,
    account_number VARCHAR(64) NOT NULL,
    account_title VARCHAR(128) NOT NULL,
    bank_name VARCHAR(64) NOT NULL,
    account_type VARCHAR(24) NOT NULL CHECK (account_type IN ('BANK', 'CASH', 'WALLET')),
    opening_balance_paisa BIGINT NOT NULL DEFAULT 0,
    current_balance_paisa BIGINT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE payments (
    id VARCHAR(32) PRIMARY KEY,
    receipt_number VARCHAR(32) UNIQUE NOT NULL,
    reference_number VARCHAR(64) NOT NULL,
    tenant_id VARCHAR(32) NOT NULL REFERENCES tenants(id),
    account_id VARCHAR(32) NOT NULL REFERENCES payment_accounts(id),
    payment_method VARCHAR(24) NOT NULL CHECK (payment_method IN ('BANK_TRANSFER', 'CASH', 'JAZZCASH', 'EASYPAISA', 'CHEQUE')),
    payment_date DATE NOT NULL,
    amount_paisa BIGINT NOT NULL CHECK (amount_paisa > 0),
    status VARCHAR(24) NOT NULL CHECK (status IN ('CLEARED', 'PENDING_CLEARANCE', 'REJECTED', 'REVERSED')),
    is_advance_deposit BOOLEAN NOT NULL DEFAULT FALSE,
    idempotency_key VARCHAR(128) UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE payment_allocations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_id VARCHAR(32) NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
    invoice_id VARCHAR(32) NOT NULL REFERENCES invoices(id),
    allocated_paisa BIGINT NOT NULL CHECK (allocated_paisa > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Unnetted Double-Entry Client Ledgers (Khata)
CREATE TABLE client_ledger_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id VARCHAR(32) NOT NULL REFERENCES tenants(id),
    entry_date DATE NOT NULL,
    transaction_type VARCHAR(32) NOT NULL CHECK (transaction_type IN ('INVOICE_BILLED', 'PAYMENT_RECEIVED', 'ADVANCE_DEPOSITED', 'ADVANCE_APPLIED', 'CREDIT_NOTE', 'REFUND_DISBURSED', 'PAYMENT_REVERSED')),
    reference_id VARCHAR(64) NOT NULL,
    description TEXT NOT NULL,
    debit_paisa BIGINT NOT NULL DEFAULT 0 CHECK (debit_paisa >= 0),
    credit_paisa BIGINT NOT NULL DEFAULT 0 CHECK (credit_paisa >= 0),
    running_ar_balance_paisa BIGINT NOT NULL,
    running_advance_balance_paisa BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Infrastructure & Domains
CREATE TABLE infrastructure_providers (
    id VARCHAR(32) PRIMARY KEY,
    name VARCHAR(64) NOT NULL,
    provider_type VARCHAR(32) NOT NULL CHECK (provider_type IN ('NAMECHEAP', 'CPANEL_WHM', 'VERCEL', 'CLOUDFLARE', 'CUSTOM_MANUAL')),
    environment VARCHAR(32) NOT NULL,
    account_label VARCHAR(64) NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE domain_mappings (
    id VARCHAR(32) PRIMARY KEY,
    tenant_id VARCHAR(32) NOT NULL REFERENCES tenants(id),
    domain VARCHAR(255) UNIQUE NOT NULL,
    domain_type VARCHAR(24) NOT NULL CHECK (domain_type IN ('SAAS_SUBDOMAIN', 'CUSTOM_DOMAIN')),
    verification_status VARCHAR(24) NOT NULL DEFAULT 'UNASSIGNED' CHECK (verification_status IN ('VERIFIED', 'PENDING_DNS', 'FAILED_VERIFICATION', 'UNASSIGNED')),
    ssl_status VARCHAR(24) NOT NULL DEFAULT 'UNCONFIGURED' CHECK (ssl_status IN ('ACTIVE', 'PENDING_ISSUANCE', 'EXPIRED', 'UNCONFIGURED')),
    lifecycle_status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE' CHECK (lifecycle_status IN ('ACTIVE', 'SUSPENDED', 'RELEASED')),
    provider_id VARCHAR(32) REFERENCES infrastructure_providers(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Forensic Audit Trail
CREATE TABLE audit_events (
    id VARCHAR(64) PRIMARY KEY,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    actor_id UUID NOT NULL,
    actor_name VARCHAR(128) NOT NULL,
    actor_role VARCHAR(32) NOT NULL,
    action VARCHAR(64) NOT NULL,
    entity VARCHAR(64) NOT NULL,
    entity_id VARCHAR(64) NOT NULL,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    ip_address INET,
    user_agent TEXT,
    event_type VARCHAR(24) NOT NULL DEFAULT 'security'
);

-- 10. Central Accounting Integration Outbox (Asynchronous Event Journal)
CREATE TABLE central_accounting_outbox (
    id VARCHAR(64) PRIMARY KEY,
    event_type VARCHAR(64) NOT NULL,
    payload JSONB NOT NULL,
    published_status VARCHAR(24) NOT NULL DEFAULT 'PENDING' CHECK (published_status IN ('PENDING', 'PUBLISHED', 'FAILED')),
    retry_count INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    published_at TIMESTAMPTZ
);
```

---

## 3. REST API Contracts & Endpoint Specifications

### 3.1 Authentication & Operator Sessions
| Method | Endpoint | Description | Request Payload | Response (Success) |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/login` | Authenticate portal operator | `{ email, password }` | `{ token, refreshToken, user }` |
| `POST` | `/api/v1/auth/refresh` | Refresh expired access token | `{ refreshToken }` | `{ token, refreshToken }` |
| `POST` | `/api/v1/auth/logout` | Revoke session & token | `{}` | `{ success: true }` |
| `GET` | `/api/v1/auth/me` | Fetch active user profile & RBAC | None | `{ user, permissions }` |

### 3.2 Salon Client Operations
| Method | Endpoint | Description | Request Payload | Response (Success) |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/tenants` | List all salons with filters | Query: `search, plan, status, cycle, page, limit` | `{ items: Tenant[], total, kpis }` |
| `POST` | `/api/v1/tenants/onboard` | Atomic salon onboarding | `{ tenant, branches, subscription, payment }` | `{ tenant, subscription, invoice, receipt }` |
| `GET` | `/api/v1/tenants/:id` | Full salon profile & contract | None | `{ tenant, branches, sub, kpis }` |
| `PATCH` | `/api/v1/tenants/:id` | Update salon details | `{ name, owner, branchQuota }` | `{ tenant }` |
| `POST` | `/api/v1/tenants/:id/lifecycle`| Apply lifecycle transition | `{ action, reason, overrideUntil }` | `{ tenant, subscription, auditId }` |

### 3.3 Plans, Pricing & Versioning
| Method | Endpoint | Description | Request Payload | Response (Success) |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/plans` | List plans & effective versions | None | `{ plans: PlanWithVersions[] }` |
| `POST` | `/api/v1/plans/:code/draft` | Create new version draft | `{ ...changes }` | `{ draftVersion }` |
| `POST` | `/api/v1/plans/:code/publish`| Atomic publish version | `{ effectiveFrom, pricing, quotas }` | `{ version, activeSalonsMigrated }` |
| `POST` | `/api/v1/pricing/adjust-sub` | Custom rate / temporary discount | `{ subscriptionId, newPricePaisa, reason, timing }` | `{ subscription, adjustmentInvoice }` |
| `POST` | `/api/v1/pricing/bulk-migrate`| Batch migrate fleet to version | `{ planCode, targetVersionId, salonIds }` | `{ migratedCount, deltaMrrPaisa }` |

### 3.4 Invoicing, Collections & Payments
| Method | Endpoint | Description | Request Payload | Response (Success) |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/billing/invoices` | List invoices with filters | Query: `status, tenantId, dateFrom, dateTo` | `{ items: Invoice[], total, kpis }` |
| `POST` | `/api/v1/billing/invoices/generate` | Generate renewal invoice | `{ subscriptionId, leadDays }` | `{ invoice }` |
| `POST` | `/api/v1/billing/invoices/batch` | Run batch renewal billing | `{ leadDays: 7, billingMonth }` | `{ generatedCount, skippedCount, errors }` |
| `GET` | `/api/v1/billing/payments` | List payment receipts | Query: `status, method, accountId, dateFrom` | `{ items: Payment[], total, kpis }` |
| `POST` | `/api/v1/billing/payments/receive` | Record payment & allocate | `{ tenantId, accountId, amountPaisa, allocations }`| `{ payment, invoiceBalances, advancePaisa }` |
| `POST` | `/api/v1/billing/proofs/:id/verify`| Approve payment slip | `{ accountId, verifiedAmountPaisa }` | `{ payment, settledInvoices }` |
| `POST` | `/api/v1/billing/adjustments/credit-note`| Issue credit adjustment | `{ invoiceId, amountPaisa, reason, approver }` | `{ invoice, creditNoteReceipt }` |
| `POST` | `/api/v1/billing/adjustments/refund` | Record cash/bank refund | `{ tenantId, fromAccountId, amountPaisa, reason }` | `{ paymentReversed, remainingAdvance }` |

### 3.5 Financial Ledgers & Reports
| Method | Endpoint | Description | Query Parameters | Response (Success) |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/finance/ledgers/:tenantId`| Client Khata ledger statement | `dateFrom, dateTo` | `{ entries, closingArPaisa, closingAdvancePaisa }` |
| `GET` | `/api/v1/finance/accounts` | Cash, Bank & Wallet registers | None | `{ accounts: Account[], totalLiquidPaisa }` |
| `POST` | `/api/v1/finance/accounts/transfer`| Inter-account funds transfer | `{ fromAccountId, toAccountId, amountPaisa, reason }`| `{ fromAccount, toAccount, auditId }` |
| `GET` | `/api/v1/reports/:reportSlug` | Generate canonical SaaS report | `preset, startDate, endDate, tenantId, plan` | `{ summary, items, metadata }` |

### 3.6 Infrastructure & Domains
| Method | Endpoint | Description | Request Payload | Response (Success) |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/infrastructure/domains` | List subdomains & custom mappings | Query: `search, status, type` | `{ domains: DomainMapping[] }` |
| `POST` | `/api/v1/infrastructure/domains` | Register new custom domain | `{ tenantId, customDomain }` | `{ domain, dnsInstructions }` |
| `POST` | `/api/v1/infrastructure/domains/:id/verify`| Trigger DNS verification check | None | `{ verified: boolean, sslIssued: boolean }` |
| `PATCH` | `/api/v1/infrastructure/domains/:id/status`| Suspend or reactivate domain routing | `{ action: 'SUSPEND' \| 'ACTIVATE' }` | `{ domain }` |
| `DELETE` | `/api/v1/infrastructure/domains/:id` | Release domain mapping | None | `{ success: true }` |

---

## 4. Financial Integrity & Transaction Rules

### 4.1 Strict Double-Entry Invariants
Every financial transaction touching client balances or payment accounts must commit atomically within a database transaction block:
1. **Invoice Issuance**:
   - `Debit` Accounts Receivable (Control Account 1020).
   - `Credit` Deferred Subscription Revenue (Account 2020) or Recognized Revenue (Account 4010).
2. **Cleared Payment Received**:
   - `Debit` Liquid Asset Account (Cash/Bank/Wallet 1010).
   - `Credit` Accounts Receivable (Account 1020) up to outstanding invoice amount.
   - `Credit` Customer Advance Khata Liability (Account 2040) for any surplus overpaid.
3. **Customer Advance Application**:
   - `Debit` Customer Advance Khata Liability (Account 2040).
   - `Credit` Accounts Receivable (Account 1020).
   - Strictly zero cash account movement.
4. **Credit Note (Concession / Waiver)**:
   - `Debit` Concessions & Waivers (Contra Revenue Account 4090).
   - `Credit` Accounts Receivable (Account 1020).
   - Strictly zero cash account movement.
5. **Refund Disbursed**:
   - `Debit` Customer Advance Khata Liability (Account 2040) or Accounts Receivable (Account 1020).
   - `Credit` Liquid Asset Account (Cash/Bank/Wallet 1010).

### 4.2 Idempotency Protection
- All mutating financial endpoints require an `Idempotency-Key` header (UUIDv4).
- The backend checks Redis with `SET key payload_hash NX EX 86400`.
- If key exists and payload matches, the previously cached HTTP response is returned immediately.
- If payload differs, an HTTP `409 Conflict` is returned.

---

## 5. Third-Party Provider Integrations

### 5.1 Namecheap API Adapter
- **Role**: Domain Registrar.
- **Protocol**: HTTPS XML/REST API.
- **Security**: IP whitelisting enforced on Namecheap portal; API key stored in Vault; dedicated service account credentials.
- **Commands**:
  - `namecheap.domains.check` — Check custom domain availability.
  - `namecheap.domains.dns.setCustom` — Point salon domains to Anycast nameservers.

### 5.2 VPS / Webuzo / cPanel Hosting Adapter
- **Role**: Multi-tenant salon portal hosting server.
- **Protocol**: Webuzo Enduser API (`api/index.php`) via HTTPS HMAC-SHA256 signature.
- **Commands**:
  - `add_domain` — Provision virtual host pointer for salon custom domain.
  - `issue_ssl` — Trigger automated Let's Encrypt ZeroSSL certificate request.
  - `suspend_domain` — Toggle vhost routing during suspension without touching salon data files.

### 5.3 Vercel & Cloudflare Anycast Edge Proxies
- **Protocol**: Vercel REST API (`/v9/projects/:id/domains`) and Cloudflare API (`/zones/:zone_id/dns_records`).
- **SSL Automation**: Anycast edge handles automated SSL provisioning, HTTP-to-HTTPS redirect, and DDoS mitigation.

---

## 6. Central Accounting Future Integration Contract

When the separate Central Company Accounting Platform is deployed, SalonSys will communicate via an **Asynchronous Transactional Outbox**:

```json
{
  "eventId": "evt-salonsys-sync-20261124-001",
  "timestamp": "2026-11-24T12:00:00Z",
  "source": "salonsys-saas-platform",
  "eventType": "DAILY_COLLECTIONS_RECONCILIATION",
  "data": {
    "simulationDate": "2026-11-02",
    "totalBilledPaisa": 4653333,
    "recognizedEarnedPaisa": 2146742,
    "clearedCollectionsPaisa": 7920000,
    "customerAdvanceLiabilityPaisa": 6050000,
    "accountsReceivableDuePaisa": 2783333,
    "accountBreakdown": [
      { "accountId": "acc-meezan-01", "clearedCollectionsPaisa": 3870000 },
      { "accountId": "acc-hbl-02", "clearedCollectionsPaisa": 2040000 },
      { "accountId": "acc-jazzcash-04", "clearedCollectionsPaisa": 2010000 }
    ]
  }
}
```

---

## 7. Migration Plan from Frontend Mock to Production Backend

1. **Step 1: Database Seed Migration**:
   - Seed script loads the 8 canonical tenants (`tnt-basic-01`, `tnt-std-02`, `tnt-pro-03`, `tnt-custom-04`, `tnt-trial-05`, `tnt-adv-06`, `tnt-custom-07`, `tnt-grace-08`), 3 commercial plans, active subscriptions, invoices, and payment accounts directly into PostgreSQL.
2. **Step 2: Frontend API Client Layer**:
   - Replace direct synchronous `platformReducer` dispatch in `usePlatformStore` with standard API service methods calling `/api/v1/...` with Axios/fetch.
   - Maintain the exact same state models and selector signatures in `domain/selectors.ts`.
3. **Step 3: Staged Testing**:
   - Execute the 550+ Vitest tests against the mock adapter; execute identical integration tests against the live REST test server.

---

## 8. Deployment, Disaster Recovery & Monitoring

- **Containerization**: Multi-stage Dockerfile based on `node:22-alpine` with non-root security user (`UID 10001`).
- **Orchestration**: Kubernetes deployment with Horizontal Pod Autoscaler (CPU > 70%, Memory > 80%).
- **Automated Backups**: Continuous PostgreSQL WAL archiving via `pgBackRest` to encrypted S3 bucket; daily full snapshots retained for 90 days. Recovery Point Objective (RPO) < 1 minute; Recovery Time Objective (RTO) < 15 minutes.
- **Monitoring & Observability**:
  - Prometheus metrics exporter (`http_request_duration_seconds`, `db_pool_active_connections`).
  - Sentry APM for exception alerting.
  - Structured JSON logging with Correlation ID tracing across all requests.
