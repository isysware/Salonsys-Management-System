import type { Request, Response, NextFunction } from 'express';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FeatureKey, type PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { UnauthorizedError } from '../../lib/errors.js';
import {
  FEATURE_CATALOG_META,
  FEATURE_DEPENDENCIES_META,
  createPlanDraft,
  createPlan,
  createAndPublishPlan,
  discardPlanDraft,
  getPlanByCode,
  getPlanDraftComparison,
  listPlans,
  publishPlanDraft,
  setPlanArchiveStatus,
  updatePlanDraft,
  deleteDevelopmentPlan,
} from './plans.service.js';
import { PLAN_CODE_PATTERN, type PlanCode } from '../../lib/planCode.js';

const PlanCodeParamSchema = z.string().trim().toUpperCase().regex(PLAN_CODE_PATTERN).max(40);

const ListPlansQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  code: PlanCodeParamSchema.optional(),
  isArchived: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
  asOfDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

const PlanDetailQuerySchema = z.object({
  asOfDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

const UpdatePlanDraftSchema = z
  .object({
    entitlementMode: z.enum(['LEGACY_MODULES', 'PAGE_LEVEL']).optional(),
    name: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().min(2).max(1000).optional(),
    monthlyPricePaisa: z.number().int().min(0).optional(),
    annualPricePaisa: z.number().int().min(0).optional(),
    setupFeePaisa: z.number().int().min(0).optional(),
    includedBranches: z.number().int().min(1).max(100).optional(),
    extraBranchMonthlyPricePaisa: z.number().int().min(0).optional(),
    maxBranches: z.number().int().min(1).max(500).optional(),
    maxStaff: z.number().int().min(1).max(5000).optional(),
    maxDevices: z.number().int().min(1).max(1000).optional(),
    allowedModules: z.array(z.nativeEnum(FeatureKey)).optional(),
    registryVersion: z.number().int().positive().optional(),
    pageEntitlementKeys: z.array(z.string().trim().min(1)).optional(),
    effectiveFrom: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    changeReason: z.string().trim().max(1000).optional(),
    expectedVersion: z.number().int().min(1).optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, {
    message: 'At least one draft field must be provided.',
  });

const CreatePlanSchema = z.object({
  entitlementMode: z.enum(['LEGACY_MODULES', 'PAGE_LEVEL']).default('LEGACY_MODULES'),
  name: z.string().trim().min(2).max(80),
  // The description is optional; name and the backend-generated code are the
  // required identity fields. Keep the Prisma string contract by normalizing
  // an omitted/blank description to an empty string.
  description: z.string().trim().max(1000).optional().default(''),
  monthlyPricePaisa: z.number().int().min(0), annualPricePaisa: z.number().int().min(0), setupFeePaisa: z.number().int().min(0),
  includedBranches: z.number().int().min(1).max(100), extraBranchMonthlyPricePaisa: z.number().int().min(0),
  maxBranches: z.number().int().min(1).max(500), maxStaff: z.number().int().min(1).max(5000), maxDevices: z.number().int().min(1).max(1000),
  allowedModules: z.array(z.nativeEnum(FeatureKey)), registryVersion: z.number().int().positive().optional(), pageEntitlementKeys: z.array(z.string().trim().min(1)).optional(), effectiveFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
}).strict();

const PublishPlanSchema = z
  .object({
    effectiveFrom: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    changeReason: z.string().trim().min(3).max(1000).optional(),
    isProvisionalQuotas: z.boolean().optional(),
  })
  .strict();

const CreateAndPublishSchema = CreatePlanSchema.extend({
  changeReason: z.string().trim().min(3).max(1000).optional(),
});

const ArchivePlanSchema = z
  .object({
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

export function createPlansController(prisma: PrismaClient) {
  return {
    getPageEntitlementRegistry: async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const registryPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../page-entitlement-registry.json');
        const registry = JSON.parse(await readFile(registryPath, 'utf8'));
        res.status(200).json({ success: true, data: registry });
      } catch (error) {
        next(error);
      }
    },
    createPlan: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const body = CreatePlanSchema.parse(req.body);
        const plan = await createPlan(prisma, req.auth, body);
        res.status(201).json({ success: true, data: { plan } });
      } catch (err) { next(err); }
    },
    createAndPublishPlan: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const body = CreateAndPublishSchema.parse(req.body);
        const key = req.headers['idempotency-key'];
        const idempotencyKey = Array.isArray(key) ? key[0] : key;
        const result = await createAndPublishPlan(prisma, req.auth, body, idempotencyKey);
        res.status(result.statusCode).json({ success: true, data: result.body });
      } catch (err) { next(err); }
    },
    getFeatureCatalog: async (_req: Request, res: Response): Promise<void> => {
      res.status(200).json({
        success: true,
        data: {
          features: FEATURE_CATALOG_META,
          dependencies: FEATURE_DEPENDENCIES_META,
          totalFeatures: FEATURE_CATALOG_META.length,
        },
      });
    },

    listPlans: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const query = ListPlansQuerySchema.parse(req.query);
        const plans = await listPlans(prisma, query);
        res.status(200).json({ success: true, data: { plans } });
      } catch (err) {
        next(err);
      }
    },

    getPlan: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const code = PlanCodeParamSchema.parse(req.params.code);
        const query = PlanDetailQuerySchema.parse(req.query);
        const plan = await getPlanByCode(prisma, code, query.asOfDate);
        res.status(200).json({ success: true, data: { plan } });
      } catch (err) {
        next(err);
      }
    },

    getVersions: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const code = PlanCodeParamSchema.parse(req.params.code);
        const plan = await getPlanByCode(prisma, code);
        res.status(200).json({
          success: true,
          data: { planCode: plan.code, versions: plan.versions },
        });
      } catch (err) {
        next(err);
      }
    },

    getDraft: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const code = PlanCodeParamSchema.parse(req.params.code);
        const plan = await getPlanByCode(prisma, code);
        res.status(200).json({
          success: true,
          data: { planCode: plan.code, draftVersion: plan.draftVersion },
        });
      } catch (err) {
        next(err);
      }
    },

    compareDraft: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const code = PlanCodeParamSchema.parse(req.params.code);
        const comparison = await getPlanDraftComparison(prisma, code);
        res.status(200).json({ success: true, data: comparison });
      } catch (err) {
        next(err);
      }
    },

    createDraft: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const code = PlanCodeParamSchema.parse(req.params.code);
        const draftVersion = await createPlanDraft(prisma, req.auth, code);
        res.status(201).json({ success: true, data: { draftVersion } });
      } catch (err) {
        next(err);
      }
    },

    updateDraft: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const code = PlanCodeParamSchema.parse(req.params.code);
        const body = UpdatePlanDraftSchema.parse(req.body);
        const draftVersion = await updatePlanDraft(prisma, req.auth, code, body);
        res.status(200).json({ success: true, data: { draftVersion } });
      } catch (err) {
        next(err);
      }
    },

    discardDraft: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const code = PlanCodeParamSchema.parse(req.params.code);
        await discardPlanDraft(prisma, req.auth, code);
        res.status(200).json({
          success: true,
          data: { message: `Unpublished draft for plan '${code}' discarded.` },
        });
      } catch (err) {
        next(err);
      }
    },

    publishDraft: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const code = PlanCodeParamSchema.parse(req.params.code);
        const body = PublishPlanSchema.parse(req.body ?? {});
        const publishedVersion = await publishPlanDraft(prisma, req.auth, code, body);
        res.status(201).json({ success: true, data: { version: publishedVersion } });
      } catch (err) {
        next(err);
      }
    },

    archivePlan: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const code = PlanCodeParamSchema.parse(req.params.code);
        const body = ArchivePlanSchema.parse(req.body ?? {});
        const plan = await setPlanArchiveStatus(prisma, req.auth, code, true, body.reason);
        res.status(200).json({ success: true, data: { plan } });
      } catch (err) {
        next(err);
      }
    },

    unarchivePlan: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const code = PlanCodeParamSchema.parse(req.params.code);
        const body = ArchivePlanSchema.parse(req.body ?? {});
        const plan = await setPlanArchiveStatus(prisma, req.auth, code, false, body.reason);
        res.status(200).json({ success: true, data: { plan } });
      } catch (err) {
        next(err);
      }
    },

    deleteDevelopmentPlan: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const code = PlanCodeParamSchema.parse(req.params.code);
        const plan = await deleteDevelopmentPlan(prisma, req.auth, code);
        res.status(200).json({ success: true, data: { plan } });
      } catch (err) {
        next(err);
      }
    },
  };
}
