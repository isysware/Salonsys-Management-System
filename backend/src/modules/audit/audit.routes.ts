import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { requireAuth, requirePagePermission } from '../auth/auth.middleware.js';
import { createAuditController } from './audit.controller.js';

export function createAuditRouter(prisma: PrismaClient): Router {
  const router = Router();
  const controller = createAuditController(prisma);

  router.get(
    '/audit-events',
    requireAuth(prisma),
    requirePagePermission('ADMIN_AUDIT', 'VIEW'),
    controller.listEvents
  );

  return router;
}
