import type {
  FeatureKey,
  ModulePermissionKey,
  PortalRole,
  SetupFeeRecognitionPolicy,
} from '@prisma/client';
import type { PlanCode } from '../lib/planCode.js';

export interface RoleSeedDefinition {
  code: PortalRole;
  displayName: string;
  description: string;
  isSystemLocked: boolean;
  permissions: Record<
    ModulePermissionKey,
    {
      canView: boolean;
      canCreate: boolean;
      canEdit: boolean;
      canApprove: boolean;
      canRefund: boolean;
      canExport: boolean;
      canSettings: boolean;
    }
  >;
}

const ALL_TRUE = {
  canView: true,
  canCreate: true,
  canEdit: true,
  canApprove: true,
  canRefund: true,
  canExport: true,
  canSettings: true,
};

const ALL_FALSE = {
  canView: false,
  canCreate: false,
  canEdit: false,
  canApprove: false,
  canRefund: false,
  canExport: false,
  canSettings: false,
};

export const BASELINE_ROLES: readonly RoleSeedDefinition[] = [
  {
    code: 'SUPER_ADMIN',
    displayName: 'Super Administrator',
    description:
      'Unconstrained governance across all platform modules, financial ledgers, and roles.',
    isSystemLocked: true,
    permissions: {
      PLATFORM_OVERVIEW: { ...ALL_TRUE },
      SALON_CLIENTS: { ...ALL_TRUE },
      PLANS_CATALOGUE: { ...ALL_TRUE },
      BILLING_COLLECTIONS: { ...ALL_TRUE },
      FINANCE_ACCOUNTS: { ...ALL_TRUE },
      HOSTING_DOMAINS: { ...ALL_TRUE },
      BUSINESS_REPORTS: { ...ALL_TRUE },
      ADMINISTRATION: { ...ALL_TRUE },
    },
  },
  {
    code: 'ADMIN',
    displayName: 'System Administrator',
    description: 'Complete operational management excluding Super Admin role mutation.',
    isSystemLocked: false,
    permissions: {
      PLATFORM_OVERVIEW: { ...ALL_TRUE },
      SALON_CLIENTS: { ...ALL_TRUE, canRefund: false },
      PLANS_CATALOGUE: { ...ALL_TRUE, canRefund: false },
      BILLING_COLLECTIONS: { ...ALL_TRUE },
      FINANCE_ACCOUNTS: { ...ALL_TRUE, canRefund: false },
      HOSTING_DOMAINS: { ...ALL_TRUE, canRefund: false },
      BUSINESS_REPORTS: { ...ALL_FALSE, canView: true, canExport: true },
      ADMINISTRATION: { ...ALL_TRUE, canRefund: false },
    },
  },
  {
    code: 'BILLING_FINANCE',
    displayName: 'Billing & Finance',
    description:
      'Invoicing, payment clearing, receipts, refunds, credit notes, client khata, and SaaS reports.',
    isSystemLocked: false,
    permissions: {
      PLATFORM_OVERVIEW: { ...ALL_FALSE, canView: true, canExport: true },
      SALON_CLIENTS: { ...ALL_FALSE, canView: true, canExport: true },
      PLANS_CATALOGUE: { ...ALL_FALSE },
      BILLING_COLLECTIONS: { ...ALL_TRUE, canSettings: false },
      FINANCE_ACCOUNTS: { ...ALL_TRUE, canSettings: false },
      HOSTING_DOMAINS: { ...ALL_FALSE },
      BUSINESS_REPORTS: { ...ALL_FALSE, canView: true, canExport: true },
      ADMINISTRATION: { ...ALL_FALSE },
    },
  },
  {
    code: 'SALES_ONBOARDING',
    displayName: 'Sales & Onboarding',
    description: 'Onboards salon clients, provisions initial subscriptions, and monitors salon growth.',
    isSystemLocked: false,
    permissions: {
      PLATFORM_OVERVIEW: { ...ALL_FALSE, canView: true },
      SALON_CLIENTS: { ...ALL_FALSE, canView: true, canCreate: true, canEdit: true, canExport: true },
      PLANS_CATALOGUE: { ...ALL_FALSE, canView: true },
      BILLING_COLLECTIONS: { ...ALL_FALSE, canView: true, canCreate: true },
      FINANCE_ACCOUNTS: { ...ALL_FALSE },
      HOSTING_DOMAINS: { ...ALL_FALSE, canView: true, canCreate: true },
      BUSINESS_REPORTS: { ...ALL_FALSE, canView: true },
      ADMINISTRATION: { ...ALL_FALSE },
    },
  },
  {
    code: 'SUPPORT_SPECIALIST',
    displayName: 'Support Specialist',
    description: 'Monitors tenant activity, verifies payment proofs, and assists with grace holds.',
    isSystemLocked: false,
    permissions: {
      PLATFORM_OVERVIEW: { ...ALL_FALSE, canView: true },
      SALON_CLIENTS: { ...ALL_FALSE, canView: true, canEdit: true },
      PLANS_CATALOGUE: { ...ALL_FALSE, canView: true },
      BILLING_COLLECTIONS: { ...ALL_FALSE, canView: true, canApprove: true },
      FINANCE_ACCOUNTS: { ...ALL_FALSE },
      HOSTING_DOMAINS: { ...ALL_FALSE, canView: true, canEdit: true },
      BUSINESS_REPORTS: { ...ALL_FALSE },
      ADMINISTRATION: { ...ALL_FALSE },
    },
  },
  {
    code: 'AUDITOR',
    displayName: 'Compliance Auditor',
    description: 'Strict read-only oversight across financial statements, ledger entries, and audit logs.',
    isSystemLocked: false,
    permissions: {
      PLATFORM_OVERVIEW: { ...ALL_FALSE, canView: true, canExport: true },
      SALON_CLIENTS: { ...ALL_FALSE, canView: true, canExport: true },
      PLANS_CATALOGUE: { ...ALL_FALSE, canView: true, canExport: true },
      BILLING_COLLECTIONS: { ...ALL_FALSE, canView: true, canExport: true },
      FINANCE_ACCOUNTS: { ...ALL_FALSE, canView: true, canExport: true },
      HOSTING_DOMAINS: { ...ALL_FALSE, canView: true, canExport: true },
      BUSINESS_REPORTS: { ...ALL_FALSE, canView: true, canExport: true },
      ADMINISTRATION: { ...ALL_FALSE, canView: true, canExport: true },
    },
  },
] as const;

