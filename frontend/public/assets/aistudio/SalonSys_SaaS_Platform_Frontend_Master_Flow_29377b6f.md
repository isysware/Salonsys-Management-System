# SalonSys SaaS Platform Portal — Frontend Master Flow

**Version:** 1.0 — Planning baseline (2 November 2026)  
**Owner:** iSysware / SalonSys  
**Current scope:** Standalone **Platform Company Portal frontend ONLY**, using working, deterministic mock data and service-layer simulations.  
**Visual authority:** `newdesign.md`, together with the *actual* source files `design.md` and `frontend/src/` if present in the Google AI Studio workspace.  
**Architectural reference:** `PLATFORM_PORTAL_IMPLEMENTATION_GUIDE.md` (portal separation and SaaS terminology); its backend implementation requirements are postponed.

## 0. Decisions and source precedence

1. **Latest user instruction is authoritative:** no backend, database, API calls, production authentication, hosting/DNS, cron jobs, SMTP, SMS or real payment integrations in this phase.
2. **Approved commercial plans are authoritative:** Basic PKR 2,700/month + PKR 5,000 setup; Standard PKR 5,500/month + PKR 7,500 setup + PKR 1,500 per extra branch/month; Pro PKR 7,500/month + PKR 10,000 setup + PKR 2,000 per extra branch/month. One included branch each; extra branches not available on Basic. These supersede the legacy implementation guide's illustrative Starter/Growth/Enterprise pricing.
3. **Visual design is authoritative:** legacy platform-portal visual mockup was rejected. Match existing Salon Operations UI screenshots: rose velvet/wine hero cards, warm frosted glass surfaces, compact clean typography, expanded sidebar and collapsed capsule dock. Never adopt unrelated navy/orange themes.
4. **Platform portal is not the salon operational portal.** The company app manages its salon customers, SaaS subscriptions and iSysware financials; POS, bookings, salon payroll and salon inventory belong in the separate existing Salon Operations App. In this phase show feature entitlements and preview/locked states, not integrate actual salon features.
5. **No false production claims:** frontend demo actions may simulate on-boarding, invoice issuance, payment collection, subscription renewal, audit events and email delivery previews, but must be labelled as demo/simulation. Real authentication, tenant isolation, access suspension and background scheduler require a later backend phase.
6. **Current documents have gaps:** the old guide focuses on nine control-plane suites and 14 module keys, but the requested commercial scope adds full invoicing, receivables, advances, accounts, expenses, P&L, discount/tax and loyalty/vendor feature switches. Expand frontend screen and data contracts accordingly, without modifying backend now.

## 1. Stack, project structure and quality rules

- Create a **separate** `platform-portal/` frontend application. Do not replace, copy-over or redesign `frontend/` (salon app), and do not modify `backend/`.
- Match the installed existing app stack as specified in `newdesign.md`: React 19, Vite 8, TypeScript strict, Tailwind CSS v4, Radix UI, lucide-react, motion, class-variance-authority, clsx, tailwind-merge. Reuse actual lockfile/package versions wherever repo source is available; do not claim verified compatibility with files absent from the AI Studio environment.
- Suggested dev port `3002` when local environment permits; AI Studio preview constraints take precedence.
- Suggested folders: `src/app`, `src/components/layout`, `src/components/ui`, `src/features/{dashboard,tenants,plans,subscriptions,billing,collections,ledger,accounts,expenses,reports,settings,audit}`, `src/domain`, `src/mock`, `src/services`, `src/lib`, `src/styles`.
- Centralize tokens and reusable UI: `GlassCard`, `VelvetStatCard`, `MetricCard`, `PageHeader`, `FilterBar`, `DenseDataTable`, `StatusBadge`, `SearchSelect`, `CurrencyInput`, `DateRangePicker`, `ConfirmationDialog`, `SideDrawer`, `StepperWizard`, `PaymentModal`, `InvoicePreview`, `EmptyState`, `ExportMenu`, `AuditTimeline`.
- Use typed entities and a mock repository/service interface so later APIs can replace the mock provider without rebuilding page components.
- Financial numbers use **integer paisa** in demo calculations or equivalent exact decimal arithmetic, never binary floating-point for posting. All displayed figures use PKR formatting and tabular numerals.
- Include keyboard access, visible focus states, accessible modal focus/escape handling, meaningful empty/loading/error visual states and genuine mobile responsive behavior.

