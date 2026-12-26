import type { Request, Response, NextFunction } from 'express';
import {
  BillingAnchorType,
  BillingCycle,
  TenantStatus,
  type PrismaClient,
} from '@prisma/client';
import { PLAN_CODE_PATTERN } from '../../lib/planCode.js';
import { z } from 'zod';
import { UnauthorizedError } from '../../lib/errors.js';
import {
  getTenantIntegrationDetails,
  requestOwnerActivation,
  updateTenantExternalMapping,
} from '../integration/outbox.service.js';
import {
  abandonStagedOnboarding,
  completeStagedOnboarding,
  getStagedOnboarding,
  retryOnboardingProvisioning,
  saveOnboardingStage,
  startStagedOnboarding,
} from './onboarding.service.js';
import {
  addTenantBranch,
  deactivateTenantBranch,
  getTenantActivityHistory,
  getTenantDetail,
  getTenantOwner,
  listTenantBranches,
  listTenants,
  onboardTenantAtomically,
  resolveTenantSubscriptionEntitlements,
  transitionTenantStatus,
  updateTenantBranch,
  updateTenantOwner,
  updateTenantProfile,
} from './tenants.service.js';

const UuidSchema = z.string().uuid('Invalid identifier format.');

const ListTenantsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  search: z.string().trim().max(120).optional(),
  status: z.nativeEnum(TenantStatus).optional(),
  planCode: z.string().trim().toUpperCase().regex(PLAN_CODE_PATTERN).max(40).optional(),
});

const BranchSchema = z
  .object({
    branchCode: z.string().trim().max(32).optional(),
    name: z.string().trim().min(2).max(128),
    isPrimary: z.boolean(),
    address: z.string().trim().min(3).max(500),
    city: z.string().trim().min(2).max(80),
    phone: z.string().trim().min(6).max(32),
    managerName: z.string().trim().max(128).optional(),
  })
  .strict();

const OwnerSchema = z
  .object({
    name: z.string().trim().min(2).max(128),
    email: z.string().trim().email().max(255),
    phone: z.string().trim().min(6).max(32),
    city: z.string().trim().min(2).max(80),
    proposedUsername: z.string().trim().min(3).max(64).optional(),
    cnicMasked: z.string().trim().max(32).optional(),
  })
  .strict();

const AtomicOnboardSchema = z
  .object({
    name: z.string().trim().min(2).max(160),
    slug: z.string().trim().min(3).max(80),
    timezone: z.string().trim().max(64).optional(),
    notes: z.string().trim().max(1000).optional(),
    owner: OwnerSchema,
    branches: z.array(BranchSchema).min(1).max(50),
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
    agreedMonthlyPaisa: z.number().int().min(0).optional(),
    agreedSetupFeePaisa: z.number().int().min(0).optional(),
    extraBranchPricePaisa: z.number().int().min(0).optional(),
    setupFeeWaived: z.boolean().optional(),
    discountPaisa: z.number().int().min(0).optional(),
    idempotencyKey: z.string().trim().min(4).max(128).optional(),
  })
  .strict();

