import type {
  ModulePermissionKey,
  PermissionActionKey,
  PortalRole,
  Prisma,
  PrismaClient,
} from '@prisma/client';
import { ForbiddenError, NotFoundError } from '../../lib/errors.js';
import { BASELINE_ROLES } from '../../config/baselineConfig.js';
import type { AuthenticatedActorContext } from '../../types/express.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import { ACTION_LABELS, MODULE_DISPLAY_META } from './pageRegistry.js';

export type ModulePermissionInputMap = Record<
  ModulePermissionKey,
  {
    canView: boolean;
    canCreate: boolean;
    canEdit: boolean;
    canApprove: boolean;
    canRefund: boolean;
    canExport: boolean;
    canSettings: boolean;
  }
>;

const MODULE_PERMISSION_FLAG_KEYS = [
  'canView',
  'canCreate',
  'canEdit',
  'canApprove',
  'canRefund',
  'canExport',
  'canSettings',
] as const;

export async function listRolesWithPermissions(prisma: PrismaClient) {
  const [roles, userCounts] = await Promise.all([
    prisma.role.findMany({
      include: {
        permissions: {
          orderBy: { module: 'asc' },
        },
      },
      orderBy: { code: 'asc' },
    }),
    prisma.portalUser.groupBy({
      by: ['roleId'],
      _count: { id: true },
    }),
  ]);

  const countByRoleId = new Map(userCounts.map((c) => [c.roleId, c._count.id]));

  return roles.map((role) => ({
    id: role.id,
    code: role.code,
    displayName: role.displayName,
    description: role.description,
    isSystemLocked: role.isSystemLocked,
    assignedUserCount: countByRoleId.get(role.id) ?? 0,
    permissions: role.permissions.map((p) => ({
      module: p.module,
      canView: p.canView,
      canCreate: p.canCreate,
      canEdit: p.canEdit,
      canApprove: p.canApprove,
      canRefund: p.canRefund,
      canExport: p.canExport,
      canSettings: p.canSettings,
      updatedAt: p.updatedAt.toISOString(),
    })),
  }));
}

