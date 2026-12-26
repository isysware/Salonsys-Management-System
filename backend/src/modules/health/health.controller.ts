import type { Request, Response, NextFunction } from 'express';
import type { DatabaseHealthProbe } from '../../database/prisma.js';
import { checkSystemLiveness, checkDatabaseReadiness } from './health.service.js';

export function getSystemHealth(_req: Request, res: Response): void {
  const payload = checkSystemLiveness();
  res.status(200).json(payload);
}

export function getDatabaseHealth(dbProbe?: DatabaseHealthProbe) {
  return async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const payload = await checkDatabaseReadiness(dbProbe);
      const httpStatus = payload.database.connected ? 200 : 503;
      res.status(httpStatus).json(payload);
    } catch (err) {
      next(err);
    }
  };
}