export interface PlanSeedDefinition {
  code: PlanCode;
  name: string;
  description: string;
  initialVersion: {
    versionNumber: number;
    name: string;
    description: string;
    monthlyPricePaisa: bigint;
    annualPricePaisa: bigint;
    setupFeePaisa: bigint;
    includedBranches: number;
    extraBranchMonthlyPricePaisa: bigint;
    effectiveFromIso: string;
    maxBranches: number;
    maxStaff: number;
    maxDevices: number;
    isProvisionalQuotas: boolean;
    allowedModules: FeatureKey[];
  };
}

export const APPROVED_COMMERCIAL_PLANS: readonly PlanSeedDefinition[] = [
  {
    code: 'BASIC',
    name: 'Basic Plan',
    description:
      'Essential salon billing, client history and basic reporting for single-chair or boutique studios.',
    initialVersion: {
      versionNumber: 1,
      name: 'Basic Tier v1.0',
      description:
        'Essential POS billing counter, service catalogue, client ledger and basic reporting for single-location studios.',
      monthlyPricePaisa: 270000n,
      annualPricePaisa: 3240000n,
      setupFeePaisa: 500000n,
      includedBranches: 1,
      extraBranchMonthlyPricePaisa: 0n,
      effectiveFromIso: '2026-01-01',
      maxBranches: 1,
      maxStaff: 8,
      maxDevices: 1,
      isProvisionalQuotas: false,
      allowedModules: [
        'pos',
        'services',
        'packages',
        'clients',
        'client_khata',
        'expenses',
        'reports_basic',
      ],
    },
  },
  {
    code: 'STANDARD',
    name: 'Standard Plan',
    description:
      'Stylist scheduling, staff payroll, tips, commissions, and multi-branch add-on capacity.',
    initialVersion: {
      versionNumber: 1,
      name: 'Standard Tier v1.0',
      description:
        'Complete appointment scheduling, stylist attendance, commission and payroll management with multi-branch expansion.',
      monthlyPricePaisa: 550000n,
      annualPricePaisa: 6600000n,
      setupFeePaisa: 750000n,
      includedBranches: 1,
      extraBranchMonthlyPricePaisa: 150000n,
      effectiveFromIso: '2026-01-01',
      maxBranches: 5,
      maxStaff: 25,
      maxDevices: 3,
      isProvisionalQuotas: true,
      allowedModules: [
        'pos',
        'services',
        'packages',
        'clients',
        'client_khata',
        'appointments',
        'bookings',
        'cash',
        'expenses',
        'attendance',
        'payroll',
        'commission',
        'tips',
        'reports_basic',
        'reports_advanced',
      ],
    },
  },
  {
    code: 'PRO',
    name: 'Pro Plan',
    description:
      'Full operational suite including inventory, vendor management, customer loyalty points and deep financial reports.',
    initialVersion: {
      versionNumber: 1,
      name: 'Pro Enterprise Tier v1.0',
      description:
        'Full ERP salon operations with retail inventory, supplier khata, client loyalty points and advanced analytics.',
      monthlyPricePaisa: 750000n,
      annualPricePaisa: 9000000n,
      setupFeePaisa: 1000000n,
      includedBranches: 1,
      extraBranchMonthlyPricePaisa: 200000n,
      effectiveFromIso: '2026-01-01',
      maxBranches: 20,
      maxStaff: 100,
      maxDevices: 10,
      isProvisionalQuotas: true,
      allowedModules: [
        'pos',
        'services',
        'packages',
        'clients',
        'client_khata',
        'appointments',
        'bookings',
        'cash',
        'inventory',
        'expenses',
        'attendance',
        'payroll',
        'commission',
        'tips',
        'reports_basic',
        'reports_advanced',
        'vendors',
        'loyalty',
        'biometrics',
        'branded_sms',
      ],
    },
  },
] as const;