## 2. Locked visual design contract

### Brand tokens (from `newdesign.md`)

- Primary rose velvet berry `#B82E69`; hover `#851C47`; active `#6F1339`.
- Hero gradient `#9D2558` → `#851C47` → `#550C2C`.
- Canvas `#FAF8F9`; blush background `#FDF2F5`; soft pill `#FCE8EC`.
- Headings `#18191B`; body `#23151D`; muted `#78616C`; micro `#A38D98`.
- Glass card: `bg-white/75 backdrop-blur-2xl backdrop-saturate-150`, faint white reflective borders, delicate shadow, approximately 20–24px radius.
- Inter font; headings ~24–28px, section titles ~18–20px, table text ~13px, strong KPI figures ~30–36px.
- No heavy opaque borders, no childish emoji icons, no excessive animation, no generic mismatched admin-template styling.

### Shell and behavior

- Desktop `>=1280`: expanded 288px frosted sidebar and 4-column hero KPI row.
- `1024–1279`: collapsed 80px floating capsule dock; 3–4 KPI columns as space permits.
- `768–1023`: collapsed dock, 2-column KPI row; tables scroll horizontally with sticky actions.
- `<768`: overlay drawer; single-column stat cards; mobile record tiles; full-screen forms/modals.
- Glass top bar: 64px, sidebar toggle, breadcrumbs, global salon/invoice search (Ctrl+K), pending proof alert, environment demo badge, profile menu.
- Hero stat cards use restrained giant watermark line icons (opacity approximately 0.15); soft frosted cards below. Dense record tables: sticky tinted headings, 12px/16px cell padding, gentle zebra rows and hover blush.
- Reference both user-provided screenshots: same expanded-menu composition and the clean floating icon-dock collapsed mode. Both views must be interactive and retain layout stability.

## 3. Final company portal information architecture

### PLATFORM OVERVIEW
- `/dashboard` — Executive Overview
- `/analytics` — SaaS Growth & Performance

### SALON CLIENTS
- `/tenants` — All Salons / Tenants Directory
- `/tenants/new` — Onboard Salon Wizard
- `/tenants/:id` — Client Detail / Inspector with tabs
- `/tenants/lifecycle` — Expiring, Grace, Suspended, Cancelled

### PLANS & SUBSCRIPTIONS
- `/plans` — Plans Catalogue
- `/plans/new` — Plan / Version / Feature Builder
- `/subscriptions` — Subscription Register
- `/subscriptions/renewals` — Upcoming Renewals & Changes

### BILLING & COLLECTIONS
- `/billing/invoices` — Invoice Center & Search
- `/billing/generate` — Single / Bulk / Custom Invoice Generation
- `/billing/payments` — Payment Collection & History
- `/billing/proofs` — Payment Slip Verification Desk
- `/billing/receivables` — Outstanding and Aging

### FINANCE & ACCOUNTS
- `/finance/client-ledgers` — Client Ledger Directory; deep ledger also inside client profile
- `/finance/accounts` — Cash, Bank, Wallet and Payment Accounts
- `/finance/transactions` — Account Entries, Internal Transfers, Refunds
- `/finance/expenses` — Company Expenses
- `/finance/adjustments` — Credit Notes, Authorized Discounts, Write-offs

### REPORTING
- `/reports` — Consolidated Report Center

### ADMINISTRATION
- `/audit` — Platform Action / Financial Audit Log
- `/settings` — Company, billing, tax, discounts, invoice templates, reminders, account settings, demo date
- `/users` — Company Portal Users & Permission Preview

Keep navigation grouped, with meaningful collapsible sections, no duplicated scattered links. No Salon POS route in Platform Portal.

## 4. Executive Dashboard

**Heading:** Executive Overview — SalonSys SaaS performance across all onboarded salons.

**Primary four velvet/frosted hero cards:**
1. Total Registered Salons (and new this period)
2. Active Contracted MRR (PKR)
3. Collections Received (selected period; paid/cleared only)
4. Outstanding Receivables / Pending Proof badge (toggle/detail depending action)

**Second-tier summary (frosted cards):** Active Salons, Trial, Grace Period, Suspended, Expiring 7 Days, Total Active Branches, New Clients, Lost MRR. Additional metrics accessible via scroll or tab: invoiced, overdue, advance deposits, expenses, profit, upgrades and downgrades.

