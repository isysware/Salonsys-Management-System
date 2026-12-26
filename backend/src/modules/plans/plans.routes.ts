import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { requireAuth, requirePagePermission, requireRole } from '../auth/auth.middleware.js';
import { createPlansController } from './plans.controller.js';

export function createPlansRouter(prisma: PrismaClient): Router {
  const router = Router();
  const controller = createPlansController(prisma);
  const auth = requireAuth(prisma);

  router.get(
    '/features/catalog',
    auth,
    requirePagePermission('PLANS_BUILDER', 'VIEW'),
    controller.getFeatureCatalog
  );
  router.get(
    '/page-entitlements/catalog',
    auth,
    requirePagePermission('PLANS_BUILDER', 'VIEW'),
    controller.getPageEntitlementRegistry
  );
  router.get('/', auth, requirePagePermission('PLANS_BUILDER', 'VIEW'), controller.listPlans);
  router.post('/', auth, requirePagePermission('PLANS_BUILDER', 'CREATE'), controller.createPlan);
  router.post('/create-and-publish', auth, requirePagePermission('PLANS_BUILDER', 'PUBLISH'), controller.createAndPublishPlan);
  router.get('/:code', auth, requirePagePermission('PLANS_BUILDER', 'VIEW'), controller.getPlan);
  router.get(
    '/:code/versions',
    auth,
    requirePagePermission('PLANS_BUILDER', 'VIEW'),
    controller.getVersions
  );
  router.get(
    '/:code/draft',
    auth,
    requirePagePermission('PLANS_BUILDER', 'VIEW'),
    controller.getDraft
  );
  router.get(
    '/:code/draft/compare',
    auth,
    requirePagePermission('PLANS_BUILDER', 'VIEW'),
    controller.compareDraft
  );

  router.post(
    '/:code/draft',
    auth,
    requirePagePermission('PLANS_BUILDER', 'CREATE'),
    controller.createDraft
  );
  router.patch(
    '/:code/draft',
    auth,
    requirePagePermission('PLANS_BUILDER', 'EDIT'),
    controller.updateDraft
  );
  router.delete(
    '/:code/draft',
    auth,
    requirePagePermission('PLANS_BUILDER', 'EDIT'),
    controller.discardDraft
  );

  router.post(
    '/:code/publish',
    auth,
    requirePagePermission('PLANS_BUILDER', 'PUBLISH'),
    controller.publishDraft
  );
  router.post(
    '/:code/archive',
    auth,
    requirePagePermission('PLANS_BUILDER', 'DEACTIVATE'),
    controller.archivePlan
  );
  router.post(
    '/:code/unarchive',
    auth,
    requirePagePermission('PLANS_BUILDER', 'DEACTIVATE'),
    controller.unarchivePlan
  );
  router.delete(
    '/:code',
    auth,
    requireRole('SUPER_ADMIN'),
    controller.deleteDevelopmentPlan
  );

  return router;
}
