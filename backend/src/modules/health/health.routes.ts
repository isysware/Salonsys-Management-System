import { Router } from 'express';
import type { DatabaseHealthProbe } from '../../database/prisma.js';
import { getSystemHealth, getDatabaseHealth } from './health.controller.js';

export function createHealthRouter(dbProbe?: DatabaseHealthProbe): Router {
  const router = Router();

  router.get('/health', getSystemHealth);
  router.get('/health/database', getDatabaseHealth(dbProbe));

  return router;
}
