/**
 * SalonSys SaaS Platform Portal — System Settings Configuration Constants
 * 
 * Default enterprise settings for iSysware Technologies (Pvt) Ltd:
 * - Verified company identity and contact coordinates
 * - Sovereign PKR regional localization & date formatting
 * - Standard provincial sales tax policies & discount authorization thresholds
 * - Subscription billing lead times, grace periods, and one-time setup fee policy
 * - Canonical invoice/receipt numbering prefixes and payment instructions
 * - Master payment account settlement preferences
 */

import { CONFIGURED_COMPANY_PROFILE, CompanyProfile } from './companyProfile';
import { PaymentMethod } from '../types';

export interface RegionalSettings {
  currency: 'PKR';
  currencySymbol: 'PKR';
  timezone: string;
  dateFormat: 'YYYY-MM-DD' | 'DD/MM/YYYY' | 'MMM DD, YYYY';
  timeFormat: '12h' | '24h';
  fiscalYearStartMonth: number; // 7 = July (Pakistan fiscal calendar: July 1 to June 30)
}

export interface TaxAndDiscountPolicy {
  defaultTaxRatePercent: number; // 16% standard
  isTaxInclusiveDefault: boolean; // false
  taxLabel: string;
  maxDiscountPercentAllowed: number; // 50%
  requireDiscountJustification: boolean; // true
}

export interface BillingDefaultSettings {
  gracePeriodDays: number; // 3 days default
  invoiceLeadDays: number; // 7 days default
  autoRenewDefault: boolean; // true
  allowPartialPayments: boolean; // true
  sendRenewalReminderDaysBefore: number[]; // [7, 3, 1]
  defaultPaymentTermsDays: number; // 7 days net
  setupFeeOneTimePolicy: boolean; // strictly true (never repeat on renewal)
}

export interface InvoiceStatementPreferences {
  invoicePrefix: string; // 'INV-'
  receiptPrefix: string; // 'REC-'
  creditNotePrefix: string; // 'CN-'
  refundPrefix: string; // 'REF-'
  defaultNotes: string;
  paymentInstructions: string;
  showBankDetailsOnInvoices: boolean;
  footerNote: string;
}

export interface PaymentAccountPreferences {
  defaultReceivingAccountId?: string;
  preferredMethods: PaymentMethod[];
  requireProofUploadForBankTransfer: boolean;
  autoApproveVerifiedProofs: boolean;
}

export interface SystemSettings {
  companyProfile: CompanyProfile;
  regional: RegionalSettings;
  taxAndDiscounts: TaxAndDiscountPolicy;
  billingDefaults: BillingDefaultSettings;
  invoicePreferences: InvoiceStatementPreferences;
  paymentPreferences: PaymentAccountPreferences;
}

export const DEFAULT_SYSTEM_SETTINGS: SystemSettings = {
  companyProfile: {
    ...CONFIGURED_COMPANY_PROFILE,
    phone: '+92 51 8892300',
    website: 'https://salonsys.pk',
    logoUrl: '',
    taxNumberNTN: '',
    registrationNumberSTRN: '',
    isVerifiedCorporate: false,
  },
  regional: {
    currency: 'PKR',
    currencySymbol: 'PKR',
    timezone: 'Asia/Karachi',
    dateFormat: 'YYYY-MM-DD',
    timeFormat: '12h',
    fiscalYearStartMonth: 7, // July
  },
  taxAndDiscounts: {
    defaultTaxRatePercent: 16,
    isTaxInclusiveDefault: false,
    taxLabel: 'PRA / Provincial Services Sales Tax (16%)',
    maxDiscountPercentAllowed: 50,
    requireDiscountJustification: true,
  },
  billingDefaults: {
    gracePeriodDays: 3,
    invoiceLeadDays: 7,
    autoRenewDefault: true,
    allowPartialPayments: true,
    sendRenewalReminderDaysBefore: [7, 3, 1],
    defaultPaymentTermsDays: 7,
    setupFeeOneTimePolicy: true,
  },
  invoicePreferences: {
    invoicePrefix: 'INV-',
    receiptPrefix: 'REC-',
    creditNotePrefix: 'CN-',
    refundPrefix: 'REF-',
    defaultNotes: 'Thank you for partnering with SalonSys SaaS by iSysware. For enterprise billing inquiries, contact billing@salonsys.pk.',
    paymentInstructions: 'Please transfer subscription dues to the verified company bank accounts listed above and submit deposit reference proof via the client portal.',
    showBankDetailsOnInvoices: true,
    footerNote: 'This is an official system-generated document compliant with Pakistan sales tax regulations.',
  },
  paymentPreferences: {
    defaultReceivingAccountId: 'acc-bank-01',
    preferredMethods: ['BANK_TRANSFER', 'JAZZCASH', 'EASYPAISA', 'CASH'],
    requireProofUploadForBankTransfer: true,
    autoApproveVerifiedProofs: false,
  },
};
