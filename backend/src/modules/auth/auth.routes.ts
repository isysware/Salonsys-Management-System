import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { getEnv } from '../../config/env.js';
import { createRateLimiter } from '../../middleware/rateLimit.js';
import { requireAuth } from './auth.middleware.js';
import { createAuthController } from './auth.controller.js';
import type { AuthTokenHooks } from './auth.service.js';

export function createAuthRouter(prisma: PrismaClient, hooks?: AuthTokenHooks): Router {
  const router = Router();
  const env = getEnv();
  const controller = createAuthController(prisma, hooks);

  const authRateLimiter = createRateLimiter({
    keyPrefix: 'auth-login',
    windowMs: env.AUTH_RATE_LIMIT_WINDOW_MS,
    maxAttempts: env.AUTH_RATE_LIMIT_MAX_ATTEMPTS,
  });

  const resetRateLimiter = createRateLimiter({
    keyPrefix: 'auth-reset',
    windowMs: env.AUTH_RATE_LIMIT_WINDOW_MS,
    maxAttempts: env.PASSWORD_RESET_RATE_LIMIT_MAX_ATTEMPTS,
  });

  router.post('/login', authRateLimiter, controller.login);
  router.post('/refresh', authRateLimiter, controller.refresh);
  router.post('/forgot-password', resetRateLimiter, controller.forgotPassword);
  router.post('/reset-password', resetRateLimiter, controller.resetPassword);
  router.post('/accept-invitation', authRateLimiter, controller.acceptInvitation);

  router.post(
    '/logout',
    requireAuth(prisma, { allowWhenPasswordChangeRequired: true }),
    controller.logout
  );
  router.post(
    '/logout-all',
    requireAuth(prisma, { allowWhenPasswordChangeRequired: true }),
    controller.logoutAll
  );
  router.get(
    '/me',
    requireAuth(prisma, { allowWhenPasswordChangeRequired: true }),
    controller.me
  );
  router.post(
    '/change-password',
    requireAuth(prisma, { allowWhenPasswordChangeRequired: true }),
    controller.changePassword
  );

  return router;
}
