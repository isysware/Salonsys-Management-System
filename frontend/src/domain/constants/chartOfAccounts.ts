/**
 * SalonSys SaaS Platform Portal — Standard Chart of Accounts Constants & Mapping
 *
 * Provides the enterprise Chart of Accounts specification:
 * - 1000s: Current Assets (Liquid cash/bank, Accounts Receivable, Vendor Advances)
 * - 2000s: Liabilities (Accounts Payable, Customer Advances, Deferred Revenue, Tax Payable)
 * - 3000s: Equity (Contributed Capital, Retained Earnings, Current Period Result)
 * - 4000s: Revenue (SaaS Subscriptions, Setup Fees, Add-ons, Contra-Revenues)
 * - 5000s: Operating Expenses (Hosting, SMS, Marketing, Salaries, Tools, Compliance, etc.)
 */

import { GLAccount, ExpenseCategory, PaymentAccount } from '../types';

export const STANDARD_CHART_OF_ACCOUNTS: GLAccount[] = [
  // ==========================================================================
  // 1000s: ASSETS (Normal Balance: DEBIT)
  // ==========================================================================
  {
    code: '1010',
    name: 'Cash in Hand (Head Office Cash Drawer)',
    category: 'ASSET',
    subCategory: 'CASH_AND_BANK',
    normalBalance: 'DEBIT',
    description: 'Physical cash held at iSysware head office cash register for manual payments.',
    isSystem: true,
    isActive: true,
    mappedEntityId: 'acc-cash',
  },
  {
    code: '1020',
    name: 'Meezan Bank Operations',
    category: 'ASSET',
    subCategory: 'CASH_AND_BANK',
    normalBalance: 'DEBIT',
    description: 'Primary corporate checking account for operating disbursements and vendor payments.',
    isSystem: true,
    isActive: true,
    mappedEntityId: 'acc-meezan',
  },
  {
    code: '1030',
    name: 'HBL Corporate Collection',
    category: 'ASSET',
    subCategory: 'CASH_AND_BANK',
    normalBalance: 'DEBIT',
    description: 'Main revenue collection bank account for direct customer subscription deposits.',
    isSystem: true,
    isActive: true,
    mappedEntityId: 'acc-hbl',
  },
  {
    code: '1040',
    name: 'JazzCash Merchant Wallet',
    category: 'ASSET',
    subCategory: 'CASH_AND_BANK',
    normalBalance: 'DEBIT',
    description: 'Digital mobile wallet for micro-transactions and instant salon invoice settlements.',
    isSystem: true,
    isActive: true,
    mappedEntityId: 'acc-jazzcash',
  },
  {
    code: '1050',
    name: 'EasyPaisa Business Wallet',
    category: 'ASSET',
    subCategory: 'CASH_AND_BANK',
    normalBalance: 'DEBIT',
    description: 'Digital mobile money account for branch onboarding and instant invoice collections.',
    isSystem: true,
    isActive: true,
    mappedEntityId: 'acc-easypaisa',
  },
  {
    code: '1100',
    name: 'Accounts Receivable — Salon Clients',
    category: 'ASSET',
    subCategory: 'ACCOUNTS_RECEIVABLE',
    normalBalance: 'DEBIT',
    description: 'Control account tracking all outstanding salon tenant subscription and setup dues (Trade Debtors).',
    isSystem: true,
    isActive: true,
  },
  {
    code: '1200',
    name: 'Vendor Advances & Recoverable Claims',
    category: 'ASSET',
    subCategory: 'OTHER_CURRENT_ASSET',
    normalBalance: 'DEBIT',
    description: 'Prepayments to operating vendors, cloud prepayments, and disputed refundable claims.',
    isSystem: true,
    isActive: true,
  },

  // ==========================================================================
  // 2000s: LIABILITIES (Normal Balance: CREDIT)
  // ==========================================================================
  {
    code: '2010',
    name: 'Accounts Payable — Operating Vendors',
    category: 'LIABILITY',
    subCategory: 'ACCOUNTS_PAYABLE',
    normalBalance: 'CREDIT',
    description: 'Control account tracking unpaid approved vendor bills, contractor fees, and operational expenses.',
    isSystem: true,
    isActive: true,
  },
  {
    code: '2020',
    name: 'Customer Advances & Unapplied Khata',
    category: 'LIABILITY',
    subCategory: 'CUSTOMER_ADVANCE',
    normalBalance: 'CREDIT',
    description: 'Unapplied client advance deposits, surplus overpayments, and prepayments held in Khata trust.',
    isSystem: true,
    isActive: true,
  },
  {
    code: '2030',
    name: 'Deferred Subscription Revenue',
    category: 'LIABILITY',
    subCategory: 'DEFERRED_REVENUE',
    normalBalance: 'CREDIT',
    description: 'Unearned portion of prepaid multi-month or annual SaaS subscription contracts.',
    isSystem: true,
    isActive: true,
  },
  {
    code: '2040',
    name: 'Sales Tax & Provincial Tax Payable',
    category: 'LIABILITY',
    subCategory: 'TAX_PAYABLE',
    normalBalance: 'CREDIT',
    description: 'Sales tax and provincial revenue authority withholding tax collected on client billing.',
    isSystem: true,
    isActive: true,
  },

  // ==========================================================================
  // 3000s: EQUITY (Normal Balance: CREDIT)
  // ==========================================================================
  {
    code: '3010',
    name: "Owner's Contributed Capital / Opening Equity",
    category: 'EQUITY',
    subCategory: 'CONTRIBUTED_CAPITAL',
    normalBalance: 'CREDIT',
    description: 'Initial seed capital invested into the SaaS platform and baseline starting funds.',
    isSystem: true,
    isActive: true,
  },
  {
    code: '3020',
    name: 'Retained Earnings',
    category: 'EQUITY',
    subCategory: 'RETAINED_EARNINGS',
    normalBalance: 'CREDIT',
    description: 'Cumulative historical earnings retained in the business across completed financial cycles.',
    isSystem: true,
    isActive: true,
  },

  // ==========================================================================
  // 4000s: REVENUE (Normal Balance: CREDIT)
  // ==========================================================================
  {
    code: '4010',
    name: 'SaaS Subscription Revenue',
    category: 'REVENUE',
    subCategory: 'OPERATING_REVENUE',
    normalBalance: 'CREDIT',
    description: 'Monthly recurring revenue billed for core SalonSys software licensing and tiers.',
    isSystem: true,
    isActive: true,
  },
  {
    code: '4020',
    name: 'Setup & Onboarding Fee Revenue',
    category: 'REVENUE',
    subCategory: 'OPERATING_REVENUE',
    normalBalance: 'CREDIT',
    description: 'One-time onboarding, salon database migration, and staff training services.',
    isSystem: true,
    isActive: true,
  },
  {
    code: '4030',
    name: 'Multi-Branch Add-on Revenue',
    category: 'REVENUE',
    subCategory: 'OPERATING_REVENUE',
    normalBalance: 'CREDIT',
    description: 'Incremental recurring revenue for additional salon branches and locations.',
    isSystem: true,
    isActive: true,
  },
  {
    code: '4080',
    name: 'Commercial Discounts & Waivers',
    category: 'REVENUE',
    subCategory: 'CONTRA_REVENUE',
    normalBalance: 'DEBIT',
    description: 'Promotional onboarding discounts, coupon concessions, and special billing waivers.',
    isSystem: true,
    isActive: true,
  },
  {
    code: '4090',
    name: 'Credit Note Adjustments',
    category: 'REVENUE',
    subCategory: 'CONTRA_REVENUE',
    normalBalance: 'DEBIT',
    description: 'Contra-revenue account recognizing credit note concessions and post-issuance invoice adjustments.',
    isSystem: true,
    isActive: true,
  },
  {
    code: '4095',
    name: 'Sales Returns & Client Refunds',
    category: 'REVENUE',
    subCategory: 'CONTRA_REVENUE',
    normalBalance: 'DEBIT',
    description: 'Contra-revenue account recognizing cash refunds disbursed to clients for billing disputes or cancellations.',
    isSystem: true,
    isActive: true,
  },

  // ==========================================================================
  // 5000s: OPERATING EXPENSES (Normal Balance: DEBIT)
  // ==========================================================================
  {
    code: '5010',
    name: 'Cloud Hosting & High-Availability Infrastructure',
    category: 'EXPENSE',
    subCategory: 'OPERATING_EXPENSE',
    normalBalance: 'DEBIT',
    description: 'AWS / Hetzner servers, Redis clusters, object storage, and automated database backups.',
    isSystem: true,
    isActive: true,
    expenseCategory: 'HOSTING',
  },
  {
    code: '5020',
    name: 'SMS Gateway & OTP Notification Services',
    category: 'EXPENSE',
    subCategory: 'OPERATING_EXPENSE',
    normalBalance: 'DEBIT',
    description: 'Telco SMS gateways, WhatsApp business API credits, and OTP verification delivery.',
    isSystem: true,
    isActive: true,
    expenseCategory: 'SMS_GATEWAY',
  },
  {
    code: '5030',
    name: 'Growth, Branding & Digital Marketing',
    category: 'EXPENSE',
    subCategory: 'OPERATING_EXPENSE',
    normalBalance: 'DEBIT',
    description: 'Google Ads, Meta ads, social media campaigns, expo booths, and merchant outreach.',
    isSystem: true,
    isActive: true,
    expenseCategory: 'MARKETING',
  },
  {
    code: '5040',
    name: 'Staff Payroll & Compensation',
    category: 'EXPENSE',
    subCategory: 'OPERATING_EXPENSE',
    normalBalance: 'DEBIT',
    description: 'Salaries, support engineer wages, health stipends, and performance bonuses.',
    isSystem: true,
    isActive: true,
    expenseCategory: 'SALARIES',
  },
  {
    code: '5050',
    name: 'Office Rent, Utilities & High-Speed Internet',
    category: 'EXPENSE',
    subCategory: 'OPERATING_EXPENSE',
    normalBalance: 'DEBIT',
    description: 'Commercial facility lease, electricity backup UPS/generator fuel, and fiber connectivity.',
    isSystem: true,
    isActive: true,
    expenseCategory: 'OFFICE_RENT',
  },
  {
    code: '5060',
    name: 'Software Tools, Licenses & APM Monitoring',
    category: 'EXPENSE',
    subCategory: 'OPERATING_EXPENSE',
    normalBalance: 'DEBIT',
    description: 'Sentry, GitHub Enterprise, Figma, Google Workspace, and developer tools.',
    isSystem: true,
    isActive: true,
    expenseCategory: 'SOFTWARE_TOOLS',
  },
  {
    code: '5070',
    name: 'Legal, Compliance & Accounting Audit',
    category: 'EXPENSE',
    subCategory: 'OPERATING_EXPENSE',
    normalBalance: 'DEBIT',
    description: 'SECP corporate filing, corporate legal retainer, and annual accounting audit fees.',
    isSystem: true,
    isActive: true,
    expenseCategory: 'LEGAL_COMPLIANCE',
  },
  {
    code: '5080',
    name: 'Hardware, Test Devices & Office Equipment',
    category: 'EXPENSE',
    subCategory: 'OPERATING_EXPENSE',
    normalBalance: 'DEBIT',
    description: 'Thermal receipt printers, barcode scanners, test tablets, and server hardware.',
    isSystem: true,
    isActive: true,
    expenseCategory: 'HARDWARE_EQUIPMENT',
  },
  {
    code: '5090',
    name: 'Miscellaneous Operating & Bank Charges',
    category: 'EXPENSE',
    subCategory: 'OPERATING_EXPENSE',
    normalBalance: 'DEBIT',
    description: 'Bank processing fees, courier dispatch, office supplies, and petty expenses.',
    isSystem: true,
    isActive: true,
    expenseCategory: 'MISC',
  },
];

