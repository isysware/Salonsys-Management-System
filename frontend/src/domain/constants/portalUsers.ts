/**
 * SalonSys SaaS Platform Portal — Portal Users, Roles & Permissions Configuration
 * 
 * Domain models and canonical seed configurations for master platform governance:
 * - Role hierarchy: Super Admin, System Admin, Billing & Finance, Sales & Onboarding,
 *   Support Specialist, Read-Only Auditor.
 * - Dynamic permission matrix grouped by platform functional modules.
 * - Super Admin protection invariants and anti-lockout safeguards.
 * 
 * Batch 10B Feature.
 */

export type PortalRole =
  | 'SUPER_ADMIN'
  | 'ADMIN'
  | 'BILLING_FINANCE'
  | 'SALES_ONBOARDING'
  | 'SUPPORT_SPECIALIST'
  | 'AUDITOR';

export type UserStatus = 'ACTIVE' | 'INVITED' | 'DEACTIVATED' | 'RESTRICTED';

export type ModulePermissionKey =
  | 'PLATFORM_OVERVIEW'
  | 'SALON_CLIENTS'
  | 'PLANS_CATALOGUE'
  | 'BILLING_COLLECTIONS'
  | 'FINANCE_ACCOUNTS'
  | 'HOSTING_DOMAINS'
  | 'BUSINESS_REPORTS'
  | 'ADMINISTRATION';

export type PermissionAction =
  | 'view'
  | 'create'
  | 'edit'
  | 'approve'
  | 'refund'
  | 'export'
  | 'settings';

export interface ModuleActionPermissions {
  view: boolean;
  create: boolean;
  edit: boolean;
  approve: boolean;
  refund: boolean;
  export: boolean;
  settings: boolean;
}

export interface RolePermissionConfig {
  role: PortalRole;
  displayName: string;
  description: string;
  isSystemLocked: boolean; // true for SUPER_ADMIN (permissions cannot be trimmed)
  permissions: Record<ModulePermissionKey, ModuleActionPermissions>;
}

export interface PortalUser {
  id: string;
  name: string;
  email: string;
  username: string;
  role: PortalRole;
  status: UserStatus;
  department: string;
  phone?: string;
  mfaEnabled: boolean;
  isProtected?: boolean; // Protected Super Admin (cannot be deleted or modified by non-Super Admin)
  invitationToken?: string;
  invitedAt?: string;
  lastLoginAt?: string;
  createdAt: string;
  updatedAt: string;
  notes?: string;
}

export const ROLE_META: Record<PortalRole, { label: string; badgeClass: string; description: string }> = {
  SUPER_ADMIN: {
    label: 'Super Administrator',
    badgeClass: 'bg-purple-100 text-purple-900 border-purple-200',
    description: 'Full unconstrained platform governance, financial adjustments, and user authority',
  },
  ADMIN: {
    label: 'System Administrator',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    description: 'High-level administration across tenants, billing, and system operations',
  },
  BILLING_FINANCE: {
    label: 'Billing & Finance',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    description: 'Invoicing, payment clearing, receipts, refunds, credit notes, client khata, and SaaS reports',
  },
  SALES_ONBOARDING: {
    label: 'Sales & Onboarding',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
    description: 'Client onboarding, branch provisions, and subscription negotiations',
  },
  SUPPORT_SPECIALIST: {
    label: 'Support Specialist',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    description: 'Client troubleshooting, lifecycle hold management, and proof review',
  },
  AUDITOR: {
    label: 'Compliance Auditor',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    description: 'Read-only inspection of client ledgers, billing transactions, and audit trails',
  },
};

