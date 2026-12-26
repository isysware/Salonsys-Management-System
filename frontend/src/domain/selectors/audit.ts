/**
 * SalonSys SaaS Platform Portal — Audit Trail Selectors & Forensic Utilities
 * 
 * Provides:
 * - Audit events sorting & filtering
 * - Audit KPI aggregation (Total, Security, Financial, Tenant Lifecycle)
 * - Sensitive credential & secret redaction (cryptographic masking)
 * - Action name humanization & categorization metadata
 * - Entity route resolution for contextual deep-linking
 * 
 * Batch 10C Feature.
 */

import { PlatformAuditEvent, PlatformAuditEventType } from '../types';
import type { PlatformState } from './index';
import { PortalRole, ROLE_META } from '../constants/portalUsers';

export interface AuditFilterCriteria {
  search?: string;
  type?: string; // 'ALL' | PlatformAuditEventType
  actorRole?: string; // 'ALL' | PortalRole
  actorId?: string; // 'ALL' | string
  dateRange?: 'ALL' | 'TODAY' | 'LAST_7_DAYS' | 'LAST_30_DAYS' | 'CUSTOM';
  startDate?: string;
  endDate?: string;
  action?: string;
}

export interface AuditKPISummary {
  totalEvents: number;
  securityEvents: number;
  financialEvents: number;
  tenantEvents: number;
  uniqueActors: number;
}

export interface AuditCategoryMeta {
  label: string;
  badgeClass: string;
  borderClass: string;
  bgClass: string;
  textClass: string;
}

/**
 * Sensitive key substring matches (case-insensitive, hyphen/underscore agnostic)
 */
const SENSITIVE_KEY_PATTERNS = [
  'password',
  'token',
  'secret',
  'apikey',
  'privatekey',
  'credential',
  'pin',
  'cvv',
  'cardnumber',
  'authtoken',
  'authsecret',
  'accesssecret',
  'sessionsecret',
];

/**
 * Checks whether an attribute key should be cryptographically masked for audit compliance.
 */
export function isSensitiveKey(key: string): boolean {
  if (!key) return false;
  const normalized = key.toLowerCase().replace(/[-_]/g, '');
  return SENSITIVE_KEY_PATTERNS.some((pattern) => normalized.includes(pattern));
}

/**
 * Deeply redacts sensitive keys and values from audit detail payloads.
 * Protects against accidental leakage of tokens, verification secrets, or keys.
 */
export function redactSensitiveAuditDetails<T = Record<string, unknown>>(details: T): T {
  if (details === null || details === undefined) {
    return details;
  }

  if (Array.isArray(details)) {
    return details.map((item) => redactSensitiveAuditDetails(item)) as unknown as T;
  }

  if (typeof details === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(details as Record<string, unknown>)) {
      if (value && typeof value === 'object') {
        result[key] = redactSensitiveAuditDetails(value);
      } else if (isSensitiveKey(key)) {
        result[key] = '••••••••';
      } else if (
        typeof value === 'string' &&
        (value.startsWith('eyJ') ||
          value.startsWith('sk_live_') ||
          value.startsWith('ghp_') ||
          value.startsWith('xoxb-'))
      ) {
        result[key] = '••••••••';
      } else {
        result[key] = value;
      }
    }
    return result as T;
  }

  return details;
}

/**
 * Selects all audit events sorted chronologically (newest first).
 */
export function selectAuditEvents(state: PlatformState): PlatformAuditEvent[] {
  return [...(state.auditEvents || [])].sort((a, b) => (b.timestamp > a.timestamp ? 1 : -1));
}

/**
 * Computes audit overview KPIs for the Audit Center header.
 */
