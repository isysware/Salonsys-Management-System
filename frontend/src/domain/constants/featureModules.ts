/**
 * SalonSys SaaS Platform Portal — Feature Entitlement Metadata & Categorization
 * 
 * Maps all 20 granular domain feature keys into logical functional groups.
 * Batch 4A: Read-only summary displays for plan cards and version inspectors.
 * Batch 4B: Interactive entitlement matrix, toggle flags, and custom tier builder.
 */

import { FeatureKey } from '../types';

export interface FeatureModuleInfo {
  key: FeatureKey;
  name: string;
  category: FeatureCategory;
  description: string;
  isCore: boolean;
  isConfigurable?: boolean;
  status?: 'implemented' | 'partial' | 'unavailable';
}

export type FeatureCategory =
  | 'POS & Billing'
  | 'Services & Packages'
  | 'Clients & Khata'
  | 'Appointments & Bookings'
  | 'Cash & Expenses'
  | 'Staff & Payroll'
  | 'Commissions & Tips'
  | 'Reports & Analytics'
  | 'Inventory & Vendors'
  | 'Loyalty & Engagement'
  | 'Hardware & Integration';

export const ALL_FEATURE_MODULES: FeatureModuleInfo[] = [
  // POS & Billing
  {
    key: 'pos',
    name: 'POS Billing Counter',
    category: 'POS & Billing',
    description: 'Quick-billing cash register, itemized invoices, receipt printing and discounts.',
    isCore: true,
  },
  // Services & Packages
  {
    key: 'services',
    name: 'Service Catalogue',
    category: 'Services & Packages',
    description: 'Multi-category treatment menu with standard durations, gender tags and pricing.',
    isCore: true,
  },
  {
    key: 'packages',
    name: 'Bridal & Groom Packages',
    category: 'Services & Packages',
    description: 'Bundled deals with custom session schedules and package-specific pricing.',
    isCore: false,
  },
  // Clients & Khata
  {
    key: 'clients',
    name: 'Client Directory',
    category: 'Clients & Khata',
    description: 'Customer contact book, treatment history, stylist notes and preferences.',
    isCore: true,
  },
  {
    key: 'client_khata',
    name: 'Client Credit Khata',
    category: 'Clients & Khata',
    description: 'Running customer credit ledger, balance reminders and partial settlement.',
    isCore: true,
  },
  // Appointments & Bookings
  {
    key: 'appointments',
    name: 'Appointment Calendar',
    category: 'Appointments & Bookings',
    description: 'Multi-stylist visual calendar with drag-and-drop rescheduling and conflict alerts.',
    isCore: false,
  },
  {
    key: 'bookings',
    name: 'Booking Management',
    category: 'Appointments & Bookings',
    description: 'Queue management for walk-ins, phone bookings and advance reservations.',
    isCore: false,
  },
  // Cash & Expenses
  {
    key: 'cash',
    name: 'Cash Drawer Management',
    category: 'Cash & Expenses',
    description: 'Daily cash opening float, midday cash withdrawals and end-of-shift reconciliation.',
    isCore: false,
  },
  {
    key: 'expenses',
    name: 'Expense Tracking',
    category: 'Cash & Expenses',
    description: 'Daily salon operating expenses (tea, laundry, cleaning, utilities) with category tagging.',
    isCore: true,
  },
  // Staff & Payroll
  {
    key: 'attendance',
    name: 'Staff Attendance',
    category: 'Staff & Payroll',
    description: 'Daily check-in / check-out timesheet, leave tracking and shift scheduling.',
    isCore: false,
  },
  {
    key: 'payroll',
    name: 'Staff Payroll Register',
    category: 'Staff & Payroll',
    description: 'Monthly salary calculation, advance deductions and printable salary slips.',
    isCore: false,
  },
  // Commissions & Tips
  {
    key: 'commission',
    name: 'Stylist Commission Matrix',
    category: 'Commissions & Tips',
    description: 'Configurable tiered commissions on hair, makeup, spa and retail product sales.',
    isCore: false,
  },
  {
    key: 'tips',
    name: 'Tip Management',
    category: 'Commissions & Tips',
    description: 'Stylist tip recording, credit card tip pooling and weekly distribution logs.',
    isCore: false,
  },
  // Reports & Analytics
  {
    key: 'reports_basic',
    name: 'Basic Sales Reports',
    category: 'Reports & Analytics',
    description: 'Daily sales summary, revenue by service category and closing statements.',
    isCore: true,
  },
  {
    key: 'reports_advanced',
    name: 'Advanced Financial Analytics',
    category: 'Reports & Analytics',
    description: 'Comprehensive P&L, stylist utilization, customer retention and gross margins.',
    isCore: false,
  },
  // Inventory & Vendors
  {
    key: 'inventory',
    name: 'Retail & Consumables Inventory',
    category: 'Inventory & Vendors',
    description: 'Stock valuation, low-stock alerts, barcode scanner integration and stock audits.',
    isCore: false,
  },
  {
    key: 'vendors',
    name: 'Vendor & Supplier Khata',
    category: 'Inventory & Vendors',
    description: 'Supplier invoices, delivery notes, credit accounts and supplier payment tracking.',
    isCore: false,
  },
  // Loyalty & Engagement
  {
    key: 'loyalty',
    name: 'Customer Loyalty Points',
    category: 'Loyalty & Engagement',
    description: 'Automated points accumulation per PKR 100 spent and redemption at checkout.',
    isCore: false,
    isConfigurable: false,
    status: 'unavailable',
  },
  // Hardware & Integration
  {
    key: 'biometrics',
    name: 'Biometric Device Sync',
    category: 'Hardware & Integration',
    description: 'Direct synchronization with USB/LAN fingerprint and facial recognition scanners.',
    isCore: false,
    isConfigurable: false,
    status: 'partial',
  },
  {
    key: 'branded_sms',
    name: 'Branded SMS Notifications',
    category: 'Hardware & Integration',
    description: 'Automated appointment reminders, bill receipts and festive promotions via SMS gateway.',
    isCore: false,
    isConfigurable: false,
    status: 'unavailable',
  },
];

