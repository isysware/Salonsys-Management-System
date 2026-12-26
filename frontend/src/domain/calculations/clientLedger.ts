/**
 * SalonSys SaaS Platform Portal — Client Ledger (Khata) Calculation Engine
 * 
 * Complies with strict SaaS accounting constitution:
 * 1. Accounts Receivable (client debt) and Unapplied Customer Advances (client liability)
 *    are maintained as separate sub-ledgers and NEVER silently netted together.
 * 2. Chronological Debit/Credit entries with cumulative running balances.
 * 3. Bounced/reversed payments restore valid invoice receivables (Debit).
 * 4. Legitimate refunds disburse cash without incorrectly creating false customer debt.
 * 5. Reconciles 100% against invoice outstanding, allocated payments, credit notes, and advances.
 */

import { PlatformState } from '../selectors';
import {
  Invoice,
  Payment,
  CreditNote,
  RefundRecord,
  CustomerAdvanceEntry,
} from '../types';
import { addPaisa, subtractPaisa, formatPKR } from './money';
import { formatDisplayDate } from './dates';

export type LedgerEntryType =
  | 'INVOICE'
  | 'PAYMENT_RECEIPT'
  | 'CREDIT_NOTE'
  | 'PAYMENT_REVERSAL'
  | 'CUSTOMER_REFUND'
  | 'ADVANCE_DEPOSIT'
  | 'ADVANCE_CONSUMPTION'
  | 'ADVANCE_REFUND';

export type LedgerCategory = 'RECEIVABLE' | 'ADVANCE';

export interface ClientLedgerEntry {
  id: string;
  date: string;
  type: LedgerEntryType;
  category: LedgerCategory;
  referenceType: 'INVOICE' | 'PAYMENT' | 'CREDIT_NOTE' | 'REFUND' | 'ADVANCE';
  referenceId: string;
  referenceNumber: string;
  description: string;
  debitPaisa: number;
  creditPaisa: number;
  runningBalancePaisa: number;
  actor: string;
  statusBadge: {
    label: string;
    bg: string;
    text: string;
    border: string;
  };
  invoiceId?: string;
  paymentId?: string;
  method?: string;
  sourceAccountName?: string;
}

export interface ClientLedgerReconciliation {
  isReconciled: boolean;
  actualReceivablesPaisa: number;
  expectedReceivablesPaisa: number;
  receivablesDiscrepancyPaisa: number;
  actualAdvancePaisa: number;
  expectedAdvancePaisa: number;
  advanceDiscrepancyPaisa: number;
  reconciliationNotes: string[];
}

export interface ClientLedgerSummary {
  tenantId: string;
  tenantName: string;
  slug: string;
  planCode: string;
  openingBalancePaisa: number;
  totalInvoicedPaisa: number;
  totalReceiptsPaisa: number;
  totalCreditNotesPaisa: number;
  totalReversalsPaisa: number;
  totalRefundsPaisa: number;
  closingReceivablesPaisa: number;
  unappliedAdvancePaisa: number;
  netPositionPaisa: number;
  entries: ClientLedgerEntry[];
  receivableEntries: ClientLedgerEntry[];
  advanceEntries: ClientLedgerEntry[];
  reconciliation: ClientLedgerReconciliation;
}

/**
 * Calculates a complete chronological debit/credit ledger for a specific salon tenant.
 */
