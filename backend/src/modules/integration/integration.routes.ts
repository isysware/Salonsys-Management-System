import { Router, type Request, type Response, type NextFunction } from 'express';
import { OutboxDeliveryStatus, type PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { requireAnyPagePermission, requireAuth } from '../auth/auth.middleware.js';
import { listOutboxEvents } from './outbox.service.js';

const OutboxQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  status: z.nativeEnum(OutboxDeliveryStatus).optional(),
  aggregateType: z.string().trim().max(64).optional(),
  aggregateId: z.string().trim().max(128).optional(),
});

export function createIntegrationRouter(prisma: PrismaClient): Router {
  const router = Router();
  const auth = requireAuth(prisma);

  router.get(
    '/outbox',
    auth,
    requireAnyPagePermission([
      { pageKey: 'CLIENTS_DETAIL', action: 'VIEW' },
      { pageKey: 'INFRASTRUCTURE_CENTER', action: 'VIEW' },
    ]),
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const query = OutboxQuerySchema.parse(req.query);
        const data = await listOutboxEvents(prisma, query);
        res.status(200).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