export const DEFAULT_BASELINE_SYSTEM_SETTINGS = {
  singletonKey: 'DEFAULT',
  setupFeeRecognitionPolicy: 'UPON_ONBOARDING_FULFILLMENT' as SetupFeeRecognitionPolicy,
  companyProfileJson: {
    legalName: 'iSysware Technologies (Pvt) Ltd',
    tradeName: 'SalonSys',
    supportEmail: 'support@salonsys.pk',
    operatingPortal: 'SalonSys SaaS Master Administration Platform',
    jurisdiction: 'Federal Capital Territory, Islamabad',
    country: 'Pakistan',
    phone: '+92 51 8892300',
    website: 'https://salonsys.pk',
    logoUrl: '',
    taxNumberNTN: '',
    registrationNumberSTRN: '',
    isVerifiedCorporate: false,
  },
  regionalJson: {
    currency: 'PKR',
    currencySymbol: 'PKR',
    timezone: 'Asia/Karachi',
    dateFormat: 'YYYY-MM-DD',
    timeFormat: '12h',
    fiscalYearStartMonth: 7,
  },
  taxAndDiscountsJson: {
    defaultTaxRatePercent: 16,
    isTaxInclusiveDefault: false,
    taxLabel: 'PRA / Provincial Services Sales Tax (16%)',
    maxDiscountPercentAllowed: 50,
    requireDiscountJustification: true,
  },
  billingDefaultsJson: {
    gracePeriodDays: 3,
    invoiceLeadDays: 7,
    autoRenewDefault: true,
    allowPartialPayments: true,
    sendRenewalReminderDaysBefore: [7, 3, 1],
    defaultPaymentTermsDays: 7,
    setupFeeOneTimePolicy: true,
  },
  invoicePreferencesJson: {
    invoicePrefix: 'INV-',
    receiptPrefix: 'REC-',
    creditNotePrefix: 'CN-',
    refundPrefix: 'REF-',
    defaultNotes:
      'Thank you for partnering with SalonSys SaaS by iSysware. For enterprise billing inquiries, contact billing@salonsys.pk.',
    paymentInstructions:
      'Please transfer subscription dues to the verified company bank accounts listed above and submit deposit reference proof via the client portal.',
    showBankDetailsOnInvoices: true,
    footerNote:
      'This is an official system-generated document compliant with Pakistan sales tax regulations.',
  },
  paymentPreferencesJson: {
    preferredMethods: ['BANK_TRANSFER', 'JAZZCASH', 'EASYPAISA', 'CASH'],
    requireProofUploadForBankTransfer: true,
    autoApproveVerifiedProofs: false,
  },
} as const;
