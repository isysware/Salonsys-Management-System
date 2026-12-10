/**
 * SalonSys SaaS Platform Portal — General Journal, General Ledger & Trial Balance Engine
 *
 * Implements enterprise double-entry accounting mechanics:
 * 1. Balanced General Journal generation (sum(debits) === sum(credits))
 * 2. General Ledger account computation with running balances and opposing account attribution
 * 3. Trial Balance generation with zero-variance validation
 * 4. Control accounts reconciliation against sub-ledgers (Cash/Bank, Receivables, Advances, Payables)
 */

import {
  DateRangeFilter,
  GLAccount,
  GeneralJournalEntry,
  GeneralJournalEntryLine,
  GeneralLedgerAccount,
  GeneralLedgerLine,
  TrialBalanceSummary,
  TrialBalanceItem,
  GLReconciliationResult,
  GLReconciliationCheck,
  CustomerAdvance,
  RefundRecord,
} from '../types';
import {
  STANDARD_CHART_OF_ACCOUNTS,
  getGLAccountByCode,
  getGLAccountForPaymentAccount,
  getGLAccountForExpenseCategory,
} from '../constants/chartOfAccounts';
import {
  addPaisa,
  subtractPaisa,
  assertSafePaisa,
} from './money';
import {
  isDateBefore,
  isDateAfter,
} from './dates';
import {
  getInvoiceSetupPortionPaisa,
} from './firstInvoice';
import {
  PlatformState,
  selectTotalAccountBalancesPaisa,
  selectOutstandingReceivablesPaisa,
  selectUnappliedAdvancesPaisa,
  selectUnpaidExpenseLiabilitiesPaisa,
} from '../selectors';

/**
 * Generates an immutable, fully balanced double-entry General Journal
 * from canonical PlatformState transactions.
 */
