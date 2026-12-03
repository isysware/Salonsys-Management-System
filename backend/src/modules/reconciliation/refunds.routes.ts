import { Router, type NextFunction, type Request, type Response } from 'express';
import { RefundStatus, RefundType, type PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { UnauthorizedError } from '../../lib/errors.js';
import {
  requireAnyPagePermission,
  requireAuth,
  requirePagePermission,
} from '../auth/auth.middleware.js';
import {
  approvePendingRefund,
  listRefunds,
  previewRefund,
  processRefund,
  rejectPendingRefund,
  requestRefundApproval,
} from './refunds.service.js';

const IsoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

const ListRefundsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  tenantId: z.string().uuid().optional(),
  status: z.nativeEnum(RefundStatus).optional(),
  refundType: z.nativeEnum(RefundType).optional(),
});

const PreviewRefundSchema = z
  .object({
    refundType: z.nativeEnum(RefundType),
    tenantId: z.string().uuid().optional(),
    accountId: z.string().uuid(),
    paymentId: z.string().uuid().optional(),
    invoiceId: z.string().uuid().optional(),
    amountPaisa: z.number().int().positive(),
    refundDate: z.string().regex(IsoDateRegex).optional(),
  })
  .strict();

const ExecuteRefundSchema = z
  .object({
    refundType: z.nativeEnum(RefundType),
    tenantId: z.string().uuid().optional(),
    accountId: z.string().uuid(),
    paymentId: z.string().uuid().optional(),
    invoiceId: z.string().uuid().optional(),
    amountPaisa: z.number().int().positive(),
    reason: z.string().trim().min(5).max(500),
    refundDate: z.string().regex(IsoDateRegex).optional(),
    idempotencyKey: z.string().trim().min(4).max(128).optional(),
  })
  .strict();

const RejectRefundSchema = z
  .object({
    reason: z.string().trim().min(5).max(500),
  })
  .strict();

function extractIdempotencyKey(req: Request, bodyKey?: string): string | undefined {
  const header = req.headers['idempotency-key'];
  if (typeof header === 'string' && header.trim()) return header.trim();
  return bodyKey?.trim() || undefined;
}

export function createRefundsRouter(prisma: PrismaClient): Router {
  const router = Router();
  const auth = requireAuth(prisma);

  const viewGuard = requireAnyPagePermission([
    { pageKey: 'BILLING_INVOICES', action: 'VIEW' },
    { pageKey: 'FINANCE_CLIENT_LEDGERS', action: 'VIEW' },
  ]);

  const refundProcessGuard = requireAnyPagePermission([
    { pageKey: 'BILLING_INVOICES', action: 'REFUND' },
    { pageKey: 'FINANCE_CLIENT_LEDGERS', action: 'REFUND' },
  ]);

  const refundRequestGuard = requireAnyPagePermission([
    { pageKey: 'BILLING_INVOICES', action: 'EDIT' },
    { pageKey: 'FINANCE_CLIENT_LEDGERS', action: 'CREATE' },
  ]);

  router.get(
    '/',
    auth,
    viewGuard,
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const query = ListRefundsQuerySchema.parse(req.query);
        const data = await listRefunds(prisma, query);
        res.status(200).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/preview',
    auth,
    viewGuard,
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const body = PreviewRefundSchema.parse(req.body);
        const preview = await previewRefund(prisma, body);
        res.status(200).json({ success: true, data: { preview } });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/',
    auth,
    refundProcessGuard,
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const body = ExecuteRefundSchema.parse(req.body);
        const result = await processRefund(prisma, req.auth, {
          ...body,
          idempotencyKey: extractIdempotencyKey(req, body.idempotencyKey),
        });
        res.status(result.statusCode).json({ success: true, data: result.body });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/request',
    auth,
    refundRequestGuard,
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const body = ExecuteRefundSchema.parse(req.body);
        const refund = await requestRefundApproval(prisma, req.auth, body);
        res.status(201).json({ success: true, data: { refund } });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/:id/approve',
    auth,
    refundProcessGuard,
    requirePagePermission('BILLING_PAYMENT_PROOFS', 'APPROVE'),
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = z.string().uuid().parse(req.params.id);
        const refund = await approvePendingRefund(prisma, req.auth, id);
        res.status(200).json({ success: true, data: { refund } });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/:id/reject',
    auth,
    requirePagePermission('BILLING_PAYMENT_PROOFS', 'APPROVE'),
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = z.string().uuid().parse(req.params.id);
        const body = RejectRefundSchema.parse(req.body);
        const refund = await rejectPendingRefund(prisma, req.auth, id, body.reason);
        res.status(200).json({ success: true, data: { refund } });
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
