# BASIC_3 — COMPLETE FUNCTIONAL QA REPORT

**Date:** 2026-12-26  
**QA Salon:** `Browser Basic Audit` (`browser-basic-20261224`, Tenant ID: `b967d337-73e9-4fb7-a90d-f6d1f4fdbaad`)  
**Plan:** `BASIC_3` (`LEGACY_MODULES`: `pos`, `services`, `clients`, `reports_basic`)  
**Environment:** `http://localhost:3002` (Operational FE) / `http://127.0.0.1:5000` (Operational BE)

---

## 1. Executive Summary
Functional browser QA was executed across all accessible `BASIC_3` modules. Core CRUD and calculations in **Services**, **Clients**, **POS Billing**, **Sales Invoices Log**, **Income & Expense Statement**, **Sales & Invoices Audit**, and **Admin Essentials** passed (**LIVE PASS**). However, **3 functional/entitlement defects** were confirmed (`403` on `Unpaid Invoices & Receivables`, `403` console error on `Services` load/create, and `View History & Invoices` blocked on `Clients`).

---

## 2. Environment Verification
- `http://localhost:3002`: `200 OK`
- `http://127.0.0.1:5000/api/v1/health`: `ok` (`salon_saas_db`)
- Isolated local development environment confirmed; no production or external gateways connected.

---

## 3. Effective `BASIC_3` Entitlement Inventory
- **Stored Legacy Keys:** `pos`, `services`, `clients`, `reports_basic`
- **Accessible Modules Tested:** POS Billing, Services & Packages, Clients & CRM, Sales & Billing, Reports (`Income & Expense`, `Sales & Invoices Audit`, `Unpaid Invoices & Receivables`), Admin Essentials (`System & Branch Settings`, `Security & Access Control`).
- **Locked / Out of Scope:** Appointments, Bookings, Inventory, Payroll, Expenses, Cash Custody, Tips, Tax Management Report.

---

## 4. Complete Module / Feature Test Matrix

| Module | Page / Feature | Result | Notes |
|---|---|---|---|
| POS Billing | `/pos` (client + service + discount math `1500 - 100 = 1400`) | **LIVE PASS** | Totals & math verified |
| Services & Packages | `/operations/services-packages` (Create, Reload, Search) | **LIVE PASS** *(with console 403)* | `QA-BASIC-20261226 Service` persisted; see `BASIC-QA-001` |
| Clients & CRM | `/operations/clients` (Create, Reload, Search) | **LIVE PASS** | `QA-BASIC-20261226 Client` persisted |
| Clients & CRM | `View History & Invoices` (Khata/History) | **LIVE FAIL** | Shows `"This page is not included in the salon plan."` (`BASIC-QA-002`) |
| Sales & Billing | `Sales Invoices Log` | **LIVE PASS** | Loads & filters cleanly |
| Sales & Billing | `Unpaid Invoices & Receivables` | **LIVE FAIL** | `403 Forbidden: "This page is not included in the salon plan."` (`BASIC-QA-003`) |
| Reports | `Income & Expense Statement` | **LIVE PASS** | Renders cleanly |
| Reports | `Sales & Invoices Audit` | **LIVE PASS** | Renders cleanly |
| Reports | `Tax Management Report` | **NOT ENTITLED** | Locked in `BASIC_3` |
| Admin Essentials | `System & Branch Settings`, `Security & Access Control` | **LIVE PASS** | 0 console/network errors |

---

## 5. Appointment Branch Selection Investigation
- **Status:** **OUT OF BASIC_3 SCOPE** (`NOT ENTITLED`).
- `Appointments Calendar` is subscription-locked under `BASIC_3`. Must be tested in a separate authorized-plan QA step.

---

## 6. Confirmed Defects

### `BASIC-QA-001` — Services Page Fires 403 Console Error on Load/Create
- **Severity:** Medium
- **Module / Route:** Services & Packages (`/operations/services-packages`)
- **Actual Behavior:** `QA-BASIC-20261226 Service` creates and persists, but a `403` console/network error occurs during load/create.
- **Status:** CONFIRMED

### `BASIC-QA-002` — Client `View History & Invoices` Blocked on `BASIC_3`
- **Severity:** High
- **Module / Route:** Clients & CRM (`/operations/clients`)
- **Actual Behavior:** Clicking `View History & Invoices` displays `"This page is not included in the salon plan."`
- **Status:** CONFIRMED

### `BASIC-QA-003` — `Unpaid Invoices & Receivables` Returns 403 Forbidden
- **Severity:** High
- **Module / Route:** Sales & Billing / Reports (`/accounts/receivables` / `Unpaid Invoices & Receivables`)
- **Actual Behavior:** Accessible in sidebar, but returns `403 Forbidden: "This page is not included in the salon plan."`
- **Status:** CONFIRMED

---

## 7. QA Test Data Created
- `QA-BASIC-20261226 Service` (Price: PKR 1,500)
- `QA-BASIC-20261226 Client` (Phone: `03009998888`)

---

## 8. Final STEP 1 Verdict
**PARTIAL PASS — READY FOR CODEX BUG FIXING.**  
Core CRUD and POS math work, but `BASIC-QA-001`, `BASIC-QA-002`, and `BASIC-QA-003` should be resolved by Codex before Step 2.
