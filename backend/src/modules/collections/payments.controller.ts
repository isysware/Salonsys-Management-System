import type { NextFunction, Request, Response } from 'express';
import {
  PaymentMethod,
  PaymentProofStatus,
  PaymentStatus,
  type PrismaClient,
} from '@prisma/client';
import { z } from 'zod';
import { UnauthorizedError } from '../../lib/errors.js';
import {
  clearPendingPayment,
  getPaymentDetail,
  listPayments,
  recordPayment,
} from './payments.service.js';
import {
  getPaymentProofDetail,
  getPaymentProofDocumentBuffer,
  listPaymentProofs,
  rejectPaymentProof,
  submitPaymentProof,
  verifyPaymentProof,
} from './proofs.service.js';
import { previewPaymentReversal, reversePayment } from '../reconciliation/reversals.service.js';

const IsoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

const ListPaymentsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  search: z.string().trim().max(120).optional(),
  tenantId: z.string().uuid().optional(),
  accountId: z.string().uuid().optional(),
  status: z.nativeEnum(PaymentStatus).optional(),
  method: z.nativeEnum(PaymentMethod).optional(),
  dateFrom: z.string().regex(IsoDateRegex).optional(),
  dateTo: z.string().regex(IsoDateRegex).optional(),
});

const AllocationLineSchema = z
  .object({
    invoiceId: z.string().uuid(),
    amountPaisa: z.number().int().positive(),
  })
  .strict();

const RecordPaymentSchema = z
  .object({
    tenantId: z.string().uuid(),
    accountId: z.preprocess(
      (v) => (v === '' ? undefined : v),
      z.string().uuid().optional().nullable()
    ),
    amountPaisa: z.number().int().positive(),
    paymentDate: z.string().regex(IsoDateRegex).optional(),
    method: z.nativeEnum(PaymentMethod),
    referenceNumber: z.string().trim().min(1).max(128),
    status: z.enum(['CLEARED', 'PENDING_CLEARANCE']).optional(),
    isAdvanceDeposit: z.boolean().optional(),
    allocations: z.array(AllocationLineSchema).max(50).optional(),
    autoAllocateFifo: z.boolean().optional(),
    notes: z.string().trim().max(1000).optional(),
    idempotencyKey: z.string().trim().min(4).max(128).optional(),
  })
  .strict();

const ClearPendingSchema = z
  .object({
    clearanceDate: z.string().regex(IsoDateRegex).optional(),
    allocations: z.array(AllocationLineSchema).max(50).optional(),
    autoAllocateFifo: z.boolean().optional(),
  })
  .strict();

const ReversePaymentSchema = z
  .object({
    reason: z.string().trim().min(5).max(500),
    reversedDate: z.string().regex(IsoDateRegex).optional(),
    idempotencyKey: z.string().trim().min(4).max(128).optional(),
  })
  .strict();

const ListProofsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  status: z.nativeEnum(PaymentProofStatus).optional(),
  tenantId: z.string().uuid().optional(),
});

const SubmitProofSchema = z
  .object({
    tenantId: z.string().uuid(),
    claimedAmountPaisa: z.number().int().positive(),
    bankName: z.string().trim().min(2).max(120),
    referenceNumber: z.string().trim().min(2).max(128),
    fileName: z.string().trim().min(1).max(200),
    declaredMimeType: z
      .enum(['image/png', 'image/jpeg', 'image/webp', 'application/pdf'])
      .optional(),
    contentBase64: z.string().min(8),
  })
  .strict();

