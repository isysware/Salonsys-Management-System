import type { PortalUser, PrismaClient } from '@prisma/client';
import { getEnv } from '../../config/env.js';
import {
  ConflictError,
  ForbiddenError,
  UnauthorizedError,
  ValidationError,
} from '../../lib/errors.js';
import {
  generateOpaqueToken,
  hashPassword,
  sha256Hex,
  signAccessToken,
  validatePasswordStrength,
  verifyDummyPassword,
  verifyPassword,
} from '../../lib/security.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import { resolveEffectiveUserPermissions } from '../rbac/permissionResolver.js';

export interface AuthTokenHooks {
  onPasswordResetToken?: (info: {
    userId: string;
    email: string;
    resetToken: string;
    expiresAt: Date;
  }) => void;
  onInvitationToken?: (info: {
    userId: string;
    email: string;
    inviteToken: string;
    expiresAt: Date;
  }) => void;
}

export interface RequestMeta {
  ipAddress: string | null;
  userAgent: string | null;
  correlationId: string | null;
}

export function sanitizeUserDto(
  user: Pick<
    PortalUser,
    | 'id'
    | 'publicId'
    | 'name'
    | 'email'
    | 'username'
    | 'status'
    | 'department'
    | 'phone'
    | 'mfaEnabled'
    | 'isProtected'
    | 'mustChangePassword'
    | 'hasCustomPermissions'
    | 'lastLoginAt'
    | 'passwordUpdatedAt'
    | 'createdAt'
    | 'updatedAt'
    | 'notes'
  > & {
    role: { code: string; displayName: string; isSystemLocked: boolean };
  }
) {
  return {
    id: user.id,
    publicId: user.publicId,
    name: user.name,
    email: user.email,
    username: user.username,
    role: user.role.code,
    roleDisplayName: user.role.displayName,
    isSystemLockedRole: user.role.isSystemLocked,
    status: user.status,
    department: user.department,
    phone: user.phone,
    mfaEnabled: user.mfaEnabled,
    isProtected: user.isProtected,
    mustChangePassword: user.mustChangePassword,
    hasCustomPermissions: user.hasCustomPermissions,
    lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
    passwordUpdatedAt: user.passwordUpdatedAt?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
    notes: user.notes,
  };
}

