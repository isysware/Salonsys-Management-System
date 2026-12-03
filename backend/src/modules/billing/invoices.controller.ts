import type { NextFunction, Request, Response } from 'express';
import {
  AdjustmentTargetPurpose,
  BillingCycle,
  InvoicePurpose,
  InvoiceStatus,
  type PrismaClient,
} from '@prisma/client';
import { z } from 'zod';
import { UnauthorizedError } from '../../lib/errors.js';
import {
  applyAdvanceToInvoice,
  applyCreditNote,
  generateFirstInvoice,
  getInvoiceDetail,
  getReceivablesSummary,
  listInvoices,
  previewCreditNote,
  voidInvoice,
} from './invoices.service.js';
import {
  executeBatchRenewals,
  generateSingleRenewal,
  previewBatchRenewals,
  previewSingleRenewal,
} from './renewals.service.js';

const IsoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

const ListInvoicesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  search: z.string().trim().max(120).optional(),
  tenantId: z.string().uuid().optional(),
  subscriptionId: z.string().uuid().optional(),
  purpose: z.nativeEnum(InvoicePurpose).optional(),
  status: z.nativeEnum(InvoiceStatus).optional(),
  issueFrom: z.string().regex(IsoDateRegex).optional(),
  issueTo: z.string().regex(IsoDateRegex).optional(),
  dueFrom: z.string().regex(IsoDateRegex).optional(),
  dueTo: z.string().regex(IsoDateRegex).optional(),
  invoiceNumber: z.string().trim().max(48).optional(),
});

const FirstInvoiceSchema = z
  .object({
    subscriptionId: z.string().uuid(),
    issueDate: z.string().regex(IsoDateRegex).optional(),
    dueDate: z.string().regex(IsoDateRegex).optional(),
    setupDiscountPaisa: z.number().int().min(0).optional(),
    setupDiscountReason: z.string().trim().max(300).optional(),
    subscriptionDiscountPaisa: z.number().int().min(0).optional(),
    subscriptionDiscountReason: z.string().trim().max(300).optional(),
    setupFeeWaived: z.boolean().optional(),
    customFirstPeriodPaisa: z.number().int().min(0).optional(),
    replacesInvoiceId: z.string().uuid().optional(),
    idempotencyKey: z.string().trim().min(4).max(128).optional(),
  })
  .strict();

const SingleRenewalSchema = z
  .object({
    subscriptionId: z.string().uuid(),
    asOfDate: z.string().regex(IsoDateRegex).optional(),
    issueDate: z.string().regex(IsoDateRegex).optional(),
    dueDate: z.string().regex(IsoDateRegex).optional(),
    billingCycle: z.nativeEnum(BillingCycle).optional(),
    customDiscountPaisa: z.number().int().min(0).optional(),
    customDiscountReason: z.string().trim().max(300).optional(),
    leadTimeDays: z.number().int().min(0).max(90).optional(),
    ignoreHold: z.boolean().optional(),
    replacesInvoiceId: z.string().uuid().optional(),
    idempotencyKey: z.string().trim().min(4).max(128).optional(),
  })
  .strict();

const BatchRenewalSchema = z
  .object({
    asOfDate: z.string().regex(IsoDateRegex).optional(),
    leadTimeDays: z.number().int().min(0).max(90).default(7),
    subscriptionIds: z.array(z.string().uuid()).min(1).max(200).optional(),
    idempotencyKey: z.string().trim().min(4).max(128).optional(),
  })
  .strict();

const CreditNotePreviewSchema = z
  .object({
    amountPaisa: z.number().int().positive(),
  })
  .strict();

const ApplyCreditNoteSchema = z
  .object({
    amountPaisa: z.number().int().positive(),
    reason: z.string().trim().min(5).max(500),
    targetPurpose: z.nativeEnum(AdjustmentTargetPurpose).optional(),
    issuedAt: z.string().regex(IsoDateRegex).optional(),
    excessResolution: z.enum(['CUSTOMER_ADVANCE', 'REFUND']).optional(),
    refundAccountId: z.string().uuid().optional(),
    idempotencyKey: z.string().trim().min(4).max(128).optional(),
  })
  .strict();

const VoidInvoiceSchema = z
  .object({
    reason: z.string().trim().min(5).max(500),
  })
  .strict();

const ApplyAdvanceSchema = z
  .object({
    tenantId: z.string().uuid(),
    amountPaisa: z.number().int().positive().optional(),
    entryDate: z.string().regex(IsoDateRegex).optional(),
    idempotencyKey: z.string().trim().min(4).max(128).optional(),
  })
  .strict();

