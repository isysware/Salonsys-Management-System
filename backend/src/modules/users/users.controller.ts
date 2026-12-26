import type { Request, Response, NextFunction } from 'express';
import {
  PermissionActionKey,
  PermissionOverrideEffect,
  PortalRole,
  UserStatus,
  type PrismaClient,
} from '@prisma/client';
import { z } from 'zod';
import { UnauthorizedError } from '../../lib/errors.js';
import type { AuthTokenHooks } from '../auth/auth.service.js';
import { listPermissionAuditHistory } from '../rbac/rbac.service.js';
import {
  activatePlatformUser,
  assignPlatformUserRole,
  createPlatformUser,
  deactivatePlatformUser,
  getPlatformUserById,
  getUserPrivilegesDetail,
  listPlatformUsers,
  listUserSessions,
  reissueUserInvitation,
  resetUserCustomPrivileges,
  revokeTargetUserSession,
  updatePlatformUserProfile,
  updateUserCustomPrivileges,
} from './users.service.js';

const UuidParamSchema = z.string().uuid('Invalid identifier format.');

const ListUsersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  search: z.string().trim().max(120).optional(),
  status: z.nativeEnum(UserStatus).optional(),
  role: z.nativeEnum(PortalRole).optional(),
  hasCustomPermissions: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
});

const CreateUserSchema = z
  .object({
    name: z.string().trim().min(2).max(128),
    email: z.string().trim().email().max(255),
    username: z
      .string()
      .trim()
      .min(3)
      .max(64)
      .regex(/^[a-zA-Z0-9._-]+$/, 'Username may contain only letters, digits, dots, underscores, and hyphens.'),
    roleCode: z.nativeEnum(PortalRole),
    department: z.string().trim().min(2).max(120),
    phone: z.string().trim().max(32).optional(),
    notes: z.string().trim().max(1000).optional(),
    mfaEnabled: z.boolean().optional(),
    initialPassword: z.string().min(10).max(128).optional(),
    mustChangePassword: z.boolean().optional(),
  })
  .strict();

// Strict allowlist prevents mass assignment of isProtected, passwordHash, roleId, permissionsVersion, status
const UpdateUserSchema = z
  .object({
    name: z.string().trim().min(2).max(128).optional(),
    department: z.string().trim().min(2).max(120).optional(),
    phone: z.string().trim().max(32).nullable().optional(),
    notes: z.string().trim().max(1000).nullable().optional(),
    mfaEnabled: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one permitted field must be supplied for update.',
  });

