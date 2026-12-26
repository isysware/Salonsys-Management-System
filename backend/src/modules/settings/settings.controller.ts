import type { Request, Response, NextFunction } from 'express';
import { SetupFeeRecognitionPolicy, type PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { UnauthorizedError } from '../../lib/errors.js';
import {
  getSystemSettings,
  resetSystemSettings,
  updateSystemSettings,
} from './settings.service.js';

const UpdateSettingsSchema = z
  .object({
    companyProfile: z
      .object({
        legalName: z.string().trim().min(2).max(160).optional(),
        tradeName: z.string().trim().min(2).max(120).optional(),
        supportEmail: z.string().trim().email().max(255).optional(),
        operatingPortal: z.string().trim().min(2).max(160).optional(),
        jurisdiction: z.string().trim().max(160).optional(),
        country: z.string().trim().max(80).optional(),
        phone: z.string().trim().max(32).optional(),
        website: z.string().trim().max(255).optional(),
        logoUrl: z.string().trim().max(500).optional(),
        taxNumberNTN: z.string().trim().max(64).optional(),
        registrationNumberSTRN: z.string().trim().max(64).optional(),
        isVerifiedCorporate: z.boolean().optional(),
      })
      .strict()
      .optional(),
    regional: z
      .object({
        currency: z.literal('PKR').optional(),
        currencySymbol: z.literal('PKR').optional(),
        timezone: z.string().trim().min(2).max(64).optional(),
        dateFormat: z.enum(['YYYY-MM-DD', 'DD/MM/YYYY', 'MMM DD, YYYY']).optional(),
        timeFormat: z.enum(['12h', '24h']).optional(),
        fiscalYearStartMonth: z.number().int().min(1).max(12).optional(),
      })
      .strict()
      .optional(),
    taxAndDiscounts: z
      .object({
        defaultTaxRatePercent: z.number().min(0).max(100).optional(),
        isTaxInclusiveDefault: z.boolean().optional(),
        taxLabel: z.string().trim().min(2).max(160).optional(),
        maxDiscountPercentAllowed: z.number().min(0).max(100).optional(),
        requireDiscountJustification: z.boolean().optional(),
      })
      .strict()
      .optional(),
    billingDefaults: z
      .object({
        gracePeriodDays: z.number().int().min(0).max(60).optional(),
        invoiceLeadDays: z.number().int().min(1).max(60).optional(),
        autoRenewDefault: z.boolean().optional(),
        allowPartialPayments: z.boolean().optional(),
        sendRenewalReminderDaysBefore: z.array(z.number().int().min(0).max(60)).max(10).optional(),
        defaultPaymentTermsDays: z.number().int().min(0).max(90).optional(),
        setupFeeOneTimePolicy: z.boolean().optional(),
      })
      .strict()
      .optional(),
    invoicePreferences: z
      .object({
        invoicePrefix: z.string().trim().min(1).max(16).optional(),
        receiptPrefix: z.string().trim().min(1).max(16).optional(),
        creditNotePrefix: z.string().trim().min(1).max(16).optional(),
        refundPrefix: z.string().trim().min(1).max(16).optional(),
        defaultNotes: z.string().trim().max(1000).optional(),
        paymentInstructions: z.string().trim().max(1000).optional(),
        showBankDetailsOnInvoices: z.boolean().optional(),
        footerNote: z.string().trim().max(500).optional(),
      })
      .strict()
      .optional(),
    paymentPreferences: z
      .object({
        preferredMethods: z
          .array(z.enum(['CASH', 'BANK_TRANSFER', 'JAZZCASH', 'EASYPAISA', 'GATEWAY', 'CHEQUE']))
          .min(1)
          .optional(),
        requireProofUploadForBankTransfer: z.boolean().optional(),
        autoApproveVerifiedProofs: z.boolean().optional(),
      })
      .strict()
      .optional(),
    defaultReceivingAccountId: z.string().uuid().nullable().optional(),
    setupFeeRecognitionPolicy: z.nativeEnum(SetupFeeRecognitionPolicy).optional(),
    expectedVersion: z.number().int().min(1).optional(),
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

const ResetSettingsSchema = z
  .object({
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

export function createSettingsController(prisma: PrismaClient) {
  return {
    getSettings: async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const settings = await getSystemSettings(prisma);
        res.status(200).json({ success: true, data: { settings } });
      } catch (err) {
        next(err);
      }
    },

    updateSettings: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const body = UpdateSettingsSchema.parse(req.body);
        const settings = await updateSystemSettings(prisma, req.auth, body);
        res.status(200).json({ success: true, data: { settings } });
      } catch (err) {
        next(err);
      }
    },

    resetSettings: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const body = ResetSettingsSchema.parse(req.body ?? {});
        const settings = await resetSystemSettings(prisma, req.auth, body.reason);
        res.status(200).json({ success: true, data: { settings } });
      } catch (err) {
        next(err);
      }
    },
  };
}
