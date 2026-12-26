# SalonSys SaaS Platform Portal — Backend Step 2 Implementation Report

**Phase:** Backend Development — Step 2 of 5 (Authentication, Dynamic User Permissions, RBAC & Administration APIs)  
**Project Root:** `E:\Salonsys Saas Final Portal\salonsys-saas-platform-portal`  
**Backend Workspace:** `backend/` | **Frontend Workspace:** `frontend/` *(Preserved untouched)* | **Docs/PRDs:** `prds/`  
**Completion Status:** **COMPLETE** *(All Step 2 infrastructure, live PostgreSQL migration & seed, auth, dynamic RBAC, administration APIs, automated suites, live PostgreSQL integration tests, compiled server smoke checks, and frontend regression verification passed.)*  
**External Isolation Confirmed:** Zero reads, writes, or modifications to `E:\Salon SAAS Final Software` or unrelated PostgreSQL databases.

---

## 1. Executive Summary

Backend Step 2 delivers production-oriented authentication, stateful session lifecycle management, protected `SUPER_ADMIN` invariants, backward-compatible 6-role RBAC enforcement, **dynamic per-user & per-page privilege customization**, user administration APIs, system settings governance, and redacted append-only audit logging on PostgreSQL + Prisma `6.19.3` + Express `4.22.3` + TypeScript `5.8.3`.

Step 1's live database readiness blocker has been fully resolved using dedicated local PostgreSQL 18 databases (`salonsys_platform_dev` for runtime/dev and `salonsys_platform_test` for isolated automated integration tests). Both `0001_init` and the incremental Step 2 migration `20261203094421_step2_auth_dynamic_rbac` applied cleanly, repeatable non-destructive baseline seeding passed idempotently across multiple runs with zero demo tenants/invoices/payments, and **28 / 28 backend tests** (including live PostgreSQL integration scenarios) alongside **560 / 560 existing frontend regression tests** passed.

---

## 2. Initial Repository Findings

1. **Organized Project Layout:** `frontend/` (React + Vite SPA), `backend/` (Express + Prisma REST API), and `prds/` (PRDs, frontend audits, Step 1/2 backend docs) reside cleanly inside `E:\Salonsys Saas Final Portal\salonsys-saas-platform-portal`.
2. **Existing Frontend Routes & Administration Modules:**
   - Inspected `frontend/src/App.tsx`, `frontend/src/routes/navigation.ts`, `frontend/src/domain/constants/portalUsers.ts`, `frontend/src/domain/constants/systemSettings.ts`, `frontend/src/features/users/PortalUsersPage.tsx`, `frontend/src/features/settings/SettingsCenterPage.tsx`, `frontend/src/features/audit/AuditCenterPage.tsx`, and `frontend/src/store/platformActions.ts`.
   - Verified **24 active non-archived SaaS routes/pages** grouped across 8 functional modules (`PLATFORM_OVERVIEW`, `SALON_CLIENTS`, `PLANS_CATALOGUE`, `BILLING_COLLECTIONS`, `FINANCE_ACCOUNTS`, `BUSINESS_REPORTS`, `HOSTING_DOMAINS`, `ADMINISTRATION`), while archived non-SaaS accounting routes (`/finance/expenses`, `/finance/chart-of-accounts`, `/finance/general-ledger`, `/finance/trial-balance`, `/reports/income-expense`, `/reports/detailed-expenses`, `/reports/profit-loss`, `/reports/balance-sheet`, `/reports/cash-flow`) redirect cleanly and remain excluded.
3. **Frontend Auth/Permission Simulation Confirmed Intact:** Frontend still runs on simulated `PlatformStore` + `localStorage` until the planned frontend integration batch; backend Step 2 adds zero breaking changes to `frontend/`.

---

## 3. Step 1 Database Blocker Resolution

All 15 Step 1 database prerequisites were executed and verified:
1. Confirmed local PostgreSQL 18 service running on `127.0.0.1:5432` and inspected existing databases without modifying any unrelated DB.
2. Created dedicated isolated databases: `salonsys_platform_dev` and `salonsys_platform_test`.
3. Created gitignored `backend/.env` configuring `DATABASE_URL` and `DIRECT_URL` strictly to `salonsys_platform_dev` (zero credentials exposed in code, git, or docs).
4. Validated schema (`npx prisma validate`), applied `0001_init` via `npx prisma migrate deploy`, and confirmed `npx prisma migrate status` up to date.
5. Executed baseline seed (`npm run prisma:seed`) **twice** against `salonsys_platform_dev` confirming exact idempotency and **0 demo salons, 0 dummy invoices, 0 mock payments, and 0 mock payment accounts**.
6. Verified PostgreSQL engine constraints (`18 CHECK constraints`, `3 partial unique indexes`) and live `GET /api/v1/health/database` returning HTTP `200` with masked connection URI (`postgresql://***:***@127.0.0.1:5432/salonsys_platform_dev`).

---

## 4. Implementation Scope

Implemented strictly within **Step 2 of 5**:
- Authentication & session lifecycle (`/api/v1/auth/*`)
- Centralized Page Permission Registry (`24` active pages) & deterministic Effective Permission Resolver
- Role & dynamic custom per-user page/operation RBAC APIs (`/api/v1/roles/*`, `/api/v1/permissions/*`)
- Platform User administration APIs (`/api/v1/users/*`)
- System Settings retrieval, validation, update & reset (`/api/v1/settings*`)
- Append-only redacted Audit Events feed (`/api/v1/audit-events`) & `PermissionAuditHistory`
- Step 3–5 business endpoints (tenants, plans, subscriptions, invoices, payments, khata, reports, infrastructure) remain **deferred** (`404 ROUTE_NOT_FOUND` on unimplemented routes).