const VerifyProofSchema = z
  .object({
    receivingAccountId: z.string().uuid(),
    paymentDate: z.string().regex(IsoDateRegex).optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .strict();

const RejectProofSchema = z
  .object({
    reason: z.string().trim().min(5).max(500),
  })
  .strict();

function extractIdempotencyKey(req: Request, bodyKey?: string): string | undefined {
  const header = req.headers['idempotency-key'];
  if (typeof header === 'string' && header.trim()) return header.trim();
  return bodyKey?.trim() || undefined;
}

export function createCollectionsController(prisma: PrismaClient) {
  return {
    listPayments: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const query = ListPaymentsQuerySchema.parse(req.query);
        const data = await listPayments(prisma, query);
        res.status(200).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    },

    exportPayments: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const query = ListPaymentsQuerySchema.parse({ ...req.query, page: 1, pageSize: 100 });
        const data = await listPayments(prisma, query);
        res.status(200).json({
          success: true,
          data: {
            exportedAt: new Date().toISOString(),
            total: data.pagination.total,
            items: data.items,
          },
        });
      } catch (err) {
        next(err);
      }
    },

    getPayment: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const id = z.string().uuid().parse(req.params.id);
        const payment = await getPaymentDetail(prisma, id);
        res.status(200).json({ success: true, data: { payment } });
      } catch (err) {
        next(err);
      }
    },

    recordPayment: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const body = RecordPaymentSchema.parse(req.body);
        const result = await recordPayment(prisma, req.auth, {
          ...body,
          idempotencyKey: extractIdempotencyKey(req, body.idempotencyKey),
        });
        res.status(result.statusCode).json({ success: true, data: result.body });
      } catch (err) {
        next(err);
      }
    },

    clearPayment: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = z.string().uuid().parse(req.params.id);
        const body = ClearPendingSchema.parse(req.body ?? {});
        const data = await clearPendingPayment(prisma, req.auth, id, body);
        res.status(200).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    },

    previewReversal: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const id = z.string().uuid().parse(req.params.id);
        const preview = await previewPaymentReversal(prisma, id);
        res.status(200).json({ success: true, data: { preview } });
      } catch (err) {
        next(err);
      }
    },

    reversePayment: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = z.string().uuid().parse(req.params.id);
        const body = ReversePaymentSchema.parse(req.body);
        const result = await reversePayment(prisma, req.auth, id, {
          ...body,
          idempotencyKey: extractIdempotencyKey(req, body.idempotencyKey),
        });
        res.status(result.statusCode).json({ success: true, data: result.body });
      } catch (err) {
        next(err);
      }
    },

    listProofs: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const query = ListProofsQuerySchema.parse(req.query);
        const data = await listPaymentProofs(prisma, query);
        res.status(200).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    },

    submitProof: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const body = SubmitProofSchema.parse(req.body);
        const proof = await submitPaymentProof(prisma, req.auth, body);
        res.status(201).json({ success: true, data: { proof } });
      } catch (err) {
        next(err);
      }
    },

    getProof: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const id = z.string().uuid().parse(req.params.id);
        const proof = await getPaymentProofDetail(prisma, id);
        res.status(200).json({ success: true, data: { proof } });
      } catch (err) {
        next(err);
      }
    },

    downloadProofDocument: async (
      req: Request,
      res: Response,
      next: NextFunction
    ): Promise<void> => {
      try {
        const id = z.string().uuid().parse(req.params.id);
        const doc = await getPaymentProofDocumentBuffer(prisma, id);
        res.setHeader('Content-Type', doc.mimeType);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'private, no-store');
        res.setHeader('Content-Disposition', `inline; filename="${doc.fileName}"`);
        res.status(200).send(doc.buffer);
      } catch (err) {
        next(err);
      }
    },

    verifyProof: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = z.string().uuid().parse(req.params.id);
        const body = VerifyProofSchema.parse(req.body);
        const data = await verifyPaymentProof(prisma, req.auth, id, body);
        res.status(200).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    },

    rejectProof: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = z.string().uuid().parse(req.params.id);
        const body = RejectProofSchema.parse(req.body);
        const proof = await rejectPaymentProof(prisma, req.auth, id, body.reason);
        res.status(200).json({ success: true, data: { proof } });
      } catch (err) {
        next(err);
      }
    },
  };
}