export function generateGeneralJournal(
  state: PlatformState,
  customAccounts?: GLAccount[]
): GeneralJournalEntry[] {
  const entries: GeneralJournalEntry[] = [];
  const allAccounts = [...STANDARD_CHART_OF_ACCOUNTS, ...(customAccounts || [])];

  const glCashDrawer = getGLAccountByCode('1010', allAccounts)!;
  const glAR = getGLAccountByCode('1100', allAccounts)!;
  const glAP = getGLAccountByCode('2010', allAccounts)!;
  const glAdvances = getGLAccountByCode('2020', allAccounts)!;
  const glSalesTax = getGLAccountByCode('2040', allAccounts)!;
  const glEquity = getGLAccountByCode('3010', allAccounts)!;
  const glSubRevenue = getGLAccountByCode('4010', allAccounts)!;
  const glSetupRevenue = getGLAccountByCode('4020', allAccounts)!;
  const glCreditNotes = getGLAccountByCode('4090', allAccounts)!;
  const glRefunds = getGLAccountByCode('4095', allAccounts)!;

  // --------------------------------------------------------------------------
  // 1. OPENING BALANCES (Contributed Capital & Liquid Accounts)
  // --------------------------------------------------------------------------
  const initialAccountsWithBalance = state.accounts.filter(
    (a) => a.openingBalancePaisa && a.openingBalancePaisa > 0
  );
  if (initialAccountsWithBalance.length > 0) {
    let totalOpeningCash = 0;
    const lines: GeneralJournalEntryLine[] = [];

    for (const acc of initialAccountsWithBalance) {
      const glAcc = getGLAccountForPaymentAccount(acc, allAccounts);
      totalOpeningCash = addPaisa(totalOpeningCash, acc.openingBalancePaisa);
      lines.push({
        id: `gjl-op-${acc.id}`,
        accountCode: glAcc.code,
        accountName: glAcc.name,
        category: glAcc.category,
        debitPaisa: acc.openingBalancePaisa,
        creditPaisa: 0,
        description: `Initial balance for ${acc.name}`,
      });
    }

    // Balancing Credit to Owner's Contributed Capital / Opening Equity
    lines.push({
      id: `gjl-op-equity`,
      accountCode: glEquity.code,
      accountName: glEquity.name,
      category: glEquity.category,
      debitPaisa: 0,
      creditPaisa: totalOpeningCash,
      description: `Baseline contributed capital / initial liquid funds`,
    });

    entries.push({
      id: 'gj-opening-balances',
      entryNumber: 'GJ-OP-0001',
      date: '2026-10-01',
      sourceType: 'OPENING_BALANCE',
      sourceId: 'opening-balances',
      memo: 'Establishment of opening liquid account balances and initial equity',
      lines,
      totalDebitPaisa: totalOpeningCash,
      totalCreditPaisa: totalOpeningCash,
      isBalanced: true,
      postedAt: '2026-10-01T00:00:00Z',
      actor: 'System Initialization',
    });
  }

  // --------------------------------------------------------------------------
  // 2. INVOICE ISSUANCE (Accrual Billing)
  // --------------------------------------------------------------------------
  for (const inv of state.invoices) {
    if (inv.status === 'VOIDED') continue;

    const lines: GeneralJournalEntryLine[] = [];
    const tenant = state.tenants.find((t) => t.id === inv.tenantId);
    const tenantName = tenant?.name || inv.tenantId;

    // Line 1: Debit Accounts Receivable for total invoice amount
    lines.push({
      id: `gjl-inv-ar-${inv.id}`,
      accountCode: glAR.code,
      accountName: glAR.name,
      category: glAR.category,
      debitPaisa: inv.totalPaisa,
      creditPaisa: 0,
      description: `Receivable from ${tenantName} for Invoice ${inv.invoiceNumber}`,
    });

    // Credit portions: Tax, Setup Fee, Subscription Revenue
    const taxPaisa = inv.taxPaisa || 0;
    if (taxPaisa > 0) {
      lines.push({
        id: `gjl-inv-tax-${inv.id}`,
        accountCode: glSalesTax.code,
        accountName: glSalesTax.name,
        category: glSalesTax.category,
        debitPaisa: 0,
        creditPaisa: taxPaisa,
        description: `Sales Tax Liability for Invoice ${inv.invoiceNumber}`,
      });
    }

    const netRevenue = subtractPaisa(inv.totalPaisa, taxPaisa);
    const setupFeePaisa = getInvoiceSetupPortionPaisa(inv);
    const subRevenuePaisa = subtractPaisa(netRevenue, setupFeePaisa);

    if (setupFeePaisa > 0) {
      lines.push({
        id: `gjl-inv-setup-${inv.id}`,
        accountCode: glSetupRevenue.code,
        accountName: glSetupRevenue.name,
        category: glSetupRevenue.category,
        debitPaisa: 0,
        creditPaisa: setupFeePaisa,
        description: `Setup & Onboarding Revenue for Invoice ${inv.invoiceNumber}`,
      });
    }

    if (subRevenuePaisa > 0) {
      lines.push({
        id: `gjl-inv-sub-${inv.id}`,
        accountCode: glSubRevenue.code,
        accountName: glSubRevenue.name,
        category: glSubRevenue.category,
        debitPaisa: 0,
        creditPaisa: subRevenuePaisa,
        description: `SaaS Subscription Revenue for Invoice ${inv.invoiceNumber}`,
      });
    }

    const sumCredits = lines.reduce((s, l) => addPaisa(s, l.creditPaisa), 0);

    entries.push({
      id: `gj-inv-${inv.id}`,
      entryNumber: `GJ-INV-${inv.invoiceNumber}`,
      date: inv.issueDate,
      sourceType: 'INVOICE',
      sourceId: inv.id,
      referenceNumber: inv.invoiceNumber,
      tenantId: inv.tenantId,
      tenantName,
      memo: `Accrual billing: Invoice ${inv.invoiceNumber} (${tenantName})`,
      lines,
      totalDebitPaisa: inv.totalPaisa,
      totalCreditPaisa: sumCredits,
      isBalanced: inv.totalPaisa === sumCredits,
      postedAt: `${inv.issueDate}T09:00:00Z`,
      actor: 'Billing Automation',
    });
  }

  // --------------------------------------------------------------------------
  // 3. PAYMENTS & COLLECTIONS (Cash Inflows)
  // --------------------------------------------------------------------------
  for (const pmt of state.payments) {
    if (pmt.status === 'PENDING_CLEARANCE') continue;

    const receivingAcc = state.accounts.find((a) => a.id === pmt.accountId) || state.accounts[0];
    const glAcc = getGLAccountForPaymentAccount(receivingAcc, allAccounts);
    const tenant = state.tenants.find((t) => t.id === pmt.tenantId);
    const tenantName = tenant?.name || pmt.tenantId;

    // Calculate how much settled invoices directly vs deposited into customer advances
    let settledAR = 0;
    for (const inv of state.invoices) {
      for (const alloc of inv.allocations) {
        if (alloc.paymentId === pmt.id && alloc.sourceType === 'CLEARED_PAYMENT') {
          settledAR = addPaisa(settledAR, alloc.amountPaisa);
        }
      }
    }

    let advanceDeposited = 0;
    const clientAdv = state.customerAdvances[pmt.tenantId];
    if (clientAdv) {
      for (const ent of clientAdv.entries) {
        if (ent.paymentId === pmt.id && ent.type === 'DEPOSIT') {
          advanceDeposited = addPaisa(advanceDeposited, ent.amountPaisa);
        }
      }
    }

    // Remaining unallocated difference (if any) is classified as customer advance
    const totalCommitted = addPaisa(settledAR, advanceDeposited);
    const uncommittedSurplus = pmt.amountPaisa > totalCommitted
      ? subtractPaisa(pmt.amountPaisa, totalCommitted)
      : 0;
    const finalAdvanceCredit = addPaisa(advanceDeposited, uncommittedSurplus);

    const lines: GeneralJournalEntryLine[] = [];

    // Debit: Liquid Asset Account
    lines.push({
      id: `gjl-pmt-cash-${pmt.id}`,
      accountCode: glAcc.code,
      accountName: glAcc.name,
      category: glAcc.category,
      debitPaisa: pmt.amountPaisa,
      creditPaisa: 0,
      description: `Collection via ${receivingAcc.name} (${pmt.receiptNumber})`,
    });

    // Credit: Accounts Receivable
    if (settledAR > 0) {
      lines.push({
        id: `gjl-pmt-ar-${pmt.id}`,
        accountCode: glAR.code,
        accountName: glAR.name,
        category: glAR.category,
        debitPaisa: 0,
        creditPaisa: settledAR,
        description: `Settlement of invoice receivables (${pmt.receiptNumber})`,
      });
    }

    // Credit: Customer Advances
    if (finalAdvanceCredit > 0) {
      lines.push({
        id: `gjl-pmt-adv-${pmt.id}`,
        accountCode: glAdvances.code,
        accountName: glAdvances.name,
        category: glAdvances.category,
        debitPaisa: 0,
        creditPaisa: finalAdvanceCredit,
        description: `Customer advance deposit held in Khata trust (${pmt.receiptNumber})`,
      });
    }

    const totalDebits = pmt.amountPaisa;
    const totalCredits = addPaisa(settledAR, finalAdvanceCredit);

    entries.push({
      id: `gj-pmt-${pmt.id}`,
      entryNumber: `GJ-PMT-${pmt.receiptNumber}`,
      date: pmt.paymentDate,
      sourceType: 'PAYMENT',
      sourceId: pmt.id,
      referenceNumber: pmt.receiptNumber,
      tenantId: pmt.tenantId,
      tenantName,
      memo: `Cash collection: ${pmt.receiptNumber} (${tenantName}) into ${receivingAcc.name}`,
      lines,
      totalDebitPaisa: totalDebits,
      totalCreditPaisa: totalCredits,
      isBalanced: totalDebits === totalCredits,
      postedAt: pmt.createdAt || `${pmt.paymentDate}T10:00:00Z`,
      actor: 'Payment Gateway / Cashier',
    });

    // Handle Payment Reversal if status === 'REVERSED'
    if (pmt.status === 'REVERSED') {
      const revLines: GeneralJournalEntryLine[] = [];
      // Reversal Debits what was credited, and Credits cash
      if (settledAR > 0) {
        revLines.push({
          id: `gjl-pmt-rev-ar-${pmt.id}`,
          accountCode: glAR.code,
          accountName: glAR.name,
          category: glAR.category,
          debitPaisa: settledAR,
          creditPaisa: 0,
          description: `Restoration of invoice receivable due to reversal (${pmt.receiptNumber})`,
        });
      }
      if (finalAdvanceCredit > 0) {
        revLines.push({
          id: `gjl-pmt-rev-adv-${pmt.id}`,
          accountCode: glAdvances.code,
          accountName: glAdvances.name,
          category: glAdvances.category,
          debitPaisa: finalAdvanceCredit,
          creditPaisa: 0,
          description: `Unwinding of customer advance due to reversal (${pmt.receiptNumber})`,
        });
      }
      revLines.push({
        id: `gjl-pmt-rev-cash-${pmt.id}`,
        accountCode: glAcc.code,
        accountName: glAcc.name,
        category: glAcc.category,
        debitPaisa: 0,
        creditPaisa: pmt.amountPaisa,
        description: `Cash outflow reversal deduction from ${receivingAcc.name} (${pmt.receiptNumber})`,
      });

      const revDate = pmt.reversedAt ? pmt.reversedAt.slice(0, 10) : pmt.paymentDate;
      entries.push({
        id: `gj-pmt-rev-${pmt.id}`,
        entryNumber: `GJ-REV-${pmt.receiptNumber}`,
        date: revDate,
        sourceType: 'REVERSAL',
        sourceId: pmt.id,
        referenceNumber: pmt.receiptNumber,
        tenantId: pmt.tenantId,
        tenantName,
        memo: `Payment reversal: ${pmt.receiptNumber} (${tenantName}) — ${pmt.reversalReason || 'Bounced / Reversed'}`,
        lines: revLines,
        totalDebitPaisa: totalCredits,
        totalCreditPaisa: totalDebits,
        isBalanced: totalCredits === totalDebits,
        postedAt: pmt.reversedAt || `${revDate}T14:00:00Z`,
        actor: pmt.reversedBy || 'Finance Controller',
      });
    }
  }

  // --------------------------------------------------------------------------
  // 4. APPLY ADVANCE TO INVOICE (Zero-Cash Khata Application)
  // --------------------------------------------------------------------------
  for (const inv of state.invoices) {
    for (const alloc of inv.allocations) {
      if (alloc.sourceType === 'CUSTOMER_ADVANCE') {
        const tenant = state.tenants.find((t) => t.id === inv.tenantId);
        const tenantName = tenant?.name || inv.tenantId;
        const allocDate = alloc.allocatedAt
          ? alloc.allocatedAt.slice(0, 10)
          : inv.issueDate;

        const lines: GeneralJournalEntryLine[] = [
          {
            id: `gjl-appadv-dr-${alloc.id}`,
            accountCode: glAdvances.code,
            accountName: glAdvances.name,
            category: glAdvances.category,
            debitPaisa: alloc.amountPaisa,
            creditPaisa: 0,
            description: `Consumption of Khata advance applied to Invoice ${inv.invoiceNumber}`,
          },
          {
            id: `gjl-appadv-cr-${alloc.id}`,
            accountCode: glAR.code,
            accountName: glAR.name,
            category: glAR.category,
            debitPaisa: 0,
            creditPaisa: alloc.amountPaisa,
            description: `Settlement of Invoice ${inv.invoiceNumber} via applied advance`,
          },
        ];

        entries.push({
          id: `gj-appadv-${alloc.id}`,
          entryNumber: `GJ-ADV-${alloc.id.slice(-6).toUpperCase()}`,
          date: allocDate,
          sourceType: 'APPLY_ADVANCE',
          sourceId: alloc.id,
          referenceNumber: inv.invoiceNumber,
          tenantId: inv.tenantId,
          tenantName,
          memo: `Apply Khata advance to Invoice ${inv.invoiceNumber} (${tenantName})`,
          lines,
          totalDebitPaisa: alloc.amountPaisa,
          totalCreditPaisa: alloc.amountPaisa,
          isBalanced: true,
          postedAt: alloc.allocatedAt || `${allocDate}T11:00:00Z`,
          actor: 'Khata Allocation',
        });
      }
    }
  }

  // --------------------------------------------------------------------------
  // 5. CREDIT NOTES (Contra-Revenue Adjustments)
  // --------------------------------------------------------------------------
  for (const inv of state.invoices) {
    if (inv.creditNotes && inv.creditNotes.length > 0) {
      for (const cn of inv.creditNotes) {
        const tenant = state.tenants.find((t) => t.id === inv.tenantId);
        const tenantName = tenant?.name || inv.tenantId;
        const cnDate = cn.issuedAt ? cn.issuedAt.slice(0, 10) : inv.issueDate;

        const lines: GeneralJournalEntryLine[] = [
          {
            id: `gjl-cn-dr-${cn.id}`,
            accountCode: glCreditNotes.code,
            accountName: glCreditNotes.name,
            category: glCreditNotes.category,
            debitPaisa: cn.amountPaisa,
            creditPaisa: 0,
            description: `Contra-revenue credit note concession: ${cn.reason}`,
          },
          {
            id: `gjl-cn-cr-${cn.id}`,
            accountCode: glAR.code,
            accountName: glAR.name,
            category: glAR.category,
            debitPaisa: 0,
            creditPaisa: cn.amountPaisa,
            description: `Receivable reduction on Invoice ${inv.invoiceNumber} (${cn.creditNoteNumber})`,
          },
        ];

        entries.push({
          id: `gj-cn-${cn.id}`,
          entryNumber: `GJ-CN-${cn.creditNoteNumber}`,
          date: cnDate,
          sourceType: 'CREDIT_NOTE',
          sourceId: cn.id,
          referenceNumber: cn.creditNoteNumber,
          tenantId: inv.tenantId,
          tenantName,
          memo: `Credit Note ${cn.creditNoteNumber} against Invoice ${inv.invoiceNumber}: ${cn.reason}`,
          lines,
          totalDebitPaisa: cn.amountPaisa,
          totalCreditPaisa: cn.amountPaisa,
          isBalanced: true,
          postedAt: cn.issuedAt || `${cnDate}T12:00:00Z`,
          actor: cn.issuedBy || 'Billing Administrator',
        });
      }
    }
  }

  // --------------------------------------------------------------------------
  // 6. CLIENT REFUNDS (Unified from state.refunds)
  // --------------------------------------------------------------------------
  const allRefunds: RefundRecord[] = state.refunds || [];
  for (const ref of allRefunds) {
    const srcAccount = state.accounts.find((a) => a.id === ref.accountId) || state.accounts[0];
    const glSrcAcc = getGLAccountForPaymentAccount(srcAccount, allAccounts);
    const tenant = state.tenants.find((t) => t.id === ref.tenantId);
    const tenantName = tenant?.name || ref.tenantId;

    if (ref.refundType === 'ADVANCE_REFUND') {
      // Advance Refund: Debits Customer Advance liability, Credits Asset Account
      const lines: GeneralJournalEntryLine[] = [
        {
          id: `gjl-advref-dr-${ref.id}`,
          accountCode: glAdvances.code,
          accountName: glAdvances.name,
          category: glAdvances.category,
          debitPaisa: ref.amountPaisa,
          creditPaisa: 0,
          description: `Reduction of Khata Advance Liability for ${tenantName}: ${ref.reason}`,
        },
        {
          id: `gjl-advref-cr-${ref.id}`,
          accountCode: glSrcAcc.code,
          accountName: glSrcAcc.name,
          category: glSrcAcc.category,
          debitPaisa: 0,
          creditPaisa: ref.amountPaisa,
          description: `Advance payout disbursement from ${srcAccount.name} (${ref.refundNumber})`,
        },
      ];

      entries.push({
        id: `gj-ref-${ref.id}`,
        entryNumber: `GJ-REF-${ref.refundNumber}`,
        date: ref.refundDate,
        sourceType: 'REFUND',
        sourceId: ref.id,
        referenceNumber: ref.refundNumber,
        tenantId: ref.tenantId,
        tenantName,
        memo: `Customer advance refund: ${ref.refundNumber} (${tenantName}) — ${ref.reason}`,
        lines,
        totalDebitPaisa: ref.amountPaisa,
        totalCreditPaisa: ref.amountPaisa,
        isBalanced: true,
        postedAt: ref.createdAt || `${ref.refundDate}T13:30:00Z`,
        actor: ref.actor || 'Finance Director',
      });
    } else {
      // Invoice / Payment Refund: Debits Contra-Revenue Sales Returns, Credits Asset Account
      const lines: GeneralJournalEntryLine[] = [
        {
          id: `gjl-ref-dr-${ref.id}`,
          accountCode: glRefunds.code,
          accountName: glRefunds.name,
          category: glRefunds.category,
          debitPaisa: ref.amountPaisa,
          creditPaisa: 0,
          description: `Sales Return / Client Cash Refund: ${ref.reason}`,
        },
        {
          id: `gjl-ref-cr-${ref.id}`,
          accountCode: glSrcAcc.code,
          accountName: glSrcAcc.name,
          category: glSrcAcc.category,
          debitPaisa: 0,
          creditPaisa: ref.amountPaisa,
          description: `Disbursement from ${srcAccount.name} (${ref.refundNumber})`,
        },
      ];

      entries.push({
        id: `gj-ref-${ref.id}`,
        entryNumber: `GJ-REF-${ref.refundNumber}`,
        date: ref.refundDate,
        sourceType: 'REFUND',
        sourceId: ref.id,
        referenceNumber: ref.refundNumber,
        tenantId: ref.tenantId,
        tenantName,
        memo: `Client Cash Refund ${ref.refundNumber} (${tenantName}): ${ref.reason}`,
        lines,
        totalDebitPaisa: ref.amountPaisa,
        totalCreditPaisa: ref.amountPaisa,
        isBalanced: true,
        postedAt: ref.createdAt || `${ref.refundDate}T13:00:00Z`,
        actor: ref.actor || 'Finance Director',
      });
    }
  }

  // --------------------------------------------------------------------------
  // 7. COMPANY EXPENSES (Accruals, Disbursements & Reversals)
  // --------------------------------------------------------------------------
  for (const exp of state.expenses) {
    if (exp.status === 'DRAFT') continue;

    const glExpenseAcc = getGLAccountForExpenseCategory(exp.category, allAccounts);
    const payeeName = exp.payee || exp.vendor || 'Vendor';

    // 7A. Incurred Accrual: Debit Expense, Credit Accounts Payable
    const accrualLines: GeneralJournalEntryLine[] = [
      {
        id: `gjl-expacc-dr-${exp.id}`,
        accountCode: glExpenseAcc.code,
        accountName: glExpenseAcc.name,
        category: glExpenseAcc.category,
        debitPaisa: exp.amountPaisa,
        creditPaisa: 0,
        description: `Operational cost for ${payeeName}: ${exp.description}`,
      },
      {
        id: `gjl-expacc-cr-${exp.id}`,
        accountCode: glAP.code,
        accountName: glAP.name,
        category: glAP.category,
        debitPaisa: 0,
        creditPaisa: exp.amountPaisa,
        description: `Vendor bill payable to ${payeeName} (${exp.expenseNumber || exp.id})`,
      },
    ];

    entries.push({
      id: `gj-expacc-${exp.id}`,
      entryNumber: `GJ-BILL-${exp.expenseNumber || exp.id}`,
      date: exp.expenseDate,
      sourceType: 'EXPENSE_ACCRUAL',
      sourceId: exp.id,
      referenceNumber: exp.expenseNumber,
      memo: `Incurred operating expense: ${exp.description} (${payeeName})`,
      lines: accrualLines,
      totalDebitPaisa: exp.amountPaisa,
      totalCreditPaisa: exp.amountPaisa,
      isBalanced: true,
      postedAt: `${exp.expenseDate}T09:30:00Z`,
      actor: exp.actor || 'Expense Manager',
    });

    // 7B. Cash Disbursements: Debit Accounts Payable, Credit Asset Account
    const paidPaisa = exp.paidAmountPaisa !== undefined
      ? exp.paidAmountPaisa
      : (exp.status === 'PAID' ? exp.amountPaisa : 0);

    if (paidPaisa > 0 && exp.accountId) {
      const disbAcc = state.accounts.find((a) => a.id === exp.accountId) || state.accounts[0];
      const glDisbAcc = getGLAccountForPaymentAccount(disbAcc, allAccounts);

      const disbLines: GeneralJournalEntryLine[] = [
        {
          id: `gjl-expdisb-dr-${exp.id}`,
          accountCode: glAP.code,
          accountName: glAP.name,
          category: glAP.category,
          debitPaisa: paidPaisa,
          creditPaisa: 0,
          description: `Payment towards vendor bill ${exp.expenseNumber || exp.id}`,
        },
        {
          id: `gjl-expdisb-cr-${exp.id}`,
          accountCode: glDisbAcc.code,
          accountName: glDisbAcc.name,
          category: glDisbAcc.category,
          debitPaisa: 0,
          creditPaisa: paidPaisa,
          description: `Disbursement from ${disbAcc.name} (${exp.expenseNumber || exp.id})`,
        },
      ];

      entries.push({
        id: `gj-expdisb-direct-${exp.id}`,
        entryNumber: `GJ-EXPPAY-${exp.expenseNumber || exp.id}`,
        date: exp.expenseDate,
        sourceType: 'EXPENSE_PAYMENT',
        sourceId: exp.id,
        referenceNumber: exp.expenseNumber,
        memo: `Direct payment to ${payeeName} from ${disbAcc.name}`,
        lines: disbLines,
        totalDebitPaisa: paidPaisa,
        totalCreditPaisa: paidPaisa,
        isBalanced: true,
        postedAt: `${exp.expenseDate}T15:00:00Z`,
        actor: exp.actor || 'Accounts Payable Officer',
      });
    }

    // 7C. Expense Reversal (if status === 'REVERSED')
    if (exp.status === 'REVERSED') {
      const revDate = exp.reversedAt ? exp.reversedAt.slice(0, 10) : exp.expenseDate;
      const revLines: GeneralJournalEntryLine[] = [];

      // Credit: Reverse operational expense
      revLines.push({
        id: `gjl-exprev-cr-${exp.id}`,
        accountCode: glExpenseAcc.code,
        accountName: glExpenseAcc.name,
        category: glExpenseAcc.category,
        debitPaisa: 0,
        creditPaisa: exp.amountPaisa,
        description: `Expense reversal credit: ${exp.reversalReason || 'Cancelled bill'}`,
      });

      // Debit balancing line:
      // If cash recovery was actually received: Debit Asset Account for recovered cash
      const recoveredPaisa = (exp.recoveryReceived && exp.recoveredAmountPaisa)
        ? exp.recoveredAmountPaisa
        : 0;

      if (recoveredPaisa > 0) {
        const targetAccId = exp.accountId || state.accounts[0]?.id;
        const targetAcc = state.accounts.find((a) => a.id === targetAccId) || state.accounts[0];
        const glTargetAcc = getGLAccountForPaymentAccount(targetAcc, allAccounts);

        revLines.push({
          id: `gjl-exprev-dr-cash-${exp.id}`,
          accountCode: glTargetAcc.code,
          accountName: glTargetAcc.name,
          category: glTargetAcc.category,
          debitPaisa: recoveredPaisa,
          creditPaisa: 0,
          description: `Vendor cash recovery received into ${targetAcc.name}`,
        });
      }

      const remainderToAP = subtractPaisa(exp.amountPaisa, recoveredPaisa);
      if (remainderToAP > 0) {
        revLines.push({
          id: `gjl-exprev-dr-ap-${exp.id}`,
          accountCode: glAP.code,
          accountName: glAP.name,
          category: glAP.category,
          debitPaisa: remainderToAP,
          creditPaisa: 0,
          description: `Adjustment of vendor payable liability for reversed bill ${exp.expenseNumber || exp.id}`,
        });
      }

      entries.push({
        id: `gj-exprev-${exp.id}`,
        entryNumber: `GJ-EXPREV-${exp.expenseNumber || exp.id}`,
        date: revDate,
        sourceType: 'EXPENSE_REVERSAL',
        sourceId: exp.id,
        referenceNumber: exp.expenseNumber,
        memo: `Expense Reversal: ${exp.expenseNumber || exp.id} (${payeeName}) — ${exp.reversalReason || 'Audit Adjustment'}`,
        lines: revLines,
        totalDebitPaisa: exp.amountPaisa,
        totalCreditPaisa: exp.amountPaisa,
        isBalanced: true,
        postedAt: exp.reversedAt || `${revDate}T16:00:00Z`,
        actor: exp.reversedBy || 'Internal Auditor',
      });
    }
  }

  // --------------------------------------------------------------------------
  // 8. INTERNAL FUND TRANSFERS
  // --------------------------------------------------------------------------
  // Identified via DEBIT entries in accountLedgerEntries with referenceType === 'TRANSFER'
  const transferEntries = state.accountLedgerEntries.filter(
    (e) => e.referenceType === 'TRANSFER' && e.type === 'DEBIT'
  );

  for (const de of transferEntries) {
    const destAcc = state.accounts.find((a) => a.id === de.accountId);
    // Find the paired credit entry around the same timestamp
    const pairedCredit = state.accountLedgerEntries.find(
      (e) => e.referenceType === 'TRANSFER' && e.type === 'CREDIT' && e.amountPaisa === de.amountPaisa && e.postedAt === de.postedAt
    );
    const srcAcc = pairedCredit ? state.accounts.find((a) => a.id === pairedCredit.accountId) : state.accounts[0];

    if (destAcc && srcAcc) {
      const glDest = getGLAccountForPaymentAccount(destAcc, allAccounts);
      const glSrc = getGLAccountForPaymentAccount(srcAcc, allAccounts);

      const lines: GeneralJournalEntryLine[] = [
        {
          id: `gjl-trf-dr-${de.id}`,
          accountCode: glDest.code,
          accountName: glDest.name,
          category: glDest.category,
          debitPaisa: de.amountPaisa,
          creditPaisa: 0,
          description: `Inflow from ${srcAcc.name}`,
        },
        {
          id: `gjl-trf-cr-${de.id}`,
          accountCode: glSrc.code,
          accountName: glSrc.name,
          category: glSrc.category,
          debitPaisa: 0,
          creditPaisa: de.amountPaisa,
          description: `Outflow transfer to ${destAcc.name}`,
        },
      ];

      entries.push({
        id: `gj-trf-${de.id}`,
        entryNumber: `GJ-TRF-${de.id.slice(-6).toUpperCase()}`,
        date: de.postedAt ? de.postedAt.slice(0, 10) : '2026-11-01',
        sourceType: 'TRANSFER',
        sourceId: de.id,
        memo: `Internal fund transfer from ${srcAcc.name} to ${destAcc.name}: ${de.description}`,
        lines,
        totalDebitPaisa: de.amountPaisa,
        totalCreditPaisa: de.amountPaisa,
        isBalanced: true,
        postedAt: de.postedAt || '2026-11-01T12:00:00Z',
        actor: de.actor || 'Treasury Officer',
      });
    }
  }

  // Sort chronologically by date and secondary tie-breaker entry number
  entries.sort((a, b) => {
    if (a.date !== b.date) {
      return a.date.localeCompare(b.date);
    }
    return a.entryNumber.localeCompare(b.entryNumber);
  });

  return entries;
}