---

## 5. Files Created

| File | Responsibility |
| :--- | :--- |
| `backend/prisma/migrations/20261203094421_step2_auth_dynamic_rbac/migration.sql` | Incremental Step 2 PostgreSQL DDL (preserved `0001_init` untouched) |
| `backend/src/config/baselineConfig.ts` | Canonical `BASELINE_ROLES`, `APPROVED_COMMERCIAL_PLANS`, `DEFAULT_BASELINE_SYSTEM_SETTINGS` inside `src/` |
| `backend/src/types/express.d.ts` | Strongly typed `Request.auth` & `Request.correlationId` augmentation |
| `backend/src/lib/security.ts` | Argon2id hashing/dummy timing verify, password strength validation, opaque SHA-256 tokens, HS256 JWT (`jose`) |
| `backend/src/middleware/rateLimit.ts` | Configurable fixed-window rate limiter + `429 RATE_LIMITED` + test reset hook |
| `backend/src/modules/audit/audit.service.ts` | Recursive key redaction (`redactAuditDetails`), `recordAuditEvent`, paginated `listAuditEvents` |
| `backend/src/modules/audit/audit.controller.ts` | Zod query validation for `/audit-events` |
| `backend/src/modules/audit/audit.routes.ts` | `GET /api/v1/audit-events` protected by `ADMIN_AUDIT.VIEW` |
| `backend/src/modules/rbac/pageRegistry.ts` | Authoritative 24-page `PORTAL_PAGE_REGISTRY`, `ACTION_TO_ROLE_MATRIX_FLAGS`, module display metadata |
| `backend/src/modules/rbac/permissionResolver.ts` | Deterministic `resolveEffectiveUserPermissions`, `assertCanManageTargetUser`, `assertDelegationWithinActorScope` |
| `backend/src/modules/rbac/rbac.service.ts` | Role listing/updates/resets, permission catalog/registry, `PermissionAuditHistory` query |
| `backend/src/modules/rbac/rbac.controller.ts` | Zod-validated RBAC HTTP handlers |
| `backend/src/modules/rbac/rbac.routes.ts` | `/api/v1/roles*` and `/api/v1/permissions*` routes |
| `backend/src/modules/auth/auth.middleware.ts` | `requireAuth`, `requirePagePermission`, `requireAnyPagePermission`, `requireRole`, CSRF cookie check |
| `backend/src/modules/auth/auth.service.ts` | Login, refresh rotation + reuse detection, logout, logout-all, profile, password change/reset, invitation acceptance |
| `backend/src/modules/auth/auth.controller.ts` | Auth HTTP controllers & HttpOnly/SameSite cookie lifecycle helpers |
| `backend/src/modules/auth/auth.routes.ts` | `/api/v1/auth/*` router with login & reset rate limiters |
| `backend/src/modules/users/users.service.ts` | User directory, create/invite, strict profile update, role change, activate/deactivate, sessions, custom privileges |
| `backend/src/modules/users/users.controller.ts` | Strict Zod validation (`.strict()` rejecting mass-assignment) for user admin routes |
| `backend/src/modules/users/users.routes.ts` | `/api/v1/users/*` router with page/operation RBAC middleware |
| `backend/src/modules/settings/settings.service.ts` | `SystemSettings` fetch, protected policy gating, active `PaymentAccount` FK verification, optimistic concurrency, reset |
| `backend/src/modules/settings/settings.controller.ts` | Field-level Zod validation matching frontend Settings tabs |
| `backend/src/modules/settings/settings.routes.ts` | `/api/v1/settings*` routes |
| `backend/src/tests/permissionResolver.test.ts` | Unit tests for registry, resolver precedence, protection/delegation guards, Argon2id, redaction |
| `backend/src/tests/step2LiveDb.test.ts` | Live PostgreSQL + Supertest end-to-end suite against isolated `salonsys_platform_test` |
| `prds/BACKEND_STEP2_IMPLEMENTATION_REPORT.md` | This consolidated Step 2 implementation & verification report |

---

## 6. Files Modified

| File | Summary of Modification |
| :--- | :--- |
| `backend/package.json` & `package-lock.json` | Added `argon2`, `jose`, `cookie-parser`, `@types/cookie-parser` without upgrading existing dependencies |
| `backend/.env.example` | Added Step 2 JWT, cookie, TTL, and rate-limit configuration variables |
| `backend/prisma/schema.prisma` | Added `PermissionActionKey`, `PermissionOverrideEffect`, `PermissionAuditAction` enums, additive fields on `PortalUser` & `AuthSession`, and 3 models (`PagePermissionDefinition`, `UserPagePermissionOverride`, `PermissionAuditHistory`) totaling 51 models |
| `backend/prisma/seedConfig.ts` | Replaced duplicate literal config with re-export of `src/config/baselineConfig.ts` |
| `backend/prisma/seed.ts` | Added idempotent `PagePermissionDefinition` seeding (`pagesEnsured: 24`) |
| `backend/src/config/env.ts` | Added Zod validation for `JWT_ACCESS_SECRET` (required in production >= 32 chars; ephemeral random fallback in dev/test), TTLs, cookie security, rate-limit settings |
| `backend/src/lib/errors.ts` | Added `TooManyRequestsError` (429) and structured sub-codes on `UnauthorizedError`/`ForbiddenError`/`ConflictError`/`ValidationError` |
| `backend/src/lib/logger.ts` | Extended Pino `redact.paths` with password, reset/invite/CSRF/access/refresh token fields & `JWT_ACCESS_SECRET` |
| `backend/src/middleware/requestLogger.ts` | Attached `req.correlationId` for downstream service/audit correlation |
| `backend/src/middleware/errorHandler.ts` | Added safe handlers for malformed JSON (`400 INVALID_JSON`) and Prisma `P2002`/`P2003`/`P2025` without leaking DB details |
| `backend/src/app.ts` | Enabled `cookieParser()`, `prisma`/`authHooks` dependency injection, and mounted Step 2 routers cleanly |
| `backend/src/modules/index.ts` | Marked `auth-rbac` and `users-settings-audit` as `IMPLEMENTED` for Step 2 |
| `backend/src/tests/schemaAndMigration.test.ts` | Updated expected model count from `48` to `51` covering the 3 new Step 2 models |
| `backend/src/tests/seed.test.ts` | Added `pagePermissionDefinition` mock store assertion (`pagesEnsured: 24`) |
| `prds/BACKEND_API_IMPLEMENTATION_SEQUENCE.md` | Synchronized Step 2 completion status and recorded pending frontend dynamic user/privileges UI integration batch |

