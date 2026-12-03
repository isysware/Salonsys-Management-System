/**
 * SalonSys SaaS Platform Portal — Account Ledger & Financial Calculations Engine
 * 
 * Computes:
 * - Account-wise summaries: opening, money-in, money-out, closing balance
 * - Double-entry reconciliation: Closing = Opening + sum(Debits) - sum(Credits)
 * - Portfolio-wide liquid fund aggregations (Bank, Digital Wallets, Cash in Hand)
 * - Pure validation rules for internal fund transfers
 */

import { PlatformState, verifyLedgerReconciliation } from '../selectors';
import { PaymentAccount, AccountLedgerEntry, AccountType } from '../types';
import { addPaisa, subtractPaisa, formatPKR } from './money';

export interface AccountSummary {
  account: PaymentAccount;
  openingBalancePaisa: number;
  totalMoneyInPaisa: number;
  totalMoneyOutPaisa: number;
  netMovementPaisa: number;
  closingBalancePaisa: number;
  isReconciled: boolean;
  discrepancyPaisa: number;
  entriesCount: number;
}

export interface PortfolioAccountsSummary {
  totalLiquidPaisa: number;
  bankTotalPaisa: number;
  walletTotalPaisa: number;
  cashTotalPaisa: number;
  totalMoneyInPaisa: number;
  totalMoneyOutPaisa: number;
  activeAccountsCount: number;
  totalAccountsCount: number;
  isAllReconciled: boolean;
  accountSummaries: Record<string, AccountSummary>;
}

export interface TransferValidationResult {
  isValid: boolean;
  error?: string;
}

/**
 * Calculates financial metrics and reconciliation for an individual payment account.
 */
export function calculateAccountSummary(
  state: PlatformState,
  accountId: string,
  options?: { startDate?: string; endDate?: string }
): AccountSummary {
  const account = (state.accounts || []).find((a) => a.id === accountId);
  if (!account) {
    throw new Error(`[Account Engine] Payment account not found: ${accountId}`);
  }

  let entries = (state.accountLedgerEntries || []).filter((e) => e.accountId === accountId);

  if (options?.startDate) {
    entries = entries.filter((e) => e.postedAt >= options.startDate!);
  }
  if (options?.endDate) {
    entries = entries.filter((e) => e.postedAt <= options.endDate!);
  }

  const totalMoneyInPaisa = entries
    .filter((e) => e.type === 'DEBIT')
    .reduce((sum, e) => addPaisa(sum, e.amountPaisa), 0);

  const totalMoneyOutPaisa = entries
    .filter((e) => e.type === 'CREDIT')
    .reduce((sum, e) => addPaisa(sum, e.amountPaisa), 0);

  const netMovementPaisa = subtractPaisa(totalMoneyInPaisa, totalMoneyOutPaisa);
  const closingBalancePaisa = addPaisa(account.openingBalancePaisa, netMovementPaisa);
  const discrepancyPaisa = Math.abs(account.balancePaisa - closingBalancePaisa);
  const isReconciled = discrepancyPaisa === 0;

  return {
    account,
    openingBalancePaisa: account.openingBalancePaisa,
    totalMoneyInPaisa,
    totalMoneyOutPaisa,
    netMovementPaisa,
    closingBalancePaisa,
    isReconciled,
    discrepancyPaisa,
    entriesCount: entries.length,
  };
}

/**
 * Calculates consolidated portfolio liquid funds and account summaries.
 */