**Dashboard zones:**
- Revenue vs Collected vs Earned chart (three distinct named series)
- New vs Churned Salons chart
- Basic/Standard/Pro distribution; MRR by plan
- Pending Payment Proof Inbox (review action)
- Attention Required (expiries, overdue, verification, quota issues)
- Upcoming Renewals list
- Platform Audit Pulse (recent audited simulated actions)
- Recent Salons dense table (salon, owner, plan, status, branches, renewal, action)
- Account-Wise Collections mini-summary

**Global filters:** Today, 7 days, 30 days, this month, custom date; plan, status, account. All dashboard metrics update from the same mock state. Clicking a metric leads to correctly filtered relevant table. Demo data must have consistent amounts.

## 5. Plans & dynamic feature permissions

### Seed commercial catalogue

| Plan | Monthly | One-time Setup | Included branches | Extra branch monthly |
|---|---:|---:|---:|---:|
| Basic | Rs. 2,700 | Rs. 5,000 | 1 | Not allowed |
| Standard | Rs. 5,500 | Rs. 7,500 | 1 | Rs. 1,500 |
| Pro | Rs. 7,500 | Rs. 10,000 | 1 | Rs. 2,000 |

**Basic:** POS/billing/receipts, services/packages, expenses and basic P&L, client ledger/records.
**Standard adds:** appointments/scheduling, staff/attendance/payroll, commission/tips, expanded reports.
**Pro adds:** inventory, vendors/suppliers, client loyalty and full salon operations.

### Plan Builder UI

- Catalogue cards with subscribed tenant count, effective prices, included branches, badge and version.
- Create/edit as **new version**, archive, duplicate, public/unlisted, custom contract pricing.
- Commercial tab: plan name/code, description, monthly, annual, one-time setup, branch base and extra branch charge, tax treatment, billing cycle choices.
- Features tab: granular expandable feature groups with toggles for POS, services, packages, client records, appointment, bookings, staff profiles, attendance, payroll, commission, tips, cash custody, expense, reports BASIC vs ADVANCED, inventory, vendors and **loyalty**. Use old guide's 14 technical keys where appropriate but explicitly add currently missing independent capabilities; do not mislabel inventory as a substitute for loyalty.
- Quotas tab: branches, staff, users, devices; optional flags (biometric, branded SMS) only if genuinely planned.
- Preview tab: compare against other plans, resulting sidebar/module access view.
- Publish confirmation shows changed features, previous and new version, impacted **future** subscriptions.
- Existing paid agreements keep captured price/version snapshot unless authorized migration.
- Tenant-specific override for negotiated monthly/setup price, discount, additional branches and optional approved custom features.

## 6. All Salons and client lifecycle

### Directory

- Header count, `+ Onboard New Salon`, filters by status, plan, renewal, onboarding date, city, branches.
- Search by salon name, slug, client ID, owner, phone/email.
- Columns: Client ID; Salon + slug; Owner; Plan + recurring price; Branches; Registration Date; Period Start/End; Next Renewal; Status; Outstanding; Actions.
- Bulk selections for export/reminder only; destructive bulk actions require explicit safeguards.
- Actions: View, Edit Profile, Subscription, Collect Payment, View Ledger, Extend, Suspend/Reactivate (reason), Send Reminder Preview, View Audit.

### New Salon — 6-step frontend onboarding wizard

1. **Business:** business name, slug preview, owner contact, phone/WhatsApp, city, address, source and notes. Slug unique among mock salons.
2. **Branch:** branch name, address/city, contact, initial additional branch request (respect plan allowance later).
3. **Owner Login:** owner name, login email, mock password-setup invitation/credential display (never expose a real password), account status.
4. **Plan & Contract:** select Basic/Standard/Pro; show module preview; agreed monthly price, one-time setup fee, branch count, extra branch price, negotiated discount, tax rules; allow plan-specific override with reason.
5. **Billing Dates & Initial Invoice:** start date, anniversary/calendar/custom first period, first end date, normal recurring anchor, invoice generation lead days, due date, grace policy; produce accurate invoice preview.
6. **Payment & Review:** no payment/full/partial/advance, cash/bank/online/cheque account selection, transaction reference, confirmation summary, `Create Demo Salon`.