export const MODULE_META: Record<ModulePermissionKey, { label: string; description: string }> = {
  PLATFORM_OVERVIEW: {
    label: 'Platform Overview',
    description: 'Executive dashboard KPIs, MRR trajectory, analytics and fleet overview',
  },
  SALON_CLIENTS: {
    label: 'Salon Clients',
    description: 'Tenants directory, salon onboarding wizard, client lifecycle, and profile',
  },
  PLANS_CATALOGUE: {
    label: 'Plans & Subscriptions',
    description: 'Commercial plans catalogue, versioning, 20-feature matrix, and renewals',
  },
  BILLING_COLLECTIONS: {
    label: 'Billing & Collections',
    description: 'Tax invoices, generation engine, payments directory, proofs review, and receivables',
  },
  FINANCE_ACCOUNTS: {
    label: 'Finance & Accounts',
    description: 'Client khata ledgers, receiving accounts, fund transfers, and credits/adjustments',
  },
  HOSTING_DOMAINS: {
    label: 'Hosting & Domains',
    description: 'Cloud infrastructure providers, multi-tenant app environments, salon custom domains and SSL certs',
  },
  BUSINESS_REPORTS: {
    label: 'Business Reporting',
    description: '7 dedicated SaaS revenue, collections & performance reports, Excel/PDF/CSV vector export generation',
  },
  ADMINISTRATION: {
    label: 'System Administration',
    description: 'Company settings, portal users, role permissions, and forensic audit logs',
  },
};

/**
 * Canonical Role Permission Defaults
 */
