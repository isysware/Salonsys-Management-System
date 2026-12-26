import express, { type Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import type { PrismaClient } from '@prisma/client';
import { getEnv } from './config/env.js';
import { getPrisma, type DatabaseHealthProbe } from './database/prisma.js';
import { requestLogger } from './middleware/requestLogger.js';
import { notFoundHandler } from './middleware/notFoundHandler.js';
import { errorHandler } from './middleware/errorHandler.js';
import { createHealthRouter } from './modules/health/health.routes.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import type { AuthTokenHooks } from './modules/auth/auth.service.js';
import { createRbacRouter } from './modules/rbac/rbac.routes.js';
import { createUsersRouter } from './modules/users/users.routes.js';
import { createSettingsRouter } from './modules/settings/settings.routes.js';
import { createAuditRouter } from './modules/audit/audit.routes.js';
import { createPlansRouter } from './modules/plans/plans.routes.js';
import { createTenantsRouter } from './modules/tenants/tenants.routes.js';
import { createSubscriptionsRouter } from './modules/subscriptions/subscriptions.routes.js';
import { createIntegrationRouter } from './modules/integration/integration.routes.js';
import { createInvoicesRouter } from './modules/billing/invoices.routes.js';
import { createPaymentsRouter } from './modules/collections/payments.routes.js';
import { createPaymentProofsRouter } from './modules/collections/proofs.routes.js';
import { createRefundsRouter } from './modules/reconciliation/refunds.routes.js';
import { createClientsLedgerRouter } from './modules/reconciliation/clients.routes.js';
import { createAccountsRouter } from './modules/accounts/accounts.routes.js';
import { createReportsRouter } from './modules/reports/reports.routes.js';
import { createDeveloperResetRouter } from './modules/developer/developerReset.routes.js';

export interface CreateAppOptions {
  dbProbe?: DatabaseHealthProbe;
  prisma?: PrismaClient;
  authHooks?: AuthTokenHooks;
}

export function createApp(options: CreateAppOptions = {}): Express {
  const env = getEnv();
  const app = express();
  const prisma = options.prisma ?? getPrisma();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || env.corsOriginList.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
    })
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));
  app.use(requestLogger);

  // Step 1 Health & Infrastructure Routes
  app.use('/api/v1', createHealthRouter(options.dbProbe));

  // Step 2 Authentication, Dynamic User/Page RBAC, Settings & Audit Routes
  app.use('/api/v1/auth', createAuthRouter(prisma, options.authHooks));
  app.use('/api/v1', createRbacRouter(prisma));
  app.use('/api/v1/users', createUsersRouter(prisma, options.authHooks));
  app.use('/api/v1/settings', createSettingsRouter(prisma));
  app.use('/api/v1', createAuditRouter(prisma));

  // Step 3 Plans, Tenants, Onboarding, Subscriptions & Integration Foundation Routes
  app.use('/api/v1/plans', createPlansRouter(prisma));
  app.use('/api/v1/tenants', createTenantsRouter(prisma));
  app.use('/api/v1/subscriptions', createSubscriptionsRouter(prisma));
  app.use('/api/v1/integration', createIntegrationRouter(prisma));

  // Step 4 Billing, Collections, Proof Verification, Khata, Refunds, Reversals & Accounts Routes
  app.use('/api/v1/invoices', createInvoicesRouter(prisma));
  app.use('/api/v1/payments', createPaymentsRouter(prisma));
  app.use(
    '/api/v1/payment-proofs',
    express.json({ limit: '8mb' }),
    createPaymentProofsRouter(prisma)
  );
  app.use('/api/v1/refunds', createRefundsRouter(prisma));
  app.use('/api/v1/clients', createClientsLedgerRouter(prisma));
  app.use('/api/v1/accounts', createAccountsRouter(prisma));
  app.use('/api/v1/reports', createReportsRouter(prisma));
  app.use('/api/v1/developer', createDeveloperResetRouter(prisma));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