const StartOnboardingSchema = z
  .object({
    idempotencyKey: z.string().trim().min(4).max(128).optional(),
    initialBusiness: z
      .object({
        name: z.string().trim().min(2).max(160),
        slug: z.string().trim().min(3).max(80),
        timezone: z.string().trim().max(64).optional(),
        notes: z.string().trim().max(1000).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

const SaveStageSchema = z.discriminatedUnion('stage', [
  z
    .object({
      stage: z.literal(1),
      data: z
        .object({
          name: z.string().trim().min(2).max(160),
          slug: z.string().trim().min(3).max(80),
          timezone: z.string().trim().max(64).optional(),
          notes: z.string().trim().max(1000).optional(),
        })
        .strict(),
    })
    .strict(),
  z
    .object({
      stage: z.literal(2),
      data: z.object({ branches: z.array(BranchSchema).min(1).max(50) }).strict(),
    })
    .strict(),
  z
    .object({
      stage: z.literal(3),
      data: z.object({ owner: OwnerSchema }).strict(),
    })
    .strict(),
  z
    .object({
      stage: z.literal(4),
      data: z
        .object({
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
          agreedMonthlyPaisa: z.number().int().min(0).optional(),
          agreedSetupFeePaisa: z.number().int().min(0).optional(),
          extraBranchPricePaisa: z.number().int().min(0).optional(),
          setupFeeWaived: z.boolean().optional(),
          discountPaisa: z.number().int().min(0).optional(),
        })
        .strict(),
    })
    .strict(),
  z
    .object({
      stage: z.literal(5),
      data: z.object({ reviewed: z.literal(true) }).strict(),
    })
    .strict(),
]);

const UpdateTenantSchema = z
  .object({
    name: z.string().trim().min(2).max(160).optional(),
    timezone: z.string().trim().min(2).max(64).optional(),
    notes: z.string().trim().max(1000).nullable().optional(),
    setupFulfilled: z.boolean().optional(),
    setupFulfilledAt: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable()
      .optional(),
    expectedVersion: z.number().int().min(1).optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, {
    message: 'At least one permitted field must be provided.',
  });

const TenantStatusTransitionSchema = z
  .object({
    status: z.nativeEnum(TenantStatus),
    reason: z.string().trim().min(3).max(500),
  })
  .strict();

const UpdateOwnerSchema = OwnerSchema.partial().refine((d) => Object.keys(d).length > 0, {
  message: 'At least one owner field must be supplied.',
});

const UpdateBranchSchema = BranchSchema.partial().refine((d) => Object.keys(d).length > 0, {
  message: 'At least one branch field must be supplied.',
});

const UpdateIntegrationSchema = z
  .object({
    externalTenantId: z.string().trim().max(128).nullable().optional(),
    externalDefaultBranchId: z.string().trim().max(128).nullable().optional(),
    externalOwnerUserId: z.string().trim().max(128).nullable().optional(),
    syncStatus: z.enum(['PENDING', 'FAILED', 'UNCONFIGURED']).optional(),
    lastSyncError: z.string().trim().max(1000).nullable().optional(),
  })
  .strict();

function extractIdempotencyKey(req: Request, bodyKey?: string): string | undefined {
  const header = req.headers['idempotency-key'];
  if (typeof header === 'string' && header.trim()) return header.trim();
  return bodyKey?.trim() || undefined;
}

export function createTenantsController(prisma: PrismaClient) {
  return {
    listTenants: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const query = ListTenantsQuerySchema.parse(req.query);
        const data = await listTenants(prisma, query);
        res.status(200).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    },

    onboardAtomic: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const body = AtomicOnboardSchema.parse(req.body);
        const idempotencyKey = extractIdempotencyKey(req, body.idempotencyKey);
        const result = await onboardTenantAtomically(prisma, req.auth, {
          ...body,
          idempotencyKey,
        });
        res.status(result.statusCode).json({
          success: true,
          data: result.body,
          ...(result.replayed ? { idempotentReplay: true } : {}),
        });
      } catch (err) {
        next(err);
      }
    },

    startOnboarding: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const body = StartOnboardingSchema.parse(req.body ?? {});
        const idempotencyKey = extractIdempotencyKey(req, body.idempotencyKey);
        const result = await startStagedOnboarding(prisma, req.auth, {
          ...body,
          idempotencyKey,
        });
        res.status(result.statusCode).json({ success: true, data: result.body });
      } catch (err) {
        next(err);
      }
    },

    getOnboarding: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const id = UuidSchema.parse(req.params.onboardingId);
        const onboarding = await getStagedOnboarding(prisma, id);
        res.status(200).json({ success: true, data: { onboarding } });
      } catch (err) {
        next(err);
      }
    },

    saveOnboardingStage: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = UuidSchema.parse(req.params.onboardingId);
        const body = SaveStageSchema.parse(req.body);
        const onboarding = await saveOnboardingStage(
          prisma,
          req.auth,
          id,
          body.stage,
          body.data as Record<string, unknown>
        );
        res.status(200).json({ success: true, data: { onboarding } });
      } catch (err) {
        next(err);
      }
    },

    completeOnboarding: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = UuidSchema.parse(req.params.onboardingId);
        const idempotencyKey = extractIdempotencyKey(
          req,
          typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey : undefined
        );
        const result = await completeStagedOnboarding(prisma, req.auth, id, idempotencyKey);
        res.status(result.statusCode).json({
          success: true,
          data: result.body,
          ...(result.replayed ? { idempotentReplay: true } : {}),
        });
      } catch (err) {
        next(err);
      }
    },

    retryOnboarding: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = UuidSchema.parse(req.params.onboardingId);
        const note = typeof req.body?.note === 'string' ? req.body.note : undefined;
        const data = await retryOnboardingProvisioning(prisma, req.auth, id, note);
        res.status(200).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    },

    abandonOnboarding: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = UuidSchema.parse(req.params.onboardingId);
        const body = z.object({ reason: z.string().trim().min(3).max(500) }).parse(req.body);
        const onboarding = await abandonStagedOnboarding(prisma, req.auth, id, body.reason);
        res.status(200).json({ success: true, data: { onboarding } });
      } catch (err) {
        next(err);
      }
    },

    getOnboardingHistory: async (
      req: Request,
      res: Response,
      next: NextFunction
    ): Promise<void> => {
      try {
        const id = UuidSchema.parse(req.params.onboardingId);
        const onboarding = await getStagedOnboarding(prisma, id);
        res.status(200).json({
          success: true,
          data: { onboardingId: onboarding.id, history: onboarding.stageHistory },
        });
      } catch (err) {
        next(err);
      }
    },

    getTenant: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const id = UuidSchema.parse(req.params.id);
        const data = await getTenantDetail(prisma, id);
        res.status(200).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    },

    updateTenant: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = UuidSchema.parse(req.params.id);
        const body = UpdateTenantSchema.parse(req.body);
        const tenant = await updateTenantProfile(prisma, req.auth, id, body);
        res.status(200).json({ success: true, data: { tenant } });
      } catch (err) {
        next(err);
      }
    },

    transitionStatus: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = UuidSchema.parse(req.params.id);
        const body = TenantStatusTransitionSchema.parse(req.body);
        const tenant = await transitionTenantStatus(prisma, req.auth, id, body);
        res.status(200).json({ success: true, data: { tenant } });
      } catch (err) {
        next(err);
      }
    },

    getOwner: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const id = UuidSchema.parse(req.params.id);
        const owner = await getTenantOwner(prisma, id);
        res.status(200).json({ success: true, data: { owner } });
      } catch (err) {
        next(err);
      }
    },

    updateOwner: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = UuidSchema.parse(req.params.id);
        const body = UpdateOwnerSchema.parse(req.body);
        const owner = await updateTenantOwner(prisma, req.auth, id, body);
        res.status(200).json({ success: true, data: { owner } });
      } catch (err) {
        next(err);
      }
    },

    listBranches: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const id = UuidSchema.parse(req.params.id);
        const branches = await listTenantBranches(prisma, id);
        res.status(200).json({ success: true, data: { branches } });
      } catch (err) {
        next(err);
      }
    },

    addBranch: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = UuidSchema.parse(req.params.id);
        const body = BranchSchema.parse(req.body);
        const branch = await addTenantBranch(prisma, req.auth, id, body);
        res.status(201).json({ success: true, data: { branch } });
      } catch (err) {
        next(err);
      }
    },

    updateBranch: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = UuidSchema.parse(req.params.id);
        const branchId = UuidSchema.parse(req.params.branchId);
        const body = UpdateBranchSchema.parse(req.body);
        const branch = await updateTenantBranch(prisma, req.auth, id, branchId, body);
        res.status(200).json({ success: true, data: { branch } });
      } catch (err) {
        next(err);
      }
    },

    deactivateBranch: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = UuidSchema.parse(req.params.id);
        const branchId = UuidSchema.parse(req.params.branchId);
        const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
        const branch = await deactivateTenantBranch(prisma, req.auth, id, branchId, reason);
        res.status(200).json({ success: true, data: { branch } });
      } catch (err) {
        next(err);
      }
    },

    getEntitlements: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const id = UuidSchema.parse(req.params.id);
        const entitlements = await resolveTenantSubscriptionEntitlements(prisma, id);
        res.status(200).json({ success: true, data: { entitlements } });
      } catch (err) {
        next(err);
      }
    },

    getHistory: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const id = UuidSchema.parse(req.params.id);
        const history = await getTenantActivityHistory(prisma, id);
        res.status(200).json({ success: true, data: history });
      } catch (err) {
        next(err);
      }
    },

    getIntegration: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const id = UuidSchema.parse(req.params.id);
        const data = await getTenantIntegrationDetails(prisma, id);
        res.status(200).json({ success: true, data });
      } catch (err) {
        next(err);
      }
    },

    updateIntegration: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const id = UuidSchema.parse(req.params.id);
        const body = UpdateIntegrationSchema.parse(req.body);
        const mapping = await updateTenantExternalMapping(prisma, req.auth, id, body);
        res.status(200).json({ success: true, data: { externalMapping: mapping } });
      } catch (err) {
        next(err);
      }
    },
    ownerActivation: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try { if (!req.auth) throw new UnauthorizedError(); const id = UuidSchema.parse(req.params.id); const data = await requestOwnerActivation(prisma, req.auth, id); res.status(200).json({ success: true, data }); } catch (err) { next(err); }
    },
  };
}
