import { describe, expect, it } from 'vitest';
import { assertIntegrationBoundary } from '../modules/integration/integrationSafety.js';

const base = {
  expectedDatabase: 'salonsys_platform_qa_batch2_20261214',
  databaseUrl: 'postgresql://user:password@127.0.0.1:5432/salonsys_platform_qa_batch2_20261214',
  destinationUrl: 'http://127.0.0.1:5001',
  allowedDestinationUrl: 'http://127.0.0.1:5001',
};

describe('integration environment boundary', () => {
  it('allows the exact isolated QA destination and database', () => {
    expect(assertIntegrationBoundary({ ...base, environment: 'QA' })).toBe('QA');
  });

  it.each([
    ['development destination', 'http://127.0.0.1:5000', 'http://127.0.0.1:5000'],
    ['production destination', 'https://ops.example.invalid', 'https://ops.example.invalid'],
  ])('blocks a %s in QA mode', (_label, destination, allowedDestinationUrl) => {
    expect(() => assertIntegrationBoundary({ ...base, environment: 'QA', destinationUrl, allowedDestinationUrl })).toThrow();
  });

  it('blocks a missing environment mode', () => {
    expect(() => assertIntegrationBoundary(base)).toThrow(/environment/i);
  });

  it('blocks a database identity mismatch before delivery', () => {
    expect(() => assertIntegrationBoundary({ ...base, environment: 'QA', databaseUrl: base.databaseUrl.replace('salonsys_platform_qa_batch2_20261214', 'salonsys_platform_dev') })).toThrow(/database/i);
  });

  it('allows explicitly paired development configuration only', () => {
    expect(assertIntegrationBoundary({
      environment: 'DEVELOPMENT',
      expectedDatabase: 'salonsys_platform_dev',
      databaseUrl: 'postgresql://user:password@127.0.0.1:5432/salonsys_platform_dev',
      destinationUrl: 'http://127.0.0.1:5000',
      allowedDestinationUrl: 'http://127.0.0.1:5000',
    })).toBe('DEVELOPMENT');
  });
});
