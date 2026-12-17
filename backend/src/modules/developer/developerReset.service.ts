import type { PrismaClient } from '@prisma/client';
import { assertConnectedDatabase, databaseName } from '../../config/databaseTarget.js';

const DEV_DATABASE = 'salonsys_platform_dev';

export interface DevelopmentResetResult {
  database: string;
  preserved: string[];
  deleted: Record<string, number>;
}

function assertDevelopmentResetAllowed(): void {
  if (process.env.NODE_ENV !== 'development') {
    throw new Error('Development data reset is available only in development mode.');
  }
  if (databaseName(process.env.DATABASE_URL) !== DEV_DATABASE) {
    throw new Error('Development data reset requires the salonsys_platform_dev database.');
  }
}

export async function resetDevelopmentData(prisma: PrismaClient): Promise<DevelopmentResetResult> {
  assertDevelopmentResetAllowed();
  await assertConnectedDatabase(prisma, DEV_DATABASE);

  const deleted: Record<string, number> = {};
  await prisma.$transaction(async (tx) => {
    const remove = async (name: string, operation: Promise<{ count: number }>) => {
      deleted[name] = (await operation).count;
    };

    // Clear all tenant, onboarding, subscription, billing and integration data.
    await remove('integrationDeliveryLogs', tx.integrationDeliveryLog.deleteMany());
    await remove('outboxEvents', tx.transactionalOutboxEvent.deleteMany());
    await remove('idempotencyRecords', tx.idempotencyRecord.deleteMany());
    await remove('domainMappings', tx.salonDomainMapping.deleteMany());
    await remove('infrastructureLogs', tx.infrastructureActivityLog.deleteMany());
    await remove('accountTransfers', tx.internalAccountTransfer.deleteMany());
    await remove('ledgerEntries', tx.accountLedgerEntry.deleteMany());
    await remove('paymentReversals', tx.paymentReversal.deleteMany());
    await remove('refunds', tx.refundRecord.deleteMany());
    await remove('advanceEntries', tx.customerAdvanceEntry.deleteMany());
    await remove('advanceAccounts', tx.customerAdvanceAccount.deleteMany());
    await remove('invoiceAllocations', tx.invoiceAllocation.deleteMany());
    await remove('payments', tx.payment.deleteMany());
    await remove('paymentProofs', tx.paymentProof.deleteMany());
    await remove('creditNotes', tx.creditNote.deleteMany());
    await remove('invoiceAdjustments', tx.invoiceAdjustmentHistory.deleteMany());
    await remove('invoiceLines', tx.invoiceLine.deleteMany());
    await remove('invoices', tx.invoice.deleteMany());
    await remove('billingBatchRuns', tx.billingBatchRun.deleteMany());
    await remove('subscriptionLifecycleHistory', tx.subscriptionLifecycleHistory.deleteMany());
    await remove('scheduledChanges', tx.subscriptionScheduledChange.deleteMany());
    await remove('temporaryDiscounts', tx.subscriptionTemporaryDiscount.deleteMany());
    await remove('subscriptionPriceHistory', tx.subscriptionPriceHistory.deleteMany());
    await remove('contractSnapshots', tx.subscriptionContractSnapshot.deleteMany());
    await remove('subscriptions', tx.subscription.deleteMany());
    await remove('tenantStatusHistory', tx.tenantStatusHistory.deleteMany());
    await remove('externalTenantMappings', tx.externalAppTenantMapping.deleteMany());
    await remove('onboardingStates', tx.tenantOnboardingState.deleteMany());
    await remove('branches', tx.tenantBranch.deleteMany());
    await remove('owners', tx.tenantOwner.deleteMany());
    await remove('tenants', tx.tenant.deleteMany());

    // Payment accounts are test data. Clear the settings pointer before removal.
    await tx.systemSettings.updateMany({ data: { defaultReceivingAccountId: null } });
    await remove('paymentAccounts', tx.paymentAccount.deleteMany());

    // Clear activity and user test data, preserving only protected root access.
    await remove('platformNotifications', tx.platformNotification.deleteMany());
    await remove('platformAuditEvents', tx.platformAuditEvent.deleteMany());
    await remove('permissionAuditHistory', tx.permissionAuditHistory.deleteMany());
    await remove('userPermissionOverrides', tx.userPagePermissionOverride.deleteMany());
    await remove('passwordResetTokens', tx.passwordResetToken.deleteMany());
    await remove('userInvitations', tx.userInvitation.deleteMany());
    await remove('authSessions', tx.authSession.deleteMany());
    await remove('portalUsers', tx.portalUser.deleteMany({ where: { isProtected: false } }));
  }, { timeout: 30_000 });

  return {
    database: DEV_DATABASE,
    preserved: ['protected Super Admin account', 'roles', 'role permissions', 'page permission definitions', 'plans and plan versions', 'system settings'],
    deleted,
  };
}