---

## 7. Authentication Architecture

- **Password Hashing:** `argon2` configured with **Argon2id** (`memoryCost: 65536`, `timeCost: 3`, `parallelism: 1`). Plaintext passwords are never stored or logged.
- **Password Policy:** Minimum 10 chars, maximum 128 chars, requiring uppercase, lowercase, numeric digit, and special character (`validatePasswordStrength`).
- **User Enumeration Resistance:** Unknown identifiers or passwordless invited accounts execute `verifyDummyPassword` (burning comparable Argon2id time) and return identical HTTP `401 INVALID_CREDENTIALS`. `POST /api/v1/auth/forgot-password` always returns HTTP `200` with an identical generic message regardless of email existence. Inactive/suspended account codes (`ACCOUNT_INACTIVE` / `ACCOUNT_SUSPENDED`) are returned only **after** valid password verification.
- **Single-Use Hashed Tokens:** `UserInvitation.tokenHash` (72h TTL) and `PasswordResetToken.tokenHash` (30m TTL) store only `SHA-256` digests, use atomic conditional DB updates (`usedAt: null` / `acceptedAt: null, revokedAt: null`), revoke prior active tokens for the user on reissue, and never appear in HTTP JSON responses or logs (dispatched via `AuthTokenHooks` for mail/notification adapters or test assertions).
- **Sensitive Change Guards:** Forced `mustChangePassword` blocks business routes (`403 PASSWORD_CHANGE_REQUIRED`) until rotated via `POST /api/v1/auth/change-password`. Changing or resetting passwords immediately revokes all active `AuthSession`s and increments `PortalUser.permissionsVersion`.

---

## 8. Session Architecture

- **Dual-Token Stateful Session Model:**
  - **Access Token:** Short-lived HS256 JWT (`ACCESS_TOKEN_TTL_SECONDS=900`, `iss: salonsys-platform`, `aud: salonsys-portal-api`) containing `{ sub, sid, role, pv, typ: 'access' }`. Accepted via `Authorization: Bearer <token>` or `HttpOnly` cookie `salonsys_access_token`.
  - **Refresh Token:** 32-byte CSPRNG opaque token stored exclusively as `SHA-256` digest in PostgreSQL `auth_sessions` (`REFRESH_TOKEN_TTL_DAYS=7`, `ipAddress`, `userAgent`, `lastActiveAt`, `expiresAt`, `revokedAt`, `revokedReason`, `replacedBySessionId`), issued via `HttpOnly; SameSite=Lax; Path=/api/v1/auth` cookie `salonsys_refresh_token` and JSON envelope.
- **Live DB Session & Permission Validation:** Every authenticated request verifies both JWT signature and live PostgreSQL `AuthSession` (`revokedAt === null`, `expiresAt > now`) + `PortalUser.status === 'ACTIVE'`, and resolves live effective permissions directly from DB so revocations, deactivations, and privilege edits enforce **immediately** on the very next request.
- **Rotation & Reuse Detection:** `POST /api/v1/auth/refresh` atomically mints a successor `AuthSession` linked via `replacedBySessionId` and marks the old row `revokedReason = 'ROTATED'`. Presenting any already-revoked/rotated refresh token triggers `REFRESH_TOKEN_REUSE_DETECTED`, immediately revoking **all** active sessions for that user and writing a security audit event.
- **CSRF & CORS Safeguards:** Requests authenticated via cookie transport on state-changing HTTP methods (`POST`, `PUT`, `PATCH`, `DELETE`) require double-submit `X-CSRF-Token` matching both `salonsys_csrf_token` cookie and `AuthSession.csrfTokenHash`. `cors()` strictly allows only configured `CORS_ORIGINS` with `credentials: true`, and `helmet()` disables `x-powered-by`.

---

## 9. Existing Role Preservation

All 6 canonical Step 1 roles and their 48 `role_permissions` (`8 modules × 7 module actions`) remain completely intact:
1. `SUPER_ADMIN` (`isSystemLocked: true`, full unconstrained access)
2. `ADMIN` (operational admin excluding Super Admin/locked role edits and non-billing refunds)
3. `BILLING_FINANCE` (invoicing, payments, refunds, ledger accounts, reports; no administration/plans/hosting)
4. `SALES_ONBOARDING` (client onboarding, plans view, invoice generation, domains create, overview/reports view)
5. `SUPPORT_SPECIALIST` (client edits, payment proof approval, hosting edits; no refunds/treasury/admin)
6. `AUDITOR` (strict read-only + export across all 8 modules)

`Role` and `RolePermission` serve as default templates (`UPDATE /api/v1/roles/:roleCode/permissions` and `POST /api/v1/roles/:roleCode/permissions/reset` reject `SUPER_ADMIN` / `isSystemLocked` mutations with `403 PROTECTED_ROLE_LOCKED`).

---

