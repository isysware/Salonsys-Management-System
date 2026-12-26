/**
 * SalonSys SaaS Platform Portal — Company Expenses Calculation Engine
 *
 * Implements pure financial calculations, category metadata, validation rules,
 * and accrual vs cash-outflow vs unpaid liabilities reconciliation.
 *
 * Accounting Invariants:
 * 1. Accrual Recognition: Expenses with status 'APPROVED', 'PARTIALLY_PAID', or 'PAID'
 *    represent recognized operating expenses for SaaS P&L accounting.
 * 2. Cash Outflow (Disbursements): Cash leaves company asset accounts only when paid,
 *    reducing account balance by exact payment amount and creating a CREDIT ledger entry.
 * 3. Accounts Payable / Liabilities: The unpaid portion of approved expenses represents
 *    short-term operating debt until settled.
 * 4. Drafts & Reversals: Draft expenses do not affect P&L or cash. Reversed expenses
 *    unwind any cash disbursed via offsetting DEBIT ledger entries, keeping ledgers 100% reconciled.
 */

import {
  CompanyExpense,
  ExpenseCategory,
  ExpenseStatus,
  PaymentAccount,
  DateRangeFilter,
} from '../types';
import { addPaisa, subtractPaisa, assertSafePaisa } from './money';

export interface ExpenseCategoryMeta {
  category: ExpenseCategory;
  label: string;
  description: string;
  colorHex: string;
  badgeClass: string;
}

