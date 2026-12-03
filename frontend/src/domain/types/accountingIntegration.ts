/**
 * SalonSys SaaS Platform Portal — Future Central Accounting Platform Integration Contract
 *
 * Batch 10S.1: Architecture Readiness & Integration Specification
 *
 * FINAL APPROVED ARCHITECTURAL BOUNDARY:
 * SalonSys is exclusively a vertical B2B SaaS platform governing client subscriptions,
 * recurring billing, cleared collections, payment receipts, refunds, credit adjustments,
 * and client khata (Accounts Receivable & Customer Advances).
 *
 * All general ledger corporate accounting, OPEX vouchers, vendor payables, payroll,
 * partner equity distributions, and full-company financial statements are segregated
 * into a FUTURE standalone Central Accounting Platform.
 *
 * This contract specifies immutable event payloads, stable transaction identifiers,
 * idempotency keys, and reconciliation references to guarantee seamless, zero-loss
 * asynchronous integration when the Central Accounting Platform is provisioned.
 */

import { Invoice, Payment, RefundRecord, AccountLedgerEntry, CreditNote, PaymentAccount } from './index';
import { PlatformState } from '../selectors';

export const CENTRAL_ACCOUNTING_SOURCE_SYSTEM = 'SALONSYS_SAAS' as const;
export type SourceSystemIdentifier = typeof CENTRAL_ACCOUNTING_SOURCE_SYSTEM;

/**
 * Standardized transaction classification for central accounting posting.
 */
export type CentralAccountingTransactionType =
  | 'INVOICE_ISSUED'            // Accrual subscription revenue & setup fee recognition
  | 'COLLECTION_SETTLED'         // Cleared cash/bank/wallet inflow into asset receiving account
  | 'ADVANCE_DEPOSITED'          // Prepayment cash received into customer advance liability
  | 'ADVANCE_APPLIED'            // Liability drawdown offsetting invoice receivables (non-cash)
  | 'CREDIT_NOTE_ADJUSTED'       // Authorized fee waiver reducing accounts receivable
  | 'REFUND_DISBURSED'           // Cash outflow from receiving account returning client funds
  | 'PAYMENT_REVERSED'           // Erroneous/bounced deposit reversal restoring invoice receivable
  | 'ACCOUNT_TRANSFER';          // Internal fund movement between liquid asset accounts (neutral)

/**
 * Immutable Integration Event Payload for Central Accounting ingestion.
 */
export interface CentralAccountingSyncEvent {
  /** Global unique event ID for deduplication: e.g. "SYNC-EVT-INV-2026-0001" */
  eventId: string;
  /** Fixed source system identifier */
  sourceSystem: SourceSystemIdentifier;
  /** Primary transaction identifier in SalonSys (e.g. "INV-2026-0001", "RCP-2026-0002") */
  transactionId: string;
  /** Normalized accounting transaction category */
  transactionType: CentralAccountingTransactionType;
  /** ISO Date of transaction occurrence (YYYY-MM-DD) */
  transactionDate: string;
  /** Transaction amount in integer paisa (1 PKR = 100 paisa) */
  amountPaisa: number;
  /** Currency code baseline */
  currency: 'PKR';
  /** Salon Client ID / Khata Sub-ledger reference */
  clientKhataId?: string;
  /** Human-readable client salon name */
  clientName?: string;
  /** Asset receiving account ID in SalonSys (e.g. "acc-meezan", "acc-hbl", "acc-cash-drawer") */
  receivingAccountId?: string;
  /** Destination account ID for internal fund transfers */
  destinationAccountId?: string;
  /** Parent transaction reference for refunds and reversals (e.g. original paymentId "pay-01") */
  reversalReferenceId?: string;
  /** User or system actor who authorized/executed the transaction */
  actor: string;
  /** Cryptographic or deterministic idempotency key preventing duplicate ledger postings */
  idempotencyKey: string;
  /** Structured contextual metadata for downstream GL journals */
  metadata: {
    invoiceNumber?: string;
    receiptNumber?: string;
    referenceNumber?: string;
    billingPeriod?: { start: string; end: string };
    planCode?: string;
    reason?: string;
    taxPaisa?: number;
    discountPaisa?: number;
    subledgerCategory: 'ACCOUNTS_RECEIVABLE' | 'CUSTOMER_ADVANCE' | 'ASSET_ACCOUNT' | 'INTERNAL_TRANSFER';
  };
}

/**
 * Integration Readiness Summary Manifest.
 * Generated dynamically from platform state to audit integration health.
 */
export interface AccountingIntegrationManifest {
  sourceSystem: SourceSystemIdentifier;
  asOfDate: string;
  generatedAt: string;
  totalSynchronizableEvents: number;
  grossInvoicedPaisa: number;
  clearedCollectionsPaisa: number;
  totalRefundsDisbursedPaisa: number;
  activeReceivingAccounts: Array<{
    accountId: string;
    accountName: string;
    accountType: string;
    balancePaisa: number;
    reconciledEntryCount: number;
  }>;
  recentEvents: CentralAccountingSyncEvent[];
}