export const FEATURE_CATEGORIES: FeatureCategory[] = [
  'POS & Billing',
  'Services & Packages',
  'Clients & Khata',
  'Appointments & Bookings',
  'Cash & Expenses',
  'Staff & Payroll',
  'Commissions & Tips',
  'Reports & Analytics',
  'Inventory & Vendors',
  'Loyalty & Engagement',
  'Hardware & Integration',
];

export function getFeatureInfo(key: FeatureKey): FeatureModuleInfo | undefined {
  return ALL_FEATURE_MODULES.find((m) => m.key === key);
}

export function getFeaturesByCategory(): Record<FeatureCategory, FeatureModuleInfo[]> {
  const result: Record<FeatureCategory, FeatureModuleInfo[]> = {} as any;
  for (const cat of FEATURE_CATEGORIES) {
    result[cat] = ALL_FEATURE_MODULES.filter((m) => m.category === cat);
  }
  return result;
}

/**
 * Explicit technically necessary feature dependencies.
 * If a required feature is disabled, an inline advisory warning is shown in the UI.
 * Does NOT silently alter other switches without administrator intent.
 */
export interface FeatureDependency {
  requiredFeature: FeatureKey;
  requiredFeatureName: string;
  reason: string;
}

export const FEATURE_DEPENDENCIES: Partial<Record<FeatureKey, FeatureDependency[]>> = {
  client_khata: [
    {
      requiredFeature: 'clients',
      requiredFeatureName: 'Client Directory',
      reason: 'Customer credit khata attaches running ledger balances to individual client profiles.',
    },
  ],
  appointments: [
    {
      requiredFeature: 'services',
      requiredFeatureName: 'Service Catalogue',
      reason: 'Visual appointment booking schedules specific treatments from the service menu.',
    },
  ],
  packages: [
    {
      requiredFeature: 'services',
      requiredFeatureName: 'Service Catalogue',
      reason: 'Bridal & Groom packages bundle standalone treatments defined in the service catalogue.',
    },
  ],
  commission: [
    {
      requiredFeature: 'pos',
      requiredFeatureName: 'POS Billing Counter',
      reason: 'Stylist commissions are calculated directly from billed line items on POS checkout receipts.',
    },
  ],
  reports_advanced: [
    {
      requiredFeature: 'reports_basic',
      requiredFeatureName: 'Basic Sales Reports',
      reason: 'Advanced financial analytics deepens fundamental cash closing and daily sales reports.',
    },
  ],
};

