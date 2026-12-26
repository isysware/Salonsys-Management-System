import { Router, type Request, type Response, type NextFunction } from 'express';
import type { PrismaClient } from '@prisma/client';
import { requireAuth, requirePagePermission } from '../auth/auth.middleware.js';
import { createSubscriptionsController } from './subscriptions.controller.js';

export function createSubscriptionsRouter(prisma: PrismaClient): Router {
  const router = Router();
  const controller = createSubscriptionsController(prisma);
  const auth = requireAuth(prisma);

  router.get('/', auth, requirePagePermission('SUBSCRIPTIONS_REGISTER', 'VIEW'), controller.list);
  router.post(
    '/',
    auth,
    requirePagePermission('SUBSCRIPTIONS_REGISTER', 'CREATE'),
    controller.create
  );
  router.get(
    '/:id',
    auth,
    requirePagePermission('SUBSCRIPTIONS_REGISTER', 'VIEW'),
    controller.getDetail
  );
  router.get(
    '/:id/contract',
    auth,
    requirePagePermission('SUBSCRIPTIONS_REGISTER', 'VIEW'),
    controller.getContract
  );
  router.get(
    '/:id/pricing-history',
    auth,
    requirePagePermission('SUBSCRIPTIONS_REGISTER', 'VIEW'),
    controller.getPricingHistory
  );
  router.get(
    '/:id/discounts',
    auth,
    requirePagePermission('SUBSCRIPTIONS_REGISTER', 'VIEW'),
    controller.getDiscounts
  );
  router.get(
    '/:id/scheduled-changes',
    auth,
    requirePagePermission('SUBSCRIPTIONS_REGISTER', 'VIEW'),
    controller.getScheduledChanges
  );
  router.get(
    '/:id/lifecycle-history',
    auth,
    requirePagePermission('SUBSCRIPTIONS_REGISTER', 'VIEW'),
    controller.getLifecycleHistory
  );
  router.get(
    '/:id/renewal-eligibility',
    auth,
    requirePagePermission('SUBSCRIPTIONS_REGISTER', 'VIEW'),
    controller.renewalEligibility
  );

  // Lifecycle transitions: SUSPEND / CANCEL require DEACTIVATE; others require MANAGE
  router.post(
    '/:id/lifecycle',
    auth,
    (req: Request, res: Response, next: NextFunction) => {
      const action = req.body?.action;
      const requiredAction =
        action === 'SUSPEND' || action === 'CANCEL' ? 'DEACTIVATE' : 'MANAGE';
      requirePagePermission('SUBSCRIPTIONS_REGISTER', requiredAction)(req, res, next);
    },
    controller.lifecycle
  );

  // Pricing adjustments & discounts
  router.post(
    '/:id/price-adjustments/preview',
    auth,
    requirePagePermission('SUBSCRIPTIONS_REGISTER', 'VIEW'),
    controller.previewPriceAdjustment
  );
  router.post(
    '/:id/price-adjustments',
    auth,
    requirePagePermission('SUBSCRIPTIONS_REGISTER', 'MANAGE'),
    controller.applyPriceAdjustment
  );
  router.post(
    '/bulk-price-migration',
    auth,
    requirePagePermission('PLANS_BUILDER', 'MANAGE'),
    controller.bulkPriceMigration
  );
  router.post(
    '/:id/discounts',
    auth,
    requirePagePermission('SUBSCRIPTIONS_REGISTER', 'MANAGE'),
    controller.applyDiscount
  );
  router.delete(
    '/:id/discounts/:discountId',
    auth,
    requirePagePermission('SUBSCRIPTIONS_REGISTER', 'MANAGE'),
    controller.removeDiscount
  );

  // Plan changes & scheduled changes
  router.post(
    '/:id/plan-change/preview',
    auth,
    requirePagePermission('SUBSCRIPTIONS_REGISTER', 'VIEW'),
    controller.previewPlanChange
  );
  router.post(
    '/:id/scheduled-changes',
    auth,
    requirePagePermission('SUBSCRIPTIONS_REGISTER', 'MANAGE'),
    controller.executeOrSchedulePlanChange
  );
  router.delete(
    '/:id/scheduled-changes/:changeId',
    auth,
    requirePagePermission('SUBSCRIPTIONS_REGISTER', 'MANAGE'),
    controller.cancelScheduledChange
  );

  return router;
}
