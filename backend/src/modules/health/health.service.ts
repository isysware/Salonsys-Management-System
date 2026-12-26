import { getEnv } from '../../config/env.js';
import {
  checkDatabaseHealth,
  type DatabaseHealthCheckResult,
  type DatabaseHealthProbe,
} from '../../database/prisma.js';

export interface SystemHealthResponse {
  success: true;
  service: 'salonsys-platform-backend';
  status: 'ok';
  environment: 'development' | 'test' | 'production';
  timestamp: string;
  uptimeSeconds: number;
}

export interface DatabaseHealthResponse {
  success: boolean;
  service: 'salonsys-platform-backend';
  status: 'ok' | 'degraded';
  timestamp: string;
  database: DatabaseHealthCheckResult;
}

export function checkSystemLiveness(): SystemHealthResponse {
  const env = getEnv();
  return {
    success: true,
    service: 'salonsys-platform-backend',
    status: 'ok',
    environment: env.NODE_ENV,
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime() * 100) / 100,
  };
}

export async function checkDatabaseReadiness(
  probe?: DatabaseHealthProbe
): Promise<DatabaseHealthResponse> {
  const database = await checkDatabaseHealth(probe);
  return {
    success: database.connected,
    service: 'salonsys-platform-backend',
    status: database.connected ? 'ok' : 'degraded',
    timestamp: new Date().toISOString(),
    database,
  };
}
