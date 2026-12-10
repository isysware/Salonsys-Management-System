import {
  PermissionActionKey,
  PermissionOverrideEffect,
  PortalRole,
  Prisma,
  type PrismaClient,
  type UserStatus,
} from '@prisma/client';
import { getEnv } from '../../config/env.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../lib/errors.js';
import {
  generateOpaqueToken,
  hashPassword,
  sha256Hex,
  validatePasswordStrength,
} from '../../lib/security.js';
import type { AuthenticatedActorContext } from '../../types/express.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import { sanitizeUserDto, type AuthTokenHooks } from '../auth/auth.service.js';
import {
  assertCanManageTargetUser,
  assertDelegationWithinActorScope,
  evaluateRoleActionFlag,
  resolveEffectiveUserPermissions,
} from '../rbac/permissionResolver.js';

export interface ListUsersQuery {
  page: number;
  pageSize: number;
  search?: string;
  status?: UserStatus;
  role?: PortalRole;
  hasCustomPermissions?: boolean;
}

async function loadUserWithRbac(prisma: PrismaClient | Prisma.TransactionClient, userId: string) {
  return prisma.portalUser.findUnique({
    where: { id: userId },
    include: {
      role: { include: { permissions: true } },
      permissionOverrides: { orderBy: [{ pageKey: 'asc' }, { action: 'asc' }] },
    },
  });
}

async function countActiveSuperAdmins(
  db: PrismaClient | Prisma.TransactionClient
): Promise<number> {
  return db.portalUser.count({
    where: {
      status: 'ACTIVE',
      role: { code: 'SUPER_ADMIN' },
    },
  });
}

export async function listPlatformUsers(prisma: PrismaClient, query: ListUsersQuery) {
  const where: Prisma.PortalUserWhereInput = {};
  if (query.status) where.status = query.status;
  if (query.role) where.role = { code: query.role };
  if (query.hasCustomPermissions !== undefined) {
    where.hasCustomPermissions = query.hasCustomPermissions;
  }
  if (query.search?.trim()) {
    const q = query.search.trim();
    where.OR = [
      { name: { contains: q, mode: 'insensitive' } },
      { email: { contains: q, mode: 'insensitive' } },
      { username: { contains: q, mode: 'insensitive' } },
      { department: { contains: q, mode: 'insensitive' } },
    ];
  }

  const skip = (query.page - 1) * query.pageSize;
  const [total, users, pageDefinitions] = await Promise.all([
    prisma.portalUser.count({ where }),
    prisma.portalUser.findMany({
      where,
      include: {
        role: { include: { permissions: true } },
        permissionOverrides: true,
      },
      orderBy: [{ createdAt: 'desc' }, { name: 'asc' }],
      skip,
      take: query.pageSize,
    }),
    prisma.pagePermissionDefinition.findMany({ orderBy: [{ navOrder: 'asc' }] }),
  ]);

  return {
    items: users.map((u) => {
      const effective = resolveEffectiveUserPermissions(u, pageDefinitions);
      return {
        ...sanitizeUserDto(u),
        grantedPageCount: effective.summary.grantedPageCount,
        totalPageCount: effective.summary.totalPageCount,
        overrideCount: effective.summary.overrideCount,
      };
    }),
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    },
  };
}

export async function getPlatformUserById(prisma: PrismaClient, userId: string) {
  const [user, pageDefinitions, activeSessionsCount] = await Promise.all([
    loadUserWithRbac(prisma, userId),
    prisma.pagePermissionDefinition.findMany({ orderBy: [{ navOrder: 'asc' }] }),
    prisma.authSession.count({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
    }),
  ]);

  if (!user) {
    throw new NotFoundError('Platform user was not found.', 'USER_NOT_FOUND');
  }

  const effective = resolveEffectiveUserPermissions(user, pageDefinitions);

  return {
    user: {
      ...sanitizeUserDto(user),
      grantedPageCount: effective.summary.grantedPageCount,
      totalPageCount: effective.summary.totalPageCount,
      overrideCount: effective.summary.overrideCount,
      activeSessionsCount,
    },
    effectivePermissions: effective,
  };
}

