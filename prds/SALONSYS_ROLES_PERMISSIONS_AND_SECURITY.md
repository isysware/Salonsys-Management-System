# SalonSys SaaS Platform Portal — Authentication, Roles, Permissions & Security Audit

This document satisfies **Part 6** of the audit specification: complete documentation of the simulated identity system, 6 platform roles, 8×7 permission matrix, frontend UI enforcement vs gaps, reducer safeguards vs bypasses, and future server-enforced security requirements.

---

## 1. Account Structure & Simulated Session Lifecycle

### 1.1 Portal User Account Model (`src/domain/constants/portalUsers.ts:60-77`)
- **Interface `PortalUser`:** `id`, `name`, `email`, `username`, `role: PortalRole`, `status: UserStatus` (`ACTIVE | INVITED | DEACTIVATED | RESTRICTED`), `department`, `phone?`, `mfaEnabled`, `isProtected?`, `invitationToken?`, `invitedAt?`, `lastLoginAt?`, `createdAt`, `updatedAt`, `notes?`.
- **8 Seeded Accounts (`DEFAULT_PORTAL_USERS`, lines 252–379):**
  1. `usr-super-admin-01` — Super Administrator (`SUPER_ADMIN`, `ACTIVE`, `isProtected: true`, MFA: true)
  2. `usr-admin-02` — Bilal Tariq (`ADMIN`, `ACTIVE`)
  3. `usr-finance-03` — Ayesha Khan (`BILLING_FINANCE`, `ACTIVE`)
  4. `usr-sales-04` — Usman Farooq (`SALES_ONBOARDING`, `ACTIVE`, MFA: false)
  5. `usr-support-05` — Fatima Zahra (`SUPPORT_SPECIALIST`, `ACTIVE`)
  6. `usr-audit-06` — M. Kamran (PwC Audit) (`AUDITOR`, `ACTIVE`)
  7. `usr-finance-07` — Zainab Ali (`BILLING_FINANCE`, **`INVITED`**, MFA: false)
  8. `usr-admin-08` — Hamza Sheikh (`ADMIN`, **`DEACTIVATED`**, MFA: false)

### 1.2 Login, Logout, Invitations & Session Simulation
- **Zero Real Auth:** There is no login form, password hash, OAuth flow, session cookie, CSRF token, or JWT. Booting the app initializes `state.currentPortalUser` to `DEFAULT_PORTAL_USERS[0]` (`SUPER_ADMIN`).
- **Demo Persona Switcher (`SWITCH_ACTIVE_DEMO_USER`):** Exposed in `ProfileModal.tsx` (`dispatch`), `PlatformAnalyticsPage.tsx` (when `!isEmbedded`), `PortalUsersPage.tsx`, and `AuditCenterPage.tsx`. Allows instant client-side switching to **any** account in `state.portalUsers` — including `INVITED` (`usr-finance-07`) and `DEACTIVATED` (`usr-admin-08`), because `SWITCH_ACTIVE_DEMO_USER` (`platformReducer.ts:5569-5581`) only checks user existence, not `status === 'ACTIVE'`.
- **Logout Behavior:** `ProfileModal.tsx` renders `<LogOut />` labeled `"Close"` (`onClose()` only — does not log out or clear session).
- **Simulated Invitation URLs (`PortalUsersPage.tsx:350`, `platformReducer.ts:5256, 5453`):** `https://salonsys.pk/auth/activate?token=sim_${username}_${timestamp}` generated purely client-side (note `PortalUsersPage` generates a preview URL independently of the token stored by `REISSUE_USER_INVITATION`).

---

## 2. Configured Role–Permission Matrix (`DEFAULT_ROLE_PERMISSIONS`)

Observed verbatim from `src/domain/constants/portalUsers.ts:150-247` (`8 Modules × 7 Actions: V=view, C=create, E=edit, A=approve, R=refund, X=export, S=settings`).  
*Note:* `SUPER_ADMIN` (`isSystemLocked: true`) grants **all 7 actions** on **all 8 modules** and short-circuits `return true` in `hasPermission()`.