const AssignRoleSchema = z
  .object({
    roleCode: z.nativeEnum(PortalRole),
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

const ActivateUserSchema = z
  .object({
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

const DeactivateUserSchema = z
  .object({
    status: z.enum(['DEACTIVATED', 'RESTRICTED']).default('DEACTIVATED'),
    reason: z.string().trim().min(3).max(500),
  })
  .strict();

const RevokeSessionSchema = z
  .object({
    reason: z.string().trim().max(120).optional(),
  })
  .strict();

const UpdatePrivilegesSchema = z.discriminatedUnion('mode', [
  z
    .object({
      mode: z.literal('OVERRIDES'),
      overrides: z.array(
        z
          .object({
            pageKey: z.string().trim().min(1).max(80),
            action: z.nativeEnum(PermissionActionKey),
            effect: z.nativeEnum(PermissionOverrideEffect),
            reason: z.string().trim().max(500).optional(),
          })
          .strict()
      ),
      reason: z.string().trim().max(500).optional(),
    })
    .strict(),
  z
    .object({
      mode: z.literal('PAGE_MATRIX'),
      inheritRoleDefaults: z.boolean().optional(),
      pages: z.array(
        z
          .object({
            pageKey: z.string().trim().min(1).max(80),
            actions: z.array(z.nativeEnum(PermissionActionKey)),
          })
          .strict()
      ),
      reason: z.string().trim().max(500).optional(),
    })
    .strict(),
]);

const ResetPrivilegesSchema = z
  .object({
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

const HistoryQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export function createUsersController(prisma: PrismaClient, hooks?: AuthTokenHooks) {
  return {
    listUsers: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const query = ListUsersQuerySchema.parse(req.query);
        const data = await listPlatformUsers(prisma, query);
        res.status(200).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    },

    getUser: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const id = UuidParamSchema.parse(req.params.id);
        const data = await getPlatformUserById(prisma, id);
        res.status(200).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    },

    createUser: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const body = CreateUserSchema.parse(req.body);
        const data = await createPlatformUser(prisma, req.auth, body, hooks);
        res.status(201).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    },

    updateUser: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = UuidParamSchema.parse(req.params.id);
        const body = UpdateUserSchema.parse(req.body);
        const user = await updatePlatformUserProfile(prisma, req.auth, id, body);
        res.status(200).json({ success: true, data: { user } });
      } catch (err) {
        next(err);
      }
    },

    assignRole: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = UuidParamSchema.parse(req.params.id);
        const body = AssignRoleSchema.parse(req.body);
        const user = await assignPlatformUserRole(
          prisma,
          req.auth,
          id,
          body.roleCode,
          body.reason
        );
        res.status(200).json({ success: true, data: { user } });
      } catch (err) {
        next(err);
      }
    },

    activateUser: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = UuidParamSchema.parse(req.params.id);
        const body = ActivateUserSchema.parse(req.body ?? {});
        const user = await activatePlatformUser(prisma, req.auth, id, body.reason);
        res.status(200).json({ success: true, data: { user } });
      } catch (err) {
        next(err);
      }
    },

    deactivateUser: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = UuidParamSchema.parse(req.params.id);
        const body = DeactivateUserSchema.parse(req.body);
        const data = await deactivatePlatformUser(prisma, req.auth, id, body.status, body.reason);
        res.status(200).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    },

    reissueInvitation: async (
      req: Request,
      res: Response,
      next: NextFunction
    ): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = UuidParamSchema.parse(req.params.id);
        const data = await reissueUserInvitation(prisma, req.auth, id, hooks);
        res.status(200).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    },

    listSessions: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = UuidParamSchema.parse(req.params.id);
        const sessions = await listUserSessions(prisma, req.auth, id);
        res.status(200).json({ success: true, data: { sessions } });
      } catch (err) {
        next(err);
      }
    },

    revokeSession: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = UuidParamSchema.parse(req.params.id);
        const sessionId = UuidParamSchema.parse(req.params.sessionId);
        const body = RevokeSessionSchema.parse(req.body ?? {});
        await revokeTargetUserSession(prisma, req.auth, id, sessionId, body.reason);
        res.status(200).json({
          success: true,
          data: { message: 'User session revoked.' },
        });
      } catch (err) {
        next(err);
      }
    },

    getPrivileges: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const id = UuidParamSchema.parse(req.params.id);
        const data = await getUserPrivilegesDetail(prisma, id);
        res.status(200).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    },

    updatePrivileges: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = UuidParamSchema.parse(req.params.id);
        const body = UpdatePrivilegesSchema.parse(req.body);
        const data = await updateUserCustomPrivileges(prisma, req.auth, id, body);
        res.status(200).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    },

    resetPrivileges: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = UuidParamSchema.parse(req.params.id);
        const body = ResetPrivilegesSchema.parse(req.body ?? {});
        const data = await resetUserCustomPrivileges(prisma, req.auth, id, body.reason);
        res.status(200).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    },

    getEffectivePermissions: async (
      req: Request,
      res: Response,
      next: NextFunction
    ): Promise<void> => {
      try {
        const id = UuidParamSchema.parse(req.params.id);
        const data = await getUserPrivilegesDetail(prisma, id);
        res.status(200).json({
          success: true,
          data: { effectivePermissions: data.effectivePermissions },
        });
      } catch (err) {
        next(err);
      }
    },

    getPermissionHistory: async (
      req: Request,
      res: Response,
      next: NextFunction
    ): Promise<void> => {
      try {
        const id = UuidParamSchema.parse(req.params.id);
        const query = HistoryQuerySchema.parse(req.query);
        const data = await listPermissionAuditHistory(prisma, {
          ...query,
          targetUserId: id,
        });
        res.status(200).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    },
  };
}