## 10. Dynamic User Permission Architecture

To support dynamic custom users with individual page and operation privileges without duplicating authorization systems or breaking role defaults:
- Base permissions originate from `Role` + `RolePermission`.
- Explicit per-user deviations are persisted in `user_page_permission_overrides` keyed uniquely by `(userId, pageKey, action)` with `effect: ALLOW | DENY`, FK `pageDefinitionId -> page_permission_definitions(id)` (`ON DELETE RESTRICT`), optional `reason`, and `assignedById`.
- `PUT /api/v1/users/:id/privileges` supports two modes inside a single ACID transaction:
  - `mode: 'OVERRIDES'` — replaces the user's explicit `(pageKey, action, effect)` overrides.
  - `mode: 'PAGE_MATRIX'` — accepts desired `{ pageKey, actions[] }` + `inheritRoleDefaults` boolean and computes minimal `ALLOW`/`DENY` diffs against the user's role template (allowing pure custom page-only workspaces when `inheritRoleDefaults: false`).
- `POST /api/v1/users/:id/privileges/reset` clears all overrides and resets `hasCustomPermissions = false`.

---

## 11. Page Permission Registry

Seeded cleanly into `page_permission_definitions` from `backend/src/modules/rbac/pageRegistry.ts` (`24` active pages across 8 modules; zero archived finance/report pages; zero unrestricted `DELETE` on posted financial records):

| Module | `pageKey` | Display Name | Route | Operations | Protected |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `PLATFORM_OVERVIEW` | `OVERVIEW_DASHBOARD` | Executive Dashboard | `/dashboard` | `VIEW, EDIT, EXPORT` | No |
| `PLATFORM_OVERVIEW` | `OVERVIEW_ANALYTICS` | Growth & Financial Analytics | `/dashboard?tab=analytics` | `VIEW, EXPORT, PRINT` | No |
| `SALON_CLIENTS` | `CLIENTS_DIRECTORY` | All Salons & Tenants | `/tenants` | `VIEW, EDIT, EXPORT, DEACTIVATE` | No |
| `SALON_CLIENTS` | `CLIENTS_ONBOARDING` | Onboard New Salon | `/tenants/new` | `VIEW, CREATE` | No |
| `SALON_CLIENTS` | `CLIENTS_DETAIL` | Salon Profile & Contract Detail | `/tenants/:tenantId` | `VIEW, EDIT, EXPORT, DEACTIVATE` | No |
| `PLANS_CATALOGUE` | `PLANS_BUILDER` | SaaS Plans & Feature Builder | `/plans` | `VIEW, CREATE, EDIT, PUBLISH, MANAGE, DEACTIVATE` | No |
| `PLANS_CATALOGUE` | `SUBSCRIPTIONS_REGISTER` | Subscriptions & Renewals | `/subscriptions` | `VIEW, CREATE, EDIT, MANAGE, DEACTIVATE` | No |
| `BILLING_COLLECTIONS` | `BILLING_INVOICES` | Invoices & Payments | `/billing/invoices` | `VIEW, CREATE, EDIT, RECEIVE_PAYMENT, REVERSE_TRANSACTION, REFUND, EXPORT, PRINT` | No |
| `BILLING_COLLECTIONS` | `BILLING_GENERATE_INVOICE` | Generate Invoice | `/billing/generate` | `VIEW, CREATE` | No |
| `BILLING_COLLECTIONS` | `BILLING_PAYMENT_PROOFS` | Payment Proof Verification | `/billing/proofs` | `VIEW, APPROVE` | No |
| `FINANCE_ACCOUNTS` | `FINANCE_CLIENT_LEDGERS` | Client Ledgers | `/finance/client-ledgers` | `VIEW, CREATE, REFUND, EXPORT, PRINT` | No |
| `FINANCE_ACCOUNTS` | `FINANCE_PAYMENT_ACCOUNTS` | Payment Accounts & Ledgers | `/finance/accounts` | `VIEW, CREATE, EDIT, MANAGE, DEACTIVATE, EXPORT, PRINT` | No |
| `BUSINESS_REPORTS` | `REPORTS_CENTER` | Reports & Analytics Center | `/reports` | `VIEW, EXPORT` | No |
| `BUSINESS_REPORTS` | `REPORT_DETAILED_INCOME` | Detailed Income Report | `/reports/detailed-income` | `VIEW, EXPORT, PRINT` | No |
| `BUSINESS_REPORTS` | `REPORT_SALON_GROWTH` | Salon Growth Report | `/reports/salon-growth` | `VIEW, EXPORT, PRINT` | No |
| `BUSINESS_REPORTS` | `REPORT_RECEIVABLES_AGING` | Outstanding Receivables & Aging | `/reports/receivables-aging` | `VIEW, EXPORT, PRINT` | No |
| `BUSINESS_REPORTS` | `REPORT_MRR_ARR` | MRR & ARR Report | `/reports/mrr-arr` | `VIEW, EXPORT, PRINT` | No |
| `BUSINESS_REPORTS` | `REPORT_RENEWALS_FORECAST` | Renewals Forecast Report | `/reports/renewals-forecast` | `VIEW, EXPORT, PRINT` | No |
| `BUSINESS_REPORTS` | `REPORT_CHURN_RETENTION` | Churn & Retention Report | `/reports/churn-retention` | `VIEW, EXPORT, PRINT` | No |
| `BUSINESS_REPORTS` | `REPORT_COLLECTIONS_PERFORMANCE` | Collections Performance Report | `/reports/collections-performance` | `VIEW, EXPORT, PRINT` | No |
| `HOSTING_DOMAINS` | `INFRASTRUCTURE_CENTER` | Infrastructure & Domains | `/infrastructure` | `VIEW, CREATE, EDIT, MANAGE, DEACTIVATE` | No |
| `ADMINISTRATION` | `ADMIN_SETTINGS` | System Settings | `/settings` | `VIEW, EDIT, SETTINGS` | **Yes** |
| `ADMINISTRATION` | `ADMIN_USERS` | Portal Users & Roles | `/users` | `VIEW, CREATE, EDIT, MANAGE, DEACTIVATE` | **Yes** |
| `ADMINISTRATION` | `ADMIN_AUDIT` | Platform Audit Logs | `/audit` | `VIEW, EXPORT, PRINT` | **Yes** |

