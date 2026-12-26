import type { Request, Response, NextFunction } from 'express';
import { PlatformAuditEventType, type PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { listAuditEvents } from './audit.service.js';

const AuditQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  search: z.string().trim().max(120).optional(),
  eventType: z.nativeEnum(PlatformAuditEventType).optional(),
  actorRole: z.string().trim().max(32).optional(),
  entity: z.string().trim().max(64).optional(),
  fromDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  toDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

export function createAuditController(prisma: PrismaClient) {
  return {
    listEvents: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const query = AuditQuerySchema.parse(req.query);
        const data = await listAuditEvents(prisma, query);
        res.status(200).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    },
  };
}
