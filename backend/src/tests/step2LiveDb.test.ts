import { execSync } from 'node:child_process';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { runBaselineSeed } from '../../prisma/seed.js';
import { createApp } from '../app.js';
import { resetEnvCache } from '../config/env.js';
import { hashPassword } from '../lib/security.js';
import { resetAllRateLimiters } from '../middleware/rateLimit.js';
import { assertConnectedDatabase, requireDatabaseTarget } from '../config/databaseTarget.js';

function buildIsolatedTestDbUrl(): string | null {
  const baseUrl = process.env.DATABASE_URL;
  if (!baseUrl) return null;
  const parsed = new URL(baseUrl);
  parsed.pathname = '/salonsys_platform_test';
  requireDatabaseTarget(parsed.toString(), 'salonsys_platform_test');
  return parsed.toString();
}

const testDbUrl = buildIsolatedTestDbUrl();
const describeLive = testDbUrl ? describe : describe.skip;

describeLive('Step 2 Live PostgreSQL Integration Suite (Isolated salonsys_platform_test)', () => {
  let prisma: PrismaClient;
  const capturedResetTokens: Array<{ email: string; resetToken: string }> = [];
  const capturedInviteTokens: Array<{ email: string; inviteToken: string; userId: string }> = [];

  const superAdminEmail = 'root@salonsys.pk';
  const superAdminPass = 'RootGov#2026!Secure';
  let superAdminToken = '';
  let superAdminRefreshToken = '';
  let superAdminId = '';

  const buildTestApp = () =>
    createApp({
      prisma,
      authHooks: {
        onPasswordResetToken: (info) =>
          capturedResetTokens.push({ email: info.email, resetToken: info.resetToken }),
        onInvitationToken: (info) =>
          capturedInviteTokens.push({
            email: info.email,
            inviteToken: info.inviteToken,
            userId: info.userId,
          }),
      },
    });

  beforeAll(async () => {
    if (!testDbUrl) throw new Error('DATABASE_URL missing');

    process.env.DATABASE_URL = testDbUrl;
    process.env.DIRECT_URL = testDbUrl;
    process.env.JWT_ACCESS_SECRET = 'test_jwt_secret_at_least_32_characters_long_for_vitest';
    process.env.AUTH_RATE_LIMIT_MAX_ATTEMPTS = '20';
    process.env.PASSWORD_RESET_RATE_LIMIT_MAX_ATTEMPTS = '10';
    resetEnvCache();

    // Apply all incremental migrations cleanly onto isolated test DB
    const backendRoot = path.resolve(import.meta.dirname, '../..');
    execSync('npx prisma migrate deploy', {
      cwd: backendRoot,
      env: { ...process.env, DATABASE_URL: testDbUrl, DIRECT_URL: testDbUrl },
      stdio: 'pipe',
    });

    prisma = new PrismaClient({
      datasources: { db: { url: testDbUrl } },
    });
    await assertConnectedDatabase(prisma, 'salonsys_platform_test');

    // Clean slate inside isolated test DB only
    await prisma.$executeRawUnsafe(`
      TRUNCATE TABLE
        auth_sessions,
        password_reset_tokens,
        user_invitations,
        permission_audit_history,
        user_page_permission_overrides,
        platform_audit_events,
        platform_notifications,
        system_settings,
        portal_users,
        role_permissions,
        roles,
        page_permission_definitions,
        plan_publication_logs,
        plan_usage_quotas,
        plan_feature_entitlements,
        plan_draft_versions,
        plan_versions,
        plans
      RESTART IDENTITY CASCADE;
    `);

    const rootHash = await hashPassword(superAdminPass);

    // Seed 1 & Seed 2 (Idempotency verification against live PostgreSQL)
    const seed1 = await runBaselineSeed(prisma, {
      email: superAdminEmail,
      username: 'rootadmin',
      name: 'Root Super Admin',
      passwordHash: rootHash,
    });
    const seed2 = await runBaselineSeed(prisma, {
      email: superAdminEmail,
      username: 'rootadmin',
      name: 'Root Super Admin',
      passwordHash: rootHash,
    });

    expect(seed1).toMatchObject({
      rolesEnsured: 6,
      permissionsCreatedOrLocked: 48,
      pagesEnsured: 24,
      plansCreated: 3,
      plansPreserved: 0,
      systemSettingsAction: 'created',
      superAdminBootstrap: 'created_active',
      demoTenantsSeeded: 0,
    });
    expect(seed2).toMatchObject({
      rolesEnsured: 6,
      permissionsCreatedOrLocked: 48,
      pagesEnsured: 24,
      plansCreated: 0,
      plansPreserved: 3,
      systemSettingsAction: 'preserved',
      superAdminBootstrap: 'already_exists',
      demoTenantsSeeded: 0,
    });

    // Confirm zero demo tenants, invoices, or payments
    const [tenantCount, invoiceCount, paymentCount] = await Promise.all([
      prisma.tenant.count(),
      prisma.invoice.count(),
      prisma.payment.count(),
    ]);
    expect(tenantCount).toBe(0);
    expect(invoiceCount).toBe(0);
    expect(paymentCount).toBe(0);
  }, 30000);

  beforeEach(() => {
    resetAllRateLimiters();
  });

  afterAll(async () => {
    if (prisma) {
      await prisma.$disconnect();
    }
  });

  it('authenticates root Super Admin, sets secure cookies, exposes /auth/me, and rejects invalid/unknown logins', async () => {
    const app = buildTestApp();

    // Unauthenticated request blocked
    const unauthRes = await request(app).get('/api/v1/auth/me');
    expect(unauthRes.status).toBe(401);

    // Unknown user vs wrong password produce uniform 401 INVALID_CREDENTIALS
    const unknownRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'nobody@salonsys.pk', password: 'SomePassword!123' });
    expect(unknownRes.status).toBe(401);
    expect(unknownRes.body.error.code).toBe('INVALID_CREDENTIALS');

    const badPassRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: superAdminEmail, password: 'WrongPassword!123' });
    expect(badPassRes.status).toBe(401);
    expect(badPassRes.body.error.code).toBe('INVALID_CREDENTIALS');

    // Valid login
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'rootadmin', password: superAdminPass });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.success).toBe(true);
    expect(loginRes.body.data.accessToken).toBeTruthy();
    expect(loginRes.body.data.refreshToken).toBeTruthy();
    expect(loginRes.body.data.user.email).toBe(superAdminEmail);
    expect(loginRes.body.data.user.passwordHash).toBeUndefined();
    expect(loginRes.body.data.effectivePermissions.isRootProtectedSuperAdmin).toBe(true);
    expect(loginRes.body.data.effectivePermissions.summary.grantedPageCount).toBe(24);

    const setCookies = loginRes.headers['set-cookie'];
    expect(Array.isArray(setCookies)).toBe(true);
    expect(setCookies.some((c: string) => c.includes('salonsys_refresh_token=') && c.includes('HttpOnly'))).toBe(
      true
    );

    superAdminToken = loginRes.body.data.accessToken;
    superAdminRefreshToken = loginRes.body.data.refreshToken;
    superAdminId = loginRes.body.data.user.id;

    // GET /auth/me succeeds and returns effective permissions without secrets
    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.id).toBe(superAdminId);
    expect(meRes.body.data.effectivePermissions.summary.grantedPageCount).toBe(24);
  });

  it('rotates refresh tokens securely and detects refresh token reuse by revoking all sessions', async () => {
    const app = buildTestApp();

    // Login dedicated session for rotation test
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: superAdminEmail, password: superAdminPass });
    expect(loginRes.status).toBe(200);

    const token1 = loginRes.body.data.refreshToken;
    const access1 = loginRes.body.data.accessToken;

    // Rotate token1 -> token2
    const refreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: token1 });
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.data.refreshToken).not.toBe(token1);
    const access2 = refreshRes.body.data.accessToken;

    // Replay old token1 -> triggers REFRESH_TOKEN_REUSE_DETECTED and revokes access2 too!
    const replayRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: token1 });
    expect(replayRes.status).toBe(401);
    expect(replayRes.body.error.code).toBe('REFRESH_TOKEN_REUSE_DETECTED');

    const revokedCheck = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${access2}`);
    expect(revokedCheck.status).toBe(401);
    expect(revokedCheck.body.error.code).toBe('SESSION_REVOKED');

    // Also verify expired session rejection
    const loginRes2 = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: superAdminEmail, password: superAdminPass });
    superAdminToken = loginRes2.body.data.accessToken;
    superAdminRefreshToken = loginRes2.body.data.refreshToken;
    const tempSid = loginRes2.body.data.session.id;

    // Login one more valid session so superAdminToken stays valid after expiring tempSid
    const freshLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: superAdminEmail, password: superAdminPass });
    superAdminToken = freshLogin.body.data.accessToken;

    await prisma.authSession.update({
      where: { id: tempSid },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });
    const expiredRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${loginRes2.body.data.accessToken}`);
    expect(expiredRes.status).toBe(401);
    expect(expiredRes.body.error.code).toBe('SESSION_EXPIRED');
    void access1;
  });

  it('creates invited user, rejects duplicate user, enforces invitation single-use, and handles forced password change', async () => {
    const app = buildTestApp();

    // Invite a SALES_ONBOARDING staff user
    const createRes = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        name: 'Sana Tariq',
        email: 'sana.tariq@salonsys.pk',
        username: 'stariq',
        roleCode: 'SALES_ONBOARDING',
        department: 'Merchant Acquisition',
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.user.status).toBe('INVITED');
    expect(createRes.body.data.user.passwordHash).toBeUndefined();

    // Duplicate email rejected with 409
    const dupRes = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        name: 'Duplicate User',
        email: 'sana.tariq@salonsys.pk',
        username: 'otheruser',
        roleCode: 'AUDITOR',
        department: 'Audit',
      });
    expect(dupRes.status).toBe(409);

    // Cannot login before invitation accepted
    const preAcceptLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'sana.tariq@salonsys.pk', password: 'SanaPass!2026' });
    expect(preAcceptLogin.status).toBe(401);

    const inviteRecord = capturedInviteTokens.find((t) => t.email === 'sana.tariq@salonsys.pk')!;
    expect(inviteRecord?.inviteToken).toBeTruthy();

    // Accept invitation
    const acceptRes = await request(app)
      .post('/api/v1/auth/accept-invitation')
      .send({ token: inviteRecord.inviteToken, password: 'SanaInit!2026' });
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.data.user.status).toBe('ACTIVE');

    // Invite token cannot be reused
    const reuseInvite = await request(app)
      .post('/api/v1/auth/accept-invitation')
      .send({ token: inviteRecord.inviteToken, password: 'SanaInit!2026' });
    expect(reuseInvite.status).toBe(400);
    expect(reuseInvite.body.error.code).toBe('INVITE_TOKEN_USED');

    // Forced password change user created directly with initialPassword
    const tempUserRes = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        name: 'Temp Ops',
        email: 'temp.ops@salonsys.pk',
        username: 'tempops',
        roleCode: 'AUDITOR',
        department: 'Audit',
        initialPassword: 'TempInit!2026',
        mustChangePassword: true,
      });
    expect(tempUserRes.status).toBe(201);
    expect(tempUserRes.body.data.user.mustChangePassword).toBe(true);

    const tempLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'tempops', password: 'TempInit!2026' });
    expect(tempLogin.status).toBe(200);

    // Blocked from /settings while mustChangePassword=true
    const blockedRes = await request(app)
      .get('/api/v1/settings')
      .set('Authorization', `Bearer ${tempLogin.body.data.accessToken}`);
    expect(blockedRes.status).toBe(403);
    expect(blockedRes.body.error.code).toBe('PASSWORD_CHANGE_REQUIRED');

    // Change password succeeds & revokes existing token
    const cpRes = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${tempLogin.body.data.accessToken}`)
      .send({ currentPassword: 'TempInit!2026', newPassword: 'TempRotated!2026' });
    expect(cpRes.status).toBe(200);
    expect(cpRes.body.data.sessionsRevoked).toBeGreaterThanOrEqual(1);

    const postChangeOldToken = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${tempLogin.body.data.accessToken}`);
    expect(postChangeOldToken.status).toBe(401);

    // Re-login with rotated password now accesses /settings (AUDITOR has ADMIN_SETTINGS.VIEW)
    const tempLogin2 = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'tempops', password: 'TempRotated!2026' });
    const allowedSettings = await request(app)
      .get('/api/v1/settings')
      .set('Authorization', `Bearer ${tempLogin2.body.data.accessToken}`);
    expect(allowedSettings.status).toBe(200);
    expect(allowedSettings.body.data.settings.defaultReceivingAccountId).toBeNull();
  });

  it('enforces dynamic custom per-user page privileges immediately on active sessions and resets cleanly', async () => {
    const app = buildTestApp();

    // Login as Sana (SALES_ONBOARDING — by default has zero ADMINISTRATION permissions)
    const sanaLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'sana.tariq@salonsys.pk', password: 'SanaInit!2026' });
    expect(sanaLogin.status).toBe(200);
    const sanaToken = sanaLogin.body.data.accessToken;
    const sanaId = sanaLogin.body.data.user.id;

    // Denied initially from viewing settings & audit
    const deniedSettings = await request(app)
      .get('/api/v1/settings')
      .set('Authorization', `Bearer ${sanaToken}`);
    expect(deniedSettings.status).toBe(403);

    const deniedAudit = await request(app)
      .get('/api/v1/audit-events')
      .set('Authorization', `Bearer ${sanaToken}`);
    expect(deniedAudit.status).toBe(403);

    // Super Admin grants ONLY ADMIN_SETTINGS.VIEW via custom overrides
    const grantRes = await request(app)
      .put(`/api/v1/users/${sanaId}/privileges`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        mode: 'OVERRIDES',
        overrides: [
          { pageKey: 'ADMIN_SETTINGS', action: 'VIEW', effect: 'ALLOW', reason: 'Read settings' },
        ],
        reason: 'Assign single page view',
      });
    expect(grantRes.status).toBe(200);
    expect(grantRes.body.data.user.hasCustomPermissions).toBe(true);

    // Immediate enforcement on existing session WITHOUT re-login: /settings allowed, /audit-events & PUT /settings still denied!
    const allowedNow = await request(app)
      .get('/api/v1/settings')
      .set('Authorization', `Bearer ${sanaToken}`);
    expect(allowedNow.status).toBe(200);

    const stillDeniedPut = await request(app)
      .put('/api/v1/settings')
      .set('Authorization', `Bearer ${sanaToken}`)
      .send({ reason: 'Should fail' });
    expect(stillDeniedPut.status).toBe(403);

    const stillDeniedAudit = await request(app)
      .get('/api/v1/audit-events')
      .set('Authorization', `Bearer ${sanaToken}`);
    expect(stillDeniedAudit.status).toBe(403);

    // Duplicate override pair rejected
    const dupOverride = await request(app)
      .put(`/api/v1/users/${sanaId}/privileges`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        mode: 'OVERRIDES',
        overrides: [
          { pageKey: 'ADMIN_SETTINGS', action: 'VIEW', effect: 'ALLOW' },
          { pageKey: 'ADMIN_SETTINGS', action: 'VIEW', effect: 'DENY' },
        ],
      });
    expect(dupOverride.status).toBe(400);
    expect(dupOverride.body.error.code).toBe('DUPLICATE_PERMISSION_ASSIGNMENT');

    // Reset to role defaults -> immediately revokes ADMIN_SETTINGS.VIEW on active session
    const resetRes = await request(app)
      .post(`/api/v1/users/${sanaId}/privileges/reset`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ reason: 'Revert to role default' });
    expect(resetRes.status).toBe(200);
    expect(resetRes.body.data.user.hasCustomPermissions).toBe(false);

    const revokedImmediately = await request(app)
      .get('/api/v1/settings')
      .set('Authorization', `Bearer ${sanaToken}`);
    expect(revokedImmediately.status).toBe(403);

    // Check permission history recorded both USER_PERMISSIONS_UPDATED & USER_PERMISSIONS_RESET
    const histRes = await request(app)
      .get(`/api/v1/users/${sanaId}/permission-history`)
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(histRes.status).toBe(200);
    expect(histRes.body.data.items.length).toBeGreaterThanOrEqual(2);
  });

  it('enforces Protected Super Admin, role lock, mass assignment block, delegation ceiling, and deactivation session revocation', async () => {
    const app = buildTestApp();

    // Create ADMIN user
    const adminCreate = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        name: 'Bilal Admin',
        email: 'bilal@salonsys.pk',
        username: 'bilaladmin',
        roleCode: 'ADMIN',
        department: 'Engineering',
        initialPassword: 'AdminPass!2026',
        mustChangePassword: false,
      });
    expect(adminCreate.status).toBe(201);
    const bilalId = adminCreate.body.data.user.id;

    const bilalLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'bilaladmin', password: 'AdminPass!2026' });
    const bilalToken = bilalLogin.body.data.accessToken;

    // 1. ADMIN cannot create SUPER_ADMIN
    const createSaByAdmin = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${bilalToken}`)
      .send({
        name: 'Rogue SA',
        email: 'rogue@salonsys.pk',
        username: 'roguesa',
        roleCode: 'SUPER_ADMIN',
        department: 'Ops',
      });
    expect(createSaByAdmin.status).toBe(403);

    // 2. ADMIN cannot modify or deactivate Protected Super Admin or revoke SA sessions
    const editSaByAdmin = await request(app)
      .patch(`/api/v1/users/${superAdminId}`)
      .set('Authorization', `Bearer ${bilalToken}`)
      .send({ name: 'Hijacked' });
    expect(editSaByAdmin.status).toBe(403);

    const deactSaByAdmin = await request(app)
      .post(`/api/v1/users/${superAdminId}/deactivate`)
      .set('Authorization', `Bearer ${bilalToken}`)
      .send({ status: 'DEACTIVATED', reason: 'Attempted lockout' });
    expect(deactSaByAdmin.status).toBe(403);

    const saSessionsByAdmin = await request(app)
      .get(`/api/v1/users/${superAdminId}/sessions`)
      .set('Authorization', `Bearer ${bilalToken}`);
    expect(saSessionsByAdmin.status).toBe(403);

    // 3. Even SUPER_ADMIN cannot deactivate root protected account
    const deactProtectedRoot = await request(app)
      .post(`/api/v1/users/${superAdminId}/deactivate`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ status: 'DEACTIVATED', reason: 'Self test' });
    expect(deactProtectedRoot.status).toBe(403);
    expect(deactProtectedRoot.body.error.code).toBe('PROTECTED_ACCOUNT_LOCKED');

    // 4. SUPER_ADMIN role matrix is locked against edits
    const editSaRole = await request(app)
      .put('/api/v1/roles/SUPER_ADMIN/permissions')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        permissions: Object.fromEntries(
          [
            'PLATFORM_OVERVIEW',
            'SALON_CLIENTS',
            'PLANS_CATALOGUE',
            'BILLING_COLLECTIONS',
            'FINANCE_ACCOUNTS',
            'HOSTING_DOMAINS',
            'BUSINESS_REPORTS',
            'ADMINISTRATION',
          ].map((m) => [
            m,
            {
              canView: true,
              canCreate: false,
              canEdit: false,
              canApprove: false,
              canRefund: false,
              canExport: false,
              canSettings: false,
            },
          ])
        ),
      });
    expect(editSaRole.status).toBe(403);
    expect(editSaRole.body.error.code).toBe('PROTECTED_ROLE_LOCKED');

    // 5. Mass assignment protection: attempting to inject isProtected on PATCH /users/:id fails Zod .strict() validation (400)
    const massAssign = await request(app)
      .patch(`/api/v1/users/${bilalId}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ name: 'Bilal Valid', isProtected: true });
    expect(massAssign.status).toBe(400);

    // 6. Delegation ceiling: ADMIN (who lacks SALON_CLIENTS.refund / REPORTS.create -> try GRANTING a role or permission ADMIN lacks, e.g. CLIENT_LEDGERS.REFUND because ADMIN has FINANCE_ACCOUNTS.canRefund = false)
    const usersList = await request(app)
      .get('/api/v1/users?search=Sana&role=SALES_ONBOARDING')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(usersList.status).toBe(200);
    expect(usersList.body.data.items.length).toBe(1);
    const sanaId = usersList.body.data.items[0].id;

    const escalationTry = await request(app)
      .put(`/api/v1/users/${sanaId}/privileges`)
      .set('Authorization', `Bearer ${bilalToken}`)
      .send({
        mode: 'OVERRIDES',
        overrides: [{ pageKey: 'FINANCE_CLIENT_LEDGERS', action: 'REFUND', effect: 'ALLOW' }],
      });
    expect(escalationTry.status).toBe(403);
    expect(escalationTry.body.error.code).toBe('PRIVILEGE_ESCALATION_DENIED');

    // 7. Deactivate Bilal -> active session rejected immediately with 403 ACCOUNT_INACTIVE & login fails with 403
    const deactBilal = await request(app)
      .post(`/api/v1/users/${bilalId}/deactivate`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ status: 'DEACTIVATED', reason: 'Offboarded test' });
    expect(deactBilal.status).toBe(200);
    expect(deactBilal.body.data.sessionsRevoked).toBeGreaterThanOrEqual(1);

    const bilalPostDeactMe = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${bilalToken}`);
    expect(bilalPostDeactMe.status).toBe(401); // session revoked at DB layer

    const bilalRelogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'bilaladmin', password: 'AdminPass!2026' });
    expect(bilalRelogin.status).toBe(403);
    expect(bilalRelogin.body.error.code).toBe('ACCOUNT_INACTIVE');
  });

  it('handles password reset enumeration resistance, single-use/expiry checks, settings validation, audit query, and DB constraints', async () => {
    const app = buildTestApp();

    // Forgot password unknown email returns identical 200 without leaking existence
    const unknownReset = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'doesnotexist@salonsys.pk' });
    expect(unknownReset.status).toBe(200);

    // Active user forgot password dispatches single-use token
    const validForgot = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'sana.tariq@salonsys.pk' });
    expect(validForgot.status).toBe(200);
    const resetEntry = capturedResetTokens.find((r) => r.email === 'sana.tariq@salonsys.pk')!;
    expect(resetEntry?.resetToken).toBeTruthy();

    // Invalid reset token rejected
    const badReset = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token: 'invalid_token_value_123456', newPassword: 'SanaReset!2026' });
    expect(badReset.status).toBe(400);

    // Valid reset completes & invalidates reuse
    const okReset = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token: resetEntry.resetToken, newPassword: 'SanaReset!2026' });
    expect(okReset.status).toBe(200);

    const reuseReset = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token: resetEntry.resetToken, newPassword: 'SanaReset2!2026' });
    expect(reuseReset.status).toBe(400);
    expect(reuseReset.body.error.code).toBe('RESET_TOKEN_USED');

    // Settings update & nonexistent payment account guard
    const badAccountUpdate = await request(app)
      .put('/api/v1/settings')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ defaultReceivingAccountId: '00000000-0000-0000-0000-000000000099' });
    expect(badAccountUpdate.status).toBe(400);

    const okSettingsUpdate = await request(app)
      .put('/api/v1/settings')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        companyProfile: { phone: '+92 51 9990000' },
        reason: 'Verify audit & update',
      });
    expect(okSettingsUpdate.status).toBe(200);
    expect(okSettingsUpdate.body.data.settings.defaultReceivingAccountId).toBeNull();

    // Audit events endpoint returns redacted records
    const auditRes = await request(app)
      .get('/api/v1/audit-events?page=1&pageSize=20')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.data.items.length).toBeGreaterThan(5);
    const serializedAudit = JSON.stringify(auditRes.body);
    expect(serializedAudit).not.toContain(superAdminPass);
    expect(serializedAudit).not.toContain('SanaReset!2026');

    // Registry endpoint exposes 8 modules & 24 pages
    const regRes = await request(app)
      .get('/api/v1/permissions/registry')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(regRes.status).toBe(200);
    expect(regRes.body.data.totalModules).toBe(8);
    expect(regRes.body.data.totalPages).toBe(24);

    // Live PostgreSQL rollback + uniqueness/FK constraint checks
    await expect(
      prisma.$transaction(async (tx) => {
        const anyPage = await tx.pagePermissionDefinition.findFirstOrThrow();
        const sana = await tx.portalUser.findUniqueOrThrow({
          where: { email: 'sana.tariq@salonsys.pk' },
        });
        await tx.userPagePermissionOverride.create({
          data: {
            userId: sana.id,
            pageDefinitionId: anyPage.id,
            pageKey: anyPage.pageKey,
            action: 'VIEW',
            effect: 'ALLOW',
          },
        });
        // Second identical (userId, pageKey, action) MUST trigger PostgreSQL unique constraint!
        await tx.userPagePermissionOverride.create({
          data: {
            userId: sana.id,
            pageDefinitionId: anyPage.id,
            pageKey: anyPage.pageKey,
            action: 'VIEW',
            effect: 'DENY',
          },
        });
      })
    ).rejects.toThrow();

    // Verify health endpoint live DB returns HTTP 200
    const healthRes = await request(app).get('/api/v1/health/database');
    expect(healthRes.status).toBe(200);
    expect(healthRes.body.database.connected).toBe(true);
    const configuredDbPassword = testDbUrl ? new URL(testDbUrl).password : '';
    if (configuredDbPassword) {
      expect(healthRes.body.database.target).not.toContain(configuredDbPassword);
    }
  });

  it('enforces authentication rate limiting on excessive failed login attempts', async () => {
    const app = buildTestApp();
    process.env.AUTH_RATE_LIMIT_MAX_ATTEMPTS = '3';
    resetEnvCache();
    const rateLimitedApp = createApp({ prisma });

    for (let i = 0; i < 3; i += 1) {
      const r = await request(rateLimitedApp)
        .post('/api/v1/auth/login')
        .send({ identifier: 'nobody@salonsys.pk', password: 'BadPassword!1' });
      expect(r.status).toBe(401);
    }

    const blocked = await request(rateLimitedApp)
      .post('/api/v1/auth/login')
      .send({ identifier: 'nobody@salonsys.pk', password: 'BadPassword!1' });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMITED');
    void app;
  });
});