---

## 12. Effective Permission Precedence Rules

`resolveEffectiveUserPermissions()` evaluates access deterministically in strict order:
1. **Account Status Gate:** Any account with `status !== 'ACTIVE'` (`INVITED`, `DEACTIVATED`, `RESTRICTED`) resolves `statusAllowed = false` and denies all pages/operations.
2. **Root Protected Super Admin Policy:** Active `SUPER_ADMIN` with `isProtected === true` resolves full access across all supported page operations.
3. **Protected Operation Ceiling & Delegation Scope:** Lower-privileged actors (`roleCode !== 'SUPER_ADMIN'`) can never touch `SUPER_ADMIN` accounts, unlock `SUPER_ADMIN` role permissions, deactivate/demote protected accounts, alter their own role/privileges/status, or grant any `ALLOW` permission they do not hold (`403 PRIVILEGE_ESCALATION_DENIED`).
4. **Explicit `DENY` Override:** Explicit `DENY` on `(pageKey, action)` overrides any `ALLOW` or role default. Explicitly denying `VIEW` on a page blocks all dependent operations on that page; denying parent `VIEW` blocks un-overridden child pages.
5. **Explicit `ALLOW` Override:** Valid only on `supportedActions` of the target page when `VIEW` is permitted.
6. **Assigned Role Template Fallback:** Evaluates `RolePermission` module flags via `ACTION_TO_ROLE_MATRIX_FLAGS`.
7. **Default Deny:** Any unmatched module, page, or unsupported operation evaluates to `false`.

---

## 13. Database Schema & Migration Changes

- **Preserved Migration:** `backend/prisma/migrations/0001_init/migration.sql` (completely unaltered).
- **Incremental Migration:** `backend/prisma/migrations/20261203094421_step2_auth_dynamic_rbac/migration.sql`:
  - Enums added: `PermissionActionKey`, `PermissionOverrideEffect`, `PermissionAuditAction`.
  - Altered `portal_users`: added `mustChangePassword` (default `false`), `passwordUpdatedAt`, `permissionsVersion` (default `1`), `hasCustomPermissions` (default `false`).
  - Altered `auth_sessions`: added `csrfTokenHash`, `lastActiveAt` (default `CURRENT_TIMESTAMP`), `revokedReason`.
  - Created `page_permission_definitions` (`UNIQUE(pageKey)`, `INDEX(module, navOrder)`, `INDEX(routePath)`).
  - Created `user_page_permission_overrides` (`UNIQUE(userId, pageKey, action)`, FK `userId -> portal_users(id) ON DELETE CASCADE`, FK `pageDefinitionId -> page_permission_definitions(id) ON DELETE RESTRICT`, FK `assignedById -> portal_users(id) ON DELETE SET NULL`).
  - Created `permission_audit_history` (`INDEX(targetUserId, createdAt DESC)`, `INDEX(targetRoleId, createdAt DESC)`, `INDEX(actorId)`).

---

## 14. Implemented API Endpoints