| Module Key | `SUPER_ADMIN` | `ADMIN` | `BILLING_FINANCE` | `SALES_ONBOARDING` | `SUPPORT_SPECIALIST` | `AUDITOR` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **`PLATFORM_OVERVIEW`** | `V C E A R X S` | `V C E A R X S` | `V . . . . X .` | `V . . . . . .` | `V . . . . . .` | `V . . . . X .` |
| **`SALON_CLIENTS`** | `V C E A R X S` | `V C E A . X S` | `V . . . . X .` | `V C E . . X .` | `V . E . . . .` | `V . . . . X .` |
| **`PLANS_CATALOGUE`** | `V C E A R X S` | `V C E A . X S` | `. . . . . . .` | `V . . . . . .` | `V . . . . . .` | `V . . . . X .` |
| **`BILLING_COLLECTIONS`** | `V C E A R X S` | `V C E A R X S` | `V C E A R X .` | `V C . . . . .` | `V . . A . . .` | `V . . . . X .` |
| **`FINANCE_ACCOUNTS`** | `V C E A R X S` | `V C E A . X S` | `V C E A R X .` | `. . . . . . .` | `. . . . . . .` | `V . . . . X .` |
| **`HOSTING_DOMAINS`** | `V C E A R X S` | `V C E A . X S` | `. . . . . . .` | `V C . . . . .` | `V . E . . . .` | `V . . . . X .` |
| **`BUSINESS_REPORTS`** | `V C E A R X S` | `V . . . . X .` | `V . . . . X .` | `V . . . . . .` | `. . . . . . .` | `V . . . . X .` |
| **`ADMINISTRATION`** | `V C E A R X S` | `V C E A . X S` | `. . . . . . .` | `. . . . . . .` | `. . . . . . .` | `V . . . . X .` |

*(Legend: `.` = `false` in `DEFAULT_ROLE_PERMISSIONS`; configurable at runtime for non-`SUPER_ADMIN` roles via `UPDATE_ROLE_PERMISSIONS`.)*

---

## 3. Actual Frontend vs Reducer Authorization Enforcement Audit

### 3.1 UI & Route Visibility Enforcement (CRITICAL GAP)

| Surface / Feature Module | Route Guard? | Nav / Sidebar Filter? | Action / Button Checks (`selectHasPermission`)? |
| :--- | :---: | :---: | :--- |
| **`App.tsx`, `PlatformSidebar.tsx`, `MobileSidebarDrawer.tsx`, `CommandPalette.tsx`** | **NO** | **NO** | All 14 sidebar items and all 21 routes are always visible and navigable regardless of switched role. Header/Sidebar always display `"Super Administrator"` / `"SA"` (`PlatformHeader.tsx:167-171`, `PlatformSidebar.tsx:204-213`, `MobileSidebarDrawer.tsx:149-154`). |
| **`AuditCenterPage.tsx`** | **YES (Page Banner)** | N/A | **Only module enforcing view RBAC:** Checks `selectHasPermission(state, 'ADMINISTRATION', 'view')` and `export` (CSV/PDF disabled when `!canExport`), **EXCEPT `handlePrint` (`window.print()`) is unguarded**. |
| **`PlatformAnalyticsPage.tsx`** | NO | N/A | Checks `PLATFORM_OVERVIEW.export \|\| BUSINESS_REPORTS.export` for CSV/Excel/PDF, **EXCEPT `handlePrint` is unguarded**. |
| **`PortalUsersPage.tsx`** | NO | N/A | **Imports `selectHasPermission` on L47 and NEVER calls it!** Calls `canManageUser` only on Edit and Deactivate/Restrict (skips Add User, Activate, Reissue Invite, and Matrix Reset). `AUDITOR`/`SUPPORT_SPECIALIST` can create `ADMIN` accounts, reactivate deactivated users, reissue invites, and reset role permissions! |
| **All Other 11 Feature Modules** (`dashboard`, `tenants`, `plans`, `subscriptions`, `billing`, `finance`, `reports`, `infrastructure`, `settings`, `developer`) | **NO** | N/A | **Zero `selectHasPermission` or role checks anywhere.** Read-only `AUDITOR`, `SUPPORT_SPECIALIST`, and `SALES_ONBOARDING` can issue invoices, refund cash, reverse payments, transfer funds, publish plan versions, modify tax settings, and deploy/suspend domains in the frontend. |