export function calculateAllAccountsSummary(state: PlatformState): PortfolioAccountsSummary {
  const accounts = state.accounts || [];
  let totalLiquidPaisa = 0;
  let bankTotalPaisa = 0;
  let walletTotalPaisa = 0;
  let cashTotalPaisa = 0;
  let totalMoneyInPaisa = 0;
  let totalMoneyOutPaisa = 0;
  let activeAccountsCount = 0;

  const accountSummaries: Record<string, AccountSummary> = {};
  let isAllReconciled = true;

  for (const acc of accounts) {
    const summary = calculateAccountSummary(state, acc.id);
    accountSummaries[acc.id] = summary;

    if (!summary.isReconciled) {
      isAllReconciled = false;
    }

    if (acc.isActive) {
      activeAccountsCount += 1;
      totalLiquidPaisa = addPaisa(totalLiquidPaisa, acc.balancePaisa);

      if (acc.type === 'BANK') {
        bankTotalPaisa = addPaisa(bankTotalPaisa, acc.balancePaisa);
      } else if (acc.type === 'JAZZCASH' || acc.type === 'EASYPAISA') {
        walletTotalPaisa = addPaisa(walletTotalPaisa, acc.balancePaisa);
      } else if (acc.type === 'CASH') {
        cashTotalPaisa = addPaisa(cashTotalPaisa, acc.balancePaisa);
      }
    }

    totalMoneyInPaisa = addPaisa(totalMoneyInPaisa, summary.totalMoneyInPaisa);
    totalMoneyOutPaisa = addPaisa(totalMoneyOutPaisa, summary.totalMoneyOutPaisa);
  }

  const ledgerVerification = verifyLedgerReconciliation(state);
  if (!ledgerVerification.isReconciled) {
    isAllReconciled = false;
  }

  return {
    totalLiquidPaisa,
    bankTotalPaisa,
    walletTotalPaisa,
    cashTotalPaisa,
    totalMoneyInPaisa,
    totalMoneyOutPaisa,
    activeAccountsCount,
    totalAccountsCount: accounts.length,
    isAllReconciled,
    accountSummaries,
  };
}

/**
 * Validates an internal account-to-account transfer.
 */
export function validateFundTransfer(
  state: PlatformState,
  fromAccountId: string,
  toAccountId: string,
  amountPaisa: number,
  reason: string
): TransferValidationResult {
  if (!fromAccountId || !toAccountId) {
    return { isValid: false, error: 'Both source and destination accounts are required.' };
  }

  if (fromAccountId === toAccountId) {
    return { isValid: false, error: 'Source and destination accounts must be different.' };
  }

  if (amountPaisa <= 0) {
    return { isValid: false, error: 'Transfer amount must be strictly greater than PKR 0.00.' };
  }

  const fromAcc = state.accounts?.find((a) => a.id === fromAccountId);
  const toAcc = state.accounts?.find((a) => a.id === toAccountId);

  if (!fromAcc) {
    return { isValid: false, error: 'Source account not found.' };
  }
  if (!toAcc) {
    return { isValid: false, error: 'Destination account not found.' };
  }

  if (!fromAcc.isActive) {
    return { isValid: false, error: `Source account '${fromAcc.name}' is inactive.` };
  }
  if (!toAcc.isActive) {
    return { isValid: false, error: `Destination account '${toAcc.name}' is inactive.` };
  }

  if (fromAcc.balancePaisa < amountPaisa) {
    return {
      isValid: false,
      error: `Insufficient funds in ${fromAcc.name}. Available balance is ${formatPKR(fromAcc.balancePaisa)}.`,
    };
  }

  if (!reason || reason.trim().length < 3) {
    return { isValid: false, error: 'A transfer description/reason of at least 3 characters is mandatory.' };
  }

  return { isValid: true };
}

/**
 * Returns human-readable label for an account type.
 */
export function getAccountTypeLabel(type: AccountType): string {
  switch (type) {
    case 'BANK':
      return 'Bank Account';
    case 'CASH':
      return 'Cash in Hand';
    case 'JAZZCASH':
      return 'JazzCash Merchant';
    case 'EASYPAISA':
      return 'EasyPaisa Business';
    case 'CLEARING':
      return 'Payment Gateway Clearing';
    default:
      return 'Other Account';
  }
}

/**
 * Returns styling classes for account badges.
 */
export function getAccountTypeBadge(type: AccountType): {
  bg: string;
  text: string;
  border: string;
} {
  switch (type) {
    case 'BANK':
      return { bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200' };
    case 'CASH':
      return { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200' };
    case 'JAZZCASH':
      return { bg: 'bg-rose-50', text: 'text-rose-700', border: 'border-rose-200' };
    case 'EASYPAISA':
      return { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200' };
    case 'CLEARING':
      return { bg: 'bg-purple-50', text: 'text-purple-700', border: 'border-purple-200' };
    default:
      return { bg: 'bg-slate-50', text: 'text-slate-700', border: 'border-slate-200' };
  }
}