export async function updateRolePermissions(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  roleCode: PortalRole,
  nextPermissions: ModulePermissionInputMap,
  reason?: string
) {
  const targetRole = await prisma.role.findUnique({
    where: { code: roleCode },
    include: { permissions: true },
  });

  if (!targetRole) {
    throw new NotFoundError(`Role '${roleCode}' was not found.`, 'ROLE_NOT_FOUND');
  }

  if (targetRole.isSystemLocked || targetRole.code === 'SUPER_ADMIN') {
    throw new ForbiddenError(
      'System-locked SUPER_ADMIN role permissions cannot be modified.',
      'PROTECTED_ROLE_LOCKED'
    );
  }

  // Non-SUPER_ADMIN cannot alter ADMIN role permissions or escalate beyond own module permissions
  if (actor.roleCode !== 'SUPER_ADMIN') {
    if (targetRole.code === 'ADMIN') {
      throw new ForbiddenError(
        'Only a Super Administrator can modify System Administrator role permissions.',
        'PROTECTED_ROLE_MODIFICATION_DENIED'
      );
    }

    for (const [moduleKey, flags] of Object.entries(nextPermissions) as Array<
      [ModulePermissionKey, ModulePermissionInputMap[ModulePermissionKey]]
    >) {
      const actorModuleFlags = actor.effectivePermissions.modulePermissions[moduleKey];
      for (const flagKey of MODULE_PERMISSION_FLAG_KEYS) {
        if (flags[flagKey] && !actorModuleFlags?.[flagKey]) {
          throw new ForbiddenError(
            `Delegation denied: cannot grant '${moduleKey}.${flagKey}' beyond your own privileges.`,
            'PRIVILEGE_ESCALATION_DENIED'
          );
        }
      }
    }
  }

  const beforeSnapshot = Object.fromEntries(
    targetRole.permissions.map((p) => [
      p.module,
      {
        canView: p.canView,
        canCreate: p.canCreate,
        canEdit: p.canEdit,
        canApprove: p.canApprove,
        canRefund: p.canRefund,
        canExport: p.canExport,
        canSettings: p.canSettings,
      },
    ])
  );

  const updatedRole = await prisma.$transaction(async (tx) => {
    for (const [moduleKey, flags] of Object.entries(nextPermissions) as Array<
      [ModulePermissionKey, ModulePermissionInputMap[ModulePermissionKey]]
    >) {
      await tx.rolePermission.upsert({
        where: {
          roleId_module: {
            roleId: targetRole.id,
            module: moduleKey,
          },
        },
        create: {
          roleId: targetRole.id,
          module: moduleKey,
          ...flags,
          updatedById: actor.userId,
        },
        update: {
          ...flags,
          updatedById: actor.userId,
        },
      });
    }

    // Bump permissionsVersion on all users assigned to this role for immediate enforcement
    await tx.portalUser.updateMany({
      where: { roleId: targetRole.id },
      data: { permissionsVersion: { increment: 1 } },
    });

    await tx.permissionAuditHistory.create({
      data: {
        targetRoleId: targetRole.id,
        actorId: actor.userId,
        actorName: actor.name,
        actorRole: actor.roleCode,
        action: 'ROLE_PERMISSIONS_UPDATED',
        beforeSnapshot: beforeSnapshot as Prisma.InputJsonValue,
        afterSnapshot: nextPermissions as Prisma.InputJsonValue,
        reason: reason ?? null,
        correlationId: actor.correlationId,
      },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'UPDATE_ROLE_PERMISSIONS',
      entity: 'Role',
      entityId: targetRole.id,
      eventType: 'security',
      details: {
        roleCode: targetRole.code,
        reason: reason ?? null,
        before: beforeSnapshot,
        after: nextPermissions,
      },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return tx.role.findUniqueOrThrow({
      where: { id: targetRole.id },
      include: { permissions: { orderBy: { module: 'asc' } } },
    });
  });

  return {
    id: updatedRole.id,
    code: updatedRole.code,
    displayName: updatedRole.displayName,
    description: updatedRole.description,
    isSystemLocked: updatedRole.isSystemLocked,
    permissions: updatedRole.permissions,
  };
}

export async function resetRolePermissionsToBaseline(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  roleCode: PortalRole,
  reason?: string
) {
  const baseline = BASELINE_ROLES.find((r) => r.code === roleCode);
  if (!baseline) {
    throw new NotFoundError(`Role '${roleCode}' was not found.`, 'ROLE_NOT_FOUND');
  }
  if (baseline.isSystemLocked || baseline.code === 'SUPER_ADMIN') {
    throw new ForbiddenError(
      'System-locked SUPER_ADMIN role permissions cannot be reset or modified.',
      'PROTECTED_ROLE_LOCKED'
    );
  }
  if (actor.roleCode !== 'SUPER_ADMIN' && roleCode === 'ADMIN') {
    throw new ForbiddenError(
      'Only a Super Administrator can reset System Administrator role permissions.',
      'PROTECTED_ROLE_MODIFICATION_DENIED'
    );
  }

  return updateRolePermissions(
    prisma,
    actor,
    roleCode,
    baseline.permissions as ModulePermissionInputMap,
    reason || `Reset ${roleCode} permissions to baseline defaults`
  );
}

export async function getPermissionCatalogAndRegistry(prisma: PrismaClient) {
  const pageDefinitions = await prisma.pagePermissionDefinition.findMany({
    orderBy: [{ navOrder: 'asc' }],
  });

  const modules = (Object.keys(MODULE_DISPLAY_META) as ModulePermissionKey[])
    .sort((a, b) => MODULE_DISPLAY_META[a].order - MODULE_DISPLAY_META[b].order)
    .map((moduleKey) => {
      const meta = MODULE_DISPLAY_META[moduleKey];
      const pages = pageDefinitions.filter((p) => p.module === moduleKey);
      const submodulesMap = new Map<string, typeof pages>();

      for (const p of pages) {
        const list = submodulesMap.get(p.submodule) ?? [];
        list.push(p);
        submodulesMap.set(p.submodule, list);
      }

      return {
        module: moduleKey,
        label: meta.label,
        navGroupId: meta.navGroupId,
        description: meta.description,
        submodules: Array.from(submodulesMap.entries()).map(([submodule, subPages]) => ({
          submodule,
          pages: subPages.map((p) => ({
            id: p.id,
            pageKey: p.pageKey,
            displayName: p.displayName,
            description: p.description,
            routePath: p.routePath,
            parentPageKey: p.parentPageKey,
            capabilityKeys: p.capabilityKeys,
            supportedActions: p.supportedActions,
            navOrder: p.navOrder,
            showInSidebar: p.showInSidebar,
            isProtected: p.isProtected,
          })),
        })),
      };
    });

  return {
    modules,
    actions: (Object.keys(ACTION_LABELS) as PermissionActionKey[]).map((key) => ({
      key,
      label: ACTION_LABELS[key],
    })),
    totalModules: modules.length,
    totalPages: pageDefinitions.length,
  };
}

export async function listPermissionAuditHistory(
  prisma: PrismaClient,
  query: { page: number; pageSize: number; targetUserId?: string; targetRoleId?: string }
) {
  const where: Prisma.PermissionAuditHistoryWhereInput = {};
  if (query.targetUserId) where.targetUserId = query.targetUserId;
  if (query.targetRoleId) where.targetRoleId = query.targetRoleId;

  const skip = (query.page - 1) * query.pageSize;
  const [total, items] = await Promise.all([
    prisma.permissionAuditHistory.count({ where }),
    prisma.permissionAuditHistory.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take: query.pageSize,
    }),
  ]);

  return {
    items: items.map((item) => ({
      ...item,
      createdAt: item.createdAt.toISOString(),
    })),
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    },
  };
}
