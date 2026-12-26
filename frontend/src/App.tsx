/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { PlatformAppShell } from './components/layout/PlatformAppShell';
import { PlatformProvider } from './store/PlatformStore';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LoginPage } from './features/auth/LoginPage';
import { RequirePermission } from './components/auth/RequirePermission';

// Dynamic code-splitting: Lazy-load routed views to optimize initial bundle size
const ExecutiveDashboard = React.lazy(() => import('./features/dashboard/ExecutiveDashboard').then(m => ({ default: m.ExecutiveDashboard })));
const PlansCataloguePage = React.lazy(() => import('./features/plans/PlansCataloguePage').then(m => ({ default: m.PlansCataloguePage })));
const TenantsDirectoryPage = React.lazy(() => import('./features/tenants/TenantsDirectoryPage').then(m => ({ default: m.TenantsDirectoryPage })));
const TenantDetailPage = React.lazy(() => import('./features/tenants/TenantDetailPage').then(m => ({ default: m.TenantDetailPage })));
const SalonOnboardingWizard = React.lazy(() => import('./features/tenants/onboarding/SalonOnboardingWizard').then(m => ({ default: m.SalonOnboardingWizard })));
const ClientLifecyclePage = React.lazy(() => import('./features/tenants/ClientLifecyclePage').then(m => ({ default: m.ClientLifecyclePage })));
const SubscriptionsRegisterPage = React.lazy(() => import('./features/subscriptions/SubscriptionsRegisterPage').then(m => ({ default: m.SubscriptionsRegisterPage })));
const RenewalsCalendarPage = React.lazy(() => import('./features/subscriptions/RenewalsCalendarPage').then(m => ({ default: m.RenewalsCalendarPage })));
const InvoiceCenterPage = React.lazy(() => import('./features/billing/InvoiceCenterPage').then(m => ({ default: m.InvoiceCenterPage })));
const GenerateInvoicePage = React.lazy(() => import('./features/billing/GenerateInvoicePage').then(m => ({ default: m.GenerateInvoicePage })));
const PaymentsDirectoryPage = React.lazy(() => import('./features/billing/PaymentsDirectoryPage').then(m => ({ default: m.PaymentsDirectoryPage })));
const PaymentProofsDirectoryPage = React.lazy(() => import('./features/billing/PaymentProofsDirectoryPage').then(m => ({ default: m.PaymentProofsDirectoryPage })));
const ReceivablesManagementPage = React.lazy(() => import('./features/billing/ReceivablesManagementPage').then(m => ({ default: m.ReceivablesManagementPage })));
const ClientLedgersPage = React.lazy(() => import('./features/finance/ClientLedgersPage').then(m => ({ default: m.ClientLedgersPage })));
const PaymentAccountsPage = React.lazy(() => import('./features/finance/PaymentAccountsPage').then(m => ({ default: m.PaymentAccountsPage })));
const AccountTransactionsPage = React.lazy(() => import('./features/finance/AccountTransactionsPage').then(m => ({ default: m.AccountTransactionsPage })));
const CreditsAndAdjustmentsPage = React.lazy(() => import('./features/finance/CreditsAndAdjustmentsPage').then(m => ({ default: m.CreditsAndAdjustmentsPage })));
const ReportsCenterPage = React.lazy(() => import('./features/reports/ReportsCenterPage').then(m => ({ default: m.ReportsCenterPage })));
const RevenueInvoicesTaxReportPage = React.lazy(() => import('./features/reports/RevenueInvoicesTaxReportPage').then(m => ({ default: m.RevenueInvoicesTaxReportPage })));
const CollectionsAdvancesRefundsReportPage = React.lazy(() => import('./features/reports/CollectionsAdvancesRefundsReportPage').then(m => ({ default: m.CollectionsAdvancesRefundsReportPage })));
const SubscriptionsRenewalsRetentionReportPage = React.lazy(() => import('./features/reports/SubscriptionsRenewalsRetentionReportPage').then(m => ({ default: m.SubscriptionsRenewalsRetentionReportPage })));
const TenantGrowthPlanPerformanceReportPage = React.lazy(() => import('./features/reports/TenantGrowthPlanPerformanceReportPage').then(m => ({ default: m.TenantGrowthPlanPerformanceReportPage })));
const PaymentAccountsTransfersReportPage = React.lazy(() => import('./features/reports/PaymentAccountsTransfersReportPage').then(m => ({ default: m.PaymentAccountsTransfersReportPage })));
const SettingsCenterPage = React.lazy(() => import('./features/settings/SettingsCenterPage').then(m => ({ default: m.SettingsCenterPage })));
const PortalUsersPage = React.lazy(() => import('./features/users/PortalUsersPage').then(m => ({ default: m.PortalUsersPage })));
const InfrastructureCenterPage = React.lazy(() => import('./features/infrastructure/InfrastructureCenterPage').then(m => ({ default: m.InfrastructureCenterPage })));
const AuditCenterPage = React.lazy(() => import('./features/audit/AuditCenterPage').then(m => ({ default: m.AuditCenterPage })));
const PlatformAnalyticsPage = React.lazy(() => import('./features/analytics/PlatformAnalyticsPage').then(m => ({ default: m.PlatformAnalyticsPage })));

