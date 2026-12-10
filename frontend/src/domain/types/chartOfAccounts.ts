/**
 * SalonSys SaaS Platform Portal — Chart of Accounts & General Ledger Domain Types
 *
 * Defines enterprise double-entry accounting structures:
 * - GL Account classification (Assets, Liabilities, Equity, Revenue, Expenses)
 * - Balanced General Journal entries with debit/credit symmetry
 * - General Ledger accounts with running balances
 * - Trial Balance summaries with zero-variance validation
 * - Control accounts reconciliation contracts
 */

import { ExpenseCategory } from './index';

export type GLAccountCategory = 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE';

export type NormalBalance = 'DEBIT' | 'CREDIT';

export type GLAccountSubCategory =
  | 'CASH_AND_BANK'
  | 'ACCOUNTS_RECEIVABLE'
  | 'OTHER_CURRENT_ASSET'
  | 'ACCOUNTS_PAYABLE'
  | 'CUSTOMER_ADVANCE'
  | 'TAX_PAYABLE'
  | 'DEFERRED_REVENUE'
  | 'CONTRIBUTED_CAPITAL'
  | 'RETAINED_EARNINGS'
  | 'OPERATING_REVENUE'
  | 'CONTRA_REVENUE'
  | 'OPERATING_EXPENSE';

export interface GLAccount {
  code: string;               // e.g. '1010', '1020', '1100', '2010', '2020', '3010', '4010', '5010'
  name: string;               // e.g. 'Cash in Hand (Head Office)'
  category: GLAccountCategory;
  subCategory: GLAccountSubCategory;
  normalBalance: NormalBalance;
  description: string;
  isSystem: boolean;          // Protected system accounts cannot be deleted or re-coded
  isActive: boolean;
  mappedEntityId?: string;    // e.g. linked to PaymentAccount.id ('acc-cash', 'acc-meezan')
  expenseCategory?: ExpenseCategory; // for 5000s accounts
}

export type JournalSourceType =
  | 'OPENING_BALANCE'
  | 'INVOICE'
  | 'PAYMENT'
  | 'APPLY_ADVANCE'
  | 'CREDIT_NOTE'
  | 'REFUND'
  | 'REVERSAL'
  | 'EXPENSE_ACCRUAL'
  | 'EXPENSE_PAYMENT'
  | 'EXPENSE_REVERSAL'
  | 'TRANSFER';

export interface GeneralJournalEntryLine {
  id: string;
  accountCode: string;
  accountName: string;
  category: GLAccountCategory;
  debitPaisa: number;
  creditPaisa: number;
  description?: string;
}

export interface GeneralJournalEntry {
  id: string;
  entryNumber: string;         // e.g. 'GJ-2026-0001'
  date: string;                // YYYY-MM-DD
  sourceType: JournalSourceType;
  sourceId: string;            // ID of originating invoice, payment, expense, etc.
  referenceNumber?: string;
  tenantId?: string;
  tenantName?: string;
  memo: string;
  lines: GeneralJournalEntryLine[];
  totalDebitPaisa: number;
  totalCreditPaisa: number;
  isBalanced: boolean;         // totalDebitPaisa === totalCreditPaisa
  postedAt: string;
  actor: string;
}

export interface GeneralLedgerLine {
  id: string;
  journalEntryId: string;
  entryNumber: string;
  date: string;
  accountCode: string;
  opposingAccountNames: string;
  sourceType: JournalSourceType;
  sourceId: string;
  referenceNumber?: string;
  memo: string;
  debitPaisa: number;
  creditPaisa: number;
  netChangePaisa: number;       // relative to normal balance (positive increases normal balance)
  runningBalancePaisa: number;
}

export interface GeneralLedgerAccount {
  account: GLAccount;
  openingBalancePaisa: number;
  totalDebitsPaisa: number;
  totalCreditsPaisa: number;
  closingBalancePaisa: number;
  entries: GeneralLedgerLine[];
}

export interface TrialBalanceItem {
  accountCode: string;
  accountName: string;
  category: GLAccountCategory;
  subCategory: GLAccountSubCategory;
  normalBalance: NormalBalance;
  totalDebitsPaisa: number;
  totalCreditsPaisa: number;
  netDebitPaisa: number;        // debit balance if debit-normal or positive debit side
  netCreditPaisa: number;       // credit balance if credit-normal or positive credit side
  isSystem: boolean;
}

export interface TrialBalanceSummary {
  asOfDate: string;
  items: TrialBalanceItem[];
  totalDebitsPaisa: number;
  totalCreditsPaisa: number;
  variancePaisa: number;        // Math.abs(totalDebitsPaisa - totalCreditsPaisa) === 0
  isBalanced: boolean;
}

export interface GLReconciliationCheck {
  name: string;
  glAccountCode: string;
  glAccountName: string;
  glBalancePaisa: number;
  subLedgerName: string;
  subLedgerBalancePaisa: number;
  discrepancyPaisa: number;     // glBalancePaisa - subLedgerBalancePaisa
  isMatching: boolean;          // discrepancyPaisa === 0
}

export interface GLReconciliationResult {
  isReconciled: boolean;
  reconciledAt: string;
  checks: GLReconciliationCheck[];
  overallDiscrepancyPaisa: number;
}
