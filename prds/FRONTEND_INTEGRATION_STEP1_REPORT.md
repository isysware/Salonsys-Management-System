# Frontend–Backend Integration — Step 1 Report

**Date:** 2026-12-07  
**Workspace:** `E:\Salonsys Saas Final Portal\salonsys-saas-platform-portal`

## 1. Completed in Step 1
1. **Fixed Existing Frontend Issues:**
   - Resolved `TenantsDirectoryPage.tsx(194)` `TS2345` (`evaluateLifecycle(currentDate)`).
   - Resolved `App.tsx` JSX closing tag errors (`AuthenticatedRoutes` + `AuthProvider` + `BrowserRouter`).
   - Removed demo persona switching from `ProfileModal.tsx` and wired real `useAuth()` user display and `logout()`.
2. **Real Authentication & RBAC Foundation:**
   - `frontend/src/api/client.ts`: Centralized fetch wrapper with `VITE_API_BASE_URL`, `credentials: 'include'`, `X-CSRF-Token`, single-flight refresh rotation, `Idempotency-Key`, and typed `ApiError`.
   - `frontend/src/api/auth.ts` & `frontend/src/context/AuthContext.tsx`: Real login, `/api/v1/auth/me` session restoration, logout, and `can(pageKey, action)` permission resolver.
   - `frontend/src/features/auth/LoginPage.tsx`: Real email/password login UI.
   - `frontend/src/components/auth/RequirePermission.tsx`: Route-level permission guard component.
3. **Individual User Privileges & Domain APIs:**
   - `frontend/src/api/rbac.ts` & `frontend/src/features/users/UserPrivilegesDrawer.tsx`: Full 24-page × operation checkbox matrix wired to `/api/v1/permissions/registry`, `/api/v1/users/:id/privileges`, and `/api/v1/users/:id/privileges/reset`, with Protected Super Admin safeguard.
   - `frontend/src/api/domain.ts`: Typed API clients for Plans, Tenants, Onboarding, Subscriptions, Settings, and Audit.
   - `frontend/src/components/ui/DeferredStepBanner.tsx`: Honest unavailable/pending-integration banner for deferred Step 5A/5B screens.

## 2. Remaining for Step 2 / Full Page Wiring
- Wire `PlansCataloguePage`, `TenantsDirectoryPage`, `SalonOnboardingWizard`, `SubscriptionsRegisterPage`, `SettingsCenterPage`, `AuditCenterPage`, and Step 2 financial pages (`InvoiceCenterPage`, `PaymentsDirectoryPage`, `PaymentProofsDirectoryPage`, `ClientLedgersPage`, `PaymentAccountsPage`) to replace `PlatformStore` state reads/dispatches with `domain.ts` and Step 2 financial APIs.