| Group | Method & Path | Permission Guard | Purpose |
| :--- | :--- | :--- | :--- |
| **Health** | `GET /api/v1/health` | Public | Service liveness check |
| **Health** | `GET /api/v1/health/database` | Public | Live PostgreSQL `SELECT 1` probe (masked target) |
| **Auth** | `POST /api/v1/auth/login` | Public + Rate-Limit | Credential verify, session mint, cookies + JWT |
| **Auth** | `POST /api/v1/auth/refresh` | Public + Rate-Limit + CSRF (cookie) | Refresh rotation + reuse detection |
| **Auth** | `POST /api/v1/auth/logout` | Authenticated | Revoke current session & clear cookies |
| **Auth** | `POST /api/v1/auth/logout-all` | Authenticated | Revoke all active sessions for current user |
| **Auth** | `GET /api/v1/auth/me` | Authenticated | Safe user profile + effective permissions & routes |
| **Auth** | `POST /api/v1/auth/change-password` | Authenticated | Verify current password, Argon2id update, revoke sessions |
| **Auth** | `POST /api/v1/auth/forgot-password` | Public + Strict Rate-Limit | Enumeration-safe single-use reset request |
| **Auth** | `POST /api/v1/auth/reset-password` | Public + Strict Rate-Limit | Single-use reset token confirmation + revoke sessions |
| **Auth** | `POST /api/v1/auth/accept-invitation` | Public + Rate-Limit | Single-use invite verification & account activation |
| **RBAC** | `GET /api/v1/roles` | `ADMIN_USERS.VIEW` | List all 6 roles, matrix & user counts |
| **RBAC** | `PUT /api/v1/roles/:roleCode/permissions` | `ADMIN_USERS.MANAGE` | Update non-locked role permissions |
| **RBAC** | `POST /api/v1/roles/:roleCode/permissions/reset` | `ADMIN_USERS.MANAGE` | Reset non-locked role permissions to baseline |
| **RBAC** | `GET /api/v1/permissions/catalog` | `ADMIN_USERS.VIEW` | Action & module catalog |
| **RBAC** | `GET /api/v1/permissions/registry` | `ADMIN_USERS.VIEW` | Grouped Module → Submodule → Page permission registry |
| **RBAC** | `GET /api/v1/permissions/history` | `ADMIN_USERS.VIEW` or `ADMIN_AUDIT.VIEW` | Permission & role change audit history |
| **Users** | `GET /api/v1/users` | `ADMIN_USERS.VIEW` | Paginated, searchable, filterable user directory |
| **Users** | `GET /api/v1/users/:id` | `ADMIN_USERS.VIEW` | User detail, session count & effective summary |
| **Users** | `POST /api/v1/users` | `ADMIN_USERS.CREATE` | Invite or provision platform user (no plaintext password) |
| **Users** | `PATCH /api/v1/users/:id` | `ADMIN_USERS.EDIT` | Strict allowlist profile update (blocks mass assignment) |
| **Users** | `PATCH /api/v1/users/:id/role` | `ADMIN_USERS.MANAGE` | Assign authorized role with delegation/anti-lockout checks |
| **Users** | `POST /api/v1/users/:id/activate` | `ADMIN_USERS.EDIT` or `DEACTIVATE` | Reactivate non-invited account with passwordHash |
| **Users** | `POST /api/v1/users/:id/deactivate` | `ADMIN_USERS.DEACTIVATE` | Deactivate/restrict user & immediately revoke all sessions |
| **Users** | `POST /api/v1/users/:id/reissue-invitation` | `ADMIN_USERS.CREATE` or `EDIT` | Revoke prior invites & issue fresh single-use invite |
| **Users** | `GET /api/v1/users/:id/sessions` | `ADMIN_USERS.MANAGE` | List redacted user sessions |
| **Users** | `POST /api/v1/users/:id/sessions/:sessionId/revoke` | `ADMIN_USERS.MANAGE` | Revoke specific active session |
| **Users** | `GET /api/v1/users/:id/privileges` | `ADMIN_USERS.VIEW` | Retrieve role defaults, custom overrides & effective map |
| **Users** | `PUT /api/v1/users/:id/privileges` | `ADMIN_USERS.MANAGE` | Transactional custom overrides or page matrix update |
| **Users** | `POST /api/v1/users/:id/privileges/reset` | `ADMIN_USERS.MANAGE` | Reset custom privileges back to role defaults |
| **Users** | `GET /api/v1/users/:id/effective-permissions` | `ADMIN_USERS.VIEW` | Live resolved page & operation matrix for user |
| **Users** | `GET /api/v1/users/:id/permission-history` | `ADMIN_USERS.VIEW` or `ADMIN_AUDIT.VIEW` | Per-user permission change history |
| **Settings** | `GET /api/v1/settings` | `ADMIN_SETTINGS.VIEW` | Retrieve singleton `SystemSettings` |
| **Settings** | `PUT /api/v1/settings` | `ADMIN_SETTINGS.EDIT` or `SETTINGS` | Update validated settings (`defaultReceivingAccountId` FK checked) |
| **Settings** | `POST /api/v1/settings/reset` | `ADMIN_SETTINGS.SETTINGS` | Reset settings to baseline defaults (`defaultReceivingAccountId: null`) |
| **Audit** | `GET /api/v1/audit-events` | `ADMIN_AUDIT.VIEW` | Paginated, filterable, redacted forensic audit events |

---

## 15. API Request/Response Contracts

All endpoints return the unified envelope from `src/types/common.ts`:
- **Success:** `{ "success": true, "data": { ... } }`
- **Error:** `{ "success": false, "error": { "code": "...", "message": "...", "details?": ... } }`
- **Login / Refresh `data`:** `{ accessToken, expiresInSeconds, refreshToken, csrfToken, session: { id, expiresAt }, user, effectivePermissions }` (cookies `salonsys_access_token`, `salonsys_refresh_token`, `salonsys_csrf_token` also set).
- **Custom Privileges `PUT /api/v1/users/:id/privileges` Request:**
  - `OVERRIDES` mode: `{ "mode": "OVERRIDES", "overrides": [{ "pageKey": "ADMIN_SETTINGS", "action": "VIEW", "effect": "ALLOW", "reason": "..." }], "reason": "..." }`
  - `PAGE_MATRIX` mode: `{ "mode": "PAGE_MATRIX", "inheritRoleDefaults": false, "pages": [{ "pageKey": "CLIENTS_DIRECTORY", "actions": ["VIEW", "EXPORT"] }], "reason": "..." }`
- **`effectivePermissions` DTO Contract (for Future Frontend Dynamic Workspace):** `{ userId, roleCode, userStatus, statusAllowed, isRootProtectedSuperAdmin, hasCustomPermissions, modulePermissions, pages, accessibleRoutes, sidebarNavPageKeys, summary: { grantedPageCount, totalPageCount, grantedOperationsCount, overrideCount } }`.

---

## 16. Security Safeguards

- **Password & Token Security:** Argon2id hashing, CSPRNG opaque tokens, SHA-256 hashed DB storage for refresh/reset/invite tokens, refresh rotation + full reuse revocation, Pino log field redaction.
- **Rate Limiting:** Configurable per-IP attempt limits on login/refresh/invite (`AUTH_RATE_LIMIT_MAX_ATTEMPTS`) and strict limits on forgot/reset-password (`PASSWORD_RESET_RATE_LIMIT_MAX_ATTEMPTS`) returning `429 RATE_LIMITED` + `Retry-After`.
- **Injection & Mass Assignment Prevention:** Parameterized Prisma ORM queries + Zod `.strict()` schemas rejecting unpermitted fields (`isProtected`, `passwordHash`, `permissionsVersion`, `roleId`).
- **Access Control & Escalation Protection:** Deny-by-default DB session + DB permission verification on every endpoint; strict protection for `SUPER_ADMIN` accounts/sessions/locked role, last-active Super Admin anti-lockout, self-escalation prevention, and actor delegation ceiling enforcement.
- **HTTP Hardening:** `helmet()`, strict `CORS_ORIGINS` allowlist, disabled `x-powered-by`, CSRF double-submit token enforcement for cookie-authenticated mutations, redacted production error handler without stack traces.

