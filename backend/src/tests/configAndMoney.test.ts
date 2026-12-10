import { describe, it, expect } from 'vitest';
import { maskDatabaseUrl, parseEnv } from '../config/env.js';
import { bigIntToSafeNumber, serializePaisaDTO, toPaisaBigInt } from '../lib/money.js';
import { PLANNED_BACKEND_MODULES } from '../modules/index.js';

describe('Environment Configuration & Monetary BigInt Safety', () => {
  it('parses valid environment config and splits CORS origins cleanly', () => {
    const env = parseEnv({
      NODE_ENV: 'development',
      PORT: '4100',
      CORS_ORIGINS: 'http://localhost:3000, http://localhost:5173',
      DATABASE_URL: 'postgresql://u:p@127.0.0.1:5432/salonsys_platform_dev',
    });

    expect(env.PORT).toBe(4100);
    expect(env.corsOriginList).toEqual(['http://localhost:3000', 'http://localhost:5173']);
  });

  it('requires DATABASE_URL in production and masks credentials safely', () => {
    expect(() => parseEnv({ NODE_ENV: 'production' })).toThrow(/DATABASE_URL/);
    expect(
      maskDatabaseUrl('postgresql://salonsys_user:Secret123!@db.internal:5432/salonsys_platform')
    ).toBe('postgresql://***:***@db.internal:5432/salonsys_platform');
  });

  it('handles integer paisa BigInt conversion and rejects unsafe floats/overflows', () => {
    expect(toPaisaBigInt(270000)).toBe(270000n);
    expect(bigIntToSafeNumber(270000n)).toBe(270000);
    expect(serializePaisaDTO(9000000n)).toBe(9000000);

    expect(() => toPaisaBigInt(2700.5)).toThrow(/safe integer paisa/);
    expect(() => bigIntToSafeNumber(BigInt(Number.MAX_SAFE_INTEGER) + 1n)).toThrow(
      /MAX_SAFE_INTEGER/
    );
  });

  it('exposes planned modules registry without archived accounting modules', () => {
    const keys = PLANNED_BACKEND_MODULES.map((m) => m.key);
    expect(keys).toContain('auth-rbac');
    expect(keys).toContain('billing');
    expect(keys).not.toContain('expenses');
    expect(keys).not.toContain('general-ledger');
    expect(keys).not.toContain('trial-balance');
  });
});
