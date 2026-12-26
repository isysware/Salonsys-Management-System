import { Router, type NextFunction, type Request, type Response } from 'express';
import {
  AccountLedgerReferenceType,
  AccountType,
  type PrismaClient,
} from '@prisma/client';
import { z } from 'zod';
import { UnauthorizedError } from '../../lib/errors.js';
import { requireAuth, requirePagePermission } from '../auth/auth.middleware.js';
import {
  createPaymentAccount,
  getPaymentAccountDetail,
  getPaymentAccountLedger,
  listPaymentAccounts,
  reconcileAllPaymentAccounts,
  togglePaymentAccountStatus,
  transferBetweenAccounts,
  updatePaymentAccount,
} from './accounts.service.js';

const IsoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

const ListAccountsQuerySchema = z.object({
  accountType: z.nativeEnum(AccountType).optional(),
  isActive: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
});

const CreateAccountSchema = z
  .object({
    name: z.string().trim().min(2).max(128),
    accountType: z.nativeEnum(AccountType),
    accountNumberMasked: z.string().trim().min(2).max(64),
    bankName: z.string().trim().max(120).optional(),
    openingBalancePaisa: z.number().int().min(0).default(0),
  })
  .strict();

const UpdateAccountSchema = z
  .object({
    name: z.string().trim().min(2).max(128).optional(),
    accountNumberMasked: z.string().trim().min(2).max(64).optional(),
    bankName: z.string().trim().max(120).nullable().optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, {
    message: 'At least one account field must be provided.',
  });

const StatusToggleSchema = z
  .object({
    reason: z.string().trim().min(3).max(500).default('Administrative update'),
  })
  .strict();

const LedgerQuerySchema = z.object({
  startDate: z.string().regex(IsoDateRegex).optional(),
  endDate: z.string().regex(IsoDateRegex).optional(),
  referenceType: z.nativeEnum(AccountLedgerReferenceType).optional(),
});

const TransferSchema = z
  .object({
    fromAccountId: z.string().uuid(),
    toAccountId: z.string().uuid(),
    amountPaisa: z.number().int().positive(),
    reason: z.string().trim().min(5).max(500),
    transferredAt: z.string().regex(IsoDateRegex).optional(),
    idempotencyKey: z.string().trim().min(4).max(128).optional(),
  })
  .strict();

function extractIdempotencyKey(req: Request, bodyKey?: string): string | undefined {
  const header = req.headers['idempotency-key'];
  if (typeof header === 'string' && header.trim()) return header.trim();
  return bodyKey?.trim() || undefined;
}

export function createAccountsRouter(prisma: PrismaClient): Router {
  const router = Router();
  const auth = requireAuth(prisma);

  router.get(
    '/',
    auth,
    requirePagePermission('FINANCE_PAYMENT_ACCOUNTS', 'VIEW'),
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const query = ListAccountsQuerySchema.parse(req.query);
        const data = await listPaymentAccounts(prisma, query);
        res.status(200).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get(
    '/reconciliation',
    auth,
    requirePagePermission('FINANCE_PAYMENT_ACCOUNTS', 'VIEW'),
    async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const reconciliation = await reconcileAllPaymentAccounts(prisma);
        res.status(200).json({ success: true, data: { reconciliation } });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/transfers',
    auth,
    requirePagePermission('FINANCE_PAYMENT_ACCOUNTS', 'MANAGE'),
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const body = TransferSchema.parse(req.body);
        const result = await transferBetweenAccounts(prisma, req.auth, {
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
    '/',
    auth,
    requirePagePermission('FINANCE_PAYMENT_ACCOUNTS', 'CREATE'),
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const body = CreateAccountSchema.parse(req.body);
        const account = await createPaymentAccount(prisma, req.auth, body);
        res.status(201).json({ success: true, data: { account } });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get(
    '/:id',
    auth,
    requirePagePermission('FINANCE_PAYMENT_ACCOUNTS', 'VIEW'),
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const id = z.string().uuid().parse(req.params.id);
        const account = await getPaymentAccountDetail(prisma, id);
        res.status(200).json({ success: true, data: { account } });
      } catch (err) {
        next(err);
      }
    }
  );

  router.patch(
    '/:id',
    auth,
    requirePagePermission('FINANCE_PAYMENT_ACCOUNTS', 'EDIT'),
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = z.string().uuid().parse(req.params.id);
        const body = UpdateAccountSchema.parse(req.body);
        const account = await updatePaymentAccount(prisma, req.auth, id, body);
        res.status(200).json({ success: true, data: { account } });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/:id/activate',
    auth,
    requirePagePermission('FINANCE_PAYMENT_ACCOUNTS', 'DEACTIVATE'),
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = z.string().uuid().parse(req.params.id);
        const body = StatusToggleSchema.parse(req.body ?? {});
        const account = await togglePaymentAccountStatus(prisma, req.auth, id, true, body.reason);
        res.status(200).json({ success: true, data: { account } });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/:id/deactivate',
    auth,
    requirePagePermission('FINANCE_PAYMENT_ACCOUNTS', 'DEACTIVATE'),
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = z.string().uuid().parse(req.params.id);
        const body = StatusToggleSchema.parse(req.body ?? {});
        const account = await togglePaymentAccountStatus(prisma, req.auth, id, false, body.reason);
        res.status(200).json({ success: true, data: { account } });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get(
    '/:id/ledger',
    auth,
    requirePagePermission('FINANCE_PAYMENT_ACCOUNTS', 'VIEW'),
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const id = z.string().uuid().parse(req.params.id);
        const query = LedgerQuerySchema.parse(req.query);
        const ledger = await getPaymentAccountLedger(prisma, id, query);
        res.status(200).json({ success: true, data: { ledger } });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get(
    '/:id/ledger/export',
    auth,
    requirePagePermission('FINANCE_PAYMENT_ACCOUNTS', 'EXPORT'),
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const id = z.string().uuid().parse(req.params.id);
        const query = LedgerQuerySchema.parse(req.query);
        const ledger = await getPaymentAccountLedger(prisma, id, query);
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
