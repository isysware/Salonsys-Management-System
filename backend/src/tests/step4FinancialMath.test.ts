import { describe, expect, it } from 'vitest';
import {
  calculateNextRenewalPeriod,
} from '../lib/dates.js';
import {
  calculateTaxExclusiveBigInt,
  calculateTaxInclusiveBigInt,
  prorateDailyBigInt,
} from '../lib/money.js';
import {
  computeFirstInvoiceBreakdown,
  computeRenewalInvoiceBreakdown,
  computeSetupFirstBreakdown,
} from '../modules/billing/financialMath.js';
import {
  detectAllowedProofMimeType,
  sanitizeProofFilename,
} from '../modules/collections/proofStorage.service.js';

describe('Step 4 Financial Math, Tax, Renewal & Proof Binary Validation', () => {
  it('computes exact first invoice totals with separate setup vs subscription tax and discounts', () => {
    const basicZeroTax = computeFirstInvoiceBreakdown({
      planCode: 'BASIC',
      planName: 'Basic Plan',
      planVersionId: 'v1',
      catalogSetupFeePaisa: 500000n,
      catalogMonthlyPricePaisa: 270000n,
      catalogAnnualPricePaisa: 3240000n,
      agreedSetupFeePaisa: 500000n,
      agreedMonthlyPricePaisa: 270000n,
      setupFeeWaived: false,
      extraBranchesCount: 0,
      extraBranchUnitPricePaisa: 0n,
      billingCycle: 'MONTHLY',
      billingAnchorType: 'ANNIVERSARY',
      startDate: '2026-11-01',
      periodEnd: '2026-12-01',
      issueDate: '2026-11-01',
      dueDate: '2026-11-01',
      taxRatePercent: 0,
      isTaxInclusive: false,
      actorName: 'Root Admin',
    });
    expect(basicZeroTax.grossTotalPaisa).toBe(770000n);

    // Standard with 16% exclusive tax + 1 extra branch + setup waiver
    const stdWithTax = computeFirstInvoiceBreakdown({
      planCode: 'STANDARD',
      planName: 'Standard Plan',
      planVersionId: 'v1',
      catalogSetupFeePaisa: 750000n,
      catalogMonthlyPricePaisa: 550000n,
      catalogAnnualPricePaisa: 6600000n,
      agreedSetupFeePaisa: 750000n,
      agreedMonthlyPricePaisa: 550000n,
      setupFeeWaived: true,
      extraBranchesCount: 1,
      extraBranchUnitPricePaisa: 150000n,
      billingCycle: 'MONTHLY',
      billingAnchorType: 'ANNIVERSARY',
      startDate: '2026-11-01',
      periodEnd: '2026-12-01',
      issueDate: '2026-11-01',
      dueDate: '2026-11-01',
      taxRatePercent: 16,
      isTaxInclusive: false,
      actorName: 'Root Admin',
    });
    expect(stdWithTax.netSetupFeePaisa).toBe(0n);
    expect(stdWithTax.extraBranchesPaisa).toBe(150000n);
    expect(stdWithTax.subscriptionTaxPaisa).toBe(88000n + 24000n);
    expect(stdWithTax.grossTotalPaisa).toBe(700000n + 112000n);

    // Mid-month Calendar alignment proration: 16 active days of 30-day November
    const midMonthProration = prorateDailyBigInt(550000n, 16, 30);
    expect(midMonthProration).toBe(293333n);

    // Inclusive vs Exclusive BigInt tax
    expect(calculateTaxExclusiveBigInt(550000n, 16)).toEqual({
      taxAmountPaisa: 88000n,
      grossAmountPaisa: 638000n,
    });
    expect(calculateTaxInclusiveBigInt(638000n, 16)).toEqual({
      netAmountPaisa: 550000n,
      taxAmountPaisa: 88000n,
    });
  });

  it('reconciles SETUP_FIRST allocation across tax-bearing invoices without tax orphan drift', () => {
    // Setup 7,500 + 16% tax (8,700) + Monthly 5,500 + 16% tax (6,380) = 15,080 PKR (1,508,000 paisa)
    const lines = [
      { purpose: 'SETUP_FEE' as const, subtotalPaisa: 750000n, discountPaisa: 0n, taxPaisa: 120000n },
      { purpose: 'SUBSCRIPTION' as const, subtotalPaisa: 550000n, discountPaisa: 0n, taxPaisa: 88000n },
    ];

    const partial = computeSetupFirstBreakdown({
      invoiceLines: lines,
      creditNotes: [],
      isTaxInclusive: false,
      setupFeeSettledPaisa: 0n,
      subscriptionSettledPaisa: 0n,
      outstandingPaisa: 1508000n,
      allocationAmountPaisa: 1000000n,
    });
    expect(partial.setupFeePaisa).toBe(870000n);
    expect(partial.subscriptionPaisa).toBe(130000n);
    expect(partial.setupFeePaisa + partial.subscriptionPaisa).toBe(1000000n);
    expect(partial.setupFeeNetPaisa).toBe(750000n);
    expect(partial.setupTaxPaisa).toBe(120000n);
    expect(partial.subscriptionNetPaisa).toBe(112068n);
    expect(partial.subscriptionTaxPaisa).toBe(17932n);
    expect(
      partial.setupFeeNetPaisa + partial.setupTaxPaisa + partial.subscriptionNetPaisa + partial.subscriptionTaxPaisa
    ).toBe(1000000n);

    const finalSlice = computeSetupFirstBreakdown({
      invoiceLines: lines,
      creditNotes: [],
      isTaxInclusive: false,
      setupFeeSettledPaisa: partial.setupFeePaisa,
      subscriptionSettledPaisa: partial.subscriptionPaisa,
      outstandingPaisa: 508000n,
      allocationAmountPaisa: 508000n,
    });
    expect(finalSlice.setupFeePaisa).toBe(0n);
    expect(finalSlice.subscriptionPaisa).toBe(508000n);
    expect(finalSlice.setupFeeNetPaisa).toBe(0n);
    expect(finalSlice.setupTaxPaisa).toBe(0n);
    expect(finalSlice.subscriptionNetPaisa + finalSlice.subscriptionTaxPaisa).toBe(508000n);
  });

  it('enforces zero setup fee on renewals, preserves month-end anchoring, and validates proof magic bytes', () => {
    const clampedFeb = calculateNextRenewalPeriod({
      currentPeriodStart: '2026-01-31',
      currentPeriodEnd: '2026-02-28',
      billingCycle: 'MONTHLY',
      billingAnchorType: 'ANNIVERSARY',
    });
    expect(clampedFeb.periodStart).toBe('2026-02-28');
    expect(clampedFeb.periodEnd).toBe('2026-03-31');

    const renewal = computeRenewalInvoiceBreakdown({
      tenantId: 't1',
      currentPeriodStart: '2026-11-01',
      currentPeriodEnd: '2026-12-01',
      billingCycle: 'ANNUAL',
      billingAnchorType: 'ANNIVERSARY',
      contractMonthlyPaisa: 750000n,
      customBasePricePaisa: null,
      extraBranches: 2,
      extraBranchUnitPricePaisa: 150000n,
      effectivePlanCode: 'STANDARD',
      effectivePlanName: 'Standard Plan',
      effectivePlanVersionId: 'v1',
      effectivePlanMonthlyPaisa: 550000n,
      effectivePlanAnnualPaisa: 6600000n,
      activeDiscount: {
        discountType: 'PERCENTAGE',
        discountPaisa: 0n,
        percentValue: 10,
        startDate: '2026-11-01',
        endDate: '2026-12-31',
        reason: 'Promo',
      },
      issueDate: '2026-11-25',
      taxRatePercent: 0,
      isTaxInclusive: false,
      actorName: 'Root Admin',
    });

    expect(renewal.lines.some((l) => l.purpose === 'SETUP_FEE')).toBe(false);
    expect(renewal.discountPaisa).toBe(660000n); // 10% of 6,600,000
    expect(renewal.extraBranchesPaisa).toBe(3600000n); // 2 * 150,000 * 12
    expect(renewal.grossTotalPaisa).toBe(6600000n - 660000n + 3600000n);

    // Proof binary inspection rejects SVG/text masquerading as PNG
    const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    const validPdf = Buffer.from('%PDF-1.7\n...');
    const fakePng = Buffer.from('<svg>malicious</svg>');
    expect(detectAllowedProofMimeType(validPng)).toBe('image/png');
    expect(detectAllowedProofMimeType(validPdf)).toBe('application/pdf');
    expect(detectAllowedProofMimeType(fakePng)).toBeNull();
    expect(sanitizeProofFilename('../../evil path/slip?.png')).toBe('slip_.png');
  });
});
