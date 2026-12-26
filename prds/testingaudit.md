# SalonSys Basic Plan (`BASIC_3`) Live Browser Testing & Entitlement Audit

**Date:** 2026-12-24  
**Scope:** Live Chrome E2E on `http://localhost:3000` (SaaS Portal) + `http://localhost:3002` (Operational Salon Software)

---

## 1. Basic Plan (`BASIC_3`) Configuration Observed on `/plans`

- **Plan:** `BASIC_3` (`Basic`, Published `v1.0`)
- **Page Access Entitlements:** **12 / 51** (12/46 on card):
  - **People Operations (2):** `page.staff.directory`, `page.attendance.punches`
  - **Sales & CRM (5):** `page.pos.billing`, `page.services.catalogue`, `page.packages.catalogue`, `page.clients.directory`, `capability.client_khata`
  - **Reports & Analytics (5):** `report.income_expense`, `report.operating_profit`, `report.detailed_income`, `report.sales_invoices`, `report.receivables`
  - **Always Available Essentials:** `page.admin.users`, `page.admin.branch_settings`, `page.admin.audit`

---

## 2. Live Onboarding, Activation & Login

- **Created Salon:** `Browser Basic Audit` (`browser-basic-20261224`, Tenant ID `b967d337-73e9-4fb7-a90d-f6d1f4fdbaad`, `TEN-100035`) on `BASIC_3` Monthly (`INV-2026-0003`, PKR 2,000.00 Unpaid).
- **Note:** `/tenants/onboard` returned `"Salon Client Record Not Found"`; `/tenants/new` ("Onboard New Salon") worked cleanly.
- **Activation & Login:** Generated activation link on `http://localhost:3002/auth/reset-password`, set password, and logged in as **Admin** (`browser.basic.20261224@salonsys.test`).

---

## 3. Operational Sidebar & Route Guard Verification (`http://localhost:3002`)

- **Enabled & Accessible:**
  - `Dashboard Overview`, `Point of Sale (POS) Counter`, `Clients & CRM Directory`, `Services & Packages Master`, `Staff & Attendance`, `Sales & Billing`, `Financial Ledgers & Statements`, `Reports & Analytics`, `System & Branch Settings`, `Security & Access Control`.
- **Disabled & Marked `Feature locked` in Sidebar:**
  - `Appointments Calendar`, `Bridal & Groom Bookings`, `Operating Expenses`, `Detailed Expenses Drilldown`, `My Balance Sheet (Till)`, `Account Settlement (Safe)`, `Tips Management & Gratuity`.
- **Disabled Route Click Tests:**
  - `/accounts/expenses` (**Operating Expenses**): **BLOCKED** (`FEATURE LOCKED` screen + "Back to Dashboard").
  - `/accounts/my-balance-sheet` (**My Balance Sheet (Till)**): **BLOCKED** (`FEATURE LOCKED` screen + "Back to Dashboard").
  - `/operations/appointments` (**Appointments Calendar**): **BLOCKED** (`FEATURE LOCKED` screen + "Back to Dashboard").

---

## 4. Verdict

- **Plan Entitlements & Route Guards:** **PASS** — `BASIC_3` entitlements (`12/51` pages) synced accurately to `http://localhost:3002`, disabled items show `Feature locked` in the sidebar, and clicking them renders the `FEATURE LOCKED` guard.
- **Minor Issue Found:** `/tenants/onboard` route shows `"Salon Client Record Not Found"` (actual onboarding route is `/tenants/new`).

---

## 2026-12-26 — PAGE_LEVEL custom entitlement regression audit

- **QA tenant inspected:** `qa-page-level-20261226` (existing tenant; no plan, subscription, tenant, or database changes made).
- **Authoritative operational snapshot:** `entitlementMode=PAGE_LEVEL`, `planCode=QA_CUSTOM_PAGE_ACCESS_TEST`, `syncVersion=1`.
- **Payload keys received from the operational database:** exactly `page.pos.billing`, `page.services.catalogue`, `page.clients.directory`, `capability.client_khata`, `page.staff.directory`, `page.attendance.punches`, `report.sales_invoices`, `report.tax`.
- **Confirmed canonical resolver contract:** PAGE_LEVEL frontend/backend resolvers deny legacy-module and `reports_basic` expansion; only universal keys plus explicit page keys are eligible.
- **Live browser evidence:** authenticated Chrome session showed `report.income_expense` and `report.receivables` rendered as unlocked in the sidebar while the same session correctly locked `report.detailed_income`; staff/attendance state could not be completed as a PASS because browser access-host automation became unavailable for further route evidence.
- **Code change:** added an exact eight-key PAGE_LEVEL regression assertion in `Salon SAAS Final Software/frontend/src/__tests__/entitlementLocking.test.ts`.
- **Checks:** frontend TypeScript PASS; frontend production build PASS; backend page entitlement tests PASS (6/6). Frontend test runner remains blocked by Windows `uv_os_get_passwd` ENOMEM in `tsx`; live PAGE_LEVEL completion remains blocked pending an authenticated browser retest after the resolver/cache discrepancy is isolated.