After confirm: create linked mock tenant, branch, owner, subscription, initial invoice, payment (if provided), ledger entries and audit event from one coherent client-side command; update dashboard and directory. Show preview URL `slug.<configured-domain>` but **not** real DNS provisioning. Show invoice send **preview**, not claim email actually sent.

### Client detail tab structure

Overview | Subscription | Invoices | Payments | Client Ledger | Branches & Users | Feature Access | Notes & Audit

Top masthead: salon/owner, client ID, plan, status, active dates, outstanding, next renewal; actions Collect, Generate Invoice, Extend, Upgrade/Downgrade, Suspend, Reactivate, Archive. Sidebar/metric panels show billed-to-date, received, available advance, overdue, included and used branches, feature access.

### Subscription lifecycle states

Separate **tenant/access state** from **subscription state** and **invoice state**.
- Access: Provisioning, Active, Read-Only (optional demo), Suspended, Cancelled.
- Subscription: Pending, Trialing, Active, Grace, Past Due, Suspended, Expired, Cancelled.
- Invoice: Draft, Issued/Unpaid, Partially Paid, Paid, Overdue, Voided.
- Payment proof: Pending Review, Verified, Rejected.
- `Expiring Soon` = computed visual alert, not mutually exclusive subscription status.

Actions: manually extend, change next renewal/billing anchor, pause/resume access, suspend with reason, add grace override, cancel end-of-term or immediate, restore after cleared payment or authorized override; all simulated with history entries.

## 7. Billing calendar, renewal and advance scenarios

### Anniversary cycle

Start 15 November 2026 -> service period `[15 Nov, 15 Dec)`; next `[15 Dec, 15 Jan)`; no overlap and no duplicate invoice key.

### Custom first period then first-of-month

Service starts 15 November, first custom period `[15 Nov, 1 Dec)` = 16 days. Standard PKR 5,500 in a 30-day reference month => 5,500 × 16/30 = **PKR 2,933.33** if daily prorate is selected. Manual agreed fee overrides this with recorded reason. Recurring full cycle `[1 Dec, 1 Jan)` then monthly first-to-first.

### Future invoice generation

Settings: generate 7 days before renewal, reminders 7/3/1 days, 3-day configurable grace, auto-suspend after grace, optionally auto-restore. **Frontend only:** add `Demo Date / Simulate Future Day` control; invoking `Run Invoice/Reminder Simulation` updates the local model and activity feed, never background sends. Show pending scheduled jobs and their simulated execution state. Automatic duplicates prohibited using `tenant + service period + charge type` idempotency key.

### 12-month advance

Support (a) prepaid 12-month coverage invoice, and (b) cash advance credit allocated to monthly invoices. Advance balance tracked separately from invoice receivable and revenue; unconsumed cash may represent deferred revenue/customer credit depending billing model. No advance payment automatically recognized as all-year earned revenue.

### Plan change

Upgrade: show old/new plans, effective date, unused-period credit, new prorated charge, net payable/credit and entitlement change timeline. Downgrade default effective next renewal; immediate exception by authorized override. Never destroy historical inventory/payroll/loyalty data in feature preview. Pricing changes publish new plan versions with effective dates; existing contracts retained until explicitly changed.

## 8. Invoice Center + payment flow (school fee screenshot inspiration)

### Invoice Center

- Six counters: Total Billed, Paid, Partial, Unpaid, Overdue, Outstanding.
- Search by Client ID/name/email/phone, invoice number, period; issue/date/status filters.
- Dense table: Invoice No, Client, Plan/Charge Type, Service Period, Issue/Due Date, Subtotal, Discount, Tax, Total, Allocated Paid, Balance, Status, Actions.
- Search result expands `Client Summary`, `Unpaid/Partial Invoices`, and `Latest Payments` analogous to screenshots but in luxury rose glass style.
- Per-invoice actions: View PDF preview, Print, Save PDF demo, Copy share text, Send Email preview, Take Full Payment, Take Partial Payment, Apply Advance, Issue Credit Note, Authorized Void.
- Paid/posted history must be non-destructive: adjustments/reversals rather than deleting rows.

### Generate Invoice

Choose Single Client, Selected Clients/Bulk, Setup Fee, Monthly Renewal, Additional Branch, Custom One-Time Charge, Adjustment. Show invoice line items, discounts, tax, payment terms, totals and preview before `Issue Demo Invoice`; prevent duplicate period invoices.