/**
 * Calculates General Ledger accounts with complete running balance
 * and opposing account attributions from General Journal entries.
 */
export function calculateGeneralLedger(
  journalEntries: GeneralJournalEntry[],
  accounts: GLAccount[] = STANDARD_CHART_OF_ACCOUNTS,
  dateRange?: DateRangeFilter
): GeneralLedgerAccount[] {
  const result: GeneralLedgerAccount[] = [];

  for (const acc of accounts) {
    let openingBalancePaisa = 0;
    let totalDebitsPaisa = 0;
    let totalCreditsPaisa = 0;
    const ledgerLines: GeneralLedgerLine[] = [];

    // Filter journal entries for this account
    for (const jEntry of journalEntries) {
      const matchingLines = jEntry.lines.filter((l) => l.accountCode === acc.code);
      if (matchingLines.length === 0) continue;

      const opposingLines = jEntry.lines.filter((l) => l.accountCode !== acc.code);
      const opposingAccountNames = opposingLines.length > 0
        ? Array.from(new Set(opposingLines.map((l) => l.accountName))).join(', ')
        : 'Self Balancing';

      for (const line of matchingLines) {
        const entryDebit = line.debitPaisa;
        const entryCredit = line.creditPaisa;

        // Date range filtering: entries before startDate contribute to opening balance
        if (dateRange?.startDate && isDateBefore(jEntry.date, dateRange.startDate)) {
          if (acc.normalBalance === 'DEBIT') {
            openingBalancePaisa = addPaisa(openingBalancePaisa, entryDebit);
            openingBalancePaisa = subtractPaisa(openingBalancePaisa, entryCredit);
          } else {
            openingBalancePaisa = addPaisa(openingBalancePaisa, entryCredit);
            openingBalancePaisa = subtractPaisa(openingBalancePaisa, entryDebit);
          }
          continue;
        }

        // Entries after endDate or asOfDate are excluded
        if (dateRange?.endDate && isDateAfter(jEntry.date, dateRange.endDate)) {
          continue;
        }
        if (dateRange?.asOfDate && isDateAfter(jEntry.date, dateRange.asOfDate)) {
          continue;
        }

        totalDebitsPaisa = addPaisa(totalDebitsPaisa, entryDebit);
        totalCreditsPaisa = addPaisa(totalCreditsPaisa, entryCredit);

        const netChange = acc.normalBalance === 'DEBIT'
          ? subtractPaisa(entryDebit, entryCredit)
          : subtractPaisa(entryCredit, entryDebit);

        ledgerLines.push({
          id: `gl-line-${line.id}`,
          journalEntryId: jEntry.id,
          entryNumber: jEntry.entryNumber,
          date: jEntry.date,
          accountCode: acc.code,
          opposingAccountNames,
          sourceType: jEntry.sourceType,
          sourceId: jEntry.sourceId,
          referenceNumber: jEntry.referenceNumber,
          memo: line.description || jEntry.memo,
          debitPaisa: entryDebit,
          creditPaisa: entryCredit,
          netChangePaisa: netChange,
          runningBalancePaisa: 0, // Computed below
        });
      }
    }

    // Compute sequential running balance
    let currentBalance = openingBalancePaisa;
    for (const line of ledgerLines) {
      currentBalance = addPaisa(currentBalance, line.netChangePaisa);
      line.runningBalancePaisa = currentBalance;
    }

    const closingBalancePaisa = currentBalance;

    result.push({
      account: acc,
      openingBalancePaisa,
      totalDebitsPaisa,
      totalCreditsPaisa,
      closingBalancePaisa,
      entries: ledgerLines,
    });
  }

  // Sort by account code ascending
  result.sort((a, b) => a.account.code.localeCompare(b.account.code));
  return result;
}