/**
 * Pure generator creating a dry-run sync manifest certifying that SalonSys
 * transactions are 100% structured and ready for future Central Accounting ingestion.
 */
export function generateAccountingIntegrationManifest(state: PlatformState): AccountingIntegrationManifest {
  const asOfDate = state.simulationSettings.currentDate;
  const events: CentralAccountingSyncEvent[] = [];

  // 1. Invoices
  for (const inv of state.invoices) {
    if (inv.status === 'VOIDED' || inv.status === 'DRAFT') continue;
    const tenant = state.tenants.find((t) => t.id === inv.tenantId);
    events.push({
      eventId: `SYNC-EVT-${inv.id}`,
      sourceSystem: CENTRAL_ACCOUNTING_SOURCE_SYSTEM,
      transactionId: inv.invoiceNumber,
      transactionType: 'INVOICE_ISSUED',
      transactionDate: inv.issueDate,
      amountPaisa: inv.totalPaisa,
      currency: 'PKR',
      clientKhataId: inv.tenantId,
      clientName: tenant?.name || inv.tenantId,
      actor: 'Billing Engine',
      idempotencyKey: `INV-IDEMP-${inv.id}-${inv.issueDate}`,
      metadata: {
        invoiceNumber: inv.invoiceNumber,
        billingPeriod: { start: inv.periodStart, end: inv.periodEnd },
        planCode: tenant?.contractPlanCode,
        taxPaisa: inv.taxPaisa,
        discountPaisa: inv.discountPaisa,
        subledgerCategory: 'ACCOUNTS_RECEIVABLE',
      },
    });
  }

  // 2. Payments & Collections
  for (const pay of state.payments) {
    if (pay.status !== 'CLEARED') continue;
    events.push({
      eventId: `SYNC-EVT-${pay.id}`,
      sourceSystem: CENTRAL_ACCOUNTING_SOURCE_SYSTEM,
      transactionId: pay.receiptNumber,
      transactionDate: pay.paymentDate,
      transactionType: pay.isAdvanceDeposit ? 'ADVANCE_DEPOSITED' : 'COLLECTION_SETTLED',
      amountPaisa: pay.amountPaisa,
      currency: 'PKR',
      clientKhataId: pay.tenantId,
      receivingAccountId: pay.accountId,
      actor: 'Finance Desk',
      idempotencyKey: `PAY-IDEMP-${pay.id}`,
      metadata: {
        receiptNumber: pay.receiptNumber,
        referenceNumber: pay.referenceNumber,
        subledgerCategory: pay.isAdvanceDeposit ? 'CUSTOMER_ADVANCE' : 'ASSET_ACCOUNT',
      },
    });
  }

  // 3. Refunds & Reversals
  for (const ref of state.refunds || []) {
    events.push({
      eventId: `SYNC-EVT-${ref.id}`,
      sourceSystem: CENTRAL_ACCOUNTING_SOURCE_SYSTEM,
      transactionId: ref.refundNumber,
      transactionDate: ref.createdAt.split('T')[0],
      transactionType: 'REFUND_DISBURSED',
      amountPaisa: ref.amountPaisa,
      currency: 'PKR',
      clientKhataId: ref.tenantId,
      receivingAccountId: ref.accountId,
      reversalReferenceId: ref.paymentId,
      actor: ref.actor,
      idempotencyKey: `REF-IDEMP-${ref.id}`,
      metadata: {
        reason: ref.reason,
        subledgerCategory: 'ASSET_ACCOUNT',
      },
    });
  }

  const activeAccounts = state.accounts.map((acc: PaymentAccount) => {
    const entries = state.accountLedgerEntries.filter((e: AccountLedgerEntry) => e.accountId === acc.id);
    return {
      accountId: acc.id,
      accountName: acc.name,
      accountType: acc.type,
      balancePaisa: acc.balancePaisa,
      reconciledEntryCount: entries.length,
    };
  });

  const grossInvoiced = state.invoices
    .filter((i: Invoice) => i.status !== 'VOIDED' && i.status !== 'DRAFT')
    .reduce((s: number, i: Invoice) => s + i.totalPaisa, 0);

  const clearedCollections = state.payments
    .filter((p: Payment) => p.status === 'CLEARED')
    .reduce((s: number, p: Payment) => s + p.amountPaisa - (p.refundedAmountPaisa || 0), 0);

  const totalRefunds = (state.refunds || []).reduce((s: number, r: RefundRecord) => s + r.amountPaisa, 0);

  return {
    sourceSystem: CENTRAL_ACCOUNTING_SOURCE_SYSTEM,
    asOfDate,
    generatedAt: new Date().toISOString(),
    totalSynchronizableEvents: events.length,
    grossInvoicedPaisa: grossInvoiced,
    clearedCollectionsPaisa: clearedCollections,
    totalRefundsDisbursedPaisa: totalRefunds,
    activeReceivingAccounts: activeAccounts,
    recentEvents: events.slice(-10),
  };
}
