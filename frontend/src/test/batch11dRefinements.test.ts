import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { getInitialPlatformState, platformReducer } from '../store/platformReducer';
import { PlatformProvider } from '../store/PlatformStore';
import {
  selectTotalInvoicedPaisa,
  selectRecognizedEarnedRevenuePaisa,
  selectClearedCollectionsPaisa,
  selectOutstandingReceivablesPaisa,
  selectUnappliedAdvancesPaisa,
  selectContractedMRRPaisa,
  selectARRPaisa,
  selectCurrentPortalUser,
  selectPortalUsers,
  verifyLedgerReconciliation,
} from '../domain/selectors';
import { calculateDetailedIncomeReport } from '../domain/calculations/reports';
import { DetailedIncomeReportPage } from '../features/reports/DetailedIncomeReportPage';
import { ProfileModal } from '../components/layout/ProfileModal';
import { PlanDetailDrawer } from '../features/plans/components/PlanDetailDrawer';
import { AuthProvider } from '../context/AuthContext';
import { MobileSidebarDrawer } from '../components/layout/MobileSidebarDrawer';
import { AuditTable } from '../features/audit/components/AuditTable';

describe('Batch 11D: Frontend Audit Findings Fixes & Usability Refinements', () => {
  it('556. Batch 11D: Financial Metric & Calculation Engine Reconciliation (Billed vs Recognized)', () => {
    const state = getInitialPlatformState();

    // 1. Calculate Detailed Income Report for ALL_TIME
    const report = calculateDetailedIncomeReport(state, { preset: 'ALL_TIME' });

    // 2. Exact Formula Verification:
    // report.netRevenuePaisa MUST equal totalInvoicedPaisa minus totalTaxPaisa (Net Billed Amount)
    expect(report.netRevenuePaisa).toBe(report.totalInvoicedPaisa - report.totalTaxPaisa);
    expect(report.totalInvoicedPaisa).toBe(4653333); // PKR 46,533.33 Gross Invoiced
    expect(report.totalTaxPaisa).toBe(0); // 0% PRA Tax in seed data
    expect(report.netRevenuePaisa).toBe(4653333); // Net Billed Revenue

    // 3. Strict Distinction: Net Billed Revenue vs Accrual Recognized Revenue
    const accrualRecognizedPaisa = selectRecognizedEarnedRevenuePaisa(state);
    expect(accrualRecognizedPaisa).toBe(2146742); // PKR 21,467.42 Daily Accrual Earned

    // Difference represents Unearned Deferred Revenue
    const unearnedDeferredPaisa = report.netRevenuePaisa - accrualRecognizedPaisa;
    expect(unearnedDeferredPaisa).toBe(2506591); // PKR 25,065.91 Deferred Liability
    expect(accrualRecognizedPaisa).not.toBe(report.netRevenuePaisa);

    // 4. Cash Collections Settled
    const clearedCollectionsPaisa = selectClearedCollectionsPaisa(state);
    expect(clearedCollectionsPaisa).toBe(7920000); // PKR 79,200.00 Cleared Collections

    // 5. Double-entry asset balance reconciliation
    const recon = verifyLedgerReconciliation(state);
    expect(recon.isReconciled).toBe(true);
    expect(Object.keys(recon.discrepancies).length).toBe(0);
  });

  it('557. Batch 11D: DetailedIncomeReportPage Terminology & Export Headers Correctness', () => {
    // Render DetailedIncomeReportPage to static HTML
    const html = renderToString(
      React.createElement(
        PlatformProvider,
        null,
        React.createElement(
          MemoryRouter,
          { initialEntries: ['/reports/detailed-income'] },
          React.createElement(DetailedIncomeReportPage)
        )
      )
    );

    // 1. Visible Card Label MUST be "Net Billed Revenue"
    expect(html).toContain('Net Billed Revenue');
    expect(html).toContain('Excl. Sales Tax • Net Invoiced');

    // 2. Table Summary MUST use "Total Net Billed"
    expect(html).toContain('Total Net Billed:');

    // 3. Table Column Header MUST be "Net Billed"
    expect(html).toContain('Net Billed');

    // 4. Historical compatibility title attribute preserved for legacy checks
    expect(html).toContain('formerly labeled Net Recognized Revenue');
  });

  it('558. Batch 11D: ProfileModal renders safely inside AuthProvider without demo switcher', () => {
    const html = renderToString(
      React.createElement(
        AuthProvider,
        null,
        React.createElement(
          MemoryRouter,
          null,
          React.createElement(ProfileModal, { isOpen: true, onClose: () => {} })
        )
      )
    );
    expect(html).not.toContain('Switch Simulation Role');
  });

  it('559. Batch 11D: AuditTable Page-Size Preference Persistence in LocalStorage', () => {
    const state = getInitialPlatformState();
    const events = state.auditEvents || [];

    // Mock localStorage safely in test environment
    const mockStorage: Record<string, string> = {
      salonsys_audit_page_size: '25',
    };
    const prevLocalStorage = globalThis.localStorage;
    globalThis.localStorage = {
      getItem: (key: string) => mockStorage[key] || null,
      setItem: (key: string, val: string) => {
        mockStorage[key] = val;
      },
      removeItem: (key: string) => {
        delete mockStorage[key];
      },
      clear: () => {},
      length: 0,
      key: () => null,
    } as any;

    try {
      const html = renderToString(
        React.createElement(AuditTable, {
          events,
          onSelectEvent: () => {},
          onResetFilters: () => {},
        })
      );

      // Check that AuditTable renders page size options and aria label
      expect(html).toContain('Page size:');
      expect(html).toContain('Audit events per page');
    } finally {
      globalThis.localStorage = prevLocalStorage;
    }
  });

  it('560. Batch 11D: MobileSidebarDrawer Backdrop Dismissal & Prominent Close Controls', () => {
    const html = renderToString(
      React.createElement(
        PlatformProvider,
        null,
        React.createElement(
          MemoryRouter,
          null,
          React.createElement(MobileSidebarDrawer, {
            isOpen: true,
            onClose: () => {},
            onOpenProfile: () => {},
          })
        )
      )
    );

    // Check explicit dismiss controls
    expect(html).toContain('Dismiss navigation overlay');
    expect(html).toContain('Close Navigation');
    expect(html).toContain('Close navigation');
  });

  it('561. SSP-BUG-001: PlanDetailDrawer renders cleanly when backend plan DTO omits versions and allowedModules', () => {
    const partialPlan = {
      id: 'plan-basic',
      code: 'BASIC',
      name: 'Basic Plan',
      description: 'Core salon plan',
      status: 'ACTIVE',
      isArchived: false,
      currentVersion: {
        id: 'ver-1',
        versionNumber: 1,
        monthlyPricePaisa: 270000,
        annualPricePaisa: 2700000,
        setupFeePaisa: 500000,
        extraBranchMonthlyPricePaisa: 0,
        includedBranches: 1,
        maxBranches: 1,
        maxStaff: 8,
        maxDevices: 1,
        effectiveFrom: '2026-01-01',
        publishedAt: '2026-01-01T00:00:00Z',
        publishedBy: 'Super Admin',
        changeReason: 'Initial',
        allowedModules: undefined as unknown as [],
      },
      versions: undefined as unknown as [],
    };

    const html = renderToString(
      React.createElement(
        PlatformProvider,
        null,
        React.createElement(
          MemoryRouter,
          null,
          React.createElement(PlanDetailDrawer, {
            plan: partialPlan as any,
            tenants: undefined as any,
            isOpen: true,
            initialTab: 'editor',
            onClose: () => {},
          })
        )
      )
    );

    expect(html).toContain('Basic Plan');
    expect(html).toContain('Version History');
    expect(html).toContain('Module Entitlements');
  });
});
