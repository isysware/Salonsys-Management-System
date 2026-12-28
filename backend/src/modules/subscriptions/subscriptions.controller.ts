import type { Request, Response, NextFunction } from 'express';
import {
  BillingAnchorType,
  BillingCycle,
  ChangeTiming,
  DiscountType,
  SubscriptionLifecycleActionType,
  SubscriptionStatus,
  type PrismaClient,
} from '@prisma/client';
import { PLAN_CODE_PATTERN } from '../../lib/planCode.js';
import { z } from 'zod';
import { UnauthorizedError, ValidationError } from '../../lib/errors.js';
import {
  applySubscriptionPriceAdjustment,
  applyTemporaryDiscount,
  cancelScheduledChange,
  createOrExecutePlanChange,
  createSubscriptionForTenant,
  getSubscriptionDetail,
  getSubscriptionRenewalEligibility,
  listSubscriptions,
  manageSubscriptionLifecycle,
  previewPlanChange,
  previewPriceAdjustment,
  removeTemporaryDiscount,
} from './subscriptions.service.js';

const UuidSchema = z.string().uuid('Invalid identifier format.');

const ListSubscriptionsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  search: z.string().trim().max(120).optional(),
  status: z.nativeEnum(SubscriptionStatus).optional(),
  planCode: z.string().trim().toUpperCase().regex(PLAN_CODE_PATTERN).max(40).optional(),
  billingCycle: z.nativeEnum(BillingCycle).optional(),
  tenantId: z.string().uuid().optional(),
});

const CreateSubscriptionSchema = z
  .object({
    tenantId: z.string().uuid(),
    planCode: z.string().trim().toUpperCase().regex(PLAN_CODE_PATTERN).max(40),
    planVersionId: z.string().uuid().optional(),
    billingCycle: z.nativeEnum(BillingCycle),
    billingAnchorType: z.nativeEnum(BillingAnchorType).optional(),
    startDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    periodEnd: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    extraBranches: z.number().int().min(0).max(50).optional(),
    agreedMonthlyPricePaisa: z.number().int().min(0).optional(),
    setupFeeWaived: z.boolean().optional(),
  })
  .strict();

const LifecycleSchema = z
  .object({
    action: z.nativeEnum(SubscriptionLifecycleActionType),
    reason: z.string().trim().max(500).optional(),
    graceDays: z.number().int().min(1).max(60).optional(),
    graceUntil: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    manualHold: z.boolean().optional(),
    authorizedOverride: z.boolean().optional(),
    billingCycle: z.nativeEnum(BillingCycle).optional(),
    asOfDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
  })
  .strict();

const PriceAdjustmentPreviewSchema = z
  .object({
    newMonthlyPaisa: z.number().int().min(0),
    timing: z.nativeEnum(ChangeTiming),
    asOfDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
  })
  .strict();

const PriceAdjustmentApplySchema = z
  .object({
    newMonthlyPaisa: z.number().int().min(0),
    timing: z.nativeEnum(ChangeTiming),
    effectiveDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    reason: z.string().trim().min(3).max(500),
    isCustomNegotiated: z.boolean().optional(),
    approvedBy: z.string().trim().max(128).optional(),
  })
  .strict();

const BulkPriceMigrationSchema = z.object({
  subscriptionIds: z.array(UuidSchema).min(1).max(500),
  newMonthlyPaisa: z.number().int().min(0),
  timing: z.nativeEnum(ChangeTiming).default(ChangeTiming.NEXT_RENEWAL),
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  reason: z.string().trim().min(3).max(500),
  isCustomNegotiated: z.boolean().optional(),
  approvedBy: z.string().trim().max(128).optional(),
  allOrNothing: z.boolean().default(true),
}).strict();

const ApplyDiscountSchema = z
  .object({
    discountType: z.nativeEnum(DiscountType),
    discountValue: z.number().int().min(1),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    reason: z.string().trim().min(3).max(500),
  })
  .strict();

const PlanChangePreviewSchema = z
  .object({
    targetPlanCode: z.string().trim().toUpperCase().regex(PLAN_CODE_PATTERN).max(40),
    targetPlanVersionId: z.string().uuid().optional(),
    targetExtraBranches: z.number().int().min(0).max(50).optional(),
    timing: z.nativeEnum(ChangeTiming),
    asOfDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
  })
  .strict();