const ReceivablesQuerySchema = z.object({
  asOfDate: z.string().regex(IsoDateRegex).optional(),
  tenantId: z.string().uuid().optional(),
});

function extractIdempotencyKey(req: Request, bodyKey?: string): string | undefined {
  const header = req.headers['idempotency-key'];
  if (typeof header === 'string' && header.trim()) return header.trim();
  return bodyKey?.trim() || undefined;
}

export function createInvoicesController(prisma: PrismaClient) {
  return {
    list: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const query = ListInvoicesQuerySchema.parse(req.query);
        const data = await listInvoices(prisma, query);
        res.status(200).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    },

    exportList: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const query = ListInvoicesQuerySchema.parse({ ...req.query, page: 1, pageSize: 100 });
        const data = await listInvoices(prisma, query);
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

    receivablesSummary: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const query = ReceivablesQuerySchema.parse(req.query);
        const data = await getReceivablesSummary(prisma, query);
        res.status(200).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    },

    getDetail: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const id = z.string().uuid().parse(req.params.id);
        const invoice = await getInvoiceDetail(prisma, id);
        res.status(200).json({ success: true, data: { invoice } });
      } catch (err) {
        next(err);
      }
    },

    issueFirst: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const body = FirstInvoiceSchema.parse(req.body);
        const result = await generateFirstInvoice(prisma, req.auth, {
          ...body,
          idempotencyKey: extractIdempotencyKey(req, body.idempotencyKey),
        });
        res.status(result.statusCode).json({ success: true, data: result.body });
      } catch (err) {
        next(err);
      }
    },

    previewRenew: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const body = SingleRenewalSchema.parse(req.body);
        const preview = await previewSingleRenewal(prisma, body, req.auth.name);
        res.status(200).json({ success: true, data: { preview } });
      } catch (err) {
        next(err);
      }
    },

    generateRenew: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const body = SingleRenewalSchema.parse(req.body);
        const result = await generateSingleRenewal(prisma, req.auth, {
          ...body,
          idempotencyKey: extractIdempotencyKey(req, body.idempotencyKey),
        });
        res.status(result.statusCode).json({ success: true, data: result.body });
      } catch (err) {
        next(err);
      }
    },

    previewBatchRenew: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const body = BatchRenewalSchema.parse(req.body ?? {});
        const preview = await previewBatchRenewals(prisma, body);
        res.status(200).json({ success: true, data: { preview } });
      } catch (err) {
        next(err);
      }
    },

    executeBatchRenew: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const body = BatchRenewalSchema.parse(req.body ?? {});
        const result = await executeBatchRenewals(prisma, req.auth, {
          ...body,
          idempotencyKey: extractIdempotencyKey(req, body.idempotencyKey),
        });
        res.status(result.statusCode).json({ success: true, data: result.body });
      } catch (err) {
        next(err);
      }
    },

    previewCreditNote: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const id = z.string().uuid().parse(req.params.id);
        const body = CreditNotePreviewSchema.parse(req.body);
        const preview = await previewCreditNote(prisma, id, body.amountPaisa);
        res.status(200).json({ success: true, data: { preview } });
      } catch (err) {
        next(err);
      }
    },

    applyCreditNote: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = z.string().uuid().parse(req.params.id);
        const body = ApplyCreditNoteSchema.parse(req.body);
        const result = await applyCreditNote(prisma, req.auth, id, {
          ...body,
          idempotencyKey: extractIdempotencyKey(req, body.idempotencyKey),
        });
        res.status(result.statusCode).json({ success: true, data: result.body });
      } catch (err) {
        next(err);
      }
    },

    voidInvoice: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = z.string().uuid().parse(req.params.id);
        const body = VoidInvoiceSchema.parse(req.body);
        const invoice = await voidInvoice(prisma, req.auth, id, body.reason);
        res.status(200).json({ success: true, data: { invoice } });
      } catch (err) {
        next(err);
      }
    },

    applyAdvance: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = z.string().uuid().parse(req.params.id);
        const body = ApplyAdvanceSchema.parse(req.body);
        const result = await applyAdvanceToInvoice(prisma, req.auth, id, {
          ...body,
          idempotencyKey: extractIdempotencyKey(req, body.idempotencyKey),
        });
        res.status(result.statusCode).json({ success: true, data: result.body });
      } catch (err) {
        next(err);
      }
    },
  };
}