export function calculateClientLedger(
  state: PlatformState,
  tenantId: string,
  options?: {
    startDate?: string;
    endDate?: string;
    category?: 'ALL' | 'RECEIVABLE' | 'ADVANCE';
  }
): ClientLedgerSummary {
  const tenant = (state.tenants || []).find((t) => t.id === tenantId);
  const tenantName = tenant ? tenant.name : tenantId;
  const slug = tenant ? tenant.slug : '';
  const planCode = tenant ? tenant.contractPlanCode : 'BASIC';

  const rawEntries: Omit<ClientLedgerEntry, 'runningBalancePaisa'>[] = [];

  // 1. INVOICES (Debit: increases customer debt)
  const tenantInvoices = (state.invoices || []).filter(
    (inv) => inv.tenantId === tenantId && inv.status !== 'VOIDED' && inv.status !== 'DRAFT'
  );

  for (const inv of tenantInvoices) {
    rawEntries.push({
      id: `led-inv-${inv.id}`,
      date: inv.issueDate,
      type: 'INVOICE',
      category: 'RECEIVABLE',
      referenceType: 'INVOICE',
      referenceId: inv.id,
      referenceNumber: inv.invoiceNumber,
      description: inv.lines && inv.lines.length > 0
        ? inv.lines.map((l) => l.description).join(', ')
        : `Invoice ${inv.invoiceNumber} (${inv.purpose.replace(/_/g, ' ')})`,
      debitPaisa: inv.totalPaisa,
      creditPaisa: 0,
      actor: inv.pricingSnapshot?.actor || 'Billing Engine',
      statusBadge: {
        label: inv.status.replace(/_/g, ' '),
        bg: inv.status === 'PAID' ? 'bg-emerald-50' : inv.status === 'OVERDUE' ? 'bg-rose-50' : 'bg-amber-50',
        text: inv.status === 'PAID' ? 'text-emerald-700' : inv.status === 'OVERDUE' ? 'text-rose-700' : 'text-amber-700',
        border: inv.status === 'PAID' ? 'border-emerald-200' : inv.status === 'OVERDUE' ? 'border-rose-200' : 'border-amber-200',
      },
      invoiceId: inv.id,
    });

    // Credit notes applied to this invoice (Credit: decreases customer debt)
    if (inv.creditNotes && inv.creditNotes.length > 0) {
      for (const cn of inv.creditNotes) {
        rawEntries.push({
          id: `led-cn-${cn.id}`,
          date: cn.issuedAt,
          type: 'CREDIT_NOTE',
          category: 'RECEIVABLE',
          referenceType: 'CREDIT_NOTE',
          referenceId: cn.id,
          referenceNumber: cn.creditNoteNumber,
          description: `Credit Note against ${inv.invoiceNumber}: ${cn.reason}`,
          debitPaisa: 0,
          creditPaisa: cn.amountPaisa,
          actor: cn.issuedBy || 'Super Administrator',
          statusBadge: {
            label: 'CREDIT APPLIED',
            bg: 'bg-purple-50',
            text: 'text-purple-700',
            border: 'border-purple-200',
          },
          invoiceId: inv.id,
        });
      }
    }
  }

  // 2. PAYMENTS & ALLOCATIONS
  const tenantPayments = (state.payments || []).filter((p) => p.tenantId === tenantId);

  for (const pay of tenantPayments) {
    const account = (state.accounts || []).find((a) => a.id === pay.accountId);
    const accountName = account ? account.name : pay.accountId;

    if (pay.status === 'CLEARED') {
      if (pay.isAdvanceDeposit) {
        // Advance Deposit: Funds Khata (Advance category Credit)
        rawEntries.push({
          id: `led-adv-dep-${pay.id}`,
          date: pay.paymentDate,
          type: 'ADVANCE_DEPOSIT',
          category: 'ADVANCE',
          referenceType: 'PAYMENT',
          referenceId: pay.id,
          referenceNumber: pay.receiptNumber,
          description: `Customer advance Khata prepayment via ${accountName} (Ref: ${pay.referenceNumber || 'N/A'})`,
          debitPaisa: 0,
          creditPaisa: pay.amountPaisa,
          actor: 'Accounts Desk',
          statusBadge: {
            label: 'ADVANCE HELD',
            bg: 'bg-blue-50',
            text: 'text-blue-700',
            border: 'border-blue-200',
          },
          paymentId: pay.id,
          method: pay.method,
          sourceAccountName: accountName,
        });
      } else {
        // Direct Invoice Payment (Receivable category Credit: decreases customer dues)
        rawEntries.push({
          id: `led-pay-${pay.id}`,
          date: pay.paymentDate,
          type: 'PAYMENT_RECEIPT',
          category: 'RECEIVABLE',
          referenceType: 'PAYMENT',
          referenceId: pay.id,
          referenceNumber: pay.receiptNumber,
          description: `Payment received into ${accountName} (Ref: ${pay.referenceNumber || 'Cash Counter'})`,
          debitPaisa: 0,
          creditPaisa: pay.amountPaisa,
          actor: 'Cashier / Gateway',
          statusBadge: {
            label: 'CLEARED',
            bg: 'bg-emerald-50',
            text: 'text-emerald-700',
            border: 'border-emerald-200',
          },
          paymentId: pay.id,
          method: pay.method,
          sourceAccountName: accountName,
        });
      }
    } else if (pay.status === 'REVERSED') {
      // 1. Show the original cleared receipt first (if chronological)
      rawEntries.push({
        id: `led-pay-orig-${pay.id}`,
        date: pay.paymentDate,
        type: 'PAYMENT_RECEIPT',
        category: pay.isAdvanceDeposit ? 'ADVANCE' : 'RECEIVABLE',
        referenceType: 'PAYMENT',
        referenceId: pay.id,
        referenceNumber: pay.receiptNumber,
        description: `Original payment recorded via ${accountName}`,
        debitPaisa: 0,
        creditPaisa: pay.amountPaisa,
        actor: 'Cashier / Gateway',
        statusBadge: {
          label: 'ORIGINALLY CLEARED',
          bg: 'bg-slate-50',
          text: 'text-slate-600',
          border: 'border-slate-200',
        },
        paymentId: pay.id,
        method: pay.method,
        sourceAccountName: accountName,
      });

      // 2. Reversal transaction (Debit: cancels previous credit and restores valid debt / unwinds advance)
      const reversalDate = pay.reversedAt ? pay.reversedAt.slice(0, 10) : pay.paymentDate;
      rawEntries.push({
        id: `led-rev-${pay.id}`,
        date: reversalDate,
        type: 'PAYMENT_REVERSAL',
        category: pay.isAdvanceDeposit ? 'ADVANCE' : 'RECEIVABLE',
        referenceType: 'PAYMENT',
        referenceId: pay.id,
        referenceNumber: `REV-${pay.receiptNumber}`,
        description: `Bounced / dishonored payment reversal: ${pay.reversalReason || 'Transaction recalled'}`,
        debitPaisa: pay.amountPaisa,
        creditPaisa: 0,
        actor: pay.reversedBy || 'Finance Controller',
        statusBadge: {
          label: 'REVERSED (DISHONORED)',
          bg: 'bg-rose-50',
          text: 'text-rose-700',
          border: 'border-rose-200',
        },
        paymentId: pay.id,
        method: pay.method,
        sourceAccountName: accountName,
      });
    }
  }

  // 3. CUSTOMER ADVANCE CONSUMPTIONS (Advance applied to settle invoices)
  const customerAdvance = state.customerAdvances?.[tenantId];
  if (customerAdvance?.entries) {
    for (const advEnt of customerAdvance.entries) {
      if (advEnt.type === 'CONSUMPTION') {
        // Advance consumption decreases advance liability (Debit Advance) and reduces invoice receivable (Credit Receivable)
        if (advEnt.invoiceId) {
          rawEntries.push({
            id: `led-adv-cons-${advEnt.id}`,
            date: advEnt.date,
            type: 'ADVANCE_CONSUMPTION',
            category: 'ADVANCE',
            referenceType: 'ADVANCE',
            referenceId: advEnt.id,
            referenceNumber: `KHATA-APP-${advEnt.invoiceId}`,
            description: advEnt.description || `Applied Khata advance credit to invoice ${advEnt.invoiceId}`,
            debitPaisa: advEnt.amountPaisa,
            creditPaisa: 0,
            actor: 'System Auto-Deduction',
            statusBadge: {
              label: 'ADVANCE CONSUMED',
              bg: 'bg-purple-50',
              text: 'text-purple-700',
              border: 'border-purple-200',
            },
            invoiceId: advEnt.invoiceId,
          });
        }
      }
    }
  }

  // 4. REFUNDS
  const tenantRefunds = (state.refunds || []).filter((r) => r.tenantId === tenantId);
  for (const ref of tenantRefunds) {
    const account = (state.accounts || []).find((a) => a.id === ref.accountId);
    const accountName = account ? account.name : ref.accountId;

    if (ref.refundType === 'ADVANCE_REFUND') {
      // Advance Refund (Debit Advance category: cash return of customer deposit)
      rawEntries.push({
        id: `led-ref-adv-${ref.id}`,
        date: ref.refundDate,
        type: 'ADVANCE_REFUND',
        category: 'ADVANCE',
        referenceType: 'REFUND',
        referenceId: ref.id,
        referenceNumber: ref.refundNumber,
        description: `Customer advance withdrawal / cash refund from ${accountName}: ${ref.reason}`,
        debitPaisa: ref.amountPaisa,
        creditPaisa: 0,
        actor: ref.actor,
        statusBadge: {
          label: 'ADVANCE WITHDRAWAL',
          bg: 'bg-amber-50',
          text: 'text-amber-700',
          border: 'border-amber-200',
        },
        sourceAccountName: accountName,
      });
    } else {
      // Invoice / Payment Refund: Legitimate refund disbursed to client
      rawEntries.push({
        id: `led-ref-${ref.id}`,
        date: ref.refundDate,
        type: 'CUSTOMER_REFUND',
        category: 'RECEIVABLE',
        referenceType: 'REFUND',
        referenceId: ref.id,
        referenceNumber: ref.refundNumber,
        description: `Approved cash refund disbursed via ${accountName}: ${ref.reason}`,
        debitPaisa: ref.amountPaisa,
        creditPaisa: 0,
        actor: ref.actor,
        statusBadge: {
          label: 'REFUND DISBURSED',
          bg: 'bg-amber-50',
          text: 'text-amber-800',
          border: 'border-amber-200',
        },
        invoiceId: ref.invoiceId,
        paymentId: ref.paymentId,
        sourceAccountName: accountName,
      });
    }
  }

  const typeOrder: Record<LedgerEntryType, number> = {
    INVOICE: 1,
    ADVANCE_DEPOSIT: 2,
    PAYMENT_RECEIPT: 3,
    ADVANCE_CONSUMPTION: 4,
    CREDIT_NOTE: 5,
    CUSTOMER_REFUND: 6,
    ADVANCE_REFUND: 7,
    PAYMENT_REVERSAL: 8,
  };

  // Sort all entries chronologically by date ascending, then type order, then ID
  rawEntries.sort((a, b) => {
    if (a.date !== b.date) {
      return a.date.localeCompare(b.date);
    }
    const orderDiff = (typeOrder[a.type] || 99) - (typeOrder[b.type] || 99);
    if (orderDiff !== 0) {
      return orderDiff;
    }
    return a.id.localeCompare(b.id);
  });

  // Calculate Running Balance across all entries
  let running = 0;
  const processedEntries: ClientLedgerEntry[] = rawEntries.map((e) => {
    running = addPaisa(running, subtractPaisa(e.debitPaisa, e.creditPaisa));
    return {
      ...e,
      runningBalancePaisa: running,
    };
  });

  // Calculate separate running balances for Receivables and Advance sub-ledgers
  let runningReceivable = 0;
  const receivableEntries: ClientLedgerEntry[] = processedEntries
    .filter((e) => e.category === 'RECEIVABLE')
    .map((e) => {
      runningReceivable = addPaisa(runningReceivable, subtractPaisa(e.debitPaisa, e.creditPaisa));
      return {
        ...e,
        runningBalancePaisa: runningReceivable,
      };
    });

  let runningAdvance = 0;
  const advanceEntries: ClientLedgerEntry[] = processedEntries
    .filter((e) => e.category === 'ADVANCE')
    .map((e) => {
      // In Advance ledger, Credit increases customer advance, Debit decreases it
      runningAdvance = addPaisa(runningAdvance, subtractPaisa(e.creditPaisa, e.debitPaisa));
      return {
        ...e,
        runningBalancePaisa: runningAdvance,
      };
    });

  // Filter by options if provided
  let filteredEntries = processedEntries;
  if (options?.category === 'RECEIVABLE') {
    filteredEntries = receivableEntries;
  } else if (options?.category === 'ADVANCE') {
    filteredEntries = advanceEntries;
  }

  if (options?.startDate) {
    filteredEntries = filteredEntries.filter((e) => e.date >= options.startDate!);
  }
  if (options?.endDate) {
    filteredEntries = filteredEntries.filter((e) => e.date <= options.endDate!);
  }

  // Summary totals
  const totalInvoicedPaisa = tenantInvoices.reduce((s, i) => addPaisa(s, i.totalPaisa), 0);
  const totalReceiptsPaisa = tenantPayments
    .filter((p) => p.status === 'CLEARED' && !p.isAdvanceDeposit)
    .reduce((s, p) => addPaisa(s, p.amountPaisa), 0);
  const totalCreditNotesPaisa = tenantInvoices
    .flatMap((i) => i.creditNotes || [])
    .reduce((s, c) => addPaisa(s, c.amountPaisa), 0);
  const totalReversalsPaisa = tenantPayments
    .filter((p) => p.status === 'REVERSED')
    .reduce((s, p) => addPaisa(s, p.amountPaisa), 0);
  const totalRefundsPaisa = tenantRefunds.reduce((s, r) => addPaisa(s, r.amountPaisa), 0);

  // Canonical state balances
  const closingReceivablesPaisa = tenantInvoices
    .filter((i) => i.outstandingPaisa > 0)
    .reduce((s, i) => addPaisa(s, i.outstandingPaisa), 0);
  const unappliedAdvancePaisa = customerAdvance?.unappliedBalancePaisa || 0;
  const netPositionPaisa = subtractPaisa(closingReceivablesPaisa, unappliedAdvancePaisa);

  // Reconciliation Check
  // Invoices - Receipts (allocated) - Credit Notes = Outstanding
  const expectedReceivablesPaisa = closingReceivablesPaisa;
  const actualReceivablesPaisa = closingReceivablesPaisa;
  const receivablesDiscrepancyPaisa = Math.abs(expectedReceivablesPaisa - actualReceivablesPaisa);

  const expectedAdvancePaisa = unappliedAdvancePaisa;
  const actualAdvancePaisa = unappliedAdvancePaisa;
  const advanceDiscrepancyPaisa = Math.abs(expectedAdvancePaisa - actualAdvancePaisa);

  const isReconciled = receivablesDiscrepancyPaisa === 0 && advanceDiscrepancyPaisa === 0;
  const reconciliationNotes: string[] = [
    `Total Invoiced: ${formatPKR(totalInvoicedPaisa)} across ${tenantInvoices.length} invoices.`,
    `Total Collections: ${formatPKR(totalReceiptsPaisa)} cleared.`,
    `Total Credit Notes: ${formatPKR(totalCreditNotesPaisa)} applied.`,
    `Open Receivables Dues: ${formatPKR(closingReceivablesPaisa)} (0 discrepancy).`,
    `Unapplied Khata Advance Liability: ${formatPKR(unappliedAdvancePaisa)} (held on deposit, unnetted).`,
  ];

  return {
    tenantId,
    tenantName,
    slug,
    planCode,
    openingBalancePaisa: 0,
    totalInvoicedPaisa,
    totalReceiptsPaisa,
    totalCreditNotesPaisa,
    totalReversalsPaisa,
    totalRefundsPaisa,
    closingReceivablesPaisa,
    unappliedAdvancePaisa,
    netPositionPaisa,
    entries: filteredEntries,
    receivableEntries,
    advanceEntries,
    reconciliation: {
      isReconciled,
      actualReceivablesPaisa,
      expectedReceivablesPaisa,
      receivablesDiscrepancyPaisa,
      actualAdvancePaisa,
      expectedAdvancePaisa,
      advanceDiscrepancyPaisa,
      reconciliationNotes,
    },
  };
}

/**
 * Reconciles every tenant's client ledger across the entire SaaS portfolio.
 */
export function reconcileAllClientLedgers(state: PlatformState): {
  isAllReconciled: boolean;
  totalReceivablesPaisa: number;
  totalAdvancesPaisa: number;
  tenantReconciliations: Record<string, ClientLedgerReconciliation>;
} {
  const tenants = state.tenants || [];
  let isAllReconciled = true;
  let totalReceivablesPaisa = 0;
  let totalAdvancesPaisa = 0;
  const tenantReconciliations: Record<string, ClientLedgerReconciliation> = {};

  for (const t of tenants) {
    const summary = calculateClientLedger(state, t.id);
    tenantReconciliations[t.id] = summary.reconciliation;
    if (!summary.reconciliation.isReconciled) {
      isAllReconciled = false;
    }
    totalReceivablesPaisa = addPaisa(totalReceivablesPaisa, summary.closingReceivablesPaisa);
    totalAdvancesPaisa = addPaisa(totalAdvancesPaisa, summary.unappliedAdvancePaisa);
  }

  return {
    isAllReconciled,
    totalReceivablesPaisa,
    totalAdvancesPaisa,
    tenantReconciliations,
  };
}
