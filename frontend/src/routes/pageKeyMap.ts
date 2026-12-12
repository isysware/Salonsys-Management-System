export const API_PAGE_KEYS: Record<string, string> = {
  executive_dashboard: 'OVERVIEW_DASHBOARD', platform_analytics: 'OVERVIEW_ANALYTICS',
  tenants_directory: 'CLIENTS_DIRECTORY', salon_onboarding: 'CLIENTS_ONBOARDING', tenant_detail: 'CLIENTS_DETAIL',
  plans_catalogue: 'PLANS_BUILDER', subscriptions_register: 'SUBSCRIPTIONS_REGISTER',
  invoice_center: 'BILLING_INVOICES', generate_invoice: 'BILLING_GENERATE_INVOICE', payment_proofs: 'BILLING_PAYMENT_PROOFS',
  client_ledgers: 'FINANCE_CLIENT_LEDGERS', payment_accounts: 'FINANCE_PAYMENT_ACCOUNTS',
  reports_center: 'REPORTS_CENTER', report_detailed_income: 'REPORT_DETAILED_INCOME', report_salon_growth: 'REPORT_SALON_GROWTH',
  report_receivables_aging: 'REPORT_RECEIVABLES_AGING', report_mrr_arr: 'REPORT_MRR_ARR', report_renewals_forecast: 'REPORT_RENEWALS_FORECAST',
  report_churn_retention: 'REPORT_CHURN_RETENTION', report_collections_performance: 'REPORT_COLLECTIONS_PERFORMANCE',
  infrastructure_center: 'INFRASTRUCTURE_CENTER', settings_center: 'ADMIN_SETTINGS', portal_users: 'ADMIN_USERS', audit_center: 'ADMIN_AUDIT',
};

export const ROUTE_TO_PAGE_KEY: Record<string, string> = {
  '/dashboard': 'executive_dashboard',
  '/analytics': 'platform_analytics',
  '/tenants': 'tenants_directory',
  '/tenants/new': 'salon_onboarding',
  '/plans': 'plans_catalogue',
  '/subscriptions': 'subscriptions_register',
  '/billing/invoices': 'invoice_center',
  '/billing/generate': 'generate_invoice',
  '/billing/proofs': 'payment_proofs',
  '/finance/client-ledgers': 'client_ledgers',
  '/finance/accounts': 'payment_accounts',
  '/reports': 'reports_center',
  '/reports/revenue-invoices-tax': 'report_detailed_income',
  '/reports/collections-advances-refunds': 'report_collections_performance',
  '/reports/subscriptions-renewals-retention': 'report_mrr_arr',
  '/reports/tenant-growth-plan-performance': 'report_salon_growth',
  '/reports/payment-accounts-transfers': 'report_collections_performance',
  '/reports/detailed-income': 'report_detailed_income',
  '/reports/salon-growth': 'report_salon_growth',
  '/reports/receivables-aging': 'report_receivables_aging',
  '/reports/mrr-arr': 'report_mrr_arr',
  '/reports/renewals-forecast': 'report_renewals_forecast',
  '/reports/churn-retention': 'report_churn_retention',
  '/reports/collections-performance': 'report_collections_performance',
  '/infrastructure': 'infrastructure_center',
  '/settings': 'settings_center',
  '/users': 'portal_users',
  '/audit': 'audit_center',
};

export function getPageKeyForPath(path: string): string | undefined {
  if (ROUTE_TO_PAGE_KEY[path]) return ROUTE_TO_PAGE_KEY[path];
  if (path.startsWith('/tenants/')) return 'tenant_detail';
  return undefined;
}