export function selectAuditKPIs(state: PlatformState): AuditKPISummary {
  const events = state.auditEvents || [];

  let securityCount = 0;
  let financialCount = 0;
  let tenantCount = 0;
  const actorsSet = new Set<string>();

  for (const event of events) {
    if (event.actorName) actorsSet.add(event.actorName);
    else if (event.actorId) actorsSet.add(event.actorId);

    const type = event.type;
    const action = event.action || '';

    // Security & Governance changes
    if (
      type === 'system' ||
      type === 'security' ||
      type === 'plan' ||
      action.includes('USER_') ||
      action.includes('ROLE_') ||
      action.includes('SECURITY_') ||
      action.includes('SETTINGS_')
    ) {
      securityCount++;
    }

    // Financial & Invoicing operations
    if (
      type === 'billing' ||
      type === 'payment' ||
      type === 'account' ||
      type === 'expense' ||
      action.includes('PAYMENT_') ||
      action.includes('INVOICE_') ||
      action.includes('REFUND_') ||
      action.includes('CREDIT_') ||
      action.includes('ADVANCE_') ||
      action.includes('EXPENSE_')
    ) {
      financialCount++;
    }

    // Tenant & Infrastructure lifecycle
    if (
      type === 'tenant' ||
      type === 'subscription' ||
      type === 'infrastructure' ||
      action.includes('TENANT_') ||
      action.includes('DOMAIN_') ||
      action.includes('PROVIDER_') ||
      action.includes('HOSTING_')
    ) {
      tenantCount++;
    }
  }

  return {
    totalEvents: events.length,
    securityEvents: securityCount,
    financialEvents: financialCount,
    tenantEvents: tenantCount,
    uniqueActors: actorsSet.size,
  };
}

/**
 * Filters audit events based on multi-dimensional criteria.
 */
export function filterAuditEvents(
  events: PlatformAuditEvent[],
  criteria: AuditFilterCriteria,
  simulationDate = '2026-11-02'
): PlatformAuditEvent[] {
  return events.filter((event) => {
    // 1. Search Query
    if (criteria.search?.trim()) {
      const q = criteria.search.trim().toLowerCase();
      const matchAction = event.action.toLowerCase().includes(q);
      const matchActor =
        event.actorName.toLowerCase().includes(q) || event.actorId.toLowerCase().includes(q);
      const matchEntity =
        event.entity.toLowerCase().includes(q) || event.entityId.toLowerCase().includes(q);
      const matchRole = event.actorRole.toLowerCase().includes(q);
      let matchDetails = false;
      try {
        matchDetails = JSON.stringify(event.details).toLowerCase().includes(q);
      } catch {
        // ignore stringify errors
      }

      if (!matchAction && !matchActor && !matchEntity && !matchRole && !matchDetails) {
        return false;
      }
    }

    // 2. Event Type / Category
    if (criteria.type && criteria.type !== 'ALL') {
      if (criteria.type === 'security') {
        if (
          event.type !== 'security' &&
          event.type !== 'system' &&
          !event.action.includes('USER_') &&
          !event.action.includes('ROLE_')
        ) {
          return false;
        }
      } else if (criteria.type === 'infrastructure') {
        if (
          event.type !== 'infrastructure' &&
          !event.action.includes('DOMAIN_') &&
          !event.action.includes('PROVIDER_')
        ) {
          return false;
        }
      } else if (event.type !== criteria.type) {
        return false;
      }
    }

    // 3. Actor Role
    if (criteria.actorRole && criteria.actorRole !== 'ALL') {
      if (event.actorRole !== criteria.actorRole) {
        return false;
      }
    }

    // 4. Actor ID
    if (criteria.actorId && criteria.actorId !== 'ALL') {
      if (event.actorId !== criteria.actorId) {
        return false;
      }
    }

    // 5. Specific Action
    if (criteria.action && criteria.action !== 'ALL') {
      if (event.action !== criteria.action) {
        return false;
      }
    }

    // 6. Date Range Filtering
    if (criteria.dateRange && criteria.dateRange !== 'ALL') {
      const eventDate = event.timestamp.slice(0, 10);
      const baseDate = simulationDate.slice(0, 10);

      switch (criteria.dateRange) {
        case 'TODAY':
          if (eventDate !== baseDate) return false;
          break;

        case 'LAST_7_DAYS': {
          const diffMs = new Date(baseDate).getTime() - new Date(eventDate).getTime();
          const diffDays = diffMs / (1000 * 60 * 60 * 24);
          if (diffDays < 0 || diffDays > 7) return false;
          break;
        }

        case 'LAST_30_DAYS': {
          const diffMs = new Date(baseDate).getTime() - new Date(eventDate).getTime();
          const diffDays = diffMs / (1000 * 60 * 60 * 24);
          if (diffDays < 0 || diffDays > 30) return false;
          break;
        }

        case 'CUSTOM': {
          if (criteria.startDate && eventDate < criteria.startDate) return false;
          if (criteria.endDate && eventDate > criteria.endDate) return false;
          break;
        }
      }
    }

    return true;
  });
}