export async function loginWithPassword(
  prisma: PrismaClient,
  input: { identifier: string; password: string },
  meta: RequestMeta
) {
  const env = getEnv();
  const normalized = input.identifier.trim().toLowerCase();

  const user = await prisma.portalUser.findFirst({
    where: {
      OR: [{ email: normalized }, { username: normalized }],
    },
    include: {
      role: {
        include: {
          permissions: true,
        },
      },
      permissionOverrides: true,
    },
  });

  if (!user) {
    await verifyDummyPassword(input.password);
    await recordAuditEvent(prisma, {
      actorId: null,
      actorName: 'Anonymous',
      actorRole: 'UNAUTHENTICATED',
      action: 'LOGIN_FAILED_UNKNOWN_USER',
      entity: 'AuthSession',
      entityId: normalized.slice(0, 64),
      eventType: 'security',
      details: { reason: 'INVALID_CREDENTIALS' },
      ipAddress: meta.ipAddress,
      correlationId: meta.correlationId,
    });
    throw new UnauthorizedError('Invalid credentials.', 'INVALID_CREDENTIALS');
  }

  if (!user.passwordHash) {
    await verifyDummyPassword(input.password);
    await recordAuditEvent(prisma, {
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role.code,
      action: 'LOGIN_FAILED_UNACTIVATED_ACCOUNT',
      entity: 'PortalUser',
      entityId: user.id,
      eventType: 'security',
      details: { status: user.status },
      ipAddress: meta.ipAddress,
      correlationId: meta.correlationId,
    });
    throw new UnauthorizedError('Invalid credentials.', 'INVALID_CREDENTIALS');
  }

  const passwordValid = await verifyPassword(user.passwordHash, input.password);
  if (!passwordValid) {
    await recordAuditEvent(prisma, {
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role.code,
      action: 'LOGIN_FAILED_INVALID_PASSWORD',
      entity: 'PortalUser',
      entityId: user.id,
      eventType: 'security',
      details: { reason: 'INVALID_PASSWORD' },
      ipAddress: meta.ipAddress,
      correlationId: meta.correlationId,
    });
    throw new UnauthorizedError('Invalid credentials.', 'INVALID_CREDENTIALS');
  }

  // Only reveal inactive/suspended status AFTER valid password verification (anti-enumeration)
  if (user.status !== 'ACTIVE') {
    await recordAuditEvent(prisma, {
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role.code,
      action: 'LOGIN_REJECTED_INACTIVE_ACCOUNT',
      entity: 'PortalUser',
      entityId: user.id,
      eventType: 'security',
      details: { status: user.status },
      ipAddress: meta.ipAddress,
      correlationId: meta.correlationId,
    });
    throw new ForbiddenError(
      `Account is ${user.status.toLowerCase()} and cannot sign in.`,
      user.status === 'RESTRICTED' ? 'ACCOUNT_SUSPENDED' : 'ACCOUNT_INACTIVE'
    );
  }

  const rawRefreshToken = generateOpaqueToken(32);
  const rawCsrfToken = generateOpaqueToken(24);
  const refreshTokenHash = sha256Hex(rawRefreshToken);
  const csrfTokenHash = sha256Hex(rawCsrfToken);
  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);

  const [session, pageDefinitions] = await Promise.all([
    prisma.$transaction(async (tx) => {
      const createdSession = await tx.authSession.create({
        data: {
          userId: user.id,
          refreshTokenHash,
          csrfTokenHash,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          expiresAt,
          lastActiveAt: new Date(),
        },
      });

      await tx.portalUser.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      });

      await recordAuditEvent(tx, {
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role.code,
        action: 'LOGIN_SUCCESS',
        entity: 'AuthSession',
        entityId: createdSession.id,
        eventType: 'security',
        details: { userId: user.id, sessionId: createdSession.id },
        ipAddress: meta.ipAddress,
        correlationId: meta.correlationId,
      });

      return createdSession;
    }),
    prisma.pagePermissionDefinition.findMany({ orderBy: [{ navOrder: 'asc' }] }),
  ]);

  const access = await signAccessToken({
    sub: user.id,
    sid: session.id,
    role: user.role.code,
    pv: user.permissionsVersion,
  });

  const effectivePermissions = resolveEffectiveUserPermissions(user, pageDefinitions);

  return {
    accessToken: access.token,
    expiresInSeconds: access.expiresInSeconds,
    refreshToken: rawRefreshToken,
    csrfToken: rawCsrfToken,
    session: {
      id: session.id,
      expiresAt: session.expiresAt.toISOString(),
    },
    user: sanitizeUserDto(user),
    effectivePermissions,
  };
}