/**
 * Calculates a standard Trial Balance sheet from General Ledger accounts.
 * Validates that Total Debits === Total Credits with 0 paisa variance.
 */
export function calculateTrialBalance(
  glAccounts: GeneralLedgerAccount[],
  asOfDate: string = '2026-11-18'
): TrialBalanceSummary {
  const items: TrialBalanceItem[] = [];
  let totalDebitsPaisa = 0;
  let totalCreditsPaisa = 0;

  for (const gla of glAccounts) {
    const acc = gla.account;
    const closing = gla.closingBalancePaisa;

    let netDebitPaisa = 0;
    let netCreditPaisa = 0;

    if (acc.normalBalance === 'DEBIT') {
      if (closing >= 0) {
        netDebitPaisa = closing;
      } else {
        netCreditPaisa = Math.abs(closing);
      }
    } else {
      if (closing >= 0) {
        netCreditPaisa = closing;
      } else {
        netDebitPaisa = Math.abs(closing);
      }
    }

    totalDebitsPaisa = addPaisa(totalDebitsPaisa, netDebitPaisa);
    totalCreditsPaisa = addPaisa(totalCreditsPaisa, netCreditPaisa);

    items.push({
      accountCode: acc.code,
      accountName: acc.name,
      category: acc.category,
      subCategory: acc.subCategory,
      normalBalance: acc.normalBalance,
      totalDebitsPaisa: gla.totalDebitsPaisa,
      totalCreditsPaisa: gla.totalCreditsPaisa,
      netDebitPaisa,
      netCreditPaisa,
      isSystem: acc.isSystem,
    });
  }

  const variancePaisa = Math.abs(subtractPaisa(totalDebitsPaisa, totalCreditsPaisa));

  return {
    asOfDate,
    items,
    totalDebitsPaisa,
    totalCreditsPaisa,
    variancePaisa,
    isBalanced: variancePaisa === 0,
  };
}

