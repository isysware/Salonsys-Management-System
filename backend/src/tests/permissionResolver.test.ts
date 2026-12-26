import { describe, it, expect } from 'vitest';
import type { ModulePermissionKey, PortalRole } from '@prisma/client';
import { BASELINE_ROLES } from '../config/baselineConfig.js';
import {
  hashPassword,
  validatePasswordStrength,
  verifyPassword,
} from '../lib/security.js';
import { redactAuditDetails } from '../modules/audit/audit.service.js';
import { PORTAL_PAGE_REGISTRY } from '../modules/rbac/pageRegistry.js';
import {
  assertCanManageTargetUser,
  assertDelegationWithinActorScope,
  hasEffectivePagePermission,
  resolveEffectiveUserPermissions,
  type ResolvableUserContext,
} from '../modules/rbac/permissionResolver.js';

function buildRolePermissions(roleCode: PortalRole) {
  const def = BASELINE_ROLES.find((r) => r.code === roleCode)!;
  return (Object.entries(def.permissions) as Array<
    [
      ModulePermissionKey,
      {
        canView: boolean;
        canCreate: boolean;
        canEdit: boolean;
        canApprove: boolean;
        canRefund: boolean;
        canExport: boolean;
        canSettings: boolean;
      },
    ]
  >).map(([module, flags]) => ({ module, ...flags }));
}

function makeUserContext(
  roleCode: PortalRole,
  overrides: ResolvableUserContext['permissionOverrides'] = [],
  opts: { id?: string; status?: ResolvableUserContext['status']; isProtected?: boolean } = {}
): ResolvableUserContext {
  return {
    id: opts.id ?? 'user-1',
    status: opts.status ?? 'ACTIVE',
    isProtected: opts.isProtected ?? false,
    hasCustomPermissions: overrides.length > 0,
    role: {
      code: roleCode,
      isSystemLocked: roleCode === 'SUPER_ADMIN',
      permissions: buildRolePermissions(roleCode),
    },
    permissionOverrides: overrides,
  };
}

