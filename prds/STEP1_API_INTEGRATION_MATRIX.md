# Step 1 API Integration Matrix

| Domain | Frontend API Module | Backend Endpoints | Status |
| :--- | :--- | :--- | :--- |
| Core HTTP Client | `frontend/src/api/client.ts` | `/api/v1/auth/refresh` + all `/api/v1/*` | **Complete** |
| Auth & Session | `frontend/src/api/auth.ts` | `/api/v1/auth/{login,me,logout,logout-all,change-password,forgot-password,reset-password,accept-invitation}` | **Complete** |
| RBAC & Privileges | `frontend/src/api/rbac.ts` | `/api/v1/permissions/{registry,catalog}`, `/api/v1/roles`, `/api/v1/users/:id/privileges*` | **Complete** |
| Plans | `frontend/src/api/domain.ts` (`plansApi`) | `/api/v1/plans*` | **API Client Ready** |
| Tenants & Onboarding | `frontend/src/api/domain.ts` (`tenantsApi`) | `/api/v1/tenants*`, `/api/v1/tenants/onboarding/drafts*` | **API Client Ready** |
| Subscriptions | `frontend/src/api/domain.ts` (`subscriptionsApi`) | `/api/v1/subscriptions*` | **API Client Ready** |
| Settings & Audit | `frontend/src/api/domain.ts` (`settingsApi`, `auditApi`) | `/api/v1/settings*`, `/api/v1/audit-events` | **API Client Ready** |