export async function refreshAuthSession(
  prisma: PrismaClient,
  rawRefreshToken: string,
  meta: RequestMeta
) {
  const env = getEnv();
  const refreshTokenHash = sha256Hex(rawRefreshToken);

  const existingSession = await prisma.authSession.findUnique({
    where: { refreshTokenHash },
    include: {
      user: {
        include: {
          role: { include: { permissions: true } },
          permissionOverrides: true,
        },
      },
    },
  });

  if (!existingSession) {
    throw new UnauthorizedError('Invalid refresh token.', 'INVALID_REFRESH_TOKEN');
  }
  // Reuse detection: if a rotated/revoked refresh token is presented again, revoke ALL sessions for this user
  if (existingSession.revokedAt) {
    await prisma.$transaction(async (tx) => {
      await tx.authSession.updateMany({
        where: { userId: existingSession.userId, revokedAt: null },
        data: {
          revokedAt: new Date(),
          revokedReason: 'REFRESH_TOKEN_REUSE_DETECTED',
        },
      });


      await recordAuditEvent(tx, {
        actorId: existingSession.userId,
        actorName: existingSession.user.name,
        actorRole: existingSession.user.role.code,
        action: 'REFRESH_TOKEN_REUSE_DETECTED',
        entity: 'AuthSession',
        entityId: existingSession.id,
        eventType: 'security',
        details: { revokedAllSessions: true },
        ipAddress: meta.ipAddress,
        correlationId: meta.correlationId,
      });
    });
    throw new UnauthorizedError(
      'Refresh token reuse detected. All active sessions have been revoked.',
      'REFRESH_TOKEN_REUSE_DETECTED'
    );
  }

  if (existingSession.expiresAt.getTime() <= Date.now()) {
    await prisma.authSession.update({
      where: { id: existingSession.id },
      data: { revokedAt: new Date(), revokedReason: 'EXPIRED' },
    });
    throw new UnauthorizedError('Session has expired.', 'SESSION_EXPIRED');
  }

  const user = existingSession.user;
  if (user.status !== 'ACTIVE') {
    await prisma.authSession.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: `USER_${user.status}` },
    });
    throw new ForbiddenError('Account is not active.', 'ACCOUNT_INACTIVE');
  }

  const nextRefreshRaw = generateOpaqueToken(32);
  const nextCsrfRaw = generateOpaqueToken(24);
  const nextRefreshHash = sha256Hex(nextRefreshRaw);
  const nextCsrfHash = sha256Hex(nextCsrfRaw);
  const nextExpiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);

  const [newSession, pageDefinitions] = await Promise.all([
    prisma.$transaction(async (tx) => {
      const created = await tx.authSession.create({
        data: {
          userId: user.id,
          refreshTokenHash: nextRefreshHash,
          csrfTokenHash: nextCsrfHash,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          expiresAt: nextExpiresAt,
          lastActiveAt: new Date(),
        },
      });

      await tx.authSession.update({
        where: { id: existingSession.id },
        data: {
          revokedAt: new Date(),
          revokedReason: 'ROTATED',
          replacedBySessionId: created.id,
        },
      });

      return created;
    }),
    prisma.pagePermissionDefinition.findMany({ orderBy: [{ navOrder: 'asc' }] }),
  ]);

  const access = await signAccessToken({
    sub: user.id,
    sid: newSession.id,
    role: user.role.code,
    pv: user.permissionsVersion,
  });

  return {
    accessToken: access.token,
    expiresInSeconds: access.expiresInSeconds,
    refreshToken: nextRefreshRaw,
    csrfToken: nextCsrfRaw,
    session: {
      id: newSession.id,
      expiresAt: newSession.expiresAt.toISOString(),
    },
    user: sanitizeUserDto(user),
    effectivePermissions: resolveEffectiveUserPermissions(user, pageDefinitions),
  };
}

export async function logoutCurrentSession(
  prisma: PrismaClient,
  actor: { userId: string; name: string; roleCode: string; sessionId: string },
  meta: RequestMeta
) {
  await prisma.$transaction(async (tx) => {
    await tx.authSession.updateMany({
      where: { id: actor.sessionId, userId: actor.userId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: 'USER_LOGOUT' },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'LOGOUT',
      entity: 'AuthSession',
      entityId: actor.sessionId,
      eventType: 'security',
      details: { sessionId: actor.sessionId },
      ipAddress: meta.ipAddress,
      correlationId: meta.correlationId,
    });
  });
}

export async function logoutAllUserSessions(
  prisma: PrismaClient,
  actor: { userId: string; name: string; roleCode: string; sessionId: string },
  meta: RequestMeta
): Promise<number> {
  return prisma.$transaction(async (tx) => {
    const result = await tx.authSession.updateMany({
      where: { userId: actor.userId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: 'USER_LOGOUT_ALL' },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'LOGOUT_ALL_SESSIONS',
      entity: 'PortalUser',
      entityId: actor.userId,
      eventType: 'security',
      details: { revokedSessionsCount: result.count },
      ipAddress: meta.ipAddress,
      correlationId: meta.correlationId,
    });

    return result.count;
  });
}

export async function getAuthenticatedProfile(
  prisma: PrismaClient,
  userId: string,
  sessionId: string
) {
  const [user, session, pageDefinitions] = await Promise.all([
    prisma.portalUser.findUnique({
      where: { id: userId },
      include: {
        role: { include: { permissions: true } },
        permissionOverrides: true,
      },
    }),
    prisma.authSession.findUnique({
      where: { id: sessionId },
      select: { id: true, expiresAt: true, lastActiveAt: true, createdAt: true },
    }),
    prisma.pagePermissionDefinition.findMany({ orderBy: [{ navOrder: 'asc' }] }),
  ]);

  if (!user || !session) {
    throw new UnauthorizedError('Authenticated session not found.');
  }

  return {
    user: sanitizeUserDto(user),
    session: {
      id: session.id,
      createdAt: session.createdAt.toISOString(),
      lastActiveAt: session.lastActiveAt.toISOString(),
      expiresAt: session.expiresAt.toISOString(),
    },
    effectivePermissions: resolveEffectiveUserPermissions(user, pageDefinitions),
  };
}

