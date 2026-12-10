/**
 * SalonSys SaaS Platform Portal — Infrastructure Service Adapters
 *
 * Batch 10H: Provider-Independent Services & Validation
 *
 * Encapsulates domain validation, DNS instruction generation,
 * and simulated provider connection diagnostic adapters.
 * Strictly zero real API secrets stored or exposed.
 */

import {
  SalonDomainMapping,
  ExpectedDnsRecord,
  InfrastructureProvider,
  ProviderType,
} from '../types/infrastructure';

export interface DomainValidationResult {
  valid: boolean;
  error?: string;
  normalizedDomain?: string;
}

const FQDN_REGEX = /^(?!:\/\/)([a-zA-Z0-9-_]+\.)+[a-zA-Z]{2,}$/;

/**
 * Validates custom domain format and cross-tenant uniqueness.
 */
export function validateCustomDomainInput(
  rawDomain: string,
  tenantId: string,
  existingDomains: SalonDomainMapping[]
): DomainValidationResult {
  if (!rawDomain || !rawDomain.trim()) {
    return { valid: false, error: 'Domain name cannot be empty.' };
  }

  const normalized = rawDomain.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');

  // Disallow invalid characters or syntax
  if (!FQDN_REGEX.test(normalized)) {
    return {
      valid: false,
      error: 'Please enter a valid domain name (e.g., glowsalon.pk or salon.luxebeauty.com).',
    };
  }

  // Prevent internal salonsys.pk domain hijacking
  if (normalized.endsWith('.salonsys.pk') && !normalized.includes('.custom.')) {
    return {
      valid: false,
      error: 'Cannot assign a system subdomain (*.salonsys.pk) as a custom domain.',
    };
  }

  // Uniqueness check across all tenant custom domains
  const duplicate = existingDomains.find(
    (d) => d.domain.toLowerCase() === normalized
  );

  if (duplicate) {
    if (duplicate.tenantId === tenantId) {
      return {
        valid: false,
        error: `This domain is already mapped to this salon (${duplicate.tenantName}).`,
      };
    }
    return {
      valid: false,
      error: `Domain "${normalized}" is already registered to another salon (${duplicate.tenantName}). Domains must be globally unique.`,
    };
  }

  return { valid: true, normalizedDomain: normalized };
}

/**
 * Generates expected DNS records for a given custom domain mapping.
 */
export function generateDomainDnsInstructions(
  domain: string,
  tenantSlug: string
): ExpectedDnsRecord[] {
  const isApex = !domain.includes('.') || domain.split('.').length === 2;
  const isWww = domain.startsWith('www.');

  const records: ExpectedDnsRecord[] = [
    {
      type: 'CNAME',
      host: isWww ? 'www' : (isApex ? '@' : domain.split('.')[0]),
      value: 'cname.salonsys.pk',
      target: 'cname.salonsys.pk',
      isConfigured: false,
      status: 'UNVERIFIED',
      ttl: 300,
      purpose: 'ROUTING',
    },
    {
      type: 'A',
      host: '@',
      value: '76.76.21.21',
      target: '76.76.21.21',
      isConfigured: false,
      status: 'UNVERIFIED',
      ttl: 300,
      purpose: 'ROUTING',
    },
    {
      type: 'TXT',
      host: `_salonsys-challenge.${domain.replace(/^www\./, '')}`,
      value: `salonsys-verify-${tenantSlug}-${Date.now().toString(36)}`,
      target: `salonsys-verify-${tenantSlug}-${Date.now().toString(36)}`,
      isConfigured: false,
      status: 'UNVERIFIED',
      ttl: 300,
      purpose: 'OWNERSHIP_VERIFICATION',
    },
  ];

  return records;
}

export interface MockConnectionDiagnostic {
  latencyMs: number;
  provider: string;
  status: 'CONNECTED' | 'ERROR';
  details: string;
  edgeRegions: string[];
}

/**
 * Simulates a diagnostic health ping to an infrastructure provider API.
 */
export function simulateProviderDiagnostic(
  provider: InfrastructureProvider
): MockConnectionDiagnostic {
  const latency = Math.floor(Math.random() * 45) + 15; // 15ms - 60ms

  switch (provider.providerType) {
    case 'NAMECHEAP':
      return {
        latencyMs: latency,
        provider: 'Namecheap API Gateway v1',
        status: 'CONNECTED',
        details: 'Mock connection verified: IP whitelisted, nameservers accessible.',
        edgeRegions: ['US-East', 'EU-West'],
      };
    case 'CLOUDFLARE':
      return {
        latencyMs: Math.floor(latency / 2),
        provider: 'Cloudflare Anycast v4 Zone API',
        status: 'CONNECTED',
        details: 'Mock connection verified: Zone active, Universal SSL enabled, Edge proxies healthy.',
        edgeRegions: ['KHI (Karachi Edge)', 'LHE (Lahore Edge)', 'ISB (Islamabad Edge)'],
      };
    case 'VERCEL':
      return {
        latencyMs: latency,
        provider: 'Vercel Edge Deployment API',
        status: 'CONNECTED',
        details: 'Mock connection verified: Multi-tenant cluster healthy, serverless runtime ready.',
        edgeRegions: ['iad1 (US East)', 'fra1 (Frankfurt)', 'sin1 (Singapore)'],
      };
    case 'CPANEL_WHM':
      return {
        latencyMs: latency + 20,
        provider: 'cPanel/WHM Remote API (UAPI)',
        status: 'CONNECTED',
        details: 'Mock connection verified: Staging preview sandbox active, Apache/LiteSpeed responsive.',
        edgeRegions: ['PK-LHE Datacenter'],
      };
    default:
      return {
        latencyMs: latency,
        provider: 'Custom Infrastructure Provider',
        status: 'CONNECTED',
        details: 'Mock diagnostic response: API endpoint responsive.',
        edgeRegions: ['Global Edge'],
      };
  }
}
