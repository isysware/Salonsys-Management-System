import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const prismaDir = path.resolve(import.meta.dirname, '../../prisma');
const schemaContent = fs.readFileSync(path.join(prismaDir, 'schema.prisma'), 'utf8');
const migrationSql = fs.readFileSync(
  path.join(prismaDir, 'migrations/0001_init/migration.sql'),
  'utf8'
);

describe('Prisma Schema & Initial PostgreSQL Migration Verification', () => {
  it('defines all 52 domain models across Sections A–I (48 Step 1 + 3 Step 2 dynamic RBAC + 1 Step 4 batch run) without archived accounting models', () => {
    const modelMatches = [...schemaContent.matchAll(/^model\s+(\w+)\s+\{/gm)].map((m) => m[1]);
    expect(modelMatches.length).toBe(52);

    const requiredModels = [
      'Role',
      'RolePermission',
      'PortalUser',
      'UserInvitation',
      'AuthSession',
      'PasswordResetToken',
      'PagePermissionDefinition',
      'UserPagePermissionOverride',
      'PermissionAuditHistory',
      'SystemSettings',
      'PlatformAuditEvent',
      'PlatformNotification',
      'Plan',
      'PlanVersion',
      'PlanDraftVersion',
      'PlanFeatureEntitlement',
      'PlanUsageQuota',
      'PlanPublicationLog',
      'Tenant',
      'TenantOwner',
      'TenantBranch',
      'TenantOnboardingState',
      'TenantStatusHistory',
      'ExternalAppTenantMapping',
      'Subscription',
      'SubscriptionContractSnapshot',
      'SubscriptionPriceHistory',
      'SubscriptionTemporaryDiscount',
      'SubscriptionScheduledChange',
      'SubscriptionLifecycleHistory',
      'Invoice',
      'InvoiceLine',
      'InvoiceAllocation',
      'CreditNote',
      'InvoiceAdjustmentHistory',
      'BillingBatchRun',
      'Payment',
      'PaymentProof',
      'CustomerAdvanceAccount',
      'CustomerAdvanceEntry',
      'RefundRecord',
      'PaymentReversal',
      'PaymentAccount',
      'AccountLedgerEntry',
      'InternalAccountTransfer',
      'InfrastructureProvider',
      'HostingEnvironment',
      'SalonDomainMapping',
      'InfrastructureActivityLog',
      'TransactionalOutboxEvent',
      'IdempotencyRecord',
      'IntegrationDeliveryLog',
    ];
    for (const model of requiredModels) {
      expect(modelMatches).toContain(model);
    }

    // Strict archived non-SaaS accounting exclusions
    const excludedNames = [
      'CompanyExpense',
      'GLAccount',
      'GeneralJournalEntry',
      'TrialBalance',
      'ProfitAndLoss',
      'BalanceSheet',
      'CashFlow',
    ];
    for (const excluded of excludedNames) {
      expect(schemaContent).not.toContain(`model ${excluded}`);
    }
  });

  it('stores all *Paisa monetary columns strictly as BigInt (zero Float/Decimal currency)', () => {
    const paisaFieldLines = schemaContent
      .split(/\r?\n/)
      .filter((line) => /^\s+\w*Paisa\s+/.test(line));

    expect(paisaFieldLines.length).toBeGreaterThan(40);
    for (const line of paisaFieldLines) {
      expect(line).toMatch(/\bBigInt\b/);
      expect(line).not.toMatch(/\b(Float|Decimal)\b/);
    }
  });

  it('does not hardcode commercial plan prices in schema DDL or migration SQL', () => {
    for (const priceLiteral of ['270000', '3240000', '550000', '6600000', '750000', '9000000']) {
      expect(schemaContent).not.toContain(`@default(${priceLiteral})`);
      expect(migrationSql).not.toContain(`DEFAULT ${priceLiteral}`);
    }
  });

  it('enforces PostgreSQL partial unique indexes and financial CHECK constraints in migration SQL', () => {
    expect(migrationSql).toContain('idx_invoices_renewal_natural_key');
    expect(migrationSql).toContain('idx_payments_account_ref_active');
    expect(migrationSql).toContain('idx_salon_domains_primary_active');
    expect(migrationSql).toContain('chk_invoices_financial_bounds');
    expect(migrationSql).toContain('chk_payments_bounds');
    expect(migrationSql).toContain('chk_internal_transfers_distinct_positive');
    expect(migrationSql).toContain('chk_account_ledger_entries_bounds');
  });
});