export const EXPENSE_CATEGORIES: ExpenseCategoryMeta[] = [
  {
    category: 'HOSTING',
    label: 'Cloud Hosting & Infrastructure',
    description: 'Server clusters, database hosting, SSD storage, SSL & backups',
    colorHex: '#7C3AED',
    badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
  },
  {
    category: 'SMS_GATEWAY',
    label: 'SMS Gateway & OTPs',
    description: 'Automated appointment reminders, OTP verification, branded sender IDs',
    colorHex: '#059669',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  {
    category: 'MARKETING',
    label: 'Growth & Digital Marketing',
    description: 'Social media ads, search marketing, campaign collateral & branding',
    colorHex: '#D97706',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  {
    category: 'SALARIES',
    label: 'Staff Payroll & Compensation',
    description: 'Engineering, customer support, sales, and administrative payroll',
    colorHex: '#2563EB',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  {
    category: 'OFFICE_RENT',
    label: 'Office Rent & Utilities',
    description: 'Office lease, electricity, high-speed fiber internet, and facilities',
    colorHex: '#9D2558',
    badgeClass: 'bg-rose-50 text-[#9D2558] border-rose-200',
  },
  {
    category: 'SOFTWARE_TOOLS',
    label: 'Software SaaS Licenses & Tools',
    description: 'GitHub, Figma, Google Workspace, monitoring, and error tracking licenses',
    colorHex: '#0891B2',
    badgeClass: 'bg-cyan-50 text-cyan-700 border-cyan-200',
  },
  {
    category: 'LEGAL_COMPLIANCE',
    label: 'Legal, Audit & Compliance',
    description: 'Corporate filing fees, tax consulting, accounting audit, licensing',
    colorHex: '#475569',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
  },
  {
    category: 'HARDWARE_EQUIPMENT',
    label: 'Hardware & Office Equipment',
    description: 'Laptops, networking equipment, biometric devices, test hardware',
    colorHex: '#4F46E5',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  {
    category: 'MISC',
    label: 'Miscellaneous Operations',
    description: 'Pantry supplies, courier, petty cash expenses, and bank charges',
    colorHex: '#64748B',
    badgeClass: 'bg-slate-50 text-slate-600 border-slate-200',
  },
];

export function getExpenseCategoryMeta(category: ExpenseCategory): ExpenseCategoryMeta {
  const found = EXPENSE_CATEGORIES.find((c) => c.category === category);
  if (found) return found;
  return {
    category,
    label: category.replace(/_/g, ' '),
    description: 'Operational expense',
    colorHex: '#64748B',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  };
}

export function getExpenseStatusBadge(status?: ExpenseStatus): {
  label: string;
  badgeClass: string;
  description: string;
} {
  const effectiveStatus = status || 'PAID';
  switch (effectiveStatus) {
    case 'PAID':
      return {
        label: 'PAID IN FULL',
        badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        description: 'Cash disbursed from asset account',
      };
    case 'PARTIALLY_PAID':
      return {
        label: 'PARTIALLY PAID',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
        description: 'Partially settled; balance remaining',
      };
    case 'APPROVED':
      return {
        label: 'APPROVED / UNPAID',
        badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
        description: 'Accrued liability awaiting payment',
      };
    case 'DRAFT':
      return {
        label: 'DRAFT',
        badgeClass: 'bg-slate-100 text-slate-600 border-slate-300',
        description: 'Unposted draft; no financial impact',
      };
    case 'REVERSED':
      return {
        label: 'REVERSED',
        badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
        description: 'Expense cancelled & funds restored',
      };
    case 'CANCELLED':
      return {
        label: 'CANCELLED',
        badgeClass: 'bg-slate-100 text-slate-500 border-slate-200',
        description: 'Draft discarded without financial effect',
      };
    default:
      return {
        label: effectiveStatus,
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
        description: '',
      };
  }
}

export interface CategorySummaryItem {
  category: ExpenseCategory;
  label: string;
  count: number;
  amountPaisa: number;
  paidPaisa: number;
  unpaidPaisa: number;
  percentage: number;
  badgeClass: string;
  colorHex: string;
}

export interface AccountDisbursementItem {
  accountId: string;
  accountName: string;
  paidPaisa: number;
  count: number;
}

export interface ExpenseSummary {
  // P&L Accrual (Recognized expenses incurred: APPROVED + PARTIALLY_PAID + PAID)
  totalRecognizedPaisa: number;
  // Cash Outflows (Cash disbursed from liquid accounts)
  totalPaidPaisa: number;
  // Balance Sheet Accrued Liabilities (Approved unpaid portions)
  totalUnpaidLiabilityPaisa: number;
  // Staged drafts (not recognized)
  totalDraftPaisa: number;
  // Reversed/voided expenses
  totalReversedPaisa: number;

  // Counts
  totalCount: number;
  paidCount: number;
  partiallyPaidCount: number;
  unpaidCount: number;
  draftCount: number;
  reversedCount: number;

  // Categorical Breakdowns
  byCategory: CategorySummaryItem[];
  // Account Outflows
  byAccount: AccountDisbursementItem[];
}

/**
 * Computes comprehensive expense metrics across recognition, payments, and liabilities.
 */
export function calculateExpenseSummary(
  expenses: CompanyExpense[],
  accounts: PaymentAccount[] = [],
  dateRange?: DateRangeFilter
): ExpenseSummary {
  // 1. Filter by date if provided
  let filtered = expenses;
  if (dateRange?.startDate) {
    filtered = filtered.filter((e) => e.expenseDate >= dateRange.startDate!);
  }
  if (dateRange?.endDate) {
    filtered = filtered.filter((e) => e.expenseDate <= dateRange.endDate!);
  }

  let totalRecognizedPaisa = 0;
  let totalPaidPaisa = 0;
  let totalUnpaidLiabilityPaisa = 0;
  let totalDraftPaisa = 0;
  let totalReversedPaisa = 0;

  let paidCount = 0;
  let partiallyPaidCount = 0;
  let unpaidCount = 0;
  let draftCount = 0;
  let reversedCount = 0;

  const categoryMap: Partial<Record<ExpenseCategory, {
    count: number;
    amountPaisa: number;
    paidPaisa: number;
    unpaidPaisa: number;
  }>> = {};

  const accountMap: Record<string, { paidPaisa: number; count: number }> = {};

  for (const exp of filtered) {
    const status: ExpenseStatus = exp.status || 'PAID';
    const amount = exp.amountPaisa;
    const paid = exp.paidAmountPaisa !== undefined
      ? exp.paidAmountPaisa
      : (status === 'PAID' ? amount : 0);
    const unpaid = status === 'PAID'
      ? 0
      : (status === 'REVERSED' || status === 'DRAFT' || status === 'CANCELLED'
          ? 0
          : Math.max(0, subtractPaisa(amount, paid)));

    // Categorize by status
    if (status === 'DRAFT') {
      draftCount++;
      totalDraftPaisa = addPaisa(totalDraftPaisa, amount);
    } else if (status === 'REVERSED') {
      reversedCount++;
      totalReversedPaisa = addPaisa(totalReversedPaisa, amount);
    } else {
      // Incurred / Recognized Operating Expense
      totalRecognizedPaisa = addPaisa(totalRecognizedPaisa, amount);
      totalPaidPaisa = addPaisa(totalPaidPaisa, paid);
      totalUnpaidLiabilityPaisa = addPaisa(totalUnpaidLiabilityPaisa, unpaid);

      if (status === 'PAID') {
        paidCount++;
      } else if (status === 'PARTIALLY_PAID') {
        partiallyPaidCount++;
      } else if (status === 'APPROVED') {
        unpaidCount++;
      }

      // Aggregate Category metrics (recognized only)
      if (!categoryMap[exp.category]) {
        categoryMap[exp.category] = { count: 0, amountPaisa: 0, paidPaisa: 0, unpaidPaisa: 0 };
      }
      const c = categoryMap[exp.category]!;
      c.count++;
      c.amountPaisa = addPaisa(c.amountPaisa, amount);
      c.paidPaisa = addPaisa(c.paidPaisa, paid);
      c.unpaidPaisa = addPaisa(c.unpaidPaisa, unpaid);

      // Aggregate Account Disbursements
      if (paid > 0 && exp.accountId) {
        if (!accountMap[exp.accountId]) {
          accountMap[exp.accountId] = { paidPaisa: 0, count: 0 };
        }
        accountMap[exp.accountId].paidPaisa = addPaisa(accountMap[exp.accountId].paidPaisa, paid);
        accountMap[exp.accountId].count++;
      }
    }
  }

  // Format byCategory array
  const byCategory: CategorySummaryItem[] = Object.keys(categoryMap).map((key) => {
    const cat = key as ExpenseCategory;
    const meta = getExpenseCategoryMeta(cat);
    const data = categoryMap[cat]!;
    const percentage = totalRecognizedPaisa > 0
      ? Math.round((data.amountPaisa / totalRecognizedPaisa) * 100)
      : 0;

    return {
      category: cat,
      label: meta.label,
      count: data.count,
      amountPaisa: data.amountPaisa,
      paidPaisa: data.paidPaisa,
      unpaidPaisa: data.unpaidPaisa,
      percentage,
      badgeClass: meta.badgeClass,
      colorHex: meta.colorHex,
    };
  }).sort((a, b) => b.amountPaisa - a.amountPaisa);

  // Format byAccount array
  const byAccount: AccountDisbursementItem[] = Object.keys(accountMap).map((accId) => {
    const foundAcc = accounts.find((a) => a.id === accId);
    return {
      accountId: accId,
      accountName: foundAcc ? `${foundAcc.name} (${foundAcc.bankName || foundAcc.type})` : accId,
      paidPaisa: accountMap[accId].paidPaisa,
      count: accountMap[accId].count,
    };
  }).sort((a, b) => b.paidPaisa - a.paidPaisa);

  return {
    totalRecognizedPaisa,
    totalPaidPaisa,
    totalUnpaidLiabilityPaisa,
    totalDraftPaisa,
    totalReversedPaisa,
    totalCount: filtered.length,
    paidCount,
    partiallyPaidCount,
    unpaidCount,
    draftCount,
    reversedCount,
    byCategory,
    byAccount,
  };
}

/**
 * Validates expense input parameters before staging or recording.
 */
export function validateExpenseInput(params: {
  amountPaisa: number;
  payee: string;
  category: ExpenseCategory;
  description: string;
  expenseDate: string;
}): { isValid: boolean; error?: string } {
  if (params.amountPaisa <= 0) {
    return { isValid: false, error: 'Expense amount must be strictly greater than 0.' };
  }
  assertSafePaisa(params.amountPaisa, 'Expense amountPaisa');

  if (!params.payee || params.payee.trim().length === 0) {
    return { isValid: false, error: 'Payee / Vendor name is required.' };
  }

  if (!params.description || params.description.trim().length < 3) {
    return { isValid: false, error: 'Description must be at least 3 characters long.' };
  }

  if (!params.expenseDate || !/^\d{4}-\d{2}-\d{2}$/.test(params.expenseDate)) {
    return { isValid: false, error: 'Valid expense date in YYYY-MM-DD format is required.' };
  }

  return { isValid: true };
}

/**
 * Validates an expense payment against an asset account.
 */
export function validateExpensePayment(
  expense: CompanyExpense,
  account: PaymentAccount,
  paymentAmountPaisa: number
): { isValid: boolean; error?: string } {
  if (paymentAmountPaisa <= 0) {
    return { isValid: false, error: 'Payment amount must be strictly positive.' };
  }
  assertSafePaisa(paymentAmountPaisa, 'Payment amountPaisa');

  if (!account.isActive) {
    return { isValid: false, error: `Account '${account.name}' is inactive and cannot disburse funds.` };
  }

  if (account.balancePaisa < paymentAmountPaisa) {
    return {
      isValid: false,
      error: `Account '${account.name}' has insufficient liquid balance (${account.balancePaisa} paisa) for payment of ${paymentAmountPaisa} paisa.`,
    };
  }

  const alreadyPaid = expense.paidAmountPaisa || 0;
  const remainingDue = Math.max(0, subtractPaisa(expense.amountPaisa, alreadyPaid));

  if (paymentAmountPaisa > remainingDue) {
    return {
      isValid: false,
      error: `Payment amount (${paymentAmountPaisa} paisa) exceeds remaining balance due (${remainingDue} paisa).`,
    };
  }

  return { isValid: true };
}

/**
 * Validates reversal of an expense.
 */
export function validateExpenseReversal(
  expense: CompanyExpense,
  reason: string
): { isValid: boolean; error?: string } {
  if (expense.status === 'REVERSED') {
    return { isValid: false, error: 'Expense is already reversed.' };
  }
  if (!reason || reason.trim().length < 5) {
    return { isValid: false, error: 'Reversal reason must be at least 5 characters long for audit compliance.' };
  }
  return { isValid: true };
}
