/**
 * SalonSys SaaS Platform Portal — Hosting, Domains & Infrastructure Types
 *
 * Batch 10H: Infrastructure Management Center
 *
 * Provides typed domain models for:
 * - Provider-independent infrastructure (Namecheap, cPanel/WHM, Vercel, Cloudflare, Custom)
 * - Separation of Domain Registrar, DNS Provider, Hosting Provider, and Deployment Provider roles
 * - Salon subdomains ({slug}.salonsys.pk) and custom domain mappings
 * - Unique domain-to-tenant validation, DNS instructions, and SSL lifecycle
 * - Shared multi-tenant application hosting environments
 * - Future backend integration contracts (strictly zero secrets in frontend)
 */

export type ProviderType =
  | 'NAMECHEAP'
  | 'CPANEL_WHM'
  | 'VERCEL'
  | 'CLOUDFLARE'
  | 'CUSTOM_MANUAL';

export type ProviderRole =
  | 'DOMAIN_REGISTRAR'
  | 'DNS_PROVIDER'
  | 'HOSTING_PROVIDER'
  | 'DEPLOYMENT_PROVIDER';

export type ProviderConnectionStatus =
  | 'MOCK_CONFIGURED'   // Simulated connection with non-secret demo config
  | 'NOT_CONNECTED'      // Initial unconfigured state
  | 'ERROR'              // Simulated connectivity error
  | 'VERIFYING';         // Connectivity test in progress

export type DomainType =
  | 'SAAS_SUBDOMAIN'     // Default: {tenant.slug}.salonsys.pk
  | 'CUSTOM_DOMAIN';     // e.g. glowsalon.pk, luxebeauty.com

export type DomainVerificationStatus =
  | 'VERIFIED'           // DNS check verified ownership
  | 'PENDING_DNS'        // Waiting for client DNS propagation
  | 'FAILED_VERIFICATION'// DNS record does not match expected target
  | 'UNASSIGNED';

export type SslStatus =
  | 'ACTIVE'             // Valid edge SSL active
  | 'PENDING_ISSUANCE'   // Certificate generation in progress
  | 'EXPIRED'            // Certificate expired
  | 'UNCONFIGURED';      // SSL not provisioned

export type DomainLifecycleStatus =
  | 'ACTIVE'             // Live traffic routed to tenant
  | 'SUSPENDED'          // Traffic paused / maintenance page
  | 'INACTIVE';          // Decommissioned or released

export type EnvironmentType = 'PRODUCTION' | 'STAGING';

export type EnvironmentHealthStatus = 'HEALTHY' | 'DEGRADED' | 'MAINTENANCE';

/**
 * Expected DNS record for domain verification and routing.
 */
export interface ExpectedDnsRecord {
  type: 'CNAME' | 'A' | 'TXT';
  host: string;          // '@', 'www', or verification token host
  value: string;         // 'cname.salonsys.pk', '76.76.21.21', or verification hash
  target?: string;       // Alias for value
  ttl?: number;          // Standard 3600s
  isConfigured: boolean; // Verification indicator
  status?: 'VERIFIED' | 'UNVERIFIED' | string; // Verification status label
  lastCheckedAt?: string;
  purpose: 'ROUTING' | 'OWNERSHIP_VERIFICATION' | 'SSL_CHALLENGE' | string;
}

/**
 * Infrastructure Provider connection record.
 * INVIOLABLE: Contains non-secret demo metadata only. Zero tokens or API keys stored.
 */
export interface InfrastructureProvider {
  id: string;
  name: string;
  providerType: ProviderType;
  roles: ProviderRole[];
  accountLabel: string;
  environment: EnvironmentType | 'GLOBAL';
  status: ProviderConnectionStatus;
  isMock: true; // Honest architectural flag
  apiEndpoint: string;
  configMetadata: Record<string, string>;
  lastVerifiedAt?: string;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * Shared multi-tenant application hosting environment.
 * Reconciles with SalonSys multi-tenant architecture.
 */
export interface HostingEnvironment {
  id: string;
  name: string;
  environmentType: EnvironmentType;
  providerId: string;
  providerName: string;
  providerReference?: string;
  deploymentReference: string;
  healthStatus: EnvironmentHealthStatus;
  region: string;
  primaryHostname: string;
  tenantCount: number;
  assignedTenantCount?: number;
  lastDeployedAt: string;
  notes: string;
  updatedAt?: string;
}

/**
 * Domain mapping record linking a salon tenant to its subdomain or custom domain.
 */
export interface SalonDomainMapping {
  id: string;
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  domain: string;
  domainType: DomainType;
  isPrimary: boolean;
  verificationStatus: DomainVerificationStatus;
  expectedDnsRecords: ExpectedDnsRecord[];
  expectedRecords?: ExpectedDnsRecord[];
  sslStatus: SslStatus;
  status: DomainLifecycleStatus;
  lifecycleStatus?: DomainLifecycleStatus;
  providerId?: string;
  hostingEnvironmentId?: string;
  dnsProviderId?: string;
  lastVerifiedAt?: string;
  verifiedAt?: string;
  sslIssuedAt?: string;
  sslExpiresAt?: string;
  suspendedAt?: string;
  suspensionReason?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * Infrastructure activity and audit log item.
 */
export interface InfrastructureActivityLog {
  id: string;
  timestamp: string;
  category?: string;
  action: string;
  target?: string;
  actor: string;
  summary?: string;
  status: 'SUCCESS' | 'WARNING' | 'FAILED';
  details: string | Record<string, unknown>;
}

// ============================================================================
// FUTURE BACKEND INTEGRATION CONTRACTS (DOCUMENTATION & DTOs)
// ============================================================================

/**
 * Contract: Secure Provider Connection (Future Backend Batch).
 * Real authentication uses server-side encrypted vault; frontend handles display metadata only.
 */
export interface ProviderConnectionContract {
  providerId: string;
  providerType: ProviderType;
  accountLabel: string;
  supportedCapabilities: Array<'DNS_MANAGEMENT' | 'DOMAIN_REGISTRATION' | 'DEPLOYMENT' | 'VHOST_PROVISIONING'>;
  authMethod: 'BEARER_TOKEN' | 'API_KEY_SECRET' | 'OAUTH2' | 'MANUAL';
  isConfiguredOnBackend: boolean;
}

/**
 * Contract: Automated DNS Verification (Future Backend Batch).
 */
export interface DnsVerificationContract {
  domain: string;
  tenantId: string;
  expectedRecords: ExpectedDnsRecord[];
  actualRecordsDetected: Array<{ type: string; host: string; value: string }>;
  verifiedAt: string;
  allRecordsMatched: boolean;
}

/**
 * Contract: SSL Certificate Lifecycle (Future Backend Batch).
 */
export interface SslLifecycleContract {
  domain: string;
  issuer: 'Let\'s Encrypt Anycast' | 'Cloudflare Universal SSL' | 'Custom CA';
  validFrom: string;
  validTo: string;
  autoRenewEnabled: boolean;
  daysRemaining: number;
}
