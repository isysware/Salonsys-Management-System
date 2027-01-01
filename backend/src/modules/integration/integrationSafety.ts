import { databaseName } from '../../config/databaseTarget.js';

export type IntegrationEnvironment = 'QA' | 'STAGING' | 'DEVELOPMENT' | 'PRODUCTION';

export interface IntegrationBoundaryInput {
  environment?: string;
  expectedDatabase?: string;
  databaseUrl?: string;
  destinationUrl?: string;
  allowedDestinationUrl?: string;
}

function normalizeOrigin(value: string): string {
  const url = new URL(value);
  if (url.username || url.password || url.search || url.hash) {
    throw new Error('Integration destination must not contain credentials or URL parameters.');
  }
  url.pathname = url.pathname.replace(/\/+$/, '');
  return url.toString().replace(/\/$/, '');
}

export function assertIntegrationBoundary(input: IntegrationBoundaryInput): IntegrationEnvironment {
  const environment = input.environment?.trim().toUpperCase() as IntegrationEnvironment | undefined;
  if (!environment || !['QA', 'STAGING', 'DEVELOPMENT', 'PRODUCTION'].includes(environment)) {
    throw new Error('Integration environment is not explicitly configured.');
  }
  if (!input.expectedDatabase?.trim()) {
    throw new Error('Integration expected database is not configured.');
  }
  if (!input.databaseUrl || databaseName(input.databaseUrl) !== input.expectedDatabase.trim()) {
    throw new Error('Integration database target does not match the configured environment.');
  }
  if (!input.destinationUrl || !input.allowedDestinationUrl) {
    throw new Error('Integration destination allow-list is not configured.');
  }

  const destination = normalizeOrigin(input.destinationUrl);
  const allowed = normalizeOrigin(input.allowedDestinationUrl);
  if (destination !== allowed) {
    throw new Error('Integration destination is not allowed for the configured environment.');
  }

  // QA must be isolated by both names and destination. These explicit checks
  // prevent a QA sender from ever targeting the local development or production
  // operational service, even if a secret is accidentally copied across envs.
  if (environment === 'QA') {
    if (input.expectedDatabase.trim() !== 'salonsys_platform_qa_batch2_20261214') {
      throw new Error('QA integration requires the isolated SaaS QA database.');
    }
    const url = new URL(destination);
    if (!['127.0.0.1', 'localhost'].includes(url.hostname) || url.port !== '5001') {
      throw new Error('QA integration requires the isolated Operational QA destination.');
    }
  }

  if (environment === 'DEVELOPMENT' && input.expectedDatabase.trim() !== 'salonsys_platform_dev') {
    throw new Error('Development integration requires the development SaaS database.');
  }

  if (environment === 'STAGING' && input.expectedDatabase.trim().toUpperCase().includes('QA')) {
    throw new Error('Staging integration cannot use the isolated QA database mode.');
  }

  return environment;
}