const ScheduledChangeExecuteSchema = z
  .object({
    targetPlanCode: z.string().trim().toUpperCase().regex(PLAN_CODE_PATTERN).max(40),
    targetPlanVersionId: z.string().uuid().optional(),
    targetExtraBranches: z.number().int().min(0).max(50).optional(),
    timing: z.nativeEnum(ChangeTiming),
    effectiveDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    reason: z.string().trim().min(3).max(500),
    authorizedOverride: z.boolean().optional(),
    expectedSubscriptionVersion: z.number().int().positive().optional(),
  })
  .strict();

export function createSubscriptionsController(prisma: PrismaClient) {
  return {
    list: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const query = ListSubscriptionsQuerySchema.parse(req.query);
        const data = await listSubscriptions(prisma, query);
        res.status(200).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    },

    getDetail: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const id = UuidSchema.parse(req.params.id);
        const data = await getSubscriptionDetail(prisma, id);
        res.status(200).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    },

    getContract: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const id = UuidSchema.parse(req.params.id);
        const data = await getSubscriptionDetail(prisma, id);
        res.status(200).json({
          success: true,
          data: {
            subscription: data.subscription,
            contractedPlanVersion: data.contractedPlanVersion,
            contractSnapshot: data.contractSnapshot,
          },
        });
      } catch (err) {
        next(err);
      }
    },

    getPricingHistory: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const id = UuidSchema.parse(req.params.id);
        const data = await getSubscriptionDetail(prisma, id);
        res.status(200).json({ success: true, data: { priceHistory: data.priceHistory } });
      } catch (err) {
        next(err);
      }
    },

    getDiscounts: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const id = UuidSchema.parse(req.params.id);
        const data = await getSubscriptionDetail(prisma, id);
        res.status(200).json({ success: true, data: { temporaryDiscounts: data.temporaryDiscounts } });
      } catch (err) {
        next(err);
      }
    },

    getScheduledChanges: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const id = UuidSchema.parse(req.params.id);
        const data = await getSubscriptionDetail(prisma, id);
        res.status(200).json({ success: true, data: { scheduledChanges: data.scheduledChanges } });
      } catch (err) {
        next(err);
      }
    },

    getLifecycleHistory: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const id = UuidSchema.parse(req.params.id);
        const data = await getSubscriptionDetail(prisma, id);
        res.status(200).json({ success: true, data: { lifecycleHistory: data.lifecycleHistory } });
      } catch (err) {
        next(err);
      }
    },

    create: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const body = CreateSubscriptionSchema.parse(req.body);
        const subscription = await createSubscriptionForTenant(prisma, req.auth, body);
        res.status(201).json({ success: true, data: { subscription } });
      } catch (err) {
        next(err);
      }
    },

    lifecycle: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = UuidSchema.parse(req.params.id);
        const body = LifecycleSchema.parse(req.body);
        const subscription = await manageSubscriptionLifecycle(prisma, req.auth, id, body);
        res.status(200).json({ success: true, data: { subscription } });
      } catch (err) {
        next(err);
      }
    },

    previewPriceAdjustment: async (
      req: Request,
      res: Response,
      next: NextFunction
    ): Promise<void> => {
      try {
        const id = UuidSchema.parse(req.params.id);
        const body = PriceAdjustmentPreviewSchema.parse(req.body);
        const preview = await previewPriceAdjustment(prisma, id, body);
        res.status(200).json({ success: true, data: { preview } });
      } catch (err) {
        next(err);
      }
    },

    applyPriceAdjustment: async (
      req: Request,
      res: Response,
      next: NextFunction
    ): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = UuidSchema.parse(req.params.id);
        const body = PriceAdjustmentApplySchema.parse(req.body);
        const data = await applySubscriptionPriceAdjustment(prisma, req.auth, id, body);
        res.status(200).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    },

    bulkPriceMigration: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const body = BulkPriceMigrationSchema.parse(req.body);
        const input = { newMonthlyPaisa: body.newMonthlyPaisa, timing: body.timing, effectiveDate: body.effectiveDate, reason: body.reason, isCustomNegotiated: body.isCustomNegotiated, approvedBy: body.approvedBy };
        const previews: Array<{ subscriptionId: string; preview?: unknown; error?: string }> = [];
        for (const subscriptionId of body.subscriptionIds) {
          try { previews.push({ subscriptionId, preview: await previewPriceAdjustment(prisma, subscriptionId, { newMonthlyPaisa: body.newMonthlyPaisa, timing: body.timing, asOfDate: body.effectiveDate }) }); }
          catch (err) { previews.push({ subscriptionId, error: err instanceof Error ? err.message : 'Preview failed.' }); }
        }
        const invalid = previews.filter((row) => row.error);
        if (body.allOrNothing && invalid.length) throw new ValidationError(`Bulk migration preflight failed for ${invalid.length} subscription(s).`, invalid);
        const results = [];
        for (const row of previews) {
          if (row.error) { results.push({ subscriptionId: row.subscriptionId, outcome: 'FAILED', message: row.error }); continue; }
          try { results.push({ subscriptionId: row.subscriptionId, outcome: 'APPLIED', result: await applySubscriptionPriceAdjustment(prisma, req.auth, row.subscriptionId, input) }); }
          catch (err) { if (body.allOrNothing) throw err; results.push({ subscriptionId: row.subscriptionId, outcome: 'FAILED', message: err instanceof Error ? err.message : 'Migration failed.' }); }
        }
        res.status(200).json({ success: true, data: { allOrNothing: body.allOrNothing, total: results.length, applied: results.filter((r) => r.outcome === 'APPLIED').length, failed: results.filter((r) => r.outcome === 'FAILED').length, results } });
      } catch (err) { next(err); }
    },

    applyDiscount: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = UuidSchema.parse(req.params.id);
        const body = ApplyDiscountSchema.parse(req.body);
        const discount = await applyTemporaryDiscount(prisma, req.auth, id, body);
        res.status(201).json({ success: true, data: { discount } });
      } catch (err) {
        next(err);
      }
    },

    removeDiscount: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = UuidSchema.parse(req.params.id);
        const discountId = UuidSchema.parse(req.params.discountId);
        const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
        await removeTemporaryDiscount(prisma, req.auth, id, discountId, reason);
        res.status(200).json({
          success: true,
          data: { message: 'Temporary discount removed.' },
        });
      } catch (err) {
        next(err);
      }
    },

    previewPlanChange: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const id = UuidSchema.parse(req.params.id);
        const body = PlanChangePreviewSchema.parse(req.body);
        const preview = await previewPlanChange(prisma, id, body);
        res.status(200).json({ success: true, data: { preview } });
      } catch (err) {
        next(err);
      }
    },

    executeOrSchedulePlanChange: async (
      req: Request,
      res: Response,
      next: NextFunction
    ): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = UuidSchema.parse(req.params.id);
        const body = ScheduledChangeExecuteSchema.parse(req.body);
        const data = await createOrExecutePlanChange(prisma, req.auth, id, body);
        res.status(data.appliedImmediately ? 200 : 201).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    },

    cancelScheduledChange: async (
      req: Request,
      res: Response,
      next: NextFunction
    ): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = UuidSchema.parse(req.params.id);
        const changeId = UuidSchema.parse(req.params.changeId);
        const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
        const scheduledChange = await cancelScheduledChange(prisma, req.auth, id, changeId, reason);
        res.status(200).json({ success: true, data: { scheduledChange } });
      } catch (err) {
        next(err);
      }
    },

    renewalEligibility: async (
      req: Request,
      res: Response,
      next: NextFunction
    ): Promise<void> => {
      try {
        const id = UuidSchema.parse(req.params.id);
        const asOfDate =
          typeof req.query.asOfDate === 'string' ? req.query.asOfDate : undefined;
        const eligibility = await getSubscriptionRenewalEligibility(prisma, id, asOfDate);
        res.status(200).json({ success: true, data: { eligibility } });
      } catch (err) {
        next(err);
      }
    },
  };
}
