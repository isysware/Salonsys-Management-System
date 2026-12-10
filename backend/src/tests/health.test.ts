import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { resetEnvCache } from '../config/env.js';

describe('Backend Step 1 Health & Infrastructure Endpoints', () => {
  const originalDatabaseUrl = process.env.DATABASE_URL;

  beforeEach(() => {
    resetEnvCache();
  });

  afterEach(() => {
    if (originalDatabaseUrl === undefined) {
      delete process.env.DATABASE_URL;
    } else {
      process.env.DATABASE_URL = originalDatabaseUrl;
    }
    resetEnvCache();
  });

  it('GET /api/v1/health returns HTTP 200 structured liveness JSON', async () => {
    const app = createApp();
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.headers['x-correlation-id']).toBeTruthy();
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.body).toMatchObject({
      success: true,
      service: 'salonsys-platform-backend',
      status: 'ok',
    });
    expect(typeof res.body.timestamp).toBe('string');
    expect(typeof res.body.uptimeSeconds).toBe('number');
  });

  it('GET /api/v1/health/database returns HTTP 200 when database probe succeeds', async () => {
    process.env.DATABASE_URL =
      'postgresql://user:super_secret_password@127.0.0.1:5432/salonsys_platform_dev?schema=public';
    resetEnvCache();

    const app = createApp({
      dbProbe: {
        queryRaw: async () => [{ '?column?': 1 }],
      },
    });
    const res = await request(app).get('/api/v1/health/database');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.status).toBe('ok');
    expect(res.body.database.connected).toBe(true);
    expect(res.body.database.configured).toBe(true);
    expect(res.body.database.target).not.toContain('super_secret_password');
    expect(res.body.database.target).toContain('salonsys_platform_dev');
  });

  it('GET /api/v1/health/database returns HTTP 503 safely when DATABASE_URL is not configured', async () => {
    delete process.env.DATABASE_URL;
    resetEnvCache();

    const app = createApp();
    const res = await request(app).get('/api/v1/health/database');

    expect(res.status).toBe(503);
    expect(res.body.success).toBe(false);
    expect(res.body.status).toBe('degraded');
    expect(res.body.database.connected).toBe(false);
    expect(res.body.database.configured).toBe(false);
    expect(res.body.database.errorCode).toBe('DATABASE_NOT_CONFIGURED');
  });

  it('GET /api/v1/health/database returns HTTP 503 without leaking stack traces or credentials on failure', async () => {
    process.env.DATABASE_URL =
      'postgresql://admin:top_secret_pw@127.0.0.1:5432/salonsys_platform_dev?schema=public';
    resetEnvCache();

    const app = createApp({
      dbProbe: {
        queryRaw: async () => {
          const err = new Error('password authentication failed for top_secret_pw');
          (err as Error & { code?: string }).code = 'P1000';
          throw err;
        },
      },
    });
    const res = await request(app).get('/api/v1/health/database');

    expect(res.status).toBe(503);
    expect(res.body.database.connected).toBe(false);
    expect(res.body.database.errorCode).toBe('P1000');
    const serialized = JSON.stringify(res.body);
    expect(serialized).not.toContain('top_secret_pw');
    expect(serialized).not.toContain('Error:');
  });

  it('unimplemented business routes return structured 404 ROUTE_NOT_FOUND with zero fabricated responses', async () => {
    const app = createApp();
    const res = await request(app).get('/api/v1/reports');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      success: false,
      error: {
        code: 'ROUTE_NOT_FOUND',
        message: 'No endpoint registered for GET /api/v1/reports.',
      },
    });
  });
});