export async function changeUserPassword(
  prisma: PrismaClient,
  actor: { userId: string; name: string; roleCode: string; sessionId: string },
  input: { currentPassword: string; newPassword: string },
  meta: RequestMeta
) {
  const user = await prisma.portalUser.findUnique({
    where: { id: actor.userId },
    include: { role: true },
  });
  if (!user || user.status !== 'ACTIVE' || !user.passwordHash) {
    throw new UnauthorizedError('Unable to verify user credentials.');
  }

  const currentValid = await verifyPassword(user.passwordHash, input.currentPassword);
  if (!currentValid) {
    throw new UnauthorizedError('Current password is incorrect.', 'INVALID_CURRENT_PASSWORD');
  }

  if (input.currentPassword === input.newPassword) {
    throw new ValidationError('New password must differ from current password.');
  }

  const strength = validatePasswordStrength(input.newPassword);
  if (!strength.valid) {
    throw new ValidationError('New password does not meet security requirements.', strength.errors);
  }

  const nextHash = await hashPassword(input.newPassword);

  const revokedCount = await prisma.$transaction(async (tx) => {
    await tx.portalUser.update({
      where: { id: user.id },
      data: {
        passwordHash: nextHash,
        mustChangePassword: false,
        passwordUpdatedAt: new Date(),
        permissionsVersion: { increment: 1 },
      },
    });

    // Invalidate all active sessions on sensitive password change
    const revoked = await tx.authSession.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: 'PASSWORD_CHANGED' },
    });

    await recordAuditEvent(tx, {
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role.code,
      action: 'PASSWORD_CHANGED',
      entity: 'PortalUser',
      entityId: user.id,
      eventType: 'security',
      details: { sessionsRevoked: revoked.count },
      ipAddress: meta.ipAddress,
      correlationId: meta.correlationId,
    });

    return revoked.count;
  });

  return { sessionsRevoked: revokedCount };
}

export async function requestPasswordReset(
  prisma: PrismaClient,
  emailInput: string,
  meta: RequestMeta,
  hooks?: AuthTokenHooks
): Promise<void> {
  const env = getEnv();
  const email = emailInput.trim().toLowerCase();

  const user = await prisma.portalUser.findUnique({
    where: { email },
    include: { role: true },
  });

  // Always return identically without revealing email existence
  if (!user || user.status !== 'ACTIVE') {
    return;
  }

  const rawResetToken = generateOpaqueToken(32);
  const tokenHash = sha256Hex(rawResetToken);
  const expiresAt = new Date(Date.now() + env.PASSWORD_RESET_TTL_MINUTES * 60 * 1000);

  await prisma.$transaction(async (tx) => {
    await tx.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    });

    await tx.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
        requestedIp: meta.ipAddress,
      },
    });

    await recordAuditEvent(tx, {
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role.code,
      action: 'PASSWORD_RESET_REQUESTED',
      entity: 'PortalUser',
      entityId: user.id,
      eventType: 'security',
      details: { email },
      ipAddress: meta.ipAddress,
      correlationId: meta.correlationId,
    });
  });

  hooks?.onPasswordResetToken?.({
    userId: user.id,
    email: user.email,
    resetToken: rawResetToken,
    expiresAt,
  });
}