const AuthenticatedRoutes: React.FC = () => {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF6F8]">
        <div className="text-sm font-medium text-slate-600">Loading platform session...</div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginPage />;
  }

  return (
    <PlatformProvider>
      <Routes>
          <Route path="/" element={<PlatformAppShell />}>
            {/* Default redirect to Executive Dashboard */}
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard" element={<ExecutiveDashboard />} />

            {/* Platform Overview */}
            <Route path="analytics" element={<Navigate to="/dashboard?tab=analytics" replace />} />

            {/* Salon Clients */}
            <Route path="tenants" element={<TenantsDirectoryPage />} />
            <Route path="tenants/onboard" element={<Navigate to="/tenants/new" replace />} />
            <Route path="tenants/new" element={<SalonOnboardingWizard />} />
            <Route path="tenants/:tenantId" element={<TenantDetailPage />} />
            <Route path="tenants/lifecycle" element={<Navigate to="/tenants" replace />} />

            {/* Plans & Subscriptions */}
            <Route path="plans" element={<PlansCataloguePage />} />
            <Route path="subscriptions" element={<SubscriptionsRegisterPage />} />
            <Route
              path="subscriptions/renewals"
              element={<Navigate to="/subscriptions?tab=renewals" replace />}
            />

            {/* Billing & Collections */}
            <Route path="billing/invoices" element={<InvoiceCenterPage />} />
            <Route path="billing/generate" element={<GenerateInvoicePage />} />
            <Route
              path="billing/payments"
              element={<Navigate to="/billing/invoices?tab=payments" replace />}
            />
            <Route
              path="billing/proofs"
              element={<PaymentProofsDirectoryPage />}
            />
            <Route
              path="billing/receivables"
              element={<Navigate to="/billing/invoices?tab=receivables" replace />}
            />

            {/* Finance & Accounts (SaaS operational) */}
            <Route path="finance/client-ledgers" element={<ClientLedgersPage />} />
            <Route path="finance/accounts" element={<PaymentAccountsPage />} />
            <Route
              path="finance/transactions"
              element={<Navigate to="/finance/accounts?tab=transactions" replace />}
            />
            <Route
              path="finance/adjustments"
              element={<Navigate to="/finance/client-ledgers" replace />}
            />

            {/* Archived non-SaaS finance routes redirect to client ledgers */}
            <Route path="finance/expenses" element={<Navigate to="/finance/client-ledgers" replace />} />
            <Route path="finance/chart-of-accounts" element={<Navigate to="/finance/client-ledgers" replace />} />
            <Route path="finance/general-ledger" element={<Navigate to="/finance/client-ledgers" replace />} />
            <Route path="finance/trial-balance" element={<Navigate to="/finance/client-ledgers" replace />} />

            {/* Reporting: five consolidated SaaS reports + hub */}
            <Route path="reports" element={<RequirePermission pageKey="REPORTS_CENTER"><ReportsCenterPage /></RequirePermission>} />
            <Route path="reports/revenue-invoices-tax" element={<RequirePermission pageKey="REPORT_DETAILED_INCOME"><RevenueInvoicesTaxReportPage /></RequirePermission>} />
            <Route path="reports/collections-advances-refunds" element={<RequirePermission pageKey="REPORT_COLLECTIONS_PERFORMANCE"><CollectionsAdvancesRefundsReportPage /></RequirePermission>} />
            <Route path="reports/subscriptions-renewals-retention" element={<RequirePermission pageKey="REPORT_MRR_ARR"><SubscriptionsRenewalsRetentionReportPage /></RequirePermission>} />
            <Route path="reports/tenant-growth-plan-performance" element={<RequirePermission pageKey="REPORT_SALON_GROWTH"><TenantGrowthPlanPerformanceReportPage /></RequirePermission>} />
            <Route path="reports/payment-accounts-transfers" element={<RequirePermission pageKey="REPORT_COLLECTIONS_PERFORMANCE"><PaymentAccountsTransfersReportPage /></RequirePermission>} />

            {/* Archived non-SaaS report routes redirect to Reports Hub */}
            <Route path="reports/detailed-income" element={<Navigate to="/reports/revenue-invoices-tax" replace />} />
            <Route path="reports/receivables-aging" element={<Navigate to="/reports/revenue-invoices-tax" replace />} />
            <Route path="reports/mrr-arr" element={<Navigate to="/reports/subscriptions-renewals-retention" replace />} />
            <Route path="reports/renewals-forecast" element={<Navigate to="/reports/subscriptions-renewals-retention" replace />} />
            <Route path="reports/churn-retention" element={<Navigate to="/reports/subscriptions-renewals-retention" replace />} />
            <Route path="reports/salon-growth" element={<Navigate to="/reports/tenant-growth-plan-performance" replace />} />
            <Route path="reports/collections-performance" element={<Navigate to="/reports/collections-advances-refunds" replace />} />
            <Route path="reports/income-expense" element={<Navigate to="/reports/revenue-invoices-tax" replace />} />
            <Route path="reports/detailed-expenses" element={<Navigate to="/reports/revenue-invoices-tax" replace />} />
            <Route path="reports/profit-loss" element={<Navigate to="/reports/revenue-invoices-tax" replace />} />
            <Route path="reports/balance-sheet" element={<Navigate to="/reports/payment-accounts-transfers" replace />} />
            <Route path="reports/cash-flow" element={<Navigate to="/reports/collections-advances-refunds" replace />} />

            {/* Hosting & Domains */}
            <Route path="infrastructure" element={<InfrastructureCenterPage />} />

            {/* Administration */}
            <Route path="settings" element={<SettingsCenterPage />} />
            <Route path="users" element={<PortalUsersPage />} />
            <Route path="audit" element={<AuditCenterPage />} />

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Route>
        </Routes>
    </PlatformProvider>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AuthenticatedRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
}