export const DEFAULT_ROLE_PERMISSIONS: Record<PortalRole, RolePermissionConfig> = {
  SUPER_ADMIN: {
    role: 'SUPER_ADMIN',
    displayName: 'Super Administrator',
    description: 'Unconstrained governance across all platform modules, financial ledgers, and roles.',
    isSystemLocked: true,
    permissions: {
      PLATFORM_OVERVIEW: { view: true, create: true, edit: true, approve: true, refund: true, export: true, settings: true },
      SALON_CLIENTS: { view: true, create: true, edit: true, approve: true, refund: true, export: true, settings: true },
      PLANS_CATALOGUE: { view: true, create: true, edit: true, approve: true, refund: true, export: true, settings: true },
      BILLING_COLLECTIONS: { view: true, create: true, edit: true, approve: true, refund: true, export: true, settings: true },
      FINANCE_ACCOUNTS: { view: true, create: true, edit: true, approve: true, refund: true, export: true, settings: true },
      HOSTING_DOMAINS: { view: true, create: true, edit: true, approve: true, refund: true, export: true, settings: true },
      BUSINESS_REPORTS: { view: true, create: true, edit: true, approve: true, refund: true, export: true, settings: true },
      ADMINISTRATION: { view: true, create: true, edit: true, approve: true, refund: true, export: true, settings: true },
    },
  },
  ADMIN: {
    role: 'ADMIN',
    displayName: 'System Administrator',
    description: 'Complete operational management excluding Super Admin role mutation.',
    isSystemLocked: false,
    permissions: {
      PLATFORM_OVERVIEW: { view: true, create: true, edit: true, approve: true, refund: true, export: true, settings: true },
      SALON_CLIENTS: { view: true, create: true, edit: true, approve: true, refund: false, export: true, settings: true },
      PLANS_CATALOGUE: { view: true, create: true, edit: true, approve: true, refund: false, export: true, settings: true },
      BILLING_COLLECTIONS: { view: true, create: true, edit: true, approve: true, refund: true, export: true, settings: true },
      FINANCE_ACCOUNTS: { view: true, create: true, edit: true, approve: true, refund: false, export: true, settings: true },
      HOSTING_DOMAINS: { view: true, create: true, edit: true, approve: true, refund: false, export: true, settings: true },
      BUSINESS_REPORTS: { view: true, create: false, edit: false, approve: false, refund: false, export: true, settings: false },
      ADMINISTRATION: { view: true, create: true, edit: true, approve: true, refund: false, export: true, settings: true },
    },
  },
  BILLING_FINANCE: {
    role: 'BILLING_FINANCE',
    displayName: 'Billing & Finance',
    description: 'Handles subscriptions, invoicing, payments, customer advances, expenses, and General Ledger.',
    isSystemLocked: false,
    permissions: {
      PLATFORM_OVERVIEW: { view: true, create: false, edit: false, approve: false, refund: false, export: true, settings: false },
      SALON_CLIENTS: { view: true, create: false, edit: false, approve: false, refund: false, export: true, settings: false },
      PLANS_CATALOGUE: { view: true, create: false, edit: false, approve: false, refund: false, export: false, settings: false },
      BILLING_COLLECTIONS: { view: true, create: true, edit: true, approve: true, refund: true, export: true, settings: false },
      FINANCE_ACCOUNTS: { view: true, create: true, edit: true, approve: true, refund: true, export: true, settings: false },
      HOSTING_DOMAINS: { view: true, create: false, edit: false, approve: false, refund: false, export: false, settings: false },
      BUSINESS_REPORTS: { view: true, create: false, edit: false, approve: false, refund: false, export: true, settings: false },
      ADMINISTRATION: { view: false, create: false, edit: false, approve: false, refund: false, export: false, settings: false },
    },
  },
  SALES_ONBOARDING: {
    role: 'SALES_ONBOARDING',
    displayName: 'Sales & Onboarding',
    description: 'Onboards salon clients, provisions initial subscriptions, and monitors salon growth.',
    isSystemLocked: false,
    permissions: {
      PLATFORM_OVERVIEW: { view: true, create: false, edit: false, approve: false, refund: false, export: false, settings: false },
      SALON_CLIENTS: { view: true, create: true, edit: true, approve: false, refund: false, export: true, settings: false },
      PLANS_CATALOGUE: { view: true, create: false, edit: false, approve: false, refund: false, export: false, settings: false },
      BILLING_COLLECTIONS: { view: true, create: true, edit: false, approve: false, refund: false, export: false, settings: false },
      FINANCE_ACCOUNTS: { view: false, create: false, edit: false, approve: false, refund: false, export: false, settings: false },
      HOSTING_DOMAINS: { view: true, create: true, edit: false, approve: false, refund: false, export: false, settings: false },
      BUSINESS_REPORTS: { view: true, create: false, edit: false, approve: false, refund: false, export: false, settings: false },
      ADMINISTRATION: { view: false, create: false, edit: false, approve: false, refund: false, export: false, settings: false },
    },
  },
  SUPPORT_SPECIALIST: {
    role: 'SUPPORT_SPECIALIST',
    displayName: 'Support Specialist',
    description: 'Monitors tenant activity, verifies payment proofs, and assists with grace holds.',
    isSystemLocked: false,
    permissions: {
      PLATFORM_OVERVIEW: { view: true, create: false, edit: false, approve: false, refund: false, export: false, settings: false },
      SALON_CLIENTS: { view: true, create: false, edit: true, approve: false, refund: false, export: false, settings: false },
      PLANS_CATALOGUE: { view: true, create: false, edit: false, approve: false, refund: false, export: false, settings: false },
      BILLING_COLLECTIONS: { view: true, create: false, edit: false, approve: true, refund: false, export: false, settings: false },
      FINANCE_ACCOUNTS: { view: false, create: false, edit: false, approve: false, refund: false, export: false, settings: false },
      HOSTING_DOMAINS: { view: true, create: false, edit: true, approve: false, refund: false, export: false, settings: false },
      BUSINESS_REPORTS: { view: false, create: false, edit: false, approve: false, refund: false, export: false, settings: false },
      ADMINISTRATION: { view: false, create: false, edit: false, approve: false, refund: false, export: false, settings: false },
    },
  },
  AUDITOR: {
    role: 'AUDITOR',
    displayName: 'Compliance Auditor',
    description: 'Strict read-only oversight across financial statements, ledger entries, and audit logs.',
    isSystemLocked: false,
    permissions: {
      PLATFORM_OVERVIEW: { view: true, create: false, edit: false, approve: false, refund: false, export: true, settings: false },
      SALON_CLIENTS: { view: true, create: false, edit: false, approve: false, refund: false, export: true, settings: false },
      PLANS_CATALOGUE: { view: true, create: false, edit: false, approve: false, refund: false, export: true, settings: false },
      BILLING_COLLECTIONS: { view: true, create: false, edit: false, approve: false, refund: false, export: true, settings: false },
      FINANCE_ACCOUNTS: { view: true, create: false, edit: false, approve: false, refund: false, export: true, settings: false },
      HOSTING_DOMAINS: { view: true, create: false, edit: false, approve: false, refund: false, export: true, settings: false },
      BUSINESS_REPORTS: { view: true, create: false, edit: false, approve: false, refund: false, export: true, settings: false },
      ADMINISTRATION: { view: true, create: false, edit: false, approve: false, refund: false, export: true, settings: false },
    },
  },
};