/**
 * Returns a GL Account by code, searching standard accounts first then custom accounts.
 */
export function getGLAccountByCode(code: string, customAccounts?: GLAccount[]): GLAccount | undefined {
  const foundInStandard = STANDARD_CHART_OF_ACCOUNTS.find((a) => a.code === code);
  if (foundInStandard) return foundInStandard;
  if (customAccounts) {
    return customAccounts.find((a) => a.code === code);
  }
  return undefined;
}

/**
 * Resolves the appropriate GL Account for a given payment account.
 */
export function getGLAccountForPaymentAccount(
  account: PaymentAccount,
  customAccounts?: GLAccount[]
): GLAccount {
  const allAccounts = [...STANDARD_CHART_OF_ACCOUNTS, ...(customAccounts || [])];
  // 1. Direct mappedEntityId match
  const mapped = allAccounts.find((a) => a.mappedEntityId === account.id);
  if (mapped) return mapped;

  // 2. Type based mapping fallback
  if (account.type === 'CASH') {
    const cashAcc = allAccounts.find((a) => a.code === '1010');
    if (cashAcc) return cashAcc;
  }
  if (account.type === 'JAZZCASH') {
    const jcAcc = allAccounts.find((a) => a.code === '1040');
    if (jcAcc) return jcAcc;
  }
  if (account.type === 'EASYPAISA') {
    const epAcc = allAccounts.find((a) => a.code === '1050');
    if (epAcc) return epAcc;
  }

  // 3. Fallback to general bank account
  const bankAcc = allAccounts.find((a) => a.code === '1020') || allAccounts.find((a) => a.category === 'ASSET' && a.subCategory === 'CASH_AND_BANK');
  if (bankAcc) return bankAcc;

  // 4. Default to first asset
  return STANDARD_CHART_OF_ACCOUNTS[0];
}

