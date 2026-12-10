import { describe, it, expect } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { runBaselineSeed } from '../../prisma/seed.js';

function createMockPrisma() {
  const roles = new Map<string, { id: string; code: string; isSystemLocked: boolean }>();
  const rolePermissions = new Map<string, Record<string, unknown>>();
  const pageDefinitions = new Map<string, Record<string, unknown>>();
  const plans = new Map<string, Record<string, unknown>>();
  const portalUsers: Array<Record<string, unknown>> = [];
  const invitations: Array<Record<string, unknown>> = [];
  let systemSettings: Record<string, unknown> | null = null;
  let seq = 1;
  const nextId = (prefix: string) => `${prefix}-${seq++}`;

  const client = {
    role: {
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: { code: string };
        create: { code: string; isSystemLocked: boolean };
        update: { isSystemLocked?: boolean };
      }) => {
        const existing = roles.get(where.code);
        if (existing) {
          if (update.isSystemLocked !== undefined) {
            existing.isSystemLocked = update.isSystemLocked;
          }
          return existing;
        }
        const created = { id: nextId('role'), code: create.code, isSystemLocked: create.isSystemLocked };
        roles.set(create.code, created);
        return created;
      },
    },
    rolePermission: {
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: { roleId_module: { roleId: string; module: string } };
        create: Record<string, unknown>;
        update: Record<string, unknown>;
      }) => {
        const key = `${where.roleId_module.roleId}:${where.roleId_module.module}`;
        const existing = rolePermissions.get(key);
        if (existing) {
          if (Object.keys(update).length > 0) {
            Object.assign(existing, update);
          }
          return existing;
        }
        const created = { id: nextId('rp'), ...create };
        rolePermissions.set(key, created);
        return created;
      },
    },
    pagePermissionDefinition: {
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: { pageKey: string };
        create: Record<string, unknown>;
        update: Record<string, unknown>;
      }) => {
        const existing = pageDefinitions.get(where.pageKey);
        if (existing) {
          Object.assign(existing, update);
          return existing;
        }
        const created = { id: nextId('page'), ...create };
        pageDefinitions.set(where.pageKey, created);
        return created;
      },
    },
    systemSettings: {
      findUnique: async () => systemSettings,
      create: async ({ data }: { data: Record<string, unknown> }) => {
        systemSettings = { id: nextId('set'), ...data };
        return systemSettings;
      },
    },
    plan: {
      findUnique: async ({ where }: { where: { code: string } }) => plans.get(where.code) || null,
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const p = { id: nextId('plan'), ...data };
        plans.set(String(data.code), p);
        return p;
      },
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        for (const p of plans.values()) {
          if (p.id === where.id) Object.assign(p, data);
        }
      },
    },
    planVersion: {
      create: async ({ data }: { data: Record<string, unknown> }) => ({ id: nextId('pv'), ...data }),
    },
    planFeatureEntitlement: {
      createMany: async () => ({ count: 0 }),
    },
    planUsageQuota: {
      create: async ({ data }: { data: Record<string, unknown> }) => ({ id: nextId('q'), ...data }),
    },
    planPublicationLog: {
      create: async ({ data }: { data: Record<string, unknown> }) => ({ id: nextId('plog'), ...data }),
    },
    portalUser: {
      findFirst: async () => portalUsers.find((u) => u.isProtected === true) || null,
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const u = { id: nextId('usr'), ...data };
        portalUsers.push(u);
        return u;
      },
    },
    userInvitation: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const inv = { id: nextId('inv'), ...data };
        invitations.push(inv);
        return inv;
      },
    },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>): Promise<T> => fn(client),
  };

  return {
    prisma: client as unknown as PrismaClient,
    store: {
      roles,
      rolePermissions,
      pageDefinitions,
      plans,
      portalUsers,
      invitations,
      getSettings: () => systemSettings,
    },
  };
}

describe('Repeatable Baseline Seed Logic Verification', () => {
  it('seeds 6 roles, 48 permission rows, default settings, 3 approved plans, and ZERO demo salons', async () => {
    const { prisma, store } = createMockPrisma();

    const summary1 = await runBaselineSeed(prisma, {});
    expect(summary1).toEqual({
      rolesEnsured: 6,
      permissionsCreatedOrLocked: 48,
      pagesEnsured: 24,
      plansCreated: 3,
      plansPreserved: 0,
      systemSettingsAction: 'created',
      superAdminBootstrap: 'skipped_unconfigured',
      demoTenantsSeeded: 0,
    });
    expect(store.roles.size).toBe(6);
    expect(store.rolePermissions.size).toBe(48);
    expect(store.pageDefinitions.size).toBe(24);
    expect(store.plans.size).toBe(3);
    expect(store.getSettings()?.defaultReceivingAccountId).toBeNull();
    expect(store.portalUsers.length).toBe(0);

    // Repeatability check: does not duplicate or overwrite existing plans/settings
    const summary2 = await runBaselineSeed(prisma, {});
    expect(summary2.plansCreated).toBe(0);
    expect(summary2.plansPreserved).toBe(3);
    expect(summary2.systemSettingsAction).toBe('preserved');
  });

  it('rejects plaintext bootstrap passwords and supports secure invite-only protected Super Admin setup', async () => {
    const { prisma, store } = createMockPrisma();

    await expect(
      runBaselineSeed(prisma, {
        email: 'admin@salonsys.pk',
        username: 'superadmin',
        passwordHash: 'PlainTextPassword123!',
      })
    ).rejects.toThrow(/Plaintext credentials are forbidden/);

    const inviteSummary = await runBaselineSeed(prisma, {
      email: 'root@salonsys.pk',
      username: 'rootadmin',
      name: 'Root Governor',
      inviteOnly: 'true',
    });

    expect(inviteSummary.superAdminBootstrap).toBe('created_invited');
    expect(store.portalUsers.length).toBe(1);
    expect(store.portalUsers[0]?.isProtected).toBe(true);
    expect(store.portalUsers[0]?.status).toBe('INVITED');
    expect(store.portalUsers[0]?.passwordHash).toBeNull();
    expect(store.invitations.length).toBe(1);
    expect(store.invitations[0]?.tokenHash).toMatch(/^[a-f0-9]{64}$/);
  });
});
