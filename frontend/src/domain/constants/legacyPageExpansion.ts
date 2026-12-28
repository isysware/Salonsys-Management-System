import { FeatureKey } from '../types';
import { PageEntitlementRegistryEntry } from '../../api/domain';

/** Explicit legacy-to-page compatibility contract. PAGE_LEVEL never uses this map. */
export const LEGACY_PAGE_EXPANSION: Partial<Record<FeatureKey, string[]>> = {
  pos: ['page.pos.billing', 'report.sales_invoices', 'report.receivables'],
  services: ['page.services.catalogue'],
  packages: ['page.packages.catalogue'],
  clients: ['page.clients.directory'],
  client_khata: ['capability.client_khata'],
  appointments: ['page.appointments.calendar', 'report.appointments'],
  bookings: ['page.bookings'],
  cash: ['page.cash.payment_accounts', 'page.admin.tax_settings', 'page.cash.balance_sheet', 'page.cash.settlement', 'report.debit_credit'],
  expenses: ['page.expenses.manage', 'report.detailed_expenses'],
  attendance: ['page.attendance.settings', 'page.attendance.punches', 'page.attendance.leaves', 'page.attendance.overtime'],
  payroll: ['page.payroll.generate', 'page.payroll.manage', 'page.payroll.allowances', 'page.payroll.loans'],
  commission: ['page.commission.manage', 'report.staff_commission'],
  tips: ['page.tips.manage', 'report.tips_statement'],
  reports_basic: ['report.income_expense', 'report.detailed_expenses', 'report.tax', 'report.debit_credit', 'report.sales_invoices', 'report.receivables'],
  reports_advanced: ['report.operating_profit', 'report.detailed_income', 'report.staff_performance', 'report.staff_salary', 'report.staff_commission', 'report.attendance_overtime', 'report.tips_statement', 'report.cogs'],
  inventory: ['page.inventory.stock', 'page.inventory.purchases', 'page.inventory.adjustments', 'report.inventory_movement'],
  vendors: ['page.vendors.directory', 'page.vendors.ledger'],
  biometrics: ['page.biometrics.devices'],
};

export function resolveEffectivePageKeys(mode: 'PAGE_LEVEL' | 'LEGACY_MODULES', pageEntitlementKeys: string[] | undefined, allowedModules: FeatureKey[], registry: PageEntitlementRegistryEntry[]): string[] {
  if (mode === 'PAGE_LEVEL') {
    const selected = new Set(pageEntitlementKeys ?? []);
    registry.filter((entry) => entry.universal).forEach((entry) => selected.add(entry.key));
    return registry.filter((entry) => selected.has(entry.key)).map((entry) => entry.key);
  }
  const expanded = new Set(registry.filter((entry) => entry.universal).map((entry) => entry.key));
  allowedModules.forEach((module) => (LEGACY_PAGE_EXPANSION[module] ?? []).forEach((key) => expanded.add(key)));
  return registry.filter((entry) => expanded.has(entry.key)).map((entry) => entry.key);
}
