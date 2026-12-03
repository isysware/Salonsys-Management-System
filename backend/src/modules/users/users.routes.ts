import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { requireAnyPagePermission, requireAuth, requirePagePermission } from '../auth/auth.middleware.js';
import type { AuthTokenHooks } from '../auth/auth.service.js';
import { createUsersController } from './users.controller.js';

export function createUsersRouter(prisma: PrismaClient, hooks?: AuthTokenHooks): Router {
  const router = Router();
  const controller = createUsersController(prisma, hooks);

  router.use(requireAuth(prisma));

  router.get('/', requirePagePermission('ADMIN_USERS', 'VIEW'), controller.listUsers);
  router.get('/:id', requirePagePermission('ADMIN_USERS', 'VIEW'), controller.getUser);
  router.post('/', requirePagePermission('ADMIN_USERS', 'CREATE'), controller.createUser);
  router.patch('/:id', requirePagePermission('ADMIN_USERS', 'EDIT'), controller.updateUser);
  router.patch('/:id/role', requirePagePermission('ADMIN_USERS', 'MANAGE'), controller.assignRole);
  router.post(
    '/:id/activate',
    requireAnyPagePermission([
      { pageKey: 'ADMIN_USERS', action: 'EDIT' },
      { pageKey: 'ADMIN_USERS', action: 'DEACTIVATE' },
    ]),
    controller.activateUser
  );
  router.post(
    '/:id/deactivate',
    requirePagePermission('ADMIN_USERS', 'DEACTIVATE'),
    controller.deactivateUser
  );
  router.post(
    '/:id/reissue-invitation',
    requireAnyPagePermission([
      { pageKey: 'ADMIN_USERS', action: 'CREATE' },
      { pageKey: 'ADMIN_USERS', action: 'EDIT' },
    ]),
    controller.reissueInvitation
  );

  router.get(
    '/:id/sessions',
    requirePagePermission('ADMIN_USERS', 'MANAGE'),
    controller.listSessions
  );
  router.post(
    '/:id/sessions/:sessionId/revoke',
    requirePagePermission('ADMIN_USERS', 'MANAGE'),
    controller.revokeSession
  );

  router.get(
    '/:id/privileges',
    requirePagePermission('ADMIN_USERS', 'VIEW'),
    controller.getPrivileges
  );
  router.put(
    '/:id/privileges',
    requirePagePermission('ADMIN_USERS', 'MANAGE'),
    controller.updatePrivileges
  );
  router.post(
    '/:id/privileges/reset',
    requirePagePermission('ADMIN_USERS', 'MANAGE'),
    controller.resetPrivileges
  );
  router.get(
    '/:id/effective-permissions',
    requirePagePermission('ADMIN_USERS', 'VIEW'),
    controller.getEffectivePermissions
  );
  router.get(
    '/:id/permission-history',
    requireAnyPagePermission([
      { pageKey: 'ADMIN_USERS', action: 'VIEW' },
      { pageKey: 'ADMIN_AUDIT', action: 'VIEW' },
    ]),
    controller.getPermissionHistory
  );

  return router;
}
