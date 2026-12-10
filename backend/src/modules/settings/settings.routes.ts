import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import {
  requireAnyPagePermission,
  requireAuth,
  requirePagePermission,
} from '../auth/auth.middleware.js';
import { createSettingsController } from './settings.controller.js';

export function createSettingsRouter(prisma: PrismaClient): Router {
  const router = Router();
  const controller = createSettingsController(prisma);

  router.use(requireAuth(prisma));

  router.get('/', requirePagePermission('ADMIN_SETTINGS', 'VIEW'), controller.getSettings);
  router.put(
    '/',
    requireAnyPagePermission([
      { pageKey: 'ADMIN_SETTINGS', action: 'EDIT' },
      { pageKey: 'ADMIN_SETTINGS', action: 'SETTINGS' },
    ]),
    controller.updateSettings
  );
  router.post(
    '/reset',
    requirePagePermission('ADMIN_SETTINGS', 'SETTINGS'),
    controller.resetSettings
  );

  return router;
}
