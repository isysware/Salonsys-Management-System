# Frontend–Backend Integration — Step 2 Progress (`step2.md`)

**Date:** 2026-12-07  
**Workspace:** `E:\Salonsys Saas Final Portal\salonsys-saas-platform-portal`

---

## 1. Completed So Far in Step 2

- **Financial API Client (`frontend/src/api/finance.ts`):**
  - `invoicesApi`: list, get, previewFirst, createFirst, createRenewal, applyCreditNote
  - `paymentsApi`: list, get, record, clear, reverse
  - `paymentProofsApi`: list, upload (`FormData`), verify, reject
  - `khataApi`: getClientLedger, applyAdvance, recordRefund
  - `accountsApi`: list, get, create, update, deactivate, transfer, getLedger
- **RBAC Navigation Enforcement:**
  - `frontend/src/routes/pageKeyMap.ts`: Maps all 24 portal routes to their backend `pageKey`.
  - `frontend/src/components/layout/PlatformSidebar.tsx`: Filters sidebar groups/items using `useAuth().can(pageKey, 'view')`.
  - `frontend/src/components/layout/CommandPalette.tsx`: Filters command palette items using `useAuth().can(pageKey, 'view')`.
- **Verification:**
  - `frontend` `npm run lint` (`tsc --noEmit`): **PASS** (`0` errors)
  - `frontend` `npm run build` (`vite build`): **PASS**
  - `frontend` `npm test` (`vitest run`): **PASS** (`3` test files, `560/560` tests passed)

---

## 2. Remaining in Step 2

- **Core Management Pages:** Wire `PortalUsersPage`, `PlansCataloguePage`, `TenantsDirectoryPage`, `TenantDetailPage`, `SalonOnboardingWizard`, `SubscriptionsRegisterPage`, `SettingsCenterPage`, and `AuditCenterPage` to `api/rbac.ts` and `api/domain.ts`, removing `PlatformStore` / `localStorage` dependencies.
- **Financial Pages:** Wire `InvoiceCenterPage`, `GenerateInvoicePage`, `PaymentsDirectoryPage`, `PaymentProofsDirectoryPage`, `ClientLedgersPage`, `PaymentAccountsPage`, and `CreditsAndAdjustmentsPage` to `api/finance.ts`.
- **Deferred Step 5A/5B Pages:** Add `DeferredStepBanner` to Reporting & Infrastructure pages with honest `"Backend integration pending"` states.
- **Final E2E Verification:** Run browser E2E against `salonsys_platform_test` after all pages are wired.
