/**
 * SalonSys SaaS Platform Portal — Commercial Plans & Feature Entitlement Catalog
 * 
 * Approved baseline commercial tiers:
 * - BASIC: PKR 2,700/mo, PKR 5,000 setup, 1 branch, no additional branches.
 * - STANDARD: PKR 5,500/mo, PKR 7,500 setup, 1 branch, PKR 1,500/extra branch/month.
 * - PRO: PKR 7,500/mo, PKR 10,000 setup, 1 branch, PKR 2,000/extra branch/month.
 * 
 * Strict minor unit currency: 1 PKR = 100 paisa.
 */

import { Plan, PlanVersion, FeatureKey, PlanCode } from '../types';

export const BASIC_PLAN_VERSION_V1: PlanVersion = {
  id: 'ver-basic-v1',
  planCode: 'BASIC',
  versionNumber: 1,
  name: 'Basic Tier v1.0',
  description: 'Essential POS billing counter, service catalogue, client ledger and basic P&L for single-location studios.',
  monthlyPricePaisa: 270000,          // PKR 2,700.00
  annualPricePaisa: 3240000,          // PKR 32,400.00 (Standard 12 months undiscounted)
  setupFeePaisa: 500000,              // PKR 5,000.00
  includedBranches: 1,
  extraBranchMonthlyPricePaisa: 0,    // Extra branches not permitted on Basic
  allowedModules: [
    'pos',
    'services',
    'packages',
    'clients',
    'client_khata',
    'expenses',
    'reports_basic',
  ],
  maxBranches: 1,
  maxStaff: 8,
  maxDevices: 1,
  isActive: true,
  effectiveFrom: '2026-01-01',
};

export const STANDARD_PLAN_VERSION_V1: PlanVersion = {
  id: 'ver-std-v1',
  planCode: 'STANDARD',
  versionNumber: 1,
  name: 'Standard Tier v1.0',
  description: 'Complete appointment scheduling, stylist attendance, commission and payroll management with multi-branch expansion.',
  monthlyPricePaisa: 550000,          // PKR 5,500.00
  annualPricePaisa: 6600000,          // PKR 66,000.00 (Standard 12 months undiscounted)
  setupFeePaisa: 750000,              // PKR 7,500.00
  includedBranches: 1,
  extraBranchMonthlyPricePaisa: 150000, // PKR 1,500.00 per extra branch/mo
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
  maxBranches: 5,
  maxStaff: 25,
  maxDevices: 3,
  isActive: true,
  effectiveFrom: '2026-01-01',
};

export const PRO_PLAN_VERSION_V1: PlanVersion = {
  id: 'ver-pro-v1',
  planCode: 'PRO',
  versionNumber: 1,
  name: 'Pro Enterprise Tier v1.0',
  description: 'Full ERP salon operations with retail inventory, supplier khata, client loyalty points and advanced double-entry analytics.',
  monthlyPricePaisa: 750000,          // PKR 7,500.00
  annualPricePaisa: 9000000,          // PKR 90,000.00 (Standard 12 months undiscounted)
  setupFeePaisa: 1000000,             // PKR 10,000.00
  includedBranches: 1,
  extraBranchMonthlyPricePaisa: 200000, // PKR 2,000.00 per extra branch/mo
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
  maxBranches: 20,
  maxStaff: 100,
  maxDevices: 10,
  isActive: true,
  effectiveFrom: '2026-01-01',
};

export const SEED_PLANS: Plan[] = [
  {
    id: 'plan-basic',
    code: 'BASIC',
    name: 'Basic Plan',
    description: 'Essential salon billing, client history and basic reporting for single-chair or boutique studios.',
    currentVersion: BASIC_PLAN_VERSION_V1,
    versions: [BASIC_PLAN_VERSION_V1],
  },
  {
    id: 'plan-standard',
    code: 'STANDARD',
    name: 'Standard Plan',
    description: 'Stylist scheduling, staff payroll, tips, commissions, and multi-branch add-on capacity.',
    currentVersion: STANDARD_PLAN_VERSION_V1,
    versions: [STANDARD_PLAN_VERSION_V1],
  },
  {
    id: 'plan-pro',
    code: 'PRO',
    name: 'Pro Plan',
    description: 'Full operational suite including inventory, vendor management, customer loyalty points and deep financial reports.',
    currentVersion: PRO_PLAN_VERSION_V1,
    versions: [PRO_PLAN_VERSION_V1],
  },
];

export function getPlanByCode(code: PlanCode): Plan | undefined {
  return SEED_PLANS.find((p) => p.code === code);
}

export function getPlanVersion(planCode: PlanCode, versionNumber = 1): PlanVersion | undefined {
  const plan = getPlanByCode(planCode);
  return plan?.versions.find((v) => v.versionNumber === versionNumber) || plan?.currentVersion;
}