### Collect Payment Modal

Select client/invoice, show total/previous paid/due, amount received, date, method (cash/bank/online/cheque), named receiving account, optional reference and proof, discount authorization, allocation of client advance, notes, receipt preview. Validations: positive amount; not above outstanding without explicit advance handling; rejected proofs not recognized; cheque pending does not count as cleared collection. An invoice can have multiple partial payments.

### Payment Slip Verification Desk

Left: receipt/slip preview with zoom/rotate, right: salon, invoice, amount, method, claimed reference, account, date, difference, past duplicate reference warning, buttons Verify or Reject with mandatory reason. **Do not auto-extend by +1 month for every payment**; when verified allocate to relevant invoice/coverage, and update entitlement/renewal only according to the underlying subscription terms.

## 9. Client ledger and financial posting rules

### Client statement

Header: Client ID, salon name, plan, total invoiced, allocated payments, credit notes, outstanding receivable, unallocated advance. Rows: posting date/time, reference, source invoice/payment, description, debit (receivable increase), credit (receivable decrease), running receivable balance, actor, status and action. Separate advance-credit subledger when amount is not applied. Filters and PDF/Excel/Print preview.

### Canonical posting (mock engine)

- Issue invoice -> Receivable Debit; invoice billed amount snapshot.
- Cleared payment allocated to invoice -> payment account asset increases; receivable decreases; receipt generated.
- Collect unapplied advance -> receiving account increases and customer advance liability increases; no receivable reduction until allocation.
- Apply advance to issued invoice -> reduces invoice receivable and advance liability; **does not** count as new cash collection.
- Grant approved invoice credit -> credit note reduces receivable/revenue according to context.
- Post refund -> payment account decreases, and linked customer credit/receivable adjustment; audit.
- Cash/bank-to-bank transfer -> asset moved between accounts; NOT income/expense.
- Cheque awaiting clearance -> pending/clearing workflow; do not count as settled cash.
- Tax on invoice is a tax liability, not company revenue.
- Client cancellation -> Lost MRR / churn analytic, **not** an operating expense.

### Finance accounts

Account master supports Cash, Bank, JazzCash, EasyPaisa, Gateway Clearing, Other. Fields name/type/provider/account title/masked number, branch if relevant, status, allowed methods, optional opening balance. Account detail: opening, receipts, transfers in/out, refunds, expenses, closing, pending cheque/clearing balances. Per-transaction actor/date/reference/source and running balance.

### Expenses & adjustments

Category master (hosting, domain, salaries, support, marketing, email/SMS, rent, utilities, tools, gateway fees, misc); add expense via cash/bank account, vendor, attachment, note, actor; edit draft or reverse posted record. Discount fixed/percent, one-time/recurring, tax inclusive/exclusive; applied by configuration and effective dates.

### Financial reports

**Collections** != **Invoices billed** != **Earned revenue** != **MRR**. P&L: recognized subscription/setup/other revenue less legitimate operating costs; setup fee recognition follows configured accounting policy. Unused 12-month advance not instantly profit. All financial operations must update one shared mock state so numbers reconcile across client ledger, invoice, receiving account, dashboard and reports.

## 10. Reports Center — 12 families

1. Client Portfolio (new/active/grace/suspended/cancelled, by plan, cohorts)
2. Subscription & Renewal (dates, expiry, plan change, annual vs monthly)
3. Revenue Analytics (MRR, ARR, revenue recognition, setup, extra branch)
4. Invoice Register (issued, paid, partial, overdue, void, adjustments)
5. Accounts Receivable & Aging (current, 1–30, 31–60, 61–90, 90+ days)
6. Collections (by day, client, method, receiving account, operator)
7. Client Ledgers & Statements (per salon, running balance)
8. Cash/Bank/Wallet Accounts (opening, money in/out, closing, transfers)
9. Company Expenses (category/vendor/payment account/time)
10. Profit & Loss (earned revenue, costs, operating profit, margins)
11. Churn, Retention & Lost MRR (new vs churn, gross/net churn, cohort)
12. Tax, Discounts, Credits, Refunds & Audit (accountable adjustments)

Report UX: report selector tiles, quick date range and custom range, filter controls, summary cards, compact chart if meaningful, full dense table, totals footer, drilldown to source record, Print/PDF/Excel front-end exports. Show demo watermark when data is simulated. Export data must honor visible active filters. Report glossary and formula tooltip on each KPI.

