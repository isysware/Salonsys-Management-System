export interface ModuleRegistryDescriptor {
  key: string;
  basePath: string;
  targetStep: 'STEP_2' | 'STEP_3' | 'STEP_4' | 'STEP_5';
  status: 'IMPLEMENTED' | 'DEFERRED';
  responsibility: string;
}

/**
 * Backend REST modules registry (Steps 2–5).
 * Step 2 (`auth-rbac`, `users-settings-audit`) is active and mounted in `src/app.ts`.
 */
export const PLANNED_BACKEND_MODULES: readonly ModuleRegistryDescriptor[] = [
  {
    key: 'auth-rbac',
    basePath: '/api/v1/auth',
    targetStep: 'STEP_2',
    status: 'IMPLEMENTED',
    responsibility:
      'Argon2id login, session refresh rotation + reuse detection, password reset, invitations, 6-role RBAC & dynamic per-user page privileges',
  },
  {
    key: 'users-settings-audit',
    basePath: '/api/v1/users',
    targetStep: 'STEP_2',
    status: 'IMPLEMENTED',
    responsibility:
      'Portal user administration, custom page privilege overrides, role permission matrix, system settings & redacted append-only audit stream',
  },
  {
    key: 'plans',
    basePath: '/api/v1/plans',
    targetStep: 'STEP_3',
    status: 'IMPLEMENTED',
    responsibility: 'Commercial catalogue, draft editing, 20-feature flags, provisional quotas & immutable publishing',
  },
  {
    key: 'tenants',
    basePath: '/api/v1/tenants',
    targetStep: 'STEP_3',
    status: 'IMPLEMENTED',
    responsibility: 'Atomic & staged onboarding orchestrator, owners, branch quotas, entitlements & external app tenant mapping preparation',
  },
  {
    key: 'subscriptions',
    basePath: '/api/v1/subscriptions',
    targetStep: 'STEP_3',
    status: 'IMPLEMENTED',
    responsibility: 'Contract snapshots, lifecycle transitions, upgrades/downgrades, proration, temporary discounts & scheduled changes',
  },
  {
    key: 'billing',
    basePath: '/api/v1/invoices',
    targetStep: 'STEP_4',
    status: 'IMPLEMENTED',
    responsibility: 'First/renewal invoices, batch renewals, natural deduplication, credit notes, voiding & payment proof verification',
  },
  {
    key: 'collections-khata',
    basePath: '/api/v1/payments',
    targetStep: 'STEP_4',
    status: 'IMPLEMENTED',
    responsibility: 'Collections posting, SETUP_FIRST allocation, customer advance trust ledgers, refunds & reversals',
  },
  {
    key: 'accounts',
    basePath: '/api/v1/accounts',
    targetStep: 'STEP_4',
    status: 'IMPLEMENTED',
    responsibility: 'Bank/cash/wallet registers, internal transfers & asset-based double-entry ledger queries',
  },
  {
    key: 'reports-analytics',
    basePath: '/api/v1/reports',
    targetStep: 'STEP_5',
    status: 'IMPLEMENTED',
    responsibility: '5 canonical SaaS reports, executive KPI aggregates & permission-checked PDF/Excel exports',
  },
  {
    key: 'infrastructure-integration',
    basePath: '/api/v1/infrastructure',
    targetStep: 'STEP_5',
    status: 'DEFERRED',
    responsibility: 'Domain mappings, registrar/DNS verification workers, SSL status & transactional outbox delivery',
  },
] as const;
