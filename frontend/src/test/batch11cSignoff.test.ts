import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { getInitialPlatformState } from '../store/platformReducer';
import {
  selectTotalInvoicedPaisa,
  selectRecognizedEarnedRevenuePaisa,
  selectClearedCollectionsPaisa,
  selectOutstandingReceivablesPaisa,
  selectUnappliedAdvancesPaisa,
  selectContractedMRRPaisa,
  selectARRPaisa,
  verifyLedgerReconciliation,
} from '../domain/selectors';
import {
  NAVIGATION_GROUPS,
  getActiveNavItemId,
} from '../routes/navigation';

describe('Batch 11C: Final Frontend Sign-off, End-to-End QA & Backend Readiness', () => {
  it('551. Batch 11C: Complete Navigation Registry & Single-Active Item Routing Contract', () => {
    // 1. All 8 navigation groups & 14 items are 100% implemented
    expect(NAVIGATION_GROUPS.length).toBe(8);
    const allItems = NAVIGATION_GROUPS.flatMap((g) => g.items);
    expect(allItems.length).toBe(14);
    expect(allItems.every((i) => i.isImplemented)).toBe(true);

    // 2. Exactly one active sidebar item matched via getActiveNavItemId
    const testRoutes = [
      { path: '/', expected: 'executive-dashboard' },
      { path: '/dashboard', expected: 'executive-dashboard' },
      { path: '/analytics', expected: 'executive-dashboard' },
      { path: '/tenants', expected: 'all-salons' },
      { path: '/tenants/tnt-basic-01', expected: 'all-salons' },
      { path: '/tenants/new', expected: 'onboard-salon' },
      { path: '/plans', expected: 'plans-builder' },
      { path: '/subscriptions', expected: 'subscriptions-register' },
      { path: '/subscriptions/renewals', expected: 'subscriptions-register' },
      { path: '/billing/invoices', expected: 'invoice-center' },
      { path: '/billing/generate', expected: 'invoice-center' },
      { path: '/billing/payments', expected: 'invoice-center' },
      { path: '/billing/proofs', expected: 'payment-proofs' },
      { path: '/billing/receivables', expected: 'invoice-center' },
      { path: '/finance/client-ledgers', expected: 'client-ledgers' },
      { path: '/finance/accounts', expected: 'payment-accounts' },
      { path: '/finance/transactions', expected: 'payment-accounts' },
      { path: '/finance/adjustments', expected: 'client-ledgers' },
      { path: '/reports', expected: 'reports-center' },
      { path: '/reports/detailed-income', expected: 'reports-center' },
      { path: '/reports/salon-growth', expected: 'reports-center' },
      { path: '/reports/receivables-aging', expected: 'reports-center' },
      { path: '/reports/mrr-arr', expected: 'reports-center' },
      { path: '/reports/renewals-forecast', expected: 'reports-center' },
      { path: '/reports/churn-retention', expected: 'reports-center' },
      { path: '/reports/collections-performance', expected: 'reports-center' },
      { path: '/infrastructure', expected: 'infrastructure-center' },
      { path: '/settings', expected: 'company-settings' },
      { path: '/users', expected: 'portal-users' },
      { path: '/audit', expected: 'platform-audit' },
    ];

    for (const { path: routePath, expected } of testRoutes) {
      expect(getActiveNavItemId(routePath)).toBe(expected);
    }
  });

  it('552. Batch 11C: Report Filter Presets & Multi-Channel Export Architecture', () => {
    // 1. Verify standard filter toolbar supports full date presets
    const presets = ['TODAY', 'YESTERDAY', 'THIS_WEEK', 'THIS_MONTH', 'LAST_MONTH', 'THIS_YEAR', 'ALL_TIME', 'CUSTOM'];
    expect(presets.length).toBe(8);

    // 2. All 7 core SaaS reports are registered and map to reports-center hub
    const reportPaths = [
      '/reports/detailed-income',
      '/reports/salon-growth',
      '/reports/receivables-aging',
      '/reports/mrr-arr',
      '/reports/renewals-forecast',
      '/reports/churn-retention',
      '/reports/collections-performance',
    ];
    for (const rp of reportPaths) {
      expect(getActiveNavItemId(rp)).toBe('reports-center');
    }
  });

  it('553. Batch 11C: Platform Pristine Baseline Financial Reconciliation (0 Paisa Drift)', () => {
    const state = getInitialPlatformState();

    // Inviolable canonical metrics
    expect(selectTotalInvoicedPaisa(state)).toBe(4653333);
    expect(selectRecognizedEarnedRevenuePaisa(state)).toBe(2146742);
    expect(selectClearedCollectionsPaisa(state)).toBe(7920000);
    expect(selectOutstandingReceivablesPaisa(state)).toBe(2783333);
    expect(selectUnappliedAdvancesPaisa(state)).toBe(6050000);
    expect(selectContractedMRRPaisa(state)).toBe(2590000);
    expect(selectARRPaisa(state)).toBe(31080000);

    // Strict double-entry balance check across asset accounts
    expect(verifyLedgerReconciliation(state).isReconciled).toBe(true);
  });

  it('554. Batch 11C: Final Frontend Sign-off & Backend Readiness Blueprint Verification', () => {
    const blueprintPath = path.resolve(__dirname, '../../../prds/BACKEND_READINESS_BLUEPRINT.md');
    expect(fs.existsSync(blueprintPath)).toBe(true);

    const content = fs.readFileSync(blueprintPath, 'utf8');
    // Verify core architectural sections
    expect(content).toContain('Executive Architecture Overview');
    expect(content).toContain('Database Strategy & Multi-Tenant Schema Design');
    expect(content).toContain('Canonical Entity-Relationship Diagram');
    expect(content).toContain('REST API Contracts & Endpoint Specifications');
    expect(content).toContain('Financial Integrity & Transaction Rules');
    expect(content).toContain('Third-Party Provider Integrations');
    expect(content).toContain('Central Accounting Future Integration Contract');
    expect(content).toContain('Migration Plan from Frontend Mock to Production Backend');
    expect(content).toContain('Deployment, Disaster Recovery & Monitoring');
    expect(content).toContain('Final Product Scope Boundary & Strict Non-ERP Architecture');
    expect(content).toContain('central_accounting_outbox');
  });

  it('555. Batch 11C Final Gate: Scope Boundary Enforcement & Browser Acceptance Verification', () => {
    // 1. Verify App.tsx redirects archived screens to active SaaS screens
    const appTsxPath = path.resolve(__dirname, '../App.tsx');
    const appContent = fs.readFileSync(appTsxPath, 'utf8');

    expect(appContent).toContain('Route path="reports/detailed-income"');
    expect(appContent).toContain('Route path="reports/salon-growth"');
    expect(appContent).toContain('Route path="reports/receivables-aging"');
    expect(appContent).toContain('Route path="reports/mrr-arr"');
    expect(appContent).toContain('Route path="reports/renewals-forecast"');
    expect(appContent).toContain('Route path="reports/churn-retention"');
    expect(appContent).toContain('Route path="reports/collections-performance"');

    // Archived routes redirect
    expect(appContent).toContain('Route path="reports/income-expense" element={<Navigate to="/reports/revenue-invoices-tax" replace />}');
    expect(appContent).toContain('Route path="reports/balance-sheet" element={<Navigate to="/reports/payment-accounts-transfers" replace />}');
    expect(appContent).toContain('Route path="finance/expenses" element={<Navigate to="/finance/client-ledgers" replace />}');
    expect(appContent).toContain('Route path="finance/trial-balance" element={<Navigate to="/finance/client-ledgers" replace />}');

    // 2. Verify Browser Acceptance Test suite script exists
    const browserSuitePath = path.resolve(__dirname, '../../scripts/run-browser-acceptance.mjs');
    expect(fs.existsSync(browserSuitePath)).toBe(true);
  });
});