---

## 17. Audit Logging Coverage

`recordAuditEvent()` records server-attributed events (`actorId`, `actorName`, `actorRole` derived exclusively from verified server auth context, never client payloads) + `correlationId` + `ipAddress` + recursively redacted `detailsJson` across:
- `LOGIN_SUCCESS`, `LOGIN_FAILED_UNKNOWN_USER`, `LOGIN_FAILED_UNACTIVATED_ACCOUNT`, `LOGIN_FAILED_INVALID_PASSWORD`, `LOGIN_REJECTED_INACTIVE_ACCOUNT`
- `REFRESH_TOKEN_REUSE_DETECTED`, `LOGOUT`, `LOGOUT_ALL_SESSIONS`
- `PASSWORD_CHANGED`, `PASSWORD_RESET_REQUESTED`, `PASSWORD_RESET_COMPLETED`, `INVITATION_ACCEPTED`
- `USER_INVITED`, `USER_CREATED`, `USER_UPDATED`, `ASSIGN_USER_ROLE`, `USER_ACTIVATED`, `USER_DEACTIVATED`, `USER_INVITATION_REISSUED`, `USER_SESSION_REVOKED`
- `UPDATE_ROLE_PERMISSIONS`, `UPDATE_USER_CUSTOM_PRIVILEGES`, `RESET_USER_CUSTOM_PRIVILEGES` (also stored as before/after snapshots in `permission_audit_history`)
- `UPDATE_SYSTEM_SETTINGS`, `RESET_SYSTEM_SETTINGS`

`platform_audit_events` exposes read-only `GET /api/v1/audit-events`; zero update/delete APIs exist.

---

## 18. Test Cases & Actual Results

All checks were executed **after final code edits** with zero failures or skipped assertions:

| Suite / Command | Outcome | Observed Coverage |
| :--- | :---: | :--- |
| `backend`: `npm run lint` (`tsc -p tsconfig.json --noEmit`) | **PASSED (0 errors)** | All backend TypeScript modules & test files |
| `backend`: `npm run build` (`tsc -p tsconfig.json`) | **PASSED (0 errors)** | Compiled ESM output emitted to `backend/dist/` |
| `backend`: `src/tests/schemaAndMigration.test.ts` | **PASSED (4 / 4)** | 51 models verified, zero archived accounting models, `BigInt` paisa precision, zero hardcoded plan prices, constraints & partial indexes |
| `backend`: `src/tests/seed.test.ts` | **PASSED (2 / 2)** | Mock harness seed repeatability (`pagesEnsured: 24`), plaintext rejection, invite-only SA bootstrap |
| `backend`: `src/tests/configAndMoney.test.ts` | **PASSED (4 / 4)** | Env validation, credential redaction, `BigInt`/paisa safe bounds |
| `backend`: `src/tests/health.test.ts` | **PASSED (5 / 5)** | `/health` 200, `/health/database` 200 & 503 safety, unimplemented `/api/v1/tenants` 404 `ROUTE_NOT_FOUND` |
| `backend`: `src/tests/permissionResolver.test.ts` | **PASSED (6 / 6)** | 24-page registry integrity, inactive denial, 6-role semantics, `DENY > ALLOW > Role` precedence, `VIEW` gating, Super Admin & delegation guards, Argon2id & deep redaction |
| `backend`: `src/tests/step2LiveDb.test.ts` | **PASSED (7 / 7)** | Full Supertest + live PostgreSQL (`salonsys_platform_test`) integration flows covering auth, refresh rotation/reuse, invite acceptance, forced password change, custom privileges immediate effect + reset, SA protection, mass assignment rejection, delegation ceiling, deactivation revocation, password reset security, settings FK check, redacted audit log, DB unique constraint rollback, health 200, and rate limiting (`429`) |
| **Combined `backend`: `npm test` (`vitest run`)** | **PASSED (6 files, 28 / 28 tests)** | `31.92s` total run, 0 failed, 0 skipped |
| Compiled Server Live Smoke Test (`node dist/app.js` on `:4097`) | **PASSED** | `/health` -> `200`, `/health/database` -> `200`, `/auth/me` -> `401`, `/users` -> `401`, `/tenants` -> `404 ROUTE_NOT_FOUND` |

---

## 19. Live PostgreSQL Verification Results

- **Migration Deployment (`salonsys_platform_dev`):** `0001_init` + `20261203094421_step2_auth_dynamic_rbac` applied cleanly; `prisma migrate status` reports `"Database schema is up to date!"`.
- **Dev Seed Idempotency Check (`npm run prisma:seed` x2):**
  - Run 1 (post-Step 2 schema): `{"rolesEnsured":6,"permissionsCreatedOrLocked":48,"pagesEnsured":24,"plansCreated":0,"plansPreserved":3,"systemSettingsAction":"preserved","superAdminBootstrap":"skipped_unconfigured","demoTenantsSeeded":0}`
  - Direct SQL Verification (`salonsys_platform_dev`): `roles=6, role_perms=48, page_defs=24, plans=3, settings=1, tenants=0, invoices=0, payments=0`.
- **Isolated Test DB Verification (`salonsys_platform_test`):** Clean `prisma migrate deploy`, double-run `runBaselineSeed` idempotency verified (`created_active` then `already_exists`), persistence verified across `auth_sessions`, `user_invitations`, `password_reset_tokens`, `user_page_permission_overrides`, `permission_audit_history`, `platform_audit_events`, and `system_settings`, plus transaction rollback & `UNIQUE(userId, pageKey, action)` enforcement confirmed.

