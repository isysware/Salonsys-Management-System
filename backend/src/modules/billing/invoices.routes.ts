import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import {
  requireAnyPagePermission,
  requireAuth,
  requirePagePermission,
} from '../auth/auth.middleware.js';
import { createInvoicesController } from './invoices.controller.js';

export function createInvoicesRouter(prisma: PrismaClient): Router {
  const router = Router();
  const controller = createInvoicesController(prisma);
  const auth = requireAuth(prisma);

  router.get('/', auth, requirePagePermission('BILLING_INVOICES', 'VIEW'), controller.list);
  router.get(
    '/export',
    auth,
    requirePagePermission('BILLING_INVOICES', 'EXPORT'),
    controller.exportList
  );
  router.get(
    '/receivables',
    auth,
    requirePagePermission('BILLING_INVOICES', 'VIEW'),
    controller.receivablesSummary
  );

  router.post(
    '/first',
    auth,
    requireAnyPagePermission([
      { pageKey: 'BILLING_GENERATE_INVOICE', action: 'CREATE' },
      { pageKey: 'CLIENTS_ONBOARDING', action: 'CREATE' },
    ]),
    controller.issueFirst
  );

  router.post(
    '/renew/preview',
    auth,
    requirePagePermission('BILLING_GENERATE_INVOICE', 'VIEW'),
    controller.previewRenew
  );
  router.post(
    '/renew',
    auth,
    requirePagePermission('BILLING_GENERATE_INVOICE', 'CREATE'),
    controller.generateRenew
  );

  router.post(
    '/batch-renew/preview',
    auth,
    requirePagePermission('BILLING_GENERATE_INVOICE', 'VIEW'),
    controller.previewBatchRenew
  );
  router.post(
    '/batch-renew',
    auth,
    requirePagePermission('BILLING_GENERATE_INVOICE', 'CREATE'),
    controller.executeBatchRenew
  );

  router.get('/:id', auth, requirePagePermission('BILLING_INVOICES', 'VIEW'), controller.getDetail);
  router.post(
    '/:id/credit-notes/preview',
    auth,
    requirePagePermission('BILLING_INVOICES', 'VIEW'),
    controller.previewCreditNote
  );
  router.post(
    '/:id/credit-notes',
    auth,
    requirePagePermission('BILLING_INVOICES', 'EDIT'),
    controller.applyCreditNote
  );
  router.post(
    '/:id/void',
    auth,
    requirePagePermission('BILLING_INVOICES', 'EDIT'),
    controller.voidInvoice
  );
  router.post(
    '/:id/apply-advance',
    auth,
    requireAnyPagePermission([
      { pageKey: 'FINANCE_CLIENT_LEDGERS', action: 'CREATE' },
      { pageKey: 'BILLING_INVOICES', action: 'RECEIVE_PAYMENT' },
    ]),
    controller.applyAdvance
  );

  return router;
}