/**
 * 8 Canonical Seed Portal Users
 */
export const DEFAULT_PORTAL_USERS: PortalUser[] = [
  {
    id: 'usr-super-admin-01',
    name: 'Super Administrator',
    email: 'admin@salonsys.pk',
    username: 'superadmin',
    role: 'SUPER_ADMIN',
    status: 'ACTIVE',
    department: 'Executive Governance',
    phone: '+92 51 8892300',
    mfaEnabled: true,
    isProtected: true, // Protected root Super Admin
    lastLoginAt: '2026-11-02 09:30 PKT',
    createdAt: '2026-01-01',
    updatedAt: '2026-11-02',
    notes: 'Root platform governor and primary system custodian.',
  },
  {
    id: 'usr-admin-02',
    name: 'Bilal Tariq',
    email: 'bilal.tariq@isysware.com',
    username: 'btariq',
    role: 'ADMIN',
    status: 'ACTIVE',
    department: 'Platform Engineering',
    phone: '+92 300 5544332',
    mfaEnabled: true,
    isProtected: false,
    lastLoginAt: '2026-11-01 16:45 PKT',
    createdAt: '2026-02-15',
    updatedAt: '2026-10-15',
    notes: 'Infrastructure and platform technical operations administrator.',
  },
  {
    id: 'usr-finance-03',
    name: 'Ayesha Khan',
    email: 'ayesha.khan@isysware.com',
    username: 'akhan',
    role: 'BILLING_FINANCE',
    status: 'ACTIVE',
    department: 'Finance & Commercial Operations',
    phone: '+92 321 9988776',
    mfaEnabled: true,
    isProtected: false,
    lastLoginAt: '2026-11-02 08:15 PKT',
    createdAt: '2026-03-01',
    updatedAt: '2026-10-25',
    notes: 'Oversees SaaS recurring billings, payment verification, and PRA taxation filings.',
  },
  {
    id: 'usr-sales-04',
    name: 'Usman Farooq',
    email: 'usman.farooq@isysware.com',
    username: 'ufarooq',
    role: 'SALES_ONBOARDING',
    status: 'ACTIVE',
    department: 'Merchant Acquisition',
    phone: '+92 333 4455667',
    mfaEnabled: false,
    isProtected: false,
    lastLoginAt: '2026-10-31 14:20 PKT',
    createdAt: '2026-04-10',
    updatedAt: '2026-10-31',
    notes: 'Leads salon partner sales pipeline and multi-branch onboarding.',
  },
  {
    id: 'usr-support-05',
    name: 'Fatima Zahra',
    email: 'fatima.zahra@isysware.com',
    username: 'fzahra',
    role: 'SUPPORT_SPECIALIST',
    status: 'ACTIVE',
    department: 'Partner Success & Operations',
    phone: '+92 345 1122334',
    mfaEnabled: true,
    isProtected: false,
    lastLoginAt: '2026-11-02 10:10 PKT',
    createdAt: '2026-05-20',
    updatedAt: '2026-11-01',
    notes: 'Handles salon customer support tickets, payment proofs, and grace requests.',
  },
  {
    id: 'usr-audit-06',
    name: 'M. Kamran (PwC Audit)',
    email: 'kamran.audit@external.pwc.pk',
    username: 'mkamran',
    role: 'AUDITOR',
    status: 'ACTIVE',
    department: 'External Statutory Audit',
    phone: '+92 21 3567890',
    mfaEnabled: true,
    isProtected: false,
    lastLoginAt: '2026-10-28 11:00 PKT',
    createdAt: '2026-09-01',
    updatedAt: '2026-10-28',
    notes: 'External auditor inspecting General Ledger and Revenue Recognition.',
  },
  {
    id: 'usr-finance-07',
    name: 'Zainab Ali',
    email: 'zainab.ali@isysware.com',
    username: 'zali',
    role: 'BILLING_FINANCE',
    status: 'INVITED',
    department: 'Finance & Commercial Operations',
    phone: '+92 312 8877665',
    mfaEnabled: false,
    isProtected: false,
    invitedAt: '2026-10-30',
    createdAt: '2026-10-30',
    updatedAt: '2026-10-30',
    notes: 'Junior finance associate invitation pending acceptance.',
  },
  {
    id: 'usr-admin-08',
    name: 'Hamza Sheikh',
    email: 'hamza.sheikh@isysware.com',
    username: 'hsheikh',
    role: 'ADMIN',
    status: 'DEACTIVATED',
    department: 'Platform Engineering',
    mfaEnabled: false,
    isProtected: false,
    createdAt: '2026-01-15',
    updatedAt: '2026-08-30',
    notes: 'Former systems administrator. Account deprovisioned upon departure.',
  },
];

