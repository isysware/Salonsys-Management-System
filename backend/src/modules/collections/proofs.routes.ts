import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import {
  requireAnyPagePermission,
  requireAuth,
  requirePagePermission,
} from '../auth/auth.middleware.js';
import { createCollectionsController } from './payments.controller.js';

export function createPaymentProofsRouter(prisma: PrismaClient): Router {
  const router = Router();
  const controller = createCollectionsController(prisma);
  const auth = requireAuth(prisma);

  router.get('/', auth, requirePagePermission('BILLING_PAYMENT_PROOFS', 'VIEW'), controller.listProofs);
  router.post(
    '/',
    auth,
    requireAnyPagePermission([
      { pageKey: 'BILLING_INVOICES', action: 'RECEIVE_PAYMENT' },
      { pageKey: 'BILLING_PAYMENT_PROOFS', action: 'APPROVE' },
    ]),
    controller.submitProof
  );
  router.get(
    '/:id',
    auth,
    requirePagePermission('BILLING_PAYMENT_PROOFS', 'VIEW'),
    controller.getProof
  );
  router.get(
    '/:id/document',
    auth,
    requirePagePermission('BILLING_PAYMENT_PROOFS', 'VIEW'),
    controller.downloadProofDocument
  );
  router.post(
    '/:id/verify',
    auth,
    requirePagePermission('BILLING_PAYMENT_PROOFS', 'APPROVE'),
    controller.verifyProof
  );
  router.post(
    '/:id/reject',
    auth,
    requirePagePermission('BILLING_PAYMENT_PROOFS', 'APPROVE'),
    controller.rejectProof
  );

  return router;
}