describe('Central Page Permission Registry & Effective Permission Resolver', () => {
  it('registers all 24 active SaaS portal pages without archived accounting pages or financial DELETE', () => {
    expect(PORTAL_PAGE_REGISTRY.length).toBe(24);
    const keys = new Set(PORTAL_PAGE_REGISTRY.map((p) => p.pageKey));
    expect(keys.size).toBe(24);

    for (const page of PORTAL_PAGE_REGISTRY) {
      expect(page.routePath).not.toMatch(/expenses|chart-of-accounts|general-ledger|trial-balance|profit-loss|balance-sheet|cash-flow/);
      expect((page.supportedActions as readonly string[])).not.toContain('DELETE');
    }
  });

  it('denies all permissions immediately for INVITED, DEACTIVATED, or RESTRICTED accounts', () => {
    for (const status of ['INVITED', 'DEACTIVATED', 'RESTRICTED'] as const) {
      const resolved = resolveEffectiveUserPermissions(
        makeUserContext('SUPER_ADMIN', [], { status, isProtected: true })
      );
      expect(resolved.statusAllowed).toBe(false);
      expect(resolved.summary.grantedPageCount).toBe(0);
      expect(hasEffectivePagePermission(resolved, 'OVERVIEW_DASHBOARD', 'VIEW')).toBe(false);
      expect(hasEffectivePagePermission(resolved, 'ADMIN_USERS', 'VIEW')).toBe(false);
    }
  });

  it('enforces exact baseline semantics across AUDITOR, SUPPORT_SPECIALIST, SALES_ONBOARDING, and BILLING_FINANCE', () => {
    const auditor = resolveEffectiveUserPermissions(makeUserContext('AUDITOR'));
    expect(hasEffectivePagePermission(auditor, 'ADMIN_AUDIT', 'VIEW')).toBe(true);
    expect(hasEffectivePagePermission(auditor, 'ADMIN_AUDIT', 'EXPORT')).toBe(true);
    expect(hasEffectivePagePermission(auditor, 'ADMIN_USERS', 'CREATE')).toBe(false);
    expect(hasEffectivePagePermission(auditor, 'BILLING_INVOICES', 'RECEIVE_PAYMENT')).toBe(false);
    expect(hasEffectivePagePermission(auditor, 'BILLING_INVOICES', 'REFUND')).toBe(false);

    const support = resolveEffectiveUserPermissions(makeUserContext('SUPPORT_SPECIALIST'));
    expect(hasEffectivePagePermission(support, 'BILLING_PAYMENT_PROOFS', 'APPROVE')).toBe(true);
    expect(hasEffectivePagePermission(support, 'BILLING_INVOICES', 'RECEIVE_PAYMENT')).toBe(false);
    expect(hasEffectivePagePermission(support, 'BILLING_INVOICES', 'REFUND')).toBe(false);
    expect(hasEffectivePagePermission(support, 'ADMIN_USERS', 'VIEW')).toBe(false);

    const billing = resolveEffectiveUserPermissions(makeUserContext('BILLING_FINANCE'));
    expect(hasEffectivePagePermission(billing, 'BILLING_INVOICES', 'RECEIVE_PAYMENT')).toBe(true);
    expect(hasEffectivePagePermission(billing, 'BILLING_INVOICES', 'REVERSE_TRANSACTION')).toBe(true);
    expect(hasEffectivePagePermission(billing, 'BILLING_INVOICES', 'REFUND')).toBe(true);
    expect(hasEffectivePagePermission(billing, 'ADMIN_SETTINGS', 'VIEW')).toBe(false);
  });

  it('applies deterministic precedence: explicit DENY overrides ALLOW and role defaults, and VIEW gates page actions', () => {
    const ctx = makeUserContext('BILLING_FINANCE', [
      // Grant single selected report & infrastructure page
      { pageKey: 'INFRASTRUCTURE_CENTER', action: 'VIEW', effect: 'ALLOW', reason: 'Temp DNS check' },
      // Explicit DENY on refund despite BILLING_FINANCE role having canRefund=true
      { pageKey: 'BILLING_INVOICES', action: 'REFUND', effect: 'DENY', reason: 'Restricted clerk' },
      // Even if ALLOW also somehow existed in memory, DENY wins
      { pageKey: 'BILLING_INVOICES', action: 'REFUND', effect: 'ALLOW', reason: 'Ignored' },
      // Denying VIEW on FIN_PAYMENT_ACCOUNTS blocks RECEIVE/EDIT/MANAGE actions too
      { pageKey: 'FINANCE_PAYMENT_ACCOUNTS', action: 'VIEW', effect: 'DENY', reason: 'Hidden' },
      { pageKey: 'FINANCE_PAYMENT_ACCOUNTS', action: 'MANAGE', effect: 'ALLOW', reason: 'Blocked by VIEW deny' },
    ]);

    const resolved = resolveEffectiveUserPermissions(ctx);
    expect(hasEffectivePagePermission(resolved, 'INFRASTRUCTURE_CENTER', 'VIEW')).toBe(true);
    expect(hasEffectivePagePermission(resolved, 'INFRASTRUCTURE_CENTER', 'EDIT')).toBe(false);
    expect(hasEffectivePagePermission(resolved, 'BILLING_INVOICES', 'RECEIVE_PAYMENT')).toBe(true);
    expect(hasEffectivePagePermission(resolved, 'BILLING_INVOICES', 'REFUND')).toBe(false);
    expect(hasEffectivePagePermission(resolved, 'FINANCE_PAYMENT_ACCOUNTS', 'VIEW')).toBe(false);
    expect(hasEffectivePagePermission(resolved, 'FINANCE_PAYMENT_ACCOUNTS', 'MANAGE')).toBe(false);
  });

  it('enforces protected Super Admin, last-active-SA lockout, self-modification, and delegation ceiling guards', () => {
    const adminEffective = resolveEffectiveUserPermissions(makeUserContext('ADMIN', [], { id: 'adm-1' }));
    const superEffective = resolveEffectiveUserPermissions(
      makeUserContext('SUPER_ADMIN', [], { id: 'sa-1', isProtected: true })
    );

    const protectedTarget = {
      id: 'sa-1',
      roleCode: 'SUPER_ADMIN' as const,
      status: 'ACTIVE' as const,
      isProtected: true,
    };

    // ADMIN cannot modify/deactivate/manage sessions of SUPER_ADMIN
    expect(() =>
      assertCanManageTargetUser(
        {
          userId: 'adm-1',
          roleCode: 'ADMIN',
          isProtected: false,
          effectivePermissions: adminEffective,
        },
        protectedTarget,
        1,
        'UPDATE_PROFILE'
      )
    ).toThrow(/Protected Super Admin/);

    // Even SUPER_ADMIN cannot deactivate root protected account or last active SA
    expect(() =>
      assertCanManageTargetUser(
        {
          userId: 'sa-1',
          roleCode: 'SUPER_ADMIN',
          isProtected: true,
          effectivePermissions: superEffective,
        },
        protectedTarget,
        1,
        'DEACTIVATE'
      )
    ).toThrow(/permanently protected/);

    // ADMIN cannot grant BILLING_INVOICES.REFUND to another user if they lack or try something they don't hold (e.g. ADMIN lacks SALON_CLIENTS.REFUND or say ADMIN with DENY on BILLING_INVOICES.REFUND)
    const restrictedAdmin = resolveEffectiveUserPermissions(
      makeUserContext(
        'ADMIN',
        [{ pageKey: 'BILLING_INVOICES', action: 'REFUND', effect: 'DENY', reason: 'Scoped' }],
        { id: 'adm-2' }
      )
    );
    expect(() =>
      assertDelegationWithinActorScope(restrictedAdmin, [
        { pageKey: 'BILLING_INVOICES', action: 'REFUND' },
      ])
    ).toThrow(/Delegation denied/);
  });

  it('validates Argon2id hashing, password strength, and deep audit secret redaction', async () => {
    expect(validatePasswordStrength('weak').valid).toBe(false);
    expect(validatePasswordStrength('StrongPass!2026').valid).toBe(true);

    const hash = await hashPassword('StrongPass!2026');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(await verifyPassword(hash, 'StrongPass!2026')).toBe(true);
    expect(await verifyPassword(hash, 'WrongPass!2026')).toBe(false);

    const redacted = redactAuditDetails({
      email: 'user@salonsys.pk',
      password: 'plaintextSecret',
      nested: { refreshToken: 'abc123', tokenHash: 'deadbeef', okField: 'visible' },
    }) as Record<string, unknown>;

    expect(redacted.email).toBe('user@salonsys.pk');
    expect(redacted.password).toBe('[REDACTED]');
    expect((redacted.nested as Record<string, unknown>).refreshToken).toBe('[REDACTED]');
    expect((redacted.nested as Record<string, unknown>).tokenHash).toBe('[REDACTED]');
    expect((redacted.nested as Record<string, unknown>).okField).toBe('visible');
  });
});