export async function confirmPasswordReset(
  prisma: PrismaClient,
  input: { token: string; newPassword: string },
  meta: RequestMeta
): Promise<void> {
  const strength = validatePasswordStrength(input.newPassword);
  if (!strength.valid) {
    throw new ValidationError('Password does not meet security requirements.', strength.errors);
  }

  const tokenHash = sha256Hex(input.token.trim());
  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
    include: {
      user: {
        include: { role: true },
      },
    },
  });

  if (!record) {
    throw new ValidationError('Invalid password reset token.', undefined, 'INVALID_RESET_TOKEN');
  }
  if (record.usedAt) {
    throw new ValidationError(
      'Password reset token has already been used.',
      undefined,
      'RESET_TOKEN_USED'
    );
  }
  if (record.expiresAt.getTime() <= Date.now()) {
    throw new ValidationError('Password reset token has expired.', undefined, 'RESET_TOKEN_EXPIRED');
  }
  if (record.user.status !== 'ACTIVE') {
    throw new ForbiddenError('Account is not active.', 'ACCOUNT_INACTIVE');
  }

  const nextHash = await hashPassword(input.newPassword);

  await prisma.$transaction(async (tx) => {
    // Conditional atomic single-use update prevents concurrent reuse race
    const updatedToken = await tx.passwordResetToken.updateMany({
      where: { id: record.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    if (updatedToken.count !== 1) {
      throw new ConflictError('Password reset token has already been consumed.', undefined, 'RESET_TOKEN_USED');
    }

    await tx.portalUser.update({
      where: { id: record.userId },
      data: {
        passwordHash: nextHash,
        mustChangePassword: false,
        passwordUpdatedAt: new Date(),
        permissionsVersion: { increment: 1 },
      },
    });

    const revoked = await tx.authSession.updateMany({
      where: { userId: record.userId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: 'PASSWORD_RESET_COMPLETED' },
    });

    await recordAuditEvent(tx, {
      actorId: record.userId,
      actorName: record.user.name,
      actorRole: record.user.role.code,
      action: 'PASSWORD_RESET_COMPLETED',
      entity: 'PortalUser',
      entityId: record.userId,
      eventType: 'security',
      details: { sessionsRevoked: revoked.count },
      ipAddress: meta.ipAddress,
      correlationId: meta.correlationId,
    });
  });
}

export async function acceptUserInvitation(
  prisma: PrismaClient,
  input: { token: string; password: string; name?: string; phone?: string },
  meta: RequestMeta
) {
  const strength = validatePasswordStrength(input.password);
  if (!strength.valid) {
    throw new ValidationError('Password does not meet security requirements.', strength.errors);
  }

  const tokenHash = sha256Hex(input.token.trim());
  const invitation = await prisma.userInvitation.findUnique({
    where: { tokenHash },
    include: {
      user: {
        include: { role: true },
      },
    },
  });

  if (!invitation) {
    throw new ValidationError('Invalid invitation token.', undefined, 'INVALID_INVITE_TOKEN');
  }
  if (invitation.revokedAt) {
    throw new ValidationError('Invitation has been revoked.', undefined, 'INVITE_TOKEN_REVOKED');
  }
  if (invitation.acceptedAt) {
    throw new ValidationError(
      'Invitation has already been accepted.',
      undefined,
      'INVITE_TOKEN_USED'
    );
  }
  if (invitation.expiresAt.getTime() <= Date.now()) {
    throw new ValidationError('Invitation token has expired.', undefined, 'INVITE_TOKEN_EXPIRED');
  }
  if (invitation.user.status === 'DEACTIVATED' || invitation.user.status === 'RESTRICTED') {
    throw new ForbiddenError('Invited account has been disabled.', 'ACCOUNT_INACTIVE');
  }

  const nextHash = await hashPassword(input.password);

  const activatedUser = await prisma.$transaction(async (tx) => {
    const consumed = await tx.userInvitation.updateMany({
      where: { id: invitation.id, acceptedAt: null, revokedAt: null },
      data: { acceptedAt: new Date() },
    });
    if (consumed.count !== 1) {
      throw new ConflictError('Invitation has already been accepted.');
    }

    const updated = await tx.portalUser.update({
      where: { id: invitation.userId },
      data: {
        ...(input.name?.trim() ? { name: input.name.trim() } : {}),
        ...(input.phone !== undefined ? { phone: input.phone.trim() || null } : {}),
        passwordHash: nextHash,
        status: 'ACTIVE',
        mustChangePassword: false,
        passwordUpdatedAt: new Date(),
        permissionsVersion: { increment: 1 },
      },
      include: {
        role: true,
      },
    });
    await recordAuditEvent(tx, {
      actorId: updated.id,
      actorName: updated.name,
      actorRole: updated.role.code,
      action: 'INVITATION_ACCEPTED',
      entity: 'PortalUser',
      entityId: updated.id,
      eventType: 'security',
      details: { email: updated.email, role: updated.role.code },
      ipAddress: meta.ipAddress,
      correlationId: meta.correlationId,
    });

    return updated;
  });

  return sanitizeUserDto(activatedUser);
}