/**
 * Permission Evaluation Helper
 */
export function hasPermission(
  role: PortalRole,
  module: ModulePermissionKey,
  action: PermissionAction,
  customRolePermissions?: Record<PortalRole, RolePermissionConfig>
): boolean {
  if (role === 'SUPER_ADMIN') {
    return true; // Super Admin always has full access
  }
  const config = customRolePermissions?.[role] || DEFAULT_ROLE_PERMISSIONS[role];
  if (!config) return false;
  return Boolean(config.permissions[module]?.[action]);
}

/**
 * Super Admin Protection Guard
 * Returns true if actor is allowed to modify/deactivate/delete the target user.
 */
export function canManageUser(
  actorRole: PortalRole,
  targetUser: PortalUser,
  allUsers: PortalUser[]
): { allowed: boolean; reason?: string } {
  // Only SUPER_ADMIN and ADMIN can manage portal users
  if (actorRole !== 'SUPER_ADMIN' && actorRole !== 'ADMIN') {
    return {
      allowed: false,
      reason: 'Access Denied: Only Administrators can manage portal users.',
    };
  }

  // If target is Super Admin
  if (targetUser.role === 'SUPER_ADMIN') {
    // Only a Super Admin can modify another Super Admin
    if (actorRole !== 'SUPER_ADMIN') {
      return {
        allowed: false,
        reason: 'Protected Super Admin account: Only a Super Administrator can manage this account.',
      };
    }

    // Protected accounts cannot be deleted or deactivated
    if (targetUser.isProtected) {
      return {
        allowed: false,
        reason: 'Root Super Administrator is permanently protected from deletion, deactivation, or demotion.',
      };
    }

    // Anti-lockout: Prevent deactivating or demoting the last active Super Admin
    const activeSuperAdmins = allUsers.filter(
      (u) => u.role === 'SUPER_ADMIN' && u.status === 'ACTIVE'
    );
    if (activeSuperAdmins.length <= 1 && targetUser.status === 'ACTIVE') {
      return {
        allowed: false,
        reason: 'Anti-Lockout Safeguard: You cannot deactivate or demote the last remaining active Super Administrator.',
      };
    }
  }

  return { allowed: true };
}