Metrics: `MRR` = monthly-normalized active recurring subscription + recurring branch charges - recurring discounts, excluding tax/setup; `ARR` = MRR*12; `Client Churn Rate` = lost paying salons during period / paying salons at start; `Lost MRR` = recurring run-rate removed by churn; `Receivable` = issued invoice balances after allocations/credits; `Collection Rate` = cleared collection applied toward selected-period due invoices / selected-period due amount (label denominator clearly). Cases involving overdue/collection time windows should be explicitly defined per report.

## 11. Settings and company roles

Tabs: Company Profile & Invoice Branding; Subscription Automation; Billing Cycles & Proration; Tax/Discount; Payment Methods & Accounts; Notifications & Templates; Client Access Policy; Demo Date & Simulation; Staff/Roles; Audit/Exports; Platform/Domain (informational placeholders only).

Front-end Settings should edit a typed mock configuration and immediately affect simulated invoices, statuses, dates, reminder previews, taxes and discounts. No SMTP, hosting or API key setup in frontend-only phase; never show stored real secrets.

Permission preview roles: Super Admin (full); Billing/Finance (financial tasks); Sales/Onboarding (client proposals/onboarding); Support (read-only billing plus subscription support). This is simulated UI authorization for design validation, NOT real security.

## 12. Canonical mock data and state design

Create normalized typed models: `PlatformUser`, `Tenant`, `TenantBranch`, `TenantOwner`, `Plan`, `PlanVersion`, `FeatureEntitlement`, `TenantContract`, `Subscription`, `SubscriptionPeriod`, `Invoice`, `InvoiceLine`, `Payment`, `PaymentAllocation`, `PaymentProof`, `ClientLedgerEntry`, `AdvanceCreditEntry`, `PaymentAccount`, `AccountTransaction`, `Expense`, `CreditNote`, `DiscountRule`, `TaxRule`, `NotificationPreview`, `AuditEvent`, `PlatformSettings`.

- At least 18–25 realistic demo tenants across Basic/Standard/Pro, anniversary/calendar/custom, active/grace/suspended/cancelled, some partial paid/advance/signed-up-today cases.
- Fixed seeded demo date: 2 November 2026 or selectable current/local test date; display timezone Asia/Karachi. App must not depend on browser clock unpredictably when testing scheduled scenarios.
- Use one `MockPlatformService` and a reducer/store transaction command layer. Screens do NOT maintain independent fake totals.
- After create, collect, plan change, schedule simulation etc., every derived screen updates consistently; an Activity Log event records before/after and actor.
- LocalStorage is optional for **demo-only persistence**; `Reset Demo Data` restores seed data with confirmation; do not persist real passwords or financial client information.
- Preview mock email/WhatsApp, generated PDF, and mock salon URL; clearly mark real delivery/integration unavailable.
- Seed at least one example for every core scenario; include empty-state toggle for QA.

## 13. Frontend implementation batches (do them sequentially)

**Batch 0 — Workspace setup and document lock.** Read all supplied design/reference files, inspect existing source if available, establish `platform-portal/`, define this front-end scope, record conflicts, define types/route map. Acceptance: build and strict typecheck pass, existing app unchanged.

**Batch 1 — Design System + responsive AppShell.** Ambient mesh, expanded/collapsed sidebar, glass header, typography, glass cards, status badges, dense table and primitive controls. Acceptance: visual check at 1440/1200/900/390px; screenshot similarity; keyboard focus and no severe layout shift.

**Batch 2 — Shared mock models, state & scenario engine.** Typed seed records, mock service, currency/date/proration helpers, common transactional mutations, audit events, demo date simulator. Acceptance: unit-tested deterministic math and cross-screen totals, reset restores seed.

**Batch 3 — Executive Dashboard.** All KPI/stat cards, charts, alerts, proof inbox, audit pulse, recent salons, filters and clickthrough. Acceptance: accurate seeded calculations; filters meaningful; mobile functional.

**Batch 4 — Plans & Feature Builder.** Three approved prices/fees, catalogue/versioning, entitlements/quotas, preview of SalonSys locked menus and controlled overrides. Acceptance: Basic cannot add branch; published version immutable in mock; prices match approved plan guide.