### 3.2 Reducer Governance Guards (`platformReducer.ts`) & Audit Attribution Flaws
1. **Hardcoded Audit Actor Attribution Across Operational Handlers:**
   Almost every domain command (`ONBOARD_TENANT`, `ISSUE_INVOICE`, `RECORD_PAYMENT`, `APPLY_ADVANCE_TO_INVOICE`, `VERIFY_PAYMENT_PROOF`, `REJECT_PAYMENT_PROOF`, `APPLY_CREDIT_NOTE`, `RECORD_REFUND`, `REVERSE_TRANSACTION`, `MANAGE_SUBSCRIPTION_LIFECYCLE`, `CHANGE_SUBSCRIPTION_PLAN`, `ADJUST_SUBSCRIPTION_PRICE`, `BULK_MIGRATE_PLAN_PRICING`, `PUBLISH_PLAN_VERSION`, `UPDATE_SYSTEM_SETTINGS`, `RESET_SYSTEM_SETTINGS`) ignores `state.currentPortalUser` and hardcodes `actorId: 'usr-admin-01'` and `actorRole: 'SUPER_ADMIN'` in `PlatformAuditEvent`!
2. **Inconsistent Guards in `platformReducer.ts` (`L5216-5567`):**
   - `ADD_PORTAL_USER`: Blocks non-`SUPER_ADMIN` from creating `SUPER_ADMIN`, **but allows any role (`AUDITOR`, `SUPPORT_SPECIALIST`) to create `ADMIN` or `BILLING_FINANCE` users**.
   - `UPDATE_PORTAL_USER`: Calls `canManageUser(currentActor.role, targetUser, currentUsers)` (enforcing Protected Super Admin & anti-lockout).
   - `UPDATE_USER_STATUS`: Calls `canManageUser` ONLY for `DEACTIVATED | RESTRICTED` — **unprivileged roles can set `status = 'ACTIVE'` on any deactivated user**.
   - `REISSUE_USER_INVITATION` & `RESET_ROLE_PERMISSIONS`: **Zero `currentActor.role` checks** (`AUDITOR` can reset role matrix to factory defaults).
   - `UPDATE_ROLE_PERMISSIONS`: Enforces `SUPER_ADMIN` lock and requires `currentActor.role === 'SUPER_ADMIN' || 'ADMIN'`.
   - `SettingsCenterPage.tsx` Tab 7 (`AUDIT_LOG`): Displays `JSON.stringify(event.details).slice(0, 80)` directly without `redactSensitiveAuditDetails()` (which `AuditCenterPage` uses).

---

## 4. Security Architecture Gaps (Frontend Simulation vs Required Backend Controls)

| Security Control | Current Frontend Simulation | Required Server-Enforced Control (Future Backend) |
| :--- | :--- | :--- |
| **Authentication & Session** | `currentPortalUser` in `localStorage`; instant persona switch; no passwords/tokens | Argon2id password verification + MFA/TOTP enforcement (honor `mfaEnabled`) + HttpOnly Secure SameSite cookies or short-lived JWT + refresh token rotation; inactive/invited accounts strictly rejected at login. |
| **Route & Nav Protection** | All routes & nav groups rendered for everyone | Backend authorization middleware on every endpoint + frontend `<RequirePermission module action>` wrapper hiding/blocking unauthorized routes without leaking administrative actions. |
| **RBAC Enforcement** | Only 2 views check `selectHasPermission`; zero reducer financial RBAC checks | Server-side Policy/Guard verifying `rolePermissions[user.role][module][action]` **before** every mutation & report export query. |
| **User & Privilege Governance** | `RESET_ROLE_PERMISSIONS`, `ADD_PORTAL_USER` (non-SA), `ACTIVE` toggle unguarded | Enforce `ADMINISTRATION.create/edit/settings` strictly in API handlers; block self-privilege escalation; prevent creating/updating roles higher than actor's own rank. |
| **Audit Attribution & Tamper Resistance** | `actorId` hardcoded `'usr-admin-01'`; client supplies `actor` strings in payloads; mutable `localStorage` | Extract `actorId`, `actorName`, `actorRole` **exclusively from verified server auth session** (never trust `actor` from HTTP request body). Store `audit_events` in append-only PostgreSQL table with `REVOKE UPDATE, DELETE`. |
| **Financial & Sensitive Data Redaction** | Full `PlatformState` JSON dumped to plaintext `localStorage` (`salonsys_platform_state_v2`) | Server-side filtering & field redaction on API DTOs; zero client persistence of financial state or invitation tokens. |
| **CORS, Rate Limiting & CSRF** | N/A (no server) | Strict CORS origin allowlist for Platform Admin SPA, per-IP/per-user rate limits on auth & export endpoints, strict Content-Security-Policy. |
