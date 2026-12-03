import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { requireAuth, requirePagePermission } from '../auth/auth.middleware.js';
import { createCollectionsController } from './payments.controller.js';

export function createPaymentsRouter(prisma: PrismaClient): Router {
  const router = Router();
  const controller = createCollectionsController(prisma);
  const auth = requireAuth(prisma);

  router.get('/', auth, requirePagePermission('BILLING_INVOICES', 'VIEW'), controller.listPayments);
  router.get(
    '/export',
    auth,
    requirePagePermission('BILLING_INVOICES', 'EXPORT'),
    controller.exportPayments
  );
  router.post(
    '/',
    auth,
    requirePagePermission('BILLING_INVOICES', 'RECEIVE_PAYMENT'),
    controller.recordPayment
  );
  router.get('/:id', auth, requirePagePermission('BILLING_INVOICES', 'VIEW'), controller.getPayment);
  router.post(
    '/:id/clear',
    auth,
    requirePagePermission('BILLING_INVOICES', 'RECEIVE_PAYMENT'),
    controller.clearPayment
  );
  router.post(
    '/:id/reverse/preview',
    auth,
    requirePagePermission('BILLING_INVOICES', 'VIEW'),
    controller.previewReversal
  );
  router.post(
    '/:id/reverse',
    auth,
    requirePagePermission('BILLING_INVOICES', 'REVERSE_TRANSACTION'),
    controller.reversePayment
  );

  return router;
}