/**
 * Humanizes raw action enums into readable title format.
 */
export function formatAuditAction(action: string): string {
  if (!action) return '';

  const ACTION_MAP: Record<string, string> = {
    TENANT_ONBOARDED: 'Tenant Onboarded',
    TENANT_ACTIVATED: 'Tenant Activated',
    TENANT_SUSPENDED: 'Tenant Suspended',
    TENANT_CANCELLED: 'Tenant Cancelled',
    TENANT_REACTIVATED: 'Tenant Reactivated',
    TENANT_GRACE_PERIOD_GRANTED: 'Grace Period Granted',
    TENANT_HOLD_APPLIED: 'Administrative Hold Applied',
    TENANT_HOLD_REMOVED: 'Administrative Hold Removed',
    SUBSCRIPTION_ACTIVATED: 'Subscription Activated',
    SUBSCRIPTION_EXTENDED: 'Subscription Extended',
    SUBSCRIPTION_PLAN_CHANGED: 'Subscription Plan Changed',
    PAYMENT_PROOF_SUBMITTED: 'Payment Proof Submitted',
    PAYMENT_PROOF_VERIFIED: 'Payment Proof Verified',
    PAYMENT_PROOF_REJECTED: 'Payment Proof Rejected',
    PAYMENT_CLEARED: 'Payment Cleared',
    PAYMENT_REVERSED: 'Payment Reversed',
    PAYMENT_REFUNDED: 'Payment Refunded',
    INVOICE_GENERATED: 'Invoice Generated',
    INVOICE_PAID: 'Invoice Settled',
    INVOICE_VOIDED: 'Invoice Voided',
    CREDIT_NOTE_APPLIED: 'Credit Note Issued',
    ADVANCE_DEPOSIT_RECORDED: 'Advance Deposit Recorded',
    ADVANCE_CONSUMED: 'Advance Settled',
    SYSTEM_SETTINGS_UPDATED: 'Company Settings Updated',
    SYSTEM_SETTINGS_RESET: 'Company Settings Reset',
    PORTAL_USER_CREATED: 'Portal User Created',
    PORTAL_USER_UPDATED: 'Portal User Updated',
    PORTAL_USER_ACTIVATED: 'Portal User Activated',
    PORTAL_USER_DEACTIVATED: 'Portal User Deactivated',
    PORTAL_USER_RESTRICTED: 'Portal User Restricted',
    USER_STATUS_UPDATED: 'User Status Updated',
    ROLE_PERMISSIONS_UPDATED: 'Role Permissions Modified',
    USER_INVITATION_REISSUED: 'Invitation Reissued',
    SALON_CUSTOM_DOMAIN_MAPPED: 'Custom Domain Mapped',
    SALON_DOMAIN_DNS_VERIFIED: 'Domain DNS Verified',
    SALON_DOMAIN_SSL_RENEWED: 'SSL Certificate Renewed',
    INFRASTRUCTURE_PROVIDER_TESTED: 'Provider Ping Tested',
    HOSTING_ENVIRONMENT_DEPLOYED: 'App Environment Deployed',
    PLAN_VERSION_PUBLISHED: 'Plan Version Published',
    PLAN_ARCHIVED: 'Plan Archived',
    SUBSCRIPTION_PRICE_ADJUSTED: 'Subscription Price Adjusted',
    SUBSCRIPTION_PRICE_MIGRATED: 'Subscription Price Migrated',
    TEMPORARY_DISCOUNT_APPLIED: 'Temporary Discount Applied',
    TEMPORARY_DISCOUNT_REMOVED: 'Temporary Discount Removed',
    BULK_PLAN_PRICING_MIGRATED: 'Bulk Plan Pricing Migrated',
  };

  if (ACTION_MAP[action]) return ACTION_MAP[action];

  return action
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

/**
 * Returns theme colors and metadata for an audit event type.
 */
export function getAuditCategoryMeta(type: string): AuditCategoryMeta {
  switch (type) {
    case 'tenant':
      return {
        label: 'Salon Clients',
        badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
        borderClass: 'border-rose-200',
        bgClass: 'bg-rose-50',
        textClass: 'text-rose-800',
      };
    case 'subscription':
      return {
        label: 'Subscriptions',
        badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
        borderClass: 'border-indigo-200',
        bgClass: 'bg-indigo-50',
        textClass: 'text-indigo-800',
      };
    case 'billing':
      return {
        label: 'Billing & Invoices',
        badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        borderClass: 'border-emerald-200',
        bgClass: 'bg-emerald-50',
        textClass: 'text-emerald-800',
      };
    case 'payment':
      return {
        label: 'Payments & Collections',
        badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
        borderClass: 'border-blue-200',
        bgClass: 'bg-blue-50',
        textClass: 'text-blue-800',
      };
    case 'account':
      return {
        label: 'Accounts & Khata',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
        borderClass: 'border-amber-200',
        bgClass: 'bg-amber-50',
        textClass: 'text-amber-800',
      };
    case 'security':
    case 'system':
      return {
        label: 'System & Security',
        badgeClass: 'bg-purple-50 text-purple-800 border-purple-200',
        borderClass: 'border-purple-200',
        bgClass: 'bg-purple-50',
        textClass: 'text-purple-800',
      };
    case 'plan':
      return {
        label: 'Plans Catalogue',
        badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
        borderClass: 'border-teal-200',
        bgClass: 'bg-teal-50',
        textClass: 'text-teal-800',
      };
    case 'infrastructure':
      return {
        label: 'Hosting & Domains',
        badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
        borderClass: 'border-sky-200',
        bgClass: 'bg-sky-50',
        textClass: 'text-sky-800',
      };
    default:
      return {
        label: 'Administrative',
        badgeClass: 'bg-slate-50 text-slate-700 border-slate-200',
        borderClass: 'border-slate-200',
        bgClass: 'bg-slate-50',
        textClass: 'text-slate-700',
      };
  }
}

/**
 * Maps target entity type and entity ID to in-portal navigation route for deep-linking.
 */
export function getAuditEntityRoute(entity: string, entityId: string): string | null {
  if (!entity || !entityId) return null;

  switch (entity.toLowerCase()) {
    case 'tenant':
      return `/tenants/${entityId}`;
    case 'subscription':
      return '/subscriptions';
    case 'invoice':
      return '/billing/invoices';
    case 'payment':
    case 'paymentproof':
      return '/billing/payments';
    case 'customeradvance':
      return '/finance/client-ledgers';
    case 'paymentaccount':
      return '/finance/accounts';
    case 'portaluser':
    case 'rolepermissionconfig':
      return '/users';
    case 'systemsettings':
      return '/settings';
    case 'salondomainmapping':
    case 'infrastructureprovider':
    case 'hostingenvironment':
      return '/infrastructure';
    case 'plan':
      return '/plans';
    default:
      return null;
  }
}