**Batch 5 — Tenants & Onboarding.** Directory, details, six-step wizard, slug validation, initial subscription/invoice creation, status actions and activity log. Acceptance: one action provisions linked mock records; no duplicate slug, tabs/actions functional.

**Batch 6 — Subscription Lifecycle.** Anniversary/calendar/custom first period, manual extensions, grace policy, future-day simulator, renewals, upgrade/downgrade price snapshots. Acceptance: custom period 15 Nov–1 Dec correct, no overlap or duplicate invoice; mock suspension and restoration visible.

**Batch 7 — Invoice Center & Payments.** Search, generate, previews, full/partial payments, proofs, duplicate detection, receipt previews, overdue. Acceptance: payments update invoice/account/ledger and dashboard exactly once.

**Batch 8 — Client Ledgers & Accounts.** Client statements, advances, account ledger, expenses, transfers, adjustments and safe corrections. Acceptance: ledgers reconcile; advance isn't instantly revenue; account transfers not income.

**Batch 9 — Reports & Analytics.** All 12 report families, drilldowns, filters, charts, totals, exports, SaaS metrics and Profit & Loss. Acceptance: totals match state; filters respected on exports.

**Batch 10 — Settings, role previews & polished interactions.** Billing automation settings, tax, discounts, company/payment methods, mock email templates, permissions, audit. Acceptance: settings affect simulations, permission-preview labels clarify non-security.

**Batch 11 — Frontend end-to-end QA and handoff.** Test full onboarding→invoice→payment→renewal→grace→suspension→reactivation, plan upgrade, 12-month advance, reporting; inspect responsive and accessibility; fix build/lint/test errors; create implementation notes. Acceptance: no dead actions, no placeholder pages, no inconsistent balance, production backend **not** integrated.

**Workflow:** Complete and verify ONE batch; return changed files, screenshots/UI walkthrough, build/typecheck results, known gaps and test cases; review together before giving the next AI Studio prompt. Never start backend/database/API/deployment in the same batch.

## 14. Minimum functional acceptance test scripts

1. Create Standard client on 15 Nov, agreed setup + subscription: two correct billed lines and corresponding client ledger debits; mark initial unpaid; later partial payment via HBL account reconciles every view.
2. Start Standard on 15 Nov with custom 16-day period to 1 Dec; select automatic prorate and then manually negotiated override; preview and invoice reflect chosen rule; next period starts 1 Dec.
3. Receive 12-month cash advance; account balance increases once, client advance balance increases; generate future monthly invoice and allocate credit without second cash collection.
4. Move demo date through invoice generation lead time, due date, grace end; run simulations; unique invoice created once; reminder appears in preview; salon access simulated as suspended after configured grace.
5. Verify one bank slip and reject another with reason; duplicate reference flagged; verified payment allocates to correct invoice rather than always extending by one month.
6. Upgrade Basic to Standard and Pro to Standard; preview proration/credit and effective dates; archived data remains untouched in feature preview.
7. Publish new Standard plan price version; existing client contracted price unchanged until authorized migration.
8. Expense and bank-to-cash transfer: account balances change correctly, transfer is not revenue or expense, expense affects profit.
9. Cancel a Pro client: Lost MRR rises by their monthly recurring value and active subscriber count drops; P&L does NOT add a fabricated expense.
10. Filter receivables/report by status/date; total balances match relevant invoice allocations; PDF/Excel output mirrors current filters.

## 15. Deferred backend integrations (NOT NOW)

Actual tenant provisioning, strong authentication, server authorization and enforcement, PostgreSQL and Prisma, REST endpoints, scheduler/cron/background workers, Namecheap DNS/subdomains, deployed hosting, SMTP/WhatsApp provider delivery, payment gateway/bank webhooks, receipt document storage, backups and production audit immutability. The frontend should make future contracts easy to implement, but must not simulate a real integration as completed.

## 16. Nonblocking future policy decisions

- Setup fee recognition policy (one-time earned on completed setup vs amortization where required by applicable accounting policy).
- Whether annual subscriptions use upfront annual invoicing or monthly invoicing with deposit allocation by default.
- Exact calendar-month day-proration conventions and end-of-month renewal fallback.
- Handling of expired/restricted tenants and historical data read-only access.
- Allowable tax types and compliance specifics.
- Which optional advanced feature quotas/hardware integrations belong in each paid plan.

These can be mocked with explicit configuration defaults and documented without delaying frontend construction.
