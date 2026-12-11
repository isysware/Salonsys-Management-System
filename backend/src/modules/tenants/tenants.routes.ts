import { Router, type Request, type Response, type NextFunction } from 'express';
import type { PrismaClient } from '@prisma/client';
import { requireAuth, requirePagePermission } from '../auth/auth.middleware.js';
import { createTenantsController } from './tenants.controller.js';

export function createTenantsRouter(prisma: PrismaClient): Router {
  const router = Router();
  const controller = createTenantsController(prisma);
  const auth = requireAuth(prisma);

  // Staged Onboarding Routes (mounted BEFORE /:id so 'onboarding' and 'onboard' never collide with UUID params)
  router.post(
    '/onboard',
    auth,
    requirePagePermission('CLIENTS_ONBOARDING', 'CREATE'),
    controller.onboardAtomic
  );
  router.post(
    '/onboarding/start',
    auth,
    requirePagePermission('CLIENTS_ONBOARDING', 'CREATE'),
    controller.startOnboarding
  );
  router.get(
    '/onboarding/:onboardingId',
    auth,
    requirePagePermission('CLIENTS_ONBOARDING', 'VIEW'),
    controller.getOnboarding
  );
  router.patch(
    '/onboarding/:onboardingId/stage',
    auth,
    requirePagePermission('CLIENTS_ONBOARDING', 'CREATE'),
    controller.saveOnboardingStage
  );
  router.post(
    '/onboarding/:onboardingId/complete',
    auth,
    requirePagePermission('CLIENTS_ONBOARDING', 'CREATE'),
    controller.completeOnboarding
  );
  router.post(
    '/onboarding/:onboardingId/retry',
    auth,
    requirePagePermission('CLIENTS_ONBOARDING', 'CREATE'),
    controller.retryOnboarding
  );
  router.post(
    '/onboarding/:onboardingId/abandon',
    auth,
    requirePagePermission('CLIENTS_ONBOARDING', 'CREATE'),
    controller.abandonOnboarding
  );
  router.get(
    '/onboarding/:onboardingId/history',
    auth,
    requirePagePermission('CLIENTS_ONBOARDING', 'VIEW'),
    controller.getOnboardingHistory
  );

  // Tenant Directory & Detail Routes
  router.get('/', auth, requirePagePermission('CLIENTS_DIRECTORY', 'VIEW'), controller.listTenants);
  router.post(
    '/',
    auth,
    requirePagePermission('CLIENTS_ONBOARDING', 'CREATE'),
    controller.onboardAtomic
  );
  router.get('/:id', auth, requirePagePermission('CLIENTS_DETAIL', 'VIEW'), controller.getTenant);
  router.patch('/:id', auth, requirePagePermission('CLIENTS_DETAIL', 'EDIT'), controller.updateTenant);

  // Destructive/Suspension transitions require DEACTIVATE; operational status shifts require EDIT
  router.post(
    '/:id/status',
    auth,
    (req: Request, res: Response, next: NextFunction) => {
      const targetStatus = req.body?.status;
      const requiredAction =
        targetStatus === 'SUSPENDED' || targetStatus === 'CANCELLED' ? 'DEACTIVATE' : 'EDIT';
      requirePagePermission('CLIENTS_DETAIL', requiredAction)(req, res, next);
    },
    controller.transitionStatus
  );

  // Owner & Branches
  router.get(
    '/:id/owner',
    auth,
    requirePagePermission('CLIENTS_DETAIL', 'VIEW'),
    controller.getOwner
  );
  router.put(
    '/:id/owner',
    auth,
    requirePagePermission('CLIENTS_DETAIL', 'EDIT'),
    controller.updateOwner
  );
  router.get(
    '/:id/branches',
    auth,
    requirePagePermission('CLIENTS_DETAIL', 'VIEW'),
    controller.listBranches
  );
  router.post(
    '/:id/branches',
    auth,
    requirePagePermission('CLIENTS_DETAIL', 'EDIT'),
    controller.addBranch
  );
  router.patch(
    '/:id/branches/:branchId',
    auth,
    requirePagePermission('CLIENTS_DETAIL', 'EDIT'),
    controller.updateBranch
  );
  router.post(
    '/:id/branches/:branchId/deactivate',
    auth,
    requirePagePermission('CLIENTS_DETAIL', 'DEACTIVATE'),
    controller.deactivateBranch
  );

  // Tenant Entitlements, Activity History & External App Integration Status
  router.get(
    '/:id/entitlements',
    auth,
    requirePagePermission('CLIENTS_DETAIL', 'VIEW'),
    controller.getEntitlements
  );
  router.get(
    '/:id/history',
    auth,
    requirePagePermission('CLIENTS_DETAIL', 'VIEW'),
    controller.getHistory
  );
  router.get(
    '/:id/integration',
    auth,
    requirePagePermission('CLIENTS_DETAIL', 'VIEW'),
    controller.getIntegration
  );
  router.patch(
    '/:id/integration',
    auth,
    requirePagePermission('CLIENTS_DETAIL', 'EDIT'),
    controller.updateIntegration
  );
  router.post('/:id/owner-activation', auth, requirePagePermission('CLIENTS_DETAIL', 'EDIT'), controller.ownerActivation);

  return router;
}
