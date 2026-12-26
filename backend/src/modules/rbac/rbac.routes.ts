import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import {
  requireAnyPagePermission,
  requireAuth,
  requirePagePermission,
} from '../auth/auth.middleware.js';
import { createRbacController } from './rbac.controller.js';

export function createRbacRouter(prisma: PrismaClient): Router {
  const router = Router();
  const controller = createRbacController(prisma);
  const auth = requireAuth(prisma);

  router.get('/roles', auth, requirePagePermission('ADMIN_USERS', 'VIEW'), controller.listRoles);
  router.put(
    '/roles/:roleCode/permissions',
    auth,
    requirePagePermission('ADMIN_USERS', 'MANAGE'),
    controller.updateRolePermissions
  );
  router.post(
    '/roles/:roleCode/permissions/reset',
    auth,
    requirePagePermission('ADMIN_USERS', 'MANAGE'),
    controller.resetRolePermissions
  );

  router.get(
    '/permissions/catalog',
    auth,
    requirePagePermission('ADMIN_USERS', 'VIEW'),
    controller.getCatalog
  );
  router.get(
    '/permissions/registry',
    auth,
    requirePagePermission('ADMIN_USERS', 'VIEW'),
    controller.getRegistry
  );
  router.get(
    '/permissions/history',
    auth,
    requireAnyPagePermission([
      { pageKey: 'ADMIN_USERS', action: 'VIEW' },
      { pageKey: 'ADMIN_AUDIT', action: 'VIEW' },
    ]),
    controller.getPermissionHistory
  );

  return router;
}
