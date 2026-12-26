# Step 1 Auth & RBAC Verification

- **Session & CSRF:** `apiRequest` in `frontend/src/api/client.ts` sends `credentials: 'include'`, attaches `X-CSRF-Token` from cookies on mutating requests, and performs single-flight refresh rotation on `401` responses.
- **No Mock Login / No Persona Switching:** `AuthContext.tsx` restores sessions via `GET /api/v1/auth/me` and `ProfileModal.tsx` displays the authenticated user and calls `logout()` on Sign Out.
- **Individual User Privileges:** `UserPrivilegesDrawer.tsx` loads `/api/v1/permissions/registry` and `/api/v1/users/:id/privileges`, allowing per-user page/action overrides and reset-to-role-defaults, while locking `SUPER_ADMIN` accounts.
- **Route Guard:** `RequirePermission.tsx` enforces `can(pageKey, action)` on protected routes.