/**
 * Enterprise Control Accounts Reconciliation:
 * Compares General Ledger control accounts against the live operational sub-ledgers:
 * 1. Cash & Bank Liquid Assets (1010-1050) vs selectTotalAccountBalancesPaisa
 * 2. Accounts Receivable (1100) vs selectOutstandingReceivablesPaisa
 * 3. Customer Advances & Khata (2020) vs selectUnappliedAdvancesPaisa
 * 4. Accounts Payable (2010) vs selectUnpaidExpenseLiabilitiesPaisa
 * 5. Trial Balance Symmetry (Total Debits === Total Credits)
 */
export function verifyGeneralLedgerReconciliation(
  state: PlatformState,
  customAccounts?: GLAccount[]
): GLReconciliationResult {
  const journalEntries = generateGeneralJournal(state, customAccounts);
  const glAccounts = calculateGeneralLedger(
    journalEntries,
    [...STANDARD_CHART_OF_ACCOUNTS, ...(customAccounts || [])]
  );
  const trialBalance = calculateTrialBalance(glAccounts, state.simulationSettings.currentDate);

  const checks: GLReconciliationCheck[] = [];

  // Check 1: Cash & Bank Liquid Assets
  const liquidGLAccounts = glAccounts.filter((g) =>
    ['1010', '1020', '1030', '1040', '1050'].includes(g.account.code)
  );
  const glTotalLiquidPaisa = liquidGLAccounts.reduce((sum, g) => addPaisa(sum, g.closingBalancePaisa), 0);
  const subLedgerTotalLiquidPaisa = selectTotalAccountBalancesPaisa(state);
  const liquidDiscrepancy = subtractPaisa(glTotalLiquidPaisa, subLedgerTotalLiquidPaisa);

  checks.push({
    name: 'Liquid Cash & Bank Accounts (1010–1050)',
    glAccountCode: '1010–1050',
    glAccountName: 'Consolidated Liquid Cash & Operating Bank Balances',
    glBalancePaisa: glTotalLiquidPaisa,
    subLedgerName: 'Payment Accounts Directory & Asset Ledgers',
    subLedgerBalancePaisa: subLedgerTotalLiquidPaisa,
    discrepancyPaisa: liquidDiscrepancy,
    isMatching: liquidDiscrepancy === 0,
  });

  // Check 2: Accounts Receivable (1100)
  const arGL = glAccounts.find((g) => g.account.code === '1100');
  const glARPaisa = arGL?.closingBalancePaisa || 0;
  const subLedgerARPaisa = selectOutstandingReceivablesPaisa(state);
  const arDiscrepancy = subtractPaisa(glARPaisa, subLedgerARPaisa);

  checks.push({
    name: 'Accounts Receivable — Salon Clients (1100)',
    glAccountCode: '1100',
    glAccountName: 'Trade Debtors / Khata Receivables Control',
    glBalancePaisa: glARPaisa,
    subLedgerName: 'Invoice Receivables & Client Khata Sub-Ledgers',
    subLedgerBalancePaisa: subLedgerARPaisa,
    discrepancyPaisa: arDiscrepancy,
    isMatching: arDiscrepancy === 0,
  });

  // Check 3: Customer Advances & Unapplied Khata (2020)
  const advGL = glAccounts.find((g) => g.account.code === '2020');
  const glAdvPaisa = advGL?.closingBalancePaisa || 0;
  const subLedgerAdvPaisa = selectUnappliedAdvancesPaisa(state);
  const advDiscrepancy = subtractPaisa(glAdvPaisa, subLedgerAdvPaisa);

  checks.push({
    name: 'Customer Advances & Unapplied Khata (2020)',
    glAccountCode: '2020',
    glAccountName: 'Prepaid Client Advances & Deposit Trust',
    glBalancePaisa: glAdvPaisa,
    subLedgerName: 'Customer Khata Advance Ledgers',
    subLedgerBalancePaisa: subLedgerAdvPaisa,
    discrepancyPaisa: advDiscrepancy,
    isMatching: advDiscrepancy === 0,
  });

  // Check 4: Accounts Payable — Operating Vendors (2010)
  const apGL = glAccounts.find((g) => g.account.code === '2010');
  const glAPPaisa = apGL?.closingBalancePaisa || 0;
  const subLedgerAPPaisa = selectUnpaidExpenseLiabilitiesPaisa(state);
  const apDiscrepancy = subtractPaisa(glAPPaisa, subLedgerAPPaisa);

  checks.push({
    name: 'Accounts Payable — Operating Vendors (2010)',
    glAccountCode: '2010',
    glAccountName: 'Trade Creditors / Unpaid Operating Bills',
    glBalancePaisa: glAPPaisa,
    subLedgerName: 'Company Expenses Accrued Liabilities',
    subLedgerBalancePaisa: subLedgerAPPaisa,
    discrepancyPaisa: apDiscrepancy,
    isMatching: apDiscrepancy === 0,
  });

  // Check 5: Trial Balance Double-Entry Symmetry
  checks.push({
    name: 'Trial Balance Double-Entry Symmetry',
    glAccountCode: 'ALL',
    glAccountName: 'Total Debits vs Total Credits',
    glBalancePaisa: trialBalance.totalDebitsPaisa,
    subLedgerName: 'Total Credits Mirror',
    subLedgerBalancePaisa: trialBalance.totalCreditsPaisa,
    discrepancyPaisa: trialBalance.variancePaisa,
    isMatching: trialBalance.variancePaisa === 0,
  });

  const overallDiscrepancyPaisa = checks.reduce(
    (sum, c) => addPaisa(sum, Math.abs(c.discrepancyPaisa)),
    0
  );

  return {
    isReconciled: overallDiscrepancyPaisa === 0 && trialBalance.isBalanced,
    reconciledAt: state.simulationSettings.currentDate,
    checks,
    overallDiscrepancyPaisa,
  };
}