export interface CreatePlatformUserInput {
  name: string;
  email: string;
  username: string;
  roleCode: PortalRole;
  department: string;
  phone?: string;
  notes?: string;
  mfaEnabled?: boolean;
  initialPassword?: string;
  mustChangePassword?: boolean;
}

export async function createPlatformUser(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  input: CreatePlatformUserInput,
  hooks?: AuthTokenHooks
) {
  const env = getEnv();
  const email = input.email.trim().toLowerCase();
  const username = input.username.trim().toLowerCase();

  if (input.roleCode === 'SUPER_ADMIN' && actor.roleCode !== 'SUPER_ADMIN') {
    throw new ForbiddenError(
      'Protected role restriction: Only an active Super Administrator can create a Super Administrator account.',
      'PROTECTED_ROLE_ASSIGNMENT_DENIED'
    );
  }

  const role = await prisma.role.findUnique({
    where: { code: input.roleCode },
    include: { permissions: true },
  });
  if (!role) {
    throw new NotFoundError(`Role '${input.roleCode}' does not exist.`, 'ROLE_NOT_FOUND');
  }

  // Non-SUPER_ADMIN cannot create a user with a role holding module privileges actor lacks
  if (actor.roleCode !== 'SUPER_ADMIN') {
    for (const rp of role.permissions) {
      const actorMod = actor.effectivePermissions.modulePermissions[rp.module];
      const checks: Array<[boolean, boolean, string]> = [
        [rp.canView, actorMod?.canView ?? false, 'canView'],
        [rp.canCreate, actorMod?.canCreate ?? false, 'canCreate'],
        [rp.canEdit, actorMod?.canEdit ?? false, 'canEdit'],
        [rp.canApprove, actorMod?.canApprove ?? false, 'canApprove'],
        [rp.canRefund, actorMod?.canRefund ?? false, 'canRefund'],
        [rp.canExport, actorMod?.canExport ?? false, 'canExport'],
        [rp.canSettings, actorMod?.canSettings ?? false, 'canSettings'],
      ];
      for (const [roleHas, actorHas, flag] of checks) {
        if (roleHas && !actorHas) {
          throw new ForbiddenError(
            `Delegation denied: cannot create user with role '${role.code}' granting '${rp.module}.${flag}' beyond your own scope.`,
            'PRIVILEGE_ESCALATION_DENIED'
          );
        }
      }
    }
  }

  const existing = await prisma.portalUser.findFirst({
    where: { OR: [{ email }, { username }] },
  });
  if (existing) {
    throw new ConflictError(
      existing.email === email
        ? 'An account with this email address already exists.'
        : 'An account with this username already exists.',
      { field: existing.email === email ? 'email' : 'username' },
      'DUPLICATE_USER'
    );
  }

  let passwordHash: string | null = null;
  let initialStatus: UserStatus = 'INVITED';
  let mustChangePassword = false;

  if (input.initialPassword) {
    const strength = validatePasswordStrength(input.initialPassword);
    if (!strength.valid) {
      throw new ValidationError(
        'Initial password does not satisfy security policy.',
        strength.errors
      );
    }
    passwordHash = await hashPassword(input.initialPassword);
    initialStatus = 'ACTIVE';
    mustChangePassword = input.mustChangePassword ?? true;
  }

  const rawInviteToken = initialStatus === 'INVITED' ? generateOpaqueToken(32) : null;
  const inviteTokenHash = rawInviteToken ? sha256Hex(rawInviteToken) : null;
  const inviteExpiresAt = new Date(Date.now() + env.INVITATION_TTL_HOURS * 60 * 60 * 1000);

  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.portalUser.create({
      data: {
        name: input.name.trim(),
        email,
        username,
        passwordHash,
        roleId: role.id,
        status: initialStatus,
        department: input.department.trim(),
        phone: input.phone?.trim() || null,
        notes: input.notes?.trim() || null,
        mfaEnabled: Boolean(input.mfaEnabled),
        isProtected: false, // Never allow arbitrary API creation of protected root flag
        mustChangePassword,
        passwordUpdatedAt: passwordHash ? new Date() : null,
        createdById: actor.userId,
      },
      include: { role: true },
    });

    if (inviteTokenHash) {
      await tx.userInvitation.create({
        data: {
          userId: user.id,
          email,
          tokenHash: inviteTokenHash,
          expiresAt: inviteExpiresAt,
          invitedById: actor.userId,
        },
      });
    }

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: initialStatus === 'INVITED' ? 'USER_INVITED' : 'USER_CREATED',
      entity: 'PortalUser',
      entityId: user.id,
      eventType: 'security',
      details: {
        email: user.email,
        username: user.username,
        roleCode: role.code,
        status: user.status,
      },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return user;
  });

  if (rawInviteToken) {
    hooks?.onInvitationToken?.({
      userId: created.id,
      email: created.email,
      inviteToken: rawInviteToken,
      expiresAt: inviteExpiresAt,
    });
  }

  return {
    user: sanitizeUserDto(created),
    ...(rawInviteToken ? { invitation: { expiresAt: inviteExpiresAt.toISOString() } } : {}),
  };
}

