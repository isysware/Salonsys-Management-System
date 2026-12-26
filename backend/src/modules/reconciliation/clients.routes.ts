import { Router, type NextFunction, type Request, type Response } from 'express';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { requireAuth, requirePagePermission } from '../auth/auth.middleware.js';
import { calculateServerClientLedger } from './clientLedger.service.js';

const IsoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

const LedgerQuerySchema = z.object({
  startDate: z.string().regex(IsoDateRegex).optional(),
  endDate: z.string().regex(IsoDateRegex).optional(),
  category: z.enum(['ALL', 'RECEIVABLE', 'ADVANCE']).default('ALL'),
});

export function createClientsLedgerRouter(prisma: PrismaClient): Router {
  const router = Router();
  const auth = requireAuth(prisma);

  router.get(
    '/:tenantId/ledger',
    auth,
    requirePagePermission('FINANCE_CLIENT_LEDGERS', 'VIEW'),
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const tenantId = z.string().uuid().parse(req.params.tenantId);
        const query = LedgerQuerySchema.parse(req.query);
        const ledger = await calculateServerClientLedger(prisma, tenantId, query);
        res.status(200).json({ success: true, data: { ledger } });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get(
    '/:tenantId/ledger/export',
    auth,
    requirePagePermission('FINANCE_CLIENT_LEDGERS', 'EXPORT'),
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const tenantId = z.string().uuid().parse(req.params.tenantId);
        const query = LedgerQuerySchema.parse(req.query);
        const ledger = await calculateServerClientLedger(prisma, tenantId, query);
        res.status(200).json({
          success: true,
          data: {
            exportedAt: new Date().toISOString(),
            ledger,
          },
        });
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
