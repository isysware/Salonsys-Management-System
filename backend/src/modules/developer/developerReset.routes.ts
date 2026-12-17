import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { requireAuth, requireRole } from '../auth/auth.middleware.js';
import { resetDevelopmentData } from './developerReset.service.js';

export function createDeveloperResetRouter(prisma: PrismaClient): Router {
  const router = Router();
  router.post('/reset-data', requireAuth(prisma), requireRole('SUPER_ADMIN'), async (_req, res, next) => {
    try {
      const result = await resetDevelopmentData(prisma);
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  });
  return router;
}