export async function updatePlatformUserProfile(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  targetUserId: string,
  updates: {
    name?: string;
    department?: string;
    phone?: string | null;
    notes?: string | null;
    mfaEnabled?: boolean;
  }
) {
  const [target, activeSuperAdmins] = await Promise.all([
    loadUserWithRbac(prisma, targetUserId),
    countActiveSuperAdmins(prisma),
  ]);

  if (!target) {
    throw new NotFoundError('Platform user was not found.', 'USER_NOT_FOUND');
  }

  assertCanManageTargetUser(
    actor,
    {
      id: target.id,
      roleCode: target.role.code,
      status: target.status,
      isProtected: target.isProtected,
    },
    activeSuperAdmins,
    'UPDATE_PROFILE'
  );

  const before = {
    name: target.name,
    department: target.department,
    phone: target.phone,
    notes: target.notes,
    mfaEnabled: target.mfaEnabled,
  };

  const updated = await prisma.$transaction(async (tx) => {
    const u = await tx.portalUser.update({
      where: { id: target.id },
      data: {
        ...(updates.name !== undefined ? { name: updates.name.trim() } : {}),
        ...(updates.department !== undefined ? { department: updates.department.trim() } : {}),
        ...(updates.phone !== undefined ? { phone: updates.phone?.trim() || null } : {}),
        ...(updates.notes !== undefined ? { notes: updates.notes?.trim() || null } : {}),
        ...(updates.mfaEnabled !== undefined ? { mfaEnabled: updates.mfaEnabled } : {}),
      },
      include: { role: true },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'USER_UPDATED',
      entity: 'PortalUser',
      entityId: u.id,
      eventType: 'security',
      details: {
        before,
        after: {
          name: u.name,
          department: u.department,
          phone: u.phone,
          notes: u.notes,
          mfaEnabled: u.mfaEnabled,
        },
      },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return u;
  });

  return sanitizeUserDto(updated);
}

export async function assignPlatformUserRole(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  targetUserId: string,
  newRoleCode: PortalRole,
  reason?: string
) {
  if (newRoleCode === 'SUPER_ADMIN' && actor.roleCode !== 'SUPER_ADMIN') {
    throw new ForbiddenError(
      'Protected role restriction: Only a Super Administrator can assign the SUPER_ADMIN role.',
      'PROTECTED_ROLE_ASSIGNMENT_DENIED'
    );
  }

  const [target, targetRole, activeSuperAdmins] = await Promise.all([
    loadUserWithRbac(prisma, targetUserId),
    prisma.role.findUnique({
      where: { code: newRoleCode },
      include: { permissions: true },
    }),
    countActiveSuperAdmins(prisma),
  ]);

  if (!target) {
    throw new NotFoundError('Platform user was not found.', 'USER_NOT_FOUND');
  }
  if (!targetRole) {
    throw new NotFoundError(`Role '${newRoleCode}' does not exist.`, 'ROLE_NOT_FOUND');
  }

  assertCanManageTargetUser(
    actor,
    {
      id: target.id,
      roleCode: target.role.code,
      status: target.status,
      isProtected: target.isProtected,
    },
    activeSuperAdmins,
    'CHANGE_ROLE'
  );

  // Non-SUPER_ADMIN delegation check on targetRole permissions
  if (actor.roleCode !== 'SUPER_ADMIN') {
    for (const rp of targetRole.permissions) {
      const actorMod = actor.effectivePermissions.modulePermissions[rp.module];
      if (
        (rp.canView && !actorMod?.canView) ||
        (rp.canCreate && !actorMod?.canCreate) ||
        (rp.canEdit && !actorMod?.canEdit) ||
        (rp.canApprove && !actorMod?.canApprove) ||
        (rp.canRefund && !actorMod?.canRefund) ||
        (rp.canExport && !actorMod?.canExport) ||
        (rp.canSettings && !actorMod?.canSettings)
      ) {
        throw new ForbiddenError(
          `Delegation denied: cannot assign role '${targetRole.code}' containing permissions outside your own scope.`,
          'PRIVILEGE_ESCALATION_DENIED'
        );
      }
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    const u = await tx.portalUser.update({
      where: { id: target.id },
      data: {
        roleId: targetRole.id,
        permissionsVersion: { increment: 1 },
      },
      include: { role: true },
    });

    await tx.permissionAuditHistory.create({
      data: {
        targetUserId: target.id,
        targetRoleId: targetRole.id,
        actorId: actor.userId,
        actorName: actor.name,
        actorRole: actor.roleCode,
        action: 'USER_ROLE_CHANGED',
        beforeSnapshot: { roleCode: target.role.code },
        afterSnapshot: { roleCode: targetRole.code },
        reason: reason ?? null,
        correlationId: actor.correlationId,
      },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'ASSIGN_USER_ROLE',
      entity: 'PortalUser',
      entityId: target.id,
      eventType: 'security',
      details: {
        previousRole: target.role.code,
        newRole: targetRole.code,
        reason: reason ?? null,
      },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return u;
  });

  return sanitizeUserDto(updated);
}

export async function activatePlatformUser(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  targetUserId: string,
  reason?: string
) {
  const [target, activeSuperAdmins] = await Promise.all([
    loadUserWithRbac(prisma, targetUserId),
    countActiveSuperAdmins(prisma),
  ]);

  if (!target) {
    throw new NotFoundError('Platform user was not found.', 'USER_NOT_FOUND');
  }

  assertCanManageTargetUser(
    actor,
    {
      id: target.id,
      roleCode: target.role.code,
      status: target.status,
      isProtected: target.isProtected,
    },
    activeSuperAdmins,
    'ACTIVATE'
  );

  if (!target.passwordHash) {
    throw new ConflictError(
      'Invited user has not set a password yet and must activate via the invitation token.',
      undefined,
      'INVITATION_PENDING'
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const u = await tx.portalUser.update({
      where: { id: target.id },
      data: {
        status: 'ACTIVE',
        permissionsVersion: { increment: 1 },
      },
      include: { role: true },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'USER_ACTIVATED',
      entity: 'PortalUser',
      entityId: u.id,
      eventType: 'security',
      details: { previousStatus: target.status, newStatus: 'ACTIVE', reason: reason ?? null },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return u;
  });

  return sanitizeUserDto(updated);
}

export async function deactivatePlatformUser(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  targetUserId: string,
  targetStatus: 'DEACTIVATED' | 'RESTRICTED',
  reason: string
) {
  const [target, activeSuperAdmins] = await Promise.all([
    loadUserWithRbac(prisma, targetUserId),
    countActiveSuperAdmins(prisma),
  ]);

  if (!target) {
    throw new NotFoundError('Platform user was not found.', 'USER_NOT_FOUND');
  }

  assertCanManageTargetUser(
    actor,
    {
      id: target.id,
      roleCode: target.role.code,
      status: target.status,
      isProtected: target.isProtected,
    },
    activeSuperAdmins,
    'DEACTIVATE'
  );

  const result = await prisma.$transaction(async (tx) => {
    const u = await tx.portalUser.update({
      where: { id: target.id },
      data: {
        status: targetStatus,
        permissionsVersion: { increment: 1 },
      },
      include: { role: true },
    });

    const revoked = await tx.authSession.updateMany({
      where: { userId: target.id, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: `ACCOUNT_${targetStatus}` },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'USER_DEACTIVATED',
      entity: 'PortalUser',
      entityId: u.id,
      eventType: 'security',
      details: {
        previousStatus: target.status,
        newStatus: targetStatus,
        reason,
        sessionsRevoked: revoked.count,
      },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return { user: u, sessionsRevoked: revoked.count };
  });

  return {
    user: sanitizeUserDto(result.user),
    sessionsRevoked: result.sessionsRevoked,
  };
}

export async function reissueUserInvitation(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  targetUserId: string,
  hooks?: AuthTokenHooks
) {
  const env = getEnv();
  const [target, activeSuperAdmins] = await Promise.all([
    loadUserWithRbac(prisma, targetUserId),
    countActiveSuperAdmins(prisma),
  ]);

  if (!target) {
    throw new NotFoundError('Platform user was not found.', 'USER_NOT_FOUND');
  }

  assertCanManageTargetUser(
    actor,
    {
      id: target.id,
      roleCode: target.role.code,
      status: target.status,
      isProtected: target.isProtected,
    },
    activeSuperAdmins,
    'REISSUE_INVITATION'
  );

  if (target.status !== 'INVITED') {
    throw new ConflictError('Invitations can only be reissued for INVITED users.');
  }

  const rawInviteToken = generateOpaqueToken(32);
  const tokenHash = sha256Hex(rawInviteToken);
  const expiresAt = new Date(Date.now() + env.INVITATION_TTL_HOURS * 60 * 60 * 1000);

  await prisma.$transaction(async (tx) => {
    await tx.userInvitation.updateMany({
      where: { userId: target.id, acceptedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await tx.userInvitation.create({
      data: {
        userId: target.id,
        email: target.email,
        tokenHash,
        expiresAt,
        invitedById: actor.userId,
      },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'USER_INVITATION_REISSUED',
      entity: 'PortalUser',
      entityId: target.id,
      eventType: 'security',
      details: { email: target.email, expiresAt: expiresAt.toISOString() },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });
  });

  hooks?.onInvitationToken?.({
    userId: target.id,
    email: target.email,
    inviteToken: rawInviteToken,
    expiresAt,
  });

  return {
    userId: target.id,
    email: target.email,
    expiresAt: expiresAt.toISOString(),
  };
}

export async function listUserSessions(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  targetUserId: string
) {
  const [target, activeSuperAdmins] = await Promise.all([
    loadUserWithRbac(prisma, targetUserId),
    countActiveSuperAdmins(prisma),
  ]);

  if (!target) {
    throw new NotFoundError('Platform user was not found.', 'USER_NOT_FOUND');
  }

  assertCanManageTargetUser(
    actor,
    {
      id: target.id,
      roleCode: target.role.code,
      status: target.status,
      isProtected: target.isProtected,
    },
    activeSuperAdmins,
    'MANAGE_SESSIONS'
  );

  const sessions = await prisma.authSession.findMany({
    where: { userId: target.id },
    orderBy: { createdAt: 'desc' },
    take: 50,
    select: {
      id: true,
      ipAddress: true,
      userAgent: true,
      lastActiveAt: true,
      expiresAt: true,
      revokedAt: true,
      revokedReason: true,
      createdAt: true,
    },
  });

  return sessions.map((s) => ({
    ...s,
    lastActiveAt: s.lastActiveAt.toISOString(),
    expiresAt: s.expiresAt.toISOString(),
    revokedAt: s.revokedAt?.toISOString() ?? null,
    createdAt: s.createdAt.toISOString(),
    isActive: !s.revokedAt && s.expiresAt.getTime() > Date.now(),
  }));
}

export async function revokeTargetUserSession(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  targetUserId: string,
  sessionId: string,
  reason?: string
) {
  const [target, activeSuperAdmins] = await Promise.all([
    loadUserWithRbac(prisma, targetUserId),
    countActiveSuperAdmins(prisma),
  ]);

  if (!target) {
    throw new NotFoundError('Platform user was not found.', 'USER_NOT_FOUND');
  }

  assertCanManageTargetUser(
    actor,
    {
      id: target.id,
      roleCode: target.role.code,
      status: target.status,
      isProtected: target.isProtected,
    },
    activeSuperAdmins,
    'MANAGE_SESSIONS'
  );

  const session = await prisma.authSession.findFirst({
    where: { id: sessionId, userId: target.id },
  });
  if (!session) {
    throw new NotFoundError('Target session was not found.', 'SESSION_NOT_FOUND');
  }

  await prisma.$transaction(async (tx) => {
    if (!session.revokedAt) {
      await tx.authSession.update({
        where: { id: session.id },
        data: {
          revokedAt: new Date(),
          revokedReason: reason?.slice(0, 120) || 'REVOKED_BY_ADMIN',
        },
      });
    }

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'USER_SESSION_REVOKED',
      entity: 'AuthSession',
      entityId: session.id,
      eventType: 'security',
      details: { targetUserId: target.id, reason: reason ?? null },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });
  });
}

export async function getUserPrivilegesDetail(prisma: PrismaClient, targetUserId: string) {
  const [user, pageDefinitions] = await Promise.all([
    loadUserWithRbac(prisma, targetUserId),
    prisma.pagePermissionDefinition.findMany({ orderBy: [{ navOrder: 'asc' }] }),
  ]);

  if (!user) {
    throw new NotFoundError('Platform user was not found.', 'USER_NOT_FOUND');
  }

  return {
    user: sanitizeUserDto(user),
    overrides: user.permissionOverrides.map((ov) => ({
      id: ov.id,
      pageKey: ov.pageKey,
      action: ov.action,
      effect: ov.effect,
      reason: ov.reason,
      updatedAt: ov.updatedAt.toISOString(),
    })),
    effectivePermissions: resolveEffectiveUserPermissions(user, pageDefinitions),
  };
}

export type UpdateUserPrivilegesPayload =
  | {
      mode: 'OVERRIDES';
      overrides: Array<{
        pageKey: string;
        action: PermissionActionKey;
        effect: PermissionOverrideEffect;
        reason?: string;
      }>;
      reason?: string;
    }
  | {
      mode: 'PAGE_MATRIX';
      inheritRoleDefaults?: boolean;
      pages: Array<{
        pageKey: string;
        actions: PermissionActionKey[];
      }>;
      reason?: string;
    };

export async function updateUserCustomPrivileges(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  targetUserId: string,
  payload: UpdateUserPrivilegesPayload
) {
  const [target, activeSuperAdmins, pageDefinitions] = await Promise.all([
    loadUserWithRbac(prisma, targetUserId),
    countActiveSuperAdmins(prisma),
    prisma.pagePermissionDefinition.findMany({ orderBy: [{ navOrder: 'asc' }] }),
  ]);

  if (!target) {
    throw new NotFoundError('Platform user was not found.', 'USER_NOT_FOUND');
  }

  assertCanManageTargetUser(
    actor,
    {
      id: target.id,
      roleCode: target.role.code,
      status: target.status,
      isProtected: target.isProtected,
    },
    activeSuperAdmins,
    'MANAGE_PRIVILEGES'
  );

  if (target.role.code === 'SUPER_ADMIN' && target.isProtected) {
    throw new ForbiddenError(
      'Protected Root Super Administrator permissions cannot be overridden.',
      'PROTECTED_ACCOUNT_LOCKED'
    );
  }

  const pageDefByKey = new Map(pageDefinitions.map((p) => [p.pageKey, p]));

  type NormalizedOverride = {
    pageDefinitionId: string;
    pageKey: string;
    action: PermissionActionKey;
    effect: PermissionOverrideEffect;
    reason: string | null;
  };

  const normalizedOverrides: NormalizedOverride[] = [];
  const seenPairs = new Set<string>();

  if (payload.mode === 'OVERRIDES') {
    for (const item of payload.overrides) {
      const def = pageDefByKey.get(item.pageKey);
      if (!def) {
        throw new ValidationError(`Unknown pageKey '${item.pageKey}'.`, undefined, 'UNKNOWN_PAGE_KEY');
      }
      if (!def.supportedActions.includes(item.action)) {
        throw new ValidationError(
          `Operation '${item.action}' is not supported on page '${item.pageKey}'.`,
          undefined,
          'UNSUPPORTED_PAGE_OPERATION'
        );
      }
      const pairKey = `${item.pageKey}:${item.action}`;
      if (seenPairs.has(pairKey)) {
        throw new ValidationError(
          `Duplicate permission assignment for '${item.pageKey}.${item.action}'.`,
          undefined,
          'DUPLICATE_PERMISSION_ASSIGNMENT'
        );
      }
      seenPairs.add(pairKey);

      normalizedOverrides.push({
        pageDefinitionId: def.id,
        pageKey: def.pageKey,
        action: item.action,
        effect: item.effect,
        reason: item.reason?.trim() || payload.reason?.trim() || null,
      });
    }
  } else {
    // PAGE_MATRIX mode: validate requested page grants and compute minimal diff against role defaults
    const desiredByPage = new Map<string, Set<PermissionActionKey>>();
    for (const p of payload.pages) {
      const def = pageDefByKey.get(p.pageKey);
      if (!def) {
        throw new ValidationError(`Unknown pageKey '${p.pageKey}'.`, undefined, 'UNKNOWN_PAGE_KEY');
      }
      if (desiredByPage.has(p.pageKey)) {
        throw new ValidationError(
          `Duplicate page entry '${p.pageKey}'.`,
          undefined,
          'DUPLICATE_PERMISSION_ASSIGNMENT'
        );
      }
      const actionSet = new Set<PermissionActionKey>();
      for (const act of p.actions) {
        if (!def.supportedActions.includes(act)) {
          throw new ValidationError(
            `Operation '${act}' is not supported on page '${p.pageKey}'.`,
            undefined,
            'UNSUPPORTED_PAGE_OPERATION'
          );
        }
        actionSet.add(act);
      }
      desiredByPage.set(p.pageKey, actionSet);
    }

    const inheritRoleDefaults = payload.inheritRoleDefaults ?? false;

    for (const def of pageDefinitions) {
      const roleModule = target.role.permissions.find((rp) => rp.module === def.module);
      const explicitActions = desiredByPage.get(def.pageKey);

      for (const act of def.supportedActions) {
        const roleDefault = evaluateRoleActionFlag(roleModule, act);
        const desired = explicitActions
          ? explicitActions.has(act)
          : inheritRoleDefaults
            ? roleDefault
            : false;

        if (desired && !roleDefault) {
          normalizedOverrides.push({
            pageDefinitionId: def.id,
            pageKey: def.pageKey,
            action: act,
            effect: 'ALLOW',
            reason: payload.reason?.trim() || null,
          });
        } else if (!desired && roleDefault) {
          normalizedOverrides.push({
            pageDefinitionId: def.id,
            pageKey: def.pageKey,
            action: act,
            effect: 'DENY',
            reason: payload.reason?.trim() || null,
          });
        }
      }
    }
  }

  // Enforce delegation boundary: actor cannot grant ALLOW overrides they do not hold
  const requestedAllows = normalizedOverrides
    .filter((o) => o.effect === 'ALLOW')
    .map((o) => ({ pageKey: o.pageKey, action: o.action }));
  assertDelegationWithinActorScope(actor.effectivePermissions, requestedAllows);

  const beforeSnapshot = target.permissionOverrides.map((ov) => ({
    pageKey: ov.pageKey,
    action: ov.action,
    effect: ov.effect,
  }));

  const afterSnapshot = normalizedOverrides.map((ov) => ({
    pageKey: ov.pageKey,
    action: ov.action,
    effect: ov.effect,
  }));

  const updatedUser = await prisma.$transaction(async (tx) => {
    await tx.userPagePermissionOverride.deleteMany({
      where: { userId: target.id },
    });

    if (normalizedOverrides.length > 0) {
      await tx.userPagePermissionOverride.createMany({
        data: normalizedOverrides.map((ov) => ({
          userId: target.id,
          pageDefinitionId: ov.pageDefinitionId,
          pageKey: ov.pageKey,
          action: ov.action,
          effect: ov.effect,
          reason: ov.reason,
          assignedById: actor.userId,
        })),
      });
    }

    await tx.portalUser.update({
      where: { id: target.id },
      data: {
        hasCustomPermissions: normalizedOverrides.length > 0,
        permissionsVersion: { increment: 1 },
      },
    });

    await tx.permissionAuditHistory.create({
      data: {
        targetUserId: target.id,
        targetRoleId: target.roleId,
        actorId: actor.userId,
        actorName: actor.name,
        actorRole: actor.roleCode,
        action: 'USER_PERMISSIONS_UPDATED',
        beforeSnapshot: beforeSnapshot as Prisma.InputJsonValue,
        afterSnapshot: afterSnapshot as Prisma.InputJsonValue,
        reason: payload.reason?.trim() || null,
        correlationId: actor.correlationId,
      },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'UPDATE_USER_CUSTOM_PRIVILEGES',
      entity: 'PortalUser',
      entityId: target.id,
      eventType: 'security',
      details: {
        targetUserId: target.id,
        overrideCount: normalizedOverrides.length,
        reason: payload.reason?.trim() || null,
      },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return loadUserWithRbac(tx, target.id);
  });

  if (!updatedUser) {
    throw new NotFoundError('User not found after update.');
  }

  return {
    user: sanitizeUserDto(updatedUser),
    overrides: updatedUser.permissionOverrides.map((ov) => ({
      id: ov.id,
      pageKey: ov.pageKey,
      action: ov.action,
      effect: ov.effect,
      reason: ov.reason,
      updatedAt: ov.updatedAt.toISOString(),
    })),
    effectivePermissions: resolveEffectiveUserPermissions(updatedUser, pageDefinitions),
  };
}

export async function resetUserCustomPrivileges(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  targetUserId: string,
  reason?: string
) {
  const [target, activeSuperAdmins, pageDefinitions] = await Promise.all([
    loadUserWithRbac(prisma, targetUserId),
    countActiveSuperAdmins(prisma),
    prisma.pagePermissionDefinition.findMany({ orderBy: [{ navOrder: 'asc' }] }),
  ]);

  if (!target) {
    throw new NotFoundError('Platform user was not found.', 'USER_NOT_FOUND');
  }

  assertCanManageTargetUser(
    actor,
    {
      id: target.id,
      roleCode: target.role.code,
      status: target.status,
      isProtected: target.isProtected,
    },
    activeSuperAdmins,
    'MANAGE_PRIVILEGES'
  );

  const beforeSnapshot = target.permissionOverrides.map((ov) => ({
    pageKey: ov.pageKey,
    action: ov.action,
    effect: ov.effect,
  }));

  const updatedUser = await prisma.$transaction(async (tx) => {
    await tx.userPagePermissionOverride.deleteMany({
      where: { userId: target.id },
    });

    await tx.portalUser.update({
      where: { id: target.id },
      data: {
        hasCustomPermissions: false,
        permissionsVersion: { increment: 1 },
      },
    });

    await tx.permissionAuditHistory.create({
      data: {
        targetUserId: target.id,
        targetRoleId: target.roleId,
        actorId: actor.userId,
        actorName: actor.name,
        actorRole: actor.roleCode,
        action: 'USER_PERMISSIONS_RESET',
        beforeSnapshot: beforeSnapshot as Prisma.InputJsonValue,
        afterSnapshot: [],
        reason: reason?.trim() || 'Reset user privileges to role defaults',
        correlationId: actor.correlationId,
      },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'RESET_USER_CUSTOM_PRIVILEGES',
      entity: 'PortalUser',
      entityId: target.id,
      eventType: 'security',
      details: {
        targetUserId: target.id,
        clearedOverridesCount: beforeSnapshot.length,
        reason: reason?.trim() || null,
      },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return loadUserWithRbac(tx, target.id);
  });

  if (!updatedUser) {
    throw new NotFoundError('User not found after reset.');
  }

  return {
    user: sanitizeUserDto(updatedUser),
    overrides: [],
    effectivePermissions: resolveEffectiveUserPermissions(updatedUser, pageDefinitions),
  };
}
