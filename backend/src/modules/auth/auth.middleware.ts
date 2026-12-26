import type { Request, Response, NextFunction } from 'express';
import type { PermissionActionKey, PortalRole, PrismaClient } from '@prisma/client';
import { ForbiddenError, UnauthorizedError } from '../../lib/errors.js';
import { sha256Hex, timingSafeEqualStrings, verifyAccessToken } from '../../lib/security.js';
import {
  hasEffectivePagePermission,
  resolveEffectiveUserPermissions,
} from '../rbac/permissionResolver.js';

export const REFRESH_COOKIE_NAME = 'salonsys_refresh_token';
export const ACCESS_COOKIE_NAME = 'salonsys_access_token';
export const CSRF_COOKIE_NAME = 'salonsys_csrf_token';

const UNSAFE_HTTP_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || typeof authHeader !== 'string') return null;
  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer' || !parts[1]) return null;
  return parts[1].trim();
}

export function extractClientIp(req: Request): string | null {
  const ip = req.ip || req.socket.remoteAddress || null;
  return ip ? ip.slice(0, 64) : null;
}

/**
 * Verifies authentication token, active DB session, active user status,
 * CSRF token (when cookie-authenticated on unsafe methods), and resolves live
 * effective permissions directly from PostgreSQL on every request.
 */
export function requireAuth(
  prisma: PrismaClient,
  options: { allowWhenPasswordChangeRequired?: boolean } = {}
) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const bearerToken = extractBearerToken(req);
      const cookieToken =
        typeof req.cookies?.[ACCESS_COOKIE_NAME] === 'string'
          ? req.cookies[ACCESS_COOKIE_NAME]
          : null;

      const rawToken = bearerToken || cookieToken;
      const authTransport: 'bearer' | 'cookie' = bearerToken ? 'bearer' : 'cookie';

      if (!rawToken) {
        throw new UnauthorizedError('Authentication token is required.', 'UNAUTHORIZED');
      }

      const payload = await verifyAccessToken(rawToken);
      if (!payload) {
        throw new UnauthorizedError('Invalid or expired authentication token.', 'INVALID_TOKEN');
      }

      const [session, pageDefinitions] = await Promise.all([
        prisma.authSession.findUnique({
          where: { id: payload.sid },
          include: {
            user: {
              include: {
                role: {
                  include: {
                    permissions: true,
                  },
                },
                permissionOverrides: true,
              },
            },
          },
        }),
        prisma.pagePermissionDefinition.findMany({
          orderBy: [{ navOrder: 'asc' }],
        }),
      ]);

      if (!session || session.userId !== payload.sub) {
        throw new UnauthorizedError('Authentication session not found.', 'SESSION_INVALID');
      }
      if (session.revokedAt) {
        throw new UnauthorizedError('Authentication session has been revoked.', 'SESSION_REVOKED');
      }
      if (session.expiresAt.getTime() <= Date.now()) {
        throw new UnauthorizedError('Authentication session has expired.', 'SESSION_EXPIRED');
      }

      // CSRF verification for cookie-based transport on state-changing requests
      if (authTransport === 'cookie' && UNSAFE_HTTP_METHODS.has(req.method.toUpperCase())) {
        const csrfHeader = req.headers['x-csrf-token'];
        const csrfCookie = req.cookies?.[CSRF_COOKIE_NAME];
        if (
          typeof csrfHeader !== 'string' ||
          typeof csrfCookie !== 'string' ||
          !csrfHeader ||
          !timingSafeEqualStrings(csrfHeader, csrfCookie) ||
          (session.csrfTokenHash &&
            !timingSafeEqualStrings(sha256Hex(csrfHeader), session.csrfTokenHash))
        ) {
          throw new ForbiddenError('Invalid or missing CSRF verification token.', 'CSRF_INVALID');
        }
      }

      const user = session.user;
      if (user.status !== 'ACTIVE') {
        throw new ForbiddenError(
          `Account is ${user.status.toLowerCase()} and cannot access the portal.`,
          'ACCOUNT_INACTIVE'
        );
      }

      if (user.mustChangePassword && !options.allowWhenPasswordChangeRequired) {
        throw new ForbiddenError(
          'Password change is required before accessing portal resources.',
          'PASSWORD_CHANGE_REQUIRED'
        );
      }

      const effectivePermissions = resolveEffectiveUserPermissions(user, pageDefinitions);

      // Update lastActiveAt opportunistically if older than 60s
      if (Date.now() - session.lastActiveAt.getTime() > 60_000) {
        await prisma.authSession
          .update({
            where: { id: session.id },
            data: { lastActiveAt: new Date() },
          })
          .catch(() => {
            // Non-fatal heartbeat update
          });
      }

      req.auth = {
        userId: user.id,
        name: user.name,
        email: user.email,
        username: user.username,
        roleCode: user.role.code,
        status: user.status,
        department: user.department,
        isProtected: user.isProtected,
        mustChangePassword: user.mustChangePassword,
        sessionId: session.id,
        permissionsVersion: user.permissionsVersion,
        effectivePermissions,
        authTransport,
        ipAddress: extractClientIp(req),
        correlationId:
          typeof req.correlationId === 'string'
            ? req.correlationId
            : typeof req.headers['x-correlation-id'] === 'string'
              ? req.headers['x-correlation-id']
              : null,
      };

      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requirePagePermission(pageKey: string, action: PermissionActionKey) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new UnauthorizedError());
      return;
    }

    if (!hasEffectivePagePermission(req.auth.effectivePermissions, pageKey, action)) {
      next(
        new ForbiddenError(
          `Access denied: missing permission '${pageKey}.${action}'.`,
          'PERMISSION_DENIED',
          { pageKey, action }
        )
      );
      return;
    }

    next();
  };
}

export function requireAnyPagePermission(
  requirements: Array<{ pageKey: string; action: PermissionActionKey }>
) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new UnauthorizedError());
      return;
    }

    const granted = requirements.some((r) =>
      hasEffectivePagePermission(req.auth!.effectivePermissions, r.pageKey, r.action)
    );
    if (!granted) {
      next(
        new ForbiddenError(
          'Access denied: insufficient page privileges for this operation.',
          'PERMISSION_DENIED'
        )
      );
      return;
    }

    next();
  };
}

export function requireRole(...allowedRoles: PortalRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new UnauthorizedError());
      return;
    }
    if (!allowedRoles.includes(req.auth.roleCode)) {
      next(
        new ForbiddenError(
          'Access denied: your assigned role is not permitted to access this resource.',
          'ROLE_FORBIDDEN'
        )
      );
      return;
    }
    next();
  };
}
