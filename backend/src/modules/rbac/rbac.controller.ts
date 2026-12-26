import type { Request, Response, NextFunction } from 'express';
import { ModulePermissionKey, PortalRole, type PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { UnauthorizedError } from '../../lib/errors.js';
import {
  getPermissionCatalogAndRegistry,
  listPermissionAuditHistory,
  listRolesWithPermissions,
  resetRolePermissionsToBaseline,
  updateRolePermissions,
  type ModulePermissionInputMap,
} from './rbac.service.js';

const RoleCodeParamSchema = z.nativeEnum(PortalRole);

const ModuleFlagsSchema = z.object({
  canView: z.boolean(),
  canCreate: z.boolean(),
  canEdit: z.boolean(),
  canApprove: z.boolean(),
  canRefund: z.boolean(),
  canExport: z.boolean(),
  canSettings: z.boolean(),
});

const UpdateRolePermissionsSchema = z.object({
  permissions: z.object({
    PLATFORM_OVERVIEW: ModuleFlagsSchema,
    SALON_CLIENTS: ModuleFlagsSchema,
    PLANS_CATALOGUE: ModuleFlagsSchema,
    BILLING_COLLECTIONS: ModuleFlagsSchema,
    FINANCE_ACCOUNTS: ModuleFlagsSchema,
    HOSTING_DOMAINS: ModuleFlagsSchema,
    BUSINESS_REPORTS: ModuleFlagsSchema,
    ADMINISTRATION: ModuleFlagsSchema,
  }),
  reason: z.string().trim().max(500).optional(),
});

const ResetRolePermissionsSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

const HistoryQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  targetUserId: z.string().uuid().optional(),
  targetRoleId: z.string().uuid().optional(),
});

export function createRbacController(prisma: PrismaClient) {
  return {
    listRoles: async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const roles = await listRolesWithPermissions(prisma);
        res.status(200).json({ success: true, data: { roles } });
      } catch (err) {
        next(err);
      }
    },

    updateRolePermissions: async (
      req: Request,
      res: Response,
      next: NextFunction
    ): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const roleCode = RoleCodeParamSchema.parse(req.params.roleCode);
        const body = UpdateRolePermissionsSchema.parse(req.body);
        const updated = await updateRolePermissions(
          prisma,
          req.auth,
          roleCode,
          body.permissions as Record<ModulePermissionKey, z.infer<typeof ModuleFlagsSchema>> as ModulePermissionInputMap,
          body.reason
        );
        res.status(200).json({ success: true, data: { role: updated } });
      } catch (err) {
        next(err);
      }
    },

    resetRolePermissions: async (
      req: Request,
      res: Response,
      next: NextFunction
    ): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const roleCode = RoleCodeParamSchema.parse(req.params.roleCode);
        const body = ResetRolePermissionsSchema.parse(req.body ?? {});
        const updated = await resetRolePermissionsToBaseline(prisma, req.auth, roleCode, body.reason);
        res.status(200).json({ success: true, data: { role: updated } });
      } catch (err) {
        next(err);
      }
    },

    getCatalog: async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const data = await getPermissionCatalogAndRegistry(prisma);
        res.status(200).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    },

    getRegistry: async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const data = await getPermissionCatalogAndRegistry(prisma);
        res.status(200).json({ success: true, data });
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
        const query = HistoryQuerySchema.parse(req.query);
        const data = await listPermissionAuditHistory(prisma, query);
        res.status(200).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    },
  };
}