---

## 20. Existing Frontend Regression Results

Executed inside `frontend/`:
- `npm test` (`vitest run`): **PASSED — 3 test files, 560 / 560 tests passed** (`batch11cSignoff.test.ts` 5, `batch11dRefinements.test.ts` 5, `financialEngine.test.ts` 550).
- `npm run build` (`vite build`): **PASSED — 1,999 modules transformed, built in 6.02s**.
- `npm run lint` (`tsc --noEmit`): **Pre-existing baseline failure preserved untouched** — exits 1 exclusively on `src/features/tenants/TenantsDirectoryPage.tsx(194,35): error TS2345: Argument of type '{ asOfDate: string; }' is not assignable to parameter of type 'string'.`

---

## 21. Unresolved Blockers

**None for Step 2.** All Step 1 and Step 2 database, migration, seed, authentication, RBAC, and verification gates are resolved and passing.

---

## 22. Known Limitations

1. **TOTP/MFA Code Verification Deferred:** `PortalUser.mfaEnabled` and `mfaSecretEnc` are modeled and safely excluded from DTOs/logs, while full authenticator-app TOTP enrollment/challenge flows are scheduled for hardening/Step 5 cutover.
2. **In-Memory Rate Limit Store:** Current sliding/fixed-window rate limiter (`src/middleware/rateLimit.ts`) runs per-process in memory; multi-instance horizontal scaling should swap the backing store to Redis alongside Step 5 worker queues.
3. **Notification/Email Delivery Channel:** Reset and invitation tokens invoke pluggable server callbacks (`AuthTokenHooks`) without SMTP/SMS transport wired yet.

---

## 23. Deferred Frontend Custom-User Implementation

Per Step 2 scope, frontend screens were **not** modified or redesigned. During the upcoming frontend API integration batch, the frontend MUST implement:
1. **User Management UI** wired to `/api/v1/users*`: paginated directory, create/invite user, edit user, status controls, role assignment, custom permissions badge (`hasCustomPermissions`), `grantedPageCount`, `lastLoginAt`, and active session management drawer.
2. **User Privileges UI** wired to `/api/v1/permissions/registry` & `/api/v1/users/:id/privileges*`: user selector, module-wise & submodule-wise grouped tree, per-page & per-operation checkboxes, Select All / Clear All / Select Module / Clear Module, permission search, expand/collapse groups, live granted count, Save Privileges (`PUT /privileges`), Reset to Role Defaults (`POST /privileges/reset`), and locked protected-permission indicators.
3. **Dynamic Workspace Enforcement** consuming `/api/v1/auth/me` `effectivePermissions`: permission-driven sidebar (`sidebarNavPageKeys`), navigation, route guards (`accessibleRoutes`), dashboard widgets, reports visibility, quick actions, and clean unauthorized view handling.

---

## 24. Step 3 Readiness Assessment

**READY FOR STEP 3.** Step 3 (Plans Catalogue, Tenant 6-Step Onboarding & Subscription Lifecycle APIs) can immediately leverage:
- `requireAuth(prisma)` + `requirePagePermission(pageKey, action)` middleware (`PLANS_BUILDER`, `CLIENTS_DIRECTORY`, `CLIENTS_ONBOARDING`, `CLIENTS_DETAIL`, `SUBSCRIPTIONS_REGISTER`).
- Server-derived `req.auth` actor attribution inside `recordAuditEvent()`.
- Existing Step 1 plan, quota, entitlement, tenant, onboarding, subscription, and outbox PostgreSQL tables already migrated and seeded cleanly on `salonsys_platform_dev`.

---

## 25. Final Acceptance Checklist

- [x] Existing approved project architecture preserved (`backend/`, `frontend/`, `prds/`).
- [x] Step 1 PostgreSQL readiness resolved on dedicated `salonsys_platform_dev` & `salonsys_platform_test`.
- [x] Authentication (Argon2id, login, logout, logout-all, `/me`, password change, forgot/reset, invite acceptance) functional & secure.
- [x] Stateful `AuthSession` management with refresh rotation, reuse detection, expiry, and revocation implemented.
- [x] Protected `SUPER_ADMIN` invariants, locked `SUPER_ADMIN` role, and last-active Super Admin anti-lockout enforced.
- [x] Existing 6 roles & 8×7 permission matrix preserved without replacement.
- [x] Dynamic per-user & per-page privilege system (`PagePermissionDefinition` x 24 pages, `UserPagePermissionOverride`, `PermissionAuditHistory`) implemented.
- [x] Deterministic effective permission resolver (`status -> root SA -> protected ceiling -> explicit DENY -> explicit ALLOW -> role template -> deny`) verified.
- [x] Server-side authorization verified against direct API calls, mass assignment, and delegation escalation.
- [x] User administration, system settings, and redacted audit APIs functional and audit-logged.
- [x] Backend lint & build pass cleanly (`0` errors).
- [x] Automated unit & live PostgreSQL integration tests pass (`6 files, 28 / 28 tests`).
- [x] Existing frontend regression tests (`560 / 560`) and Vite build pass cleanly; pre-existing `TenantsDirectoryPage.tsx:194` lint baseline preserved.
- [x] Zero unauthorized changes to `E:\Salon SAAS Final Software` or unrelated PostgreSQL databases.
- [x] Zero dummy business records (0 salons, 0 invoices, 0 payments, 0 payment accounts).
- [x] Exactly one consolidated Step 2 implementation report generated (`prds/BACKEND_STEP2_IMPLEMENTATION_REPORT.md`).