/**
 * Resolves the GL Account for an expense category.
 */
export function getGLAccountForExpenseCategory(
  category: ExpenseCategory,
  customAccounts?: GLAccount[]
): GLAccount {
  const allAccounts = [...STANDARD_CHART_OF_ACCOUNTS, ...(customAccounts || [])];
  const matched = allAccounts.find((a) => a.expenseCategory === category);
  if (matched) return matched;
  // Fallback to Misc
  const misc = allAccounts.find((a) => a.code === '5090');
  if (misc) return misc;
  return STANDARD_CHART_OF_ACCOUNTS[STANDARD_CHART_OF_ACCOUNTS.length - 1];
}

export const GL_CATEGORY_META = {
  ASSET: {
    label: 'Assets',
    codeRange: '1000 – 1999',
    badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    normalBalance: 'DEBIT' as const,
  },
  LIABILITY: {
    label: 'Liabilities',
    codeRange: '2000 – 2999',
    badgeColor: 'bg-amber-50 text-amber-700 border-amber-200',
    normalBalance: 'CREDIT' as const,
  },
  EQUITY: {
    label: 'Equity',
    codeRange: '3000 – 3999',
    badgeColor: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    normalBalance: 'CREDIT' as const,
  },
  REVENUE: {
    label: 'Revenue',
    codeRange: '4000 – 4999',
    badgeColor: 'bg-teal-50 text-teal-700 border-teal-200',
    normalBalance: 'CREDIT' as const,
  },
  EXPENSE: {
    label: 'Expenses',
    codeRange: '5000 – 5999',
    badgeColor: 'bg-rose-50 text-rose-700 border-rose-200',
    normalBalance: 'DEBIT' as const,
  },
};
