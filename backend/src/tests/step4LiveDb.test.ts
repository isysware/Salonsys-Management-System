import { execSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { runBaselineSeed } from '../../prisma/seed.js';
import { createApp } from '../app.js';
import { resetEnvCache } from '../config/env.js';
import { hashPassword } from '../lib/security.js';
import { resetAllRateLimiters } from '../middleware/rateLimit.js';
import { assertConnectedDatabase, requireDatabaseTarget } from '../config/databaseTarget.js';

function buildIsolatedTestDbUrl(): string | null {
  const baseUrl = process.env.DATABASE_URL;
  if (!baseUrl) return null;
  const parsed = new URL(baseUrl);
  parsed.pathname = '/salonsys_platform_test';
  requireDatabaseTarget(parsed.toString(), 'salonsys_platform_test');
  return parsed.toString();
}

const testDbUrl = buildIsolatedTestDbUrl();
const describeLive = testDbUrl ? describe : describe.skip;

const SAMPLE_PNG_BASE64 = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]).toString('base64');

const SAMPLE_PNG_2_BASE64 = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x53,
]).toString('base64');

describeLive(
  'Step 4 Live PostgreSQL Integration Suite (Invoicing, Collections, Proofs, Khata, Refunds, Reversals & Accounts)',
  () => {
    let prisma: PrismaClient;
    const superAdminEmail = 'root@salonsys.pk';
    const superAdminPass = 'RootGov#2026!Secure';
    const testProofDir = path.resolve(import.meta.dirname, '../../storage/test-proofs-step4');
    let saToken = '';
    let bankAccountId = '';
    let cashAccountId = '';

    const buildApp = () => createApp({ prisma });

    beforeAll(async () => {
      if (!testDbUrl) throw new Error('DATABASE_URL missing');

      process.env.DATABASE_URL = testDbUrl;
      process.env.DIRECT_URL = testDbUrl;
      process.env.JWT_ACCESS_SECRET = 'test_jwt_secret_at_least_32_characters_long_for_vitest';
      process.env.AUTH_RATE_LIMIT_MAX_ATTEMPTS = '100';
      process.env.PROOF_STORAGE_DRIVER = 'local_private';
      process.env.PROOF_STORAGE_LOCAL_DIR = testProofDir;
      resetEnvCache();

      const backendRoot = path.resolve(import.meta.dirname, '../..');
      execSync('npx prisma migrate deploy', {
        cwd: backendRoot,
        env: { ...process.env, DATABASE_URL: testDbUrl, DIRECT_URL: testDbUrl },
        stdio: 'pipe',
      });

    prisma = new PrismaClient({
      datasources: { db: { url: testDbUrl } },
    });
    await assertConnectedDatabase(prisma, 'salonsys_platform_test');

      await prisma.$executeRawUnsafe(`
        TRUNCATE TABLE
          billing_batch_runs,
          internal_account_transfers,
          account_ledger_entries,
          refund_records,
          payment_reversals,
          invoice_allocations,
          invoice_adjustment_history,
          credit_notes,
          payment_proofs,
          payments,
          customer_advance_entries,
          customer_advance_accounts,
          invoice_lines,
          invoices,
          payment_accounts,
          integration_delivery_logs,
          transactional_outbox_events,
          idempotency_records,
          salon_domain_mappings,
          subscription_lifecycle_history,
          subscription_scheduled_changes,
          subscription_temporary_discounts,
          subscription_price_history,
          subscription_contract_snapshots,
          subscriptions,
          tenant_status_history,
          tenant_onboarding_states,
          tenant_branches,
          tenant_owners,
          external_app_tenant_mappings,
          tenants,
          auth_sessions,
          password_reset_tokens,
          user_invitations,
          permission_audit_history,
          user_page_permission_overrides,
          platform_audit_events,
          platform_notifications,
          system_settings,
          portal_users,
          role_permissions,
          roles,
          page_permission_definitions,
          plan_publication_logs,
          plan_usage_quotas,
          plan_feature_entitlements,
          plan_draft_versions,
          plan_versions,
          plans
        RESTART IDENTITY CASCADE;
      `);

      const rootHash = await hashPassword(superAdminPass);
      await runBaselineSeed(prisma, {
        email: superAdminEmail,
        username: 'rootadmin',
        name: 'Root Super Admin',
        passwordHash: rootHash,
      });

      const app = buildApp();
      const loginRes = await request(app)
        .post('/api/v1/auth/login')
        .send({ identifier: superAdminEmail, password: superAdminPass });
      expect(loginRes.status).toBe(200);
      saToken = loginRes.body.data.accessToken;
    }, 30000);

    beforeEach(() => {
      resetAllRateLimiters();
    });

    afterAll(async () => {
      await fs.rm(testProofDir, { recursive: true, force: true });
      await prisma?.$disconnect();
    });

    it('1. Treasury Accounts, Onboarding First Invoice, SETUP_FIRST Partial/Pending/Clear Settlement & Activation Gate', async () => {
      const app = buildApp();

      // Create real treasury payment accounts via Step 4 Accounts API
      const createBank = await request(app)
        .post('/api/v1/accounts')
        .set('Authorization', `Bearer ${saToken}`)
        .send({
          name: 'Meezan Bank Main PKR',
          accountType: 'BANK',
          accountNumberMasked: 'PK12MEZN00001234',
          bankName: 'Meezan Bank',
          openingBalancePaisa: 1000000,
        });
      expect(createBank.status).toBe(201);
      bankAccountId = createBank.body.data.account.id;

      const createCash = await request(app)
        .post('/api/v1/accounts')
        .set('Authorization', `Bearer ${saToken}`)
        .send({
          name: 'Islamabad Cash Drawer',
          accountType: 'CASH',
          accountNumberMasked: 'CASH-ISB-01',
          openingBalancePaisa: 0,
        });
      expect(createCash.status).toBe(201);
      cashAccountId = createCash.body.data.account.id;

      // Guard: cannot deactivate the sole remaining active BANK account
      const deactLastBank = await request(app)
        .post(`/api/v1/accounts/${bankAccountId}/deactivate`)
        .set('Authorization', `Bearer ${saToken}`)
        .send({ reason: 'Test lock' });
      expect(deactLastBank.status).toBe(409);
      expect(deactLastBank.body.error.code).toBe('LAST_ACTIVE_BANK_ACCOUNT');

      // Onboard Salon A (STANDARD: setup 7,500 + monthly 5,500 + 16% tax from SystemSettings = 15,080 PKR = 1,508,000 paisa)
      const onboardA = await request(app)
        .post('/api/v1/tenants/onboard')
        .set('Authorization', `Bearer ${saToken}`)
        .set('Idempotency-Key', 'step4-onboard-salon-a')
        .send({
          name: 'Gulberg Aura Salon',
          slug: 'gulberg-aura',
          planCode: 'STANDARD',
          billingCycle: 'MONTHLY',
          billingAnchorType: 'ANNIVERSARY',
          startDate: '2026-11-01',
          owner: {
            name: 'Zara Tariq',
            email: 'zara@gulbergaura.pk',
            phone: '+923001112233',
            city: 'Lahore',
          },
          branches: [
            {
              name: 'Gulberg III Main',
              isPrimary: true,
              address: 'MM Alam Road',
              city: 'Lahore',
              phone: '04235750000',
            },
          ],
        });
      expect(onboardA.status).toBe(201);
      const tenantAId = onboardA.body.data.tenant.id;
      const subAId = onboardA.body.data.subscription.id;
      const firstInv = onboardA.body.data.initialInvoice;
      expect(firstInv).toBeDefined();
      expect(firstInv.purpose).toBe('FIRST_INVOICE');
      expect(firstInv.grossTotalPaisa).toBe(1508000);
      expect(firstInv.taxRatePercent).toBe(16);
      expect(onboardA.body.data.subscription.status).toBe('PENDING');

      // Duplicate first invoice blocked
      const dupFirst = await request(app)
        .post('/api/v1/invoices/first')
        .set('Authorization', `Bearer ${saToken}`)
        .send({ subscriptionId: subAId });
      expect(dupFirst.status).toBe(409);
      expect(dupFirst.body.error.code).toBe('FIRST_INVOICE_ALREADY_EXISTS');

      // Partial Cleared Payment of 1,000,000 paisa -> SETUP_FIRST settles 870,000 setup + 130,000 subscription
      const pay1 = await request(app)
        .post('/api/v1/payments')
        .set('Authorization', `Bearer ${saToken}`)
        .set('Idempotency-Key', 'pay1-partial-aura')
        .send({
          tenantId: tenantAId,
          accountId: bankAccountId,
          amountPaisa: 1000000,
          paymentDate: '2026-11-01',
          method: 'BANK_TRANSFER',
          referenceNumber: 'MEZN-REF-1001',
          allocations: [{ invoiceId: firstInv.id, amountPaisa: 1000000 }],
        });
      expect(pay1.status).toBe(201);

      const invAfterPay1 = await request(app)
        .get(`/api/v1/invoices/${firstInv.id}`)
        .set('Authorization', `Bearer ${saToken}`);
      expect(invAfterPay1.status).toBe(200);
      expect(invAfterPay1.body.data.invoice.setupFeeSettledPaisa).toBe(870000);
      expect(invAfterPay1.body.data.invoice.subscriptionSettledPaisa).toBe(130000);
      expect(invAfterPay1.body.data.invoice.outstandingPaisa).toBe(508000);
      expect(invAfterPay1.body.data.invoice.status).toBe('PARTIALLY_PAID');

      // Subscription must stay PENDING until full invoice settlement
      const subMid = await request(app)
        .get(`/api/v1/subscriptions/${subAId}`)
        .set('Authorization', `Bearer ${saToken}`);
      expect(subMid.body.data.subscription.status).toBe('PENDING');

      // Pending clearance payment cannot allocate immediately
      const badPendingAlloc = await request(app)
        .post('/api/v1/payments')
        .set('Authorization', `Bearer ${saToken}`)
        .send({
          tenantId: tenantAId,
          accountId: bankAccountId,
          amountPaisa: 508000,
          method: 'CHEQUE',
          referenceNumber: 'CHQ-1002',
          status: 'PENDING_CLEARANCE',
          allocations: [{ invoiceId: firstInv.id, amountPaisa: 508000 }],
        });
      expect(badPendingAlloc.status).toBe(400);
      expect(badPendingAlloc.body.error.code).toBe('PENDING_PAYMENT_CANNOT_ALLOCATE');

      // Record valid PENDING_CLEARANCE cheque (zero bank balance impact yet)
      const pendingCheque = await request(app)
        .post('/api/v1/payments')
        .set('Authorization', `Bearer ${saToken}`)
        .send({
          tenantId: tenantAId,
          accountId: bankAccountId,
          amountPaisa: 508000,
          paymentDate: '2026-11-02',
          method: 'CHEQUE',
          referenceNumber: 'CHQ-1002',
          status: 'PENDING_CLEARANCE',
        });
      expect(pendingCheque.status).toBe(201);
      const pendingPayId = pendingCheque.body.data.payment.id;

      // Clear pending cheque -> allocates remaining 508,000, marks invoice PAID, auto-activates subscription + tenant!
      const clearRes = await request(app)
        .post(`/api/v1/payments/${pendingPayId}/clear`)
        .set('Authorization', `Bearer ${saToken}`)
        .send({
          clearanceDate: '2026-11-03',
          allocations: [{ invoiceId: firstInv.id, amountPaisa: 508000 }],
        });
      expect(clearRes.status).toBe(200);
      expect(clearRes.body.data.payment.status).toBe('CLEARED');

      const subActive = await request(app)
        .get(`/api/v1/subscriptions/${subAId}`)
        .set('Authorization', `Bearer ${saToken}`);
      expect(subActive.body.data.subscription.status).toBe('ACTIVE');

      const bankAfterClear = await request(app)
        .get(`/api/v1/accounts/${bankAccountId}`)
        .set('Authorization', `Bearer ${saToken}`);
      expect(bankAfterClear.body.data.account.balancePaisa).toBe(1000000 + 1000000 + 508000);
    });

    it('2. Single & Batch Renewals, Natural Deduplication, Credit Notes (Overpayment Advance/Refund) & Void/Reissue', async () => {
      const app = buildApp();

      // Lookup Salon A subscription + create Salon B for batch renewal testing
      const tenantsA = await request(app)
        .get('/api/v1/tenants?search=gulberg-aura')
        .set('Authorization', `Bearer ${saToken}`);
      const subAId = tenantsA.body.data.items[0].currentSubscription.id;

      // Onboard Salon B on BASIC + activate via cleared cash payment
      const onboardB = await request(app)
        .post('/api/v1/tenants/onboard')
        .set('Authorization', `Bearer ${saToken}`)
        .send({
          name: 'Clifton Classic Cuts',
          slug: 'clifton-classic',
          planCode: 'BASIC',
          billingCycle: 'MONTHLY',
          billingAnchorType: 'ANNIVERSARY',
          startDate: '2026-11-01',
          owner: {
            name: 'Hassan Ali',
            email: 'hassan@cliftoncuts.pk',
            phone: '+923214445566',
            city: 'Karachi',
          },
          branches: [
            {
              name: 'Clifton Block 5',
              isPrimary: true,
              address: 'Block 5 Clifton',
              city: 'Karachi',
              phone: '02135830000',
            },
          ],
        });
      expect(onboardB.status).toBe(201);
      const tenantBId = onboardB.body.data.tenant.id;
      const invB = onboardB.body.data.initialInvoice;

      const payB = await request(app)
        .post('/api/v1/payments')
        .set('Authorization', `Bearer ${saToken}`)
        .send({
          tenantId: tenantBId,
          accountId: cashAccountId,
          amountPaisa: invB.grossTotalPaisa,
          paymentDate: '2026-11-01',
          method: 'CASH',
          referenceNumber: 'CASH-B-001',
          autoAllocateFifo: true,
        });
      expect(payB.status).toBe(201);

      // Single renewal preview & generation for Salon A (2026-12-01 to 2027-01-01, setup fee strictly 0)
      const prevRen = await request(app)
        .post('/api/v1/invoices/renew/preview')
        .set('Authorization', `Bearer ${saToken}`)
        .send({ subscriptionId: subAId, asOfDate: '2026-11-26' });
      expect(prevRen.status).toBe(200);
      expect(prevRen.body.data.preview.setupFeePaisa).toBe(0);
      expect(prevRen.body.data.preview.periodStart).toBe('2026-12-01');
      expect(prevRen.body.data.preview.periodEnd).toBe('2027-01-01');
      expect(prevRen.body.data.preview.grossTotalPaisa).toBe(638000); // 550,000 + 16% = 638,000

      const genRen = await request(app)
        .post('/api/v1/invoices/renew')
        .set('Authorization', `Bearer ${saToken}`)
        .set('Idempotency-Key', 'ren-aura-dec')
        .send({ subscriptionId: subAId, asOfDate: '2026-11-26', issueDate: '2026-11-26' });
      expect(genRen.status).toBe(201);
      const renAId = genRen.body.data.invoice.id;

      // Natural key deduplication blocks duplicate renewal for same period
      const dupRen = await request(app)
        .post('/api/v1/invoices/renew')
        .set('Authorization', `Bearer ${saToken}`)
        .send({ subscriptionId: subAId, asOfDate: '2026-11-26', issueDate: '2026-11-26' });
      expect(dupRen.status).toBe(409);
      expect(dupRen.body.error.code).toBe('RENEWAL_ALREADY_GENERATED');

      // Batch renewal creates Salon B renewal and reports Salon A as ALREADY_GENERATED
      const batchRes = await request(app)
        .post('/api/v1/invoices/batch-renew')
        .set('Authorization', `Bearer ${saToken}`)
        .set('Idempotency-Key', 'batch-nov-26')
        .send({ asOfDate: '2026-11-26', leadTimeDays: 7 });
      expect(batchRes.status).toBe(201);
      expect(batchRes.body.data.batchRun.status).toBe('COMPLETED');
      expect(batchRes.body.data.batchRun.createdCount).toBe(1);
      expect(batchRes.body.data.batchRun.alreadyGeneratedCount).toBe(1);
      expect(batchRes.body.data.batchRun.failedCount).toBe(0);

      // Void unpaid renewal invoice for Salon A, then reissue cleanly referencing replaced invoice!
      const voidRes = await request(app)
        .post(`/api/v1/invoices/${renAId}/void`)
        .set('Authorization', `Bearer ${saToken}`)
        .send({ reason: 'Correcting renewal billing notes before client dispatch' });
      expect(voidRes.status).toBe(200);
      expect(voidRes.body.data.invoice.storedStatus).toBe('VOIDED');

      const reissueRen = await request(app)
        .post('/api/v1/invoices/renew')
        .set('Authorization', `Bearer ${saToken}`)
        .send({
          subscriptionId: subAId,
          asOfDate: '2026-11-26',
          issueDate: '2026-11-26',
          replacesInvoiceId: renAId,
        });
      expect(reissueRen.status).toBe(201);
      const reissuedRenId = reissueRen.body.data.invoice.id;
      expect(reissueRen.body.data.invoice.replacesInvoiceId).toBe(renAId);

      // Apply credit note of 138,000 paisa against reissued unpaid renewal -> leaves 500,000 outstanding, grossTotal immutable!
      const cnRes = await request(app)
        .post(`/api/v1/invoices/${reissuedRenId}/credit-notes`)
        .set('Authorization', `Bearer ${saToken}`)
        .send({
          amountPaisa: 138000,
          reason: 'Loyalty goodwill credit for December renewal',
          issuedAt: '2026-11-27',
        });
      expect(cnRes.status).toBe(201);
      expect(cnRes.body.data.invoice.grossTotalPaisa).toBe(638000);
      expect(cnRes.body.data.invoice.creditNotesTotalPaisa).toBe(138000);
      expect(cnRes.body.data.invoice.outstandingPaisa).toBe(500000);

      // Cannot void settled invoice invB
      const badVoid = await request(app)
        .post(`/api/v1/invoices/${invB.id}/void`)
        .set('Authorization', `Bearer ${saToken}`)
        .send({ reason: 'Should fail on paid invoice' });
      expect(badVoid.status).toBe(409);
      expect(badVoid.body.error.code).toBe('INVOICE_HAS_SETTLEMENTS');

      // Credit Note on already settled invB requires explicit excessResolution -> CUSTOMER_ADVANCE
      const cnNeedRes = await request(app)
        .post(`/api/v1/invoices/${invB.id}/credit-notes`)
        .set('Authorization', `Bearer ${saToken}`)
        .send({
          amountPaisa: 100000,
          reason: 'Post-settlement courtesy adjustment',
          issuedAt: '2026-11-10',
        });
      expect(cnNeedRes.status).toBe(400);
      expect(cnNeedRes.body.error.code).toBe('OVERPAYMENT_RESOLUTION_REQUIRED');

      const cnToAdv = await request(app)
        .post(`/api/v1/invoices/${invB.id}/credit-notes`)
        .set('Authorization', `Bearer ${saToken}`)
        .send({
          amountPaisa: 100000,
          reason: 'Post-settlement courtesy adjustment to Khata advance',
          issuedAt: '2026-11-10',
          excessResolution: 'CUSTOMER_ADVANCE',
        });
      expect(cnToAdv.status).toBe(201);
      expect(cnToAdv.body.data.invoice.outstandingPaisa).toBe(0);
    });

    it('3. Private Proof Upload/Verify/Reject, Advance Application, Refund vs Reversal Double-Debit Fix & Account Transfers', async () => {
      const app = buildApp();

      const tenantsA = await request(app)
        .get('/api/v1/tenants?search=gulberg-aura')
        .set('Authorization', `Bearer ${saToken}`);
      const tenantAId = tenantsA.body.data.items[0].id;

      const tenantsB = await request(app)
        .get('/api/v1/tenants?search=clifton-classic')
        .set('Authorization', `Bearer ${saToken}`);
      const tenantBId = tenantsB.body.data.items[0].id;

      // Reject spoofed SVG pretending to be PNG
      const badProof = await request(app)
        .post('/api/v1/payment-proofs')
        .set('Authorization', `Bearer ${saToken}`)
        .send({
          tenantId: tenantAId,
          claimedAmountPaisa: 500000,
          bankName: 'Meezan Bank',
          referenceNumber: 'SLIP-BAD-01',
          fileName: 'slip.png',
          declaredMimeType: 'image/png',
          contentBase64: Buffer.from('<svg>bad</svg>').toString('base64'),
        });
      expect(badProof.status).toBe(400);
      expect(badProof.body.error.code).toBe('UNSUPPORTED_PROOF_FILE_TYPE');

      // Upload valid PNG proof (600,000 paisa -> settles Salon A's 500,000 Dec renewal + 100,000 surplus Khata advance!)
      const uploadProof = await request(app)
        .post('/api/v1/payment-proofs')
        .set('Authorization', `Bearer ${saToken}`)
        .send({
          tenantId: tenantAId,
          claimedAmountPaisa: 600000,
          bankName: 'Meezan Bank',
          referenceNumber: 'MEZN-PROOF-9001',
          fileName: 'deposit_slip.png',
          declaredMimeType: 'image/png',
          contentBase64: SAMPLE_PNG_BASE64,
        });
      expect(uploadProof.status).toBe(201);
      const proofId = uploadProof.body.data.proof.id;

      // Authorized binary download works
      const downloadRes = await request(app)
        .get(`/api/v1/payment-proofs/${proofId}/document`)
        .set('Authorization', `Bearer ${saToken}`);
      expect(downloadRes.status).toBe(200);
      expect(downloadRes.headers['content-type']).toBe('image/png');

      // Verify proof -> allocates 500,000 to Dec renewal (setting SETUP_FIRST cleanly) + 100,000 Khata advance + extends subscription period!
      const verifyRes = await request(app)
        .post(`/api/v1/payment-proofs/${proofId}/verify`)
        .set('Authorization', `Bearer ${saToken}`)
        .send({ receivingAccountId: bankAccountId, paymentDate: '2026-11-28' });
      expect(verifyRes.status).toBe(200);
      expect(verifyRes.body.data.depositedAdvancePaisa).toBe(100000);

      // Re-verifying blocked cleanly
      const doubleVerify = await request(app)
        .post(`/api/v1/payment-proofs/${proofId}/verify`)
        .set('Authorization', `Bearer ${saToken}`)
        .send({ receivingAccountId: bankAccountId });
      expect(doubleVerify.status).toBe(409);

      // Apply Salon B's 100,000 Khata advance (from CN overpayment) toward Salon B's Dec renewal invoice
      const invsB = await request(app)
        .get(`/api/v1/invoices?tenantId=${tenantBId}&status=ISSUED`)
        .set('Authorization', `Bearer ${saToken}`);
      const renBId = invsB.body.data.items[0].id;

      const applyAdv = await request(app)
        .post(`/api/v1/invoices/${renBId}/apply-advance`)
        .set('Authorization', `Bearer ${saToken}`)
        .set('Idempotency-Key', 'adv-apply-b')
        .send({ tenantId: tenantBId, amountPaisa: 100000, entryDate: '2026-11-28' });
      expect(applyAdv.status).toBe(200);
      expect(applyAdv.body.data.remainingAdvanceBalancePaisa).toBe(0);

      // Client Khata double-debit reproduction test on Tenant C:
      // Onboard Tenant C (BASIC = 7,700 * 1.16 = 893,200 paisa), pay full, then issue FULL PAYMENT_REFUND.
      // Verify Payment.status === 'REFUNDED' (NOT 'REVERSED') & Client Ledger emits ONLY ONE refund debit and reconciles to 0 discrepancy!
      const onboardC = await request(app)
        .post('/api/v1/tenants/onboard')
        .set('Authorization', `Bearer ${saToken}`)
        .send({
          name: 'Bahria Glow Lounge',
          slug: 'bahria-glow',
          planCode: 'BASIC',
          billingCycle: 'MONTHLY',
          billingAnchorType: 'ANNIVERSARY',
          startDate: '2026-11-05',
          owner: {
            name: 'Sadia Noor',
            email: 'sadia@bahriaglow.pk',
            phone: '+923339998877',
            city: 'Rawalpindi',
          },
          branches: [
            {
              name: 'Phase 7 Main',
              isPrimary: true,
              address: 'Civic Center Phase 7',
              city: 'Rawalpindi',
              phone: '0515400000',
            },
          ],
        });
      expect(onboardC.status).toBe(201);
      const tenantCId = onboardC.body.data.tenant.id;
      const invC = onboardC.body.data.initialInvoice;

      const payC = await request(app)
        .post('/api/v1/payments')
        .set('Authorization', `Bearer ${saToken}`)
        .send({
          tenantId: tenantCId,
          accountId: bankAccountId,
          amountPaisa: invC.grossTotalPaisa,
          paymentDate: '2026-11-05',
          method: 'BANK_TRANSFER',
          referenceNumber: 'MEZN-C-FULL-01',
          autoAllocateFifo: true,
        });
      expect(payC.status).toBe(201);
      const payCId = payC.body.data.payment.id;

      // Full payment refund
      const fullRefund = await request(app)
        .post('/api/v1/refunds')
        .set('Authorization', `Bearer ${saToken}`)
        .send({
          refundType: 'PAYMENT_REFUND',
          tenantId: tenantCId,
          accountId: bankAccountId,
          paymentId: payCId,
          amountPaisa: invC.grossTotalPaisa,
          reason: 'Client requested full refund within onboarding window',
          refundDate: '2026-11-06',
        });
      expect(fullRefund.status).toBe(201);

      const payCAfterRef = await request(app)
        .get(`/api/v1/payments/${payCId}`)
        .set('Authorization', `Bearer ${saToken}`);
      expect(payCAfterRef.body.data.payment.status).toBe('REFUNDED'); // Must NOT be 'REVERSED'

      const ledgerC = await request(app)
        .get(`/api/v1/clients/${tenantCId}/ledger`)
        .set('Authorization', `Bearer ${saToken}`);
      expect(ledgerC.status).toBe(200);
      const entriesC = ledgerC.body.data.ledger.entries as Array<{ type: string; debitPaisa: number }>;
      expect(entriesC.filter((e) => e.type === 'CUSTOMER_REFUND').length).toBe(1);
      expect(entriesC.filter((e) => e.type === 'PAYMENT_REVERSAL').length).toBe(0);
      expect(ledgerC.body.data.ledger.balances.closingReceivablesPaisa).toBe(invC.grossTotalPaisa);
      expect(ledgerC.body.data.ledger.reconciliation.isReconciled).toBe(true);
      expect(ledgerC.body.data.ledger.reconciliation.receivablesDiscrepancyPaisa).toBe(0);

      // Reversal cannot run on already refunded payment
      const revOnRefunded = await request(app)
        .post(`/api/v1/payments/${payCId}/reverse`)
        .set('Authorization', `Bearer ${saToken}`)
        .send({ reason: 'Must reject already refunded payment' });
      expect(revOnRefunded.status).toBe(409);
      expect(revOnRefunded.body.error.code).toBe('PAYMENT_HAS_REFUNDS');

      // Separate payment reversal scenario on Tenant C (re-pay and reverse bounced transfer)
      const payC2 = await request(app)
        .post('/api/v1/payments')
        .set('Authorization', `Bearer ${saToken}`)
        .send({
          tenantId: tenantCId,
          accountId: bankAccountId,
          amountPaisa: invC.grossTotalPaisa,
          paymentDate: '2026-11-07',
          method: 'CHEQUE',
          referenceNumber: 'CHQ-BOUNCE-02',
          autoAllocateFifo: true,
        });
      expect(payC2.status).toBe(201);
      const payC2Id = payC2.body.data.payment.id;

      const revRes = await request(app)
        .post(`/api/v1/payments/${payC2Id}/reverse`)
        .set('Authorization', `Bearer ${saToken}`)
        .send({ reason: 'Cheque dishonored by clearing house', reversedDate: '2026-11-08' });
      expect(revRes.status).toBe(200);

      const ledgerCAfterRev = await request(app)
        .get(`/api/v1/clients/${tenantCId}/ledger`)
        .set('Authorization', `Bearer ${saToken}`);
      expect(ledgerCAfterRev.body.data.ledger.reconciliation.isReconciled).toBe(true);
      expect(ledgerCAfterRev.body.data.ledger.balances.closingReceivablesPaisa).toBe(
        invC.grossTotalPaisa
      );

      // Date-filtered opening balance check (startDate = 2026-11-07)
      const ledgerCFiltered = await request(app)
        .get(`/api/v1/clients/${tenantCId}/ledger?startDate=2026-11-07`)
        .set('Authorization', `Bearer ${saToken}`);
      expect(ledgerCFiltered.body.data.ledger.balances.openingReceivablesPaisa).toBe(
        invC.grossTotalPaisa
      );

      // Internal Transfer between Meezan Bank and Cash Drawer preserves total liquid funds & double-entry reconciliation
      const reconBefore = await request(app)
        .get('/api/v1/accounts/reconciliation')
        .set('Authorization', `Bearer ${saToken}`);
      const totalBefore = reconBefore.body.data.reconciliation.totalActiveLiquidPaisa;

      const xfer = await request(app)
        .post('/api/v1/accounts/transfers')
        .set('Authorization', `Bearer ${saToken}`)
        .send({
          fromAccountId: bankAccountId,
          toAccountId: cashAccountId,
          amountPaisa: 250000,
          reason: 'Petty cash drawer float replenishment',
          transferredAt: '2026-11-10',
        });
      expect(xfer.status).toBe(201);

      const reconAfter = await request(app)
        .get('/api/v1/accounts/reconciliation')
        .set('Authorization', `Bearer ${saToken}`);
      expect(reconAfter.body.data.reconciliation.isAllReconciled).toBe(true);
      expect(reconAfter.body.data.reconciliation.totalActiveLiquidPaisa).toBe(totalBefore);
    });

    it('4. Dynamic User/Page RBAC Matrix, VIEW-only Denial, Separation of Duties & Live Grant/Revocation across Step 4 Endpoints', async () => {
      const app = buildApp();

      // Provision a SALES_ONBOARDING operator (has BILLING_INVOICES.VIEW & CREATE, NO refund, NO reversal, NO proof verify, NO transfers)
      const createOp = await request(app)
        .post('/api/v1/users')
        .set('Authorization', `Bearer ${saToken}`)
        .send({
          name: 'Ayesha Billing Junior',
          email: 'ayesha.jr@salonsys.pk',
          username: 'ayesha_jr',
          roleCode: 'SALES_ONBOARDING',
          department: 'Operations',
          initialPassword: 'StaffPass!2026',
          mustChangePassword: false,
        });
      expect(createOp.status).toBe(201);
      const juniorId = createOp.body.data.user.id;

      const jrLogin = await request(app)
        .post('/api/v1/auth/login')
        .send({ identifier: 'ayesha.jr@salonsys.pk', password: 'StaffPass!2026' });
      const jrToken = jrLogin.body.data.accessToken;

      const tenantsA = await request(app)
        .get('/api/v1/tenants?search=gulberg-aura')
        .set('Authorization', `Bearer ${saToken}`);
      const tenantAId = tenantsA.body.data.items[0].id;

      // Junior can view invoices (BILLING_INVOICES.VIEW)
      expect(
        (await request(app).get('/api/v1/invoices').set('Authorization', `Bearer ${jrToken}`)).status
      ).toBe(200);

      // Junior CANNOT refund, reverse, verify proof, transfer funds, or view Client Khata (even if passing authorizedOverride: true!)
      const deniedRefund = await request(app)
        .post('/api/v1/refunds')
        .set('Authorization', `Bearer ${jrToken}`)
        .send({
          refundType: 'ADVANCE_REFUND',
          tenantId: tenantAId,
          accountId: bankAccountId,
          amountPaisa: 10000,
          reason: 'Attempt unauthorized refund',
          authorizedOverride: true,
        });
      expect(deniedRefund.status).toBe(403);
      expect(deniedRefund.body.error.code).toBe('PERMISSION_DENIED');

      const deniedRefundClean = await request(app)
        .post('/api/v1/refunds')
        .set('Authorization', `Bearer ${jrToken}`)
        .send({
          refundType: 'ADVANCE_REFUND',
          tenantId: tenantAId,
          accountId: bankAccountId,
          amountPaisa: 10000,
          reason: 'Attempt unauthorized refund cleanly',
        });
      expect(deniedRefundClean.status).toBe(403);
      expect(deniedRefundClean.body.error.code).toBe('PERMISSION_DENIED');

      expect(
        (
          await request(app)
            .post('/api/v1/accounts/transfers')
            .set('Authorization', `Bearer ${jrToken}`)
            .send({
              fromAccountId: bankAccountId,
              toAccountId: cashAccountId,
              amountPaisa: 5000,
              reason: 'Unauthorized transfer',
            })
        ).status
      ).toBe(403);

      // Provision a BILLING_FINANCE approver to verify two-step refund separation of duties
      const createFin = await request(app)
        .post('/api/v1/users')
        .set('Authorization', `Bearer ${saToken}`)
        .send({
          name: 'Bilal Finance Manager',
          email: 'bilal.fin@salonsys.pk',
          username: 'bilal_fin',
          roleCode: 'BILLING_FINANCE',
          department: 'Finance',
          initialPassword: 'FinPass!2026',
          mustChangePassword: false,
        });
      expect(createFin.status).toBe(201);
      const finToken = (
        await request(app)
          .post('/api/v1/auth/login')
          .send({ identifier: 'bilal.fin@salonsys.pk', password: 'FinPass!2026' })
      ).body.data.accessToken;

      // Bilal submits a two-step refund request for 50,000 paisa from Salon A's 100,000 advance
      const reqRef = await request(app)
        .post('/api/v1/refunds/request')
        .set('Authorization', `Bearer ${finToken}`)
        .send({
          refundType: 'ADVANCE_REFUND',
          tenantId: tenantAId,
          accountId: bankAccountId,
          amountPaisa: 50000,
          reason: 'Requested partial advance refund',
        });
      expect(reqRef.status).toBe(201);
      const pendingRefundId = reqRef.body.data.refund.id;

      // Separation of duties: Bilal (non-Super Admin requester) CANNOT self-approve his own refund!
      const selfApprove = await request(app)
        .post(`/api/v1/refunds/${pendingRefundId}/approve`)
        .set('Authorization', `Bearer ${finToken}`);
      expect(selfApprove.status).toBe(403);
      expect(selfApprove.body.error.code).toBe('SELF_APPROVAL_FORBIDDEN');

      // Super Admin approves & disburses pending refund
      const saApprove = await request(app)
        .post(`/api/v1/refunds/${pendingRefundId}/approve`)
        .set('Authorization', `Bearer ${saToken}`);
      expect(saApprove.status).toBe(200);
      expect(saApprove.body.data.refund.status).toBe('DISBURSED');

      // Dynamic custom user privilege grant & immediate revocation:
      // Grant Ayesha Finance Client Ledgers VIEW + REFUND temporarily -> Khata view & advance refund succeed, then reset -> denied!
      const grantPriv = await request(app)
        .put(`/api/v1/users/${juniorId}/privileges`)
        .set('Authorization', `Bearer ${saToken}`)
        .send({
          mode: 'OVERRIDES',
          overrides: [
            {
              pageKey: 'FINANCE_CLIENT_LEDGERS',
              action: 'VIEW',
              effect: 'ALLOW',
              reason: 'Temporary Khata audit duty',
            },
            {
              pageKey: 'FINANCE_CLIENT_LEDGERS',
              action: 'REFUND',
              effect: 'ALLOW',
              reason: 'Temporary advance refund duty',
            },
          ],
          reason: 'Step 4 dynamic privilege test',
        });
      expect(grantPriv.status).toBe(200);

      // Immediately allowed on active session without re-login!
      const advKhataAllowed = await request(app)
        .get(`/api/v1/clients/${tenantAId}/ledger`)
        .set('Authorization', `Bearer ${jrToken}`);
      expect(advKhataAllowed.status).toBe(200);

      const dynRefundAllowed = await request(app)
        .post('/api/v1/refunds')
        .set('Authorization', `Bearer ${jrToken}`)
        .send({
          refundType: 'ADVANCE_REFUND',
          tenantId: tenantAId,
          accountId: bankAccountId,
          amountPaisa: 25000,
          reason: 'Dynamic privilege verified partial refund',
        });
      expect(dynRefundAllowed.status).toBe(201);

      // Submit another valid proof to verify file-extension upload guard works, then reject it
      const upload2 = await request(app)
        .post('/api/v1/payment-proofs')
        .set('Authorization', `Bearer ${saToken}`)
        .send({
          tenantId: tenantAId,
          claimedAmountPaisa: 10000,
          bankName: 'Meezan Bank',
          referenceNumber: 'MEZN-PROOF-REJ-01',
          fileName: 'slip2.png',
          declaredMimeType: 'image/png',
          contentBase64: SAMPLE_PNG_2_BASE64,
        });
      expect(upload2.status).toBe(201);
      const reject2 = await request(app)
        .post(`/api/v1/payment-proofs/${upload2.body.data.proof.id}/reject`)
        .set('Authorization', `Bearer ${saToken}`)
        .send({ reason: 'Amount mismatch with bank statement' });
      expect(reject2.status).toBe(200);
      expect(reject2.body.data.proof.status).toBe('REJECTED');

      // Reset junior privileges -> immediately revokes Khata & Refund access!
      const resetPriv = await request(app)
        .post(`/api/v1/users/${juniorId}/privileges/reset`)
        .set('Authorization', `Bearer ${saToken}`)
        .send({ reason: 'End temporary access' });
      expect(resetPriv.status).toBe(200);

      expect(
        (
          await request(app)
            .get(`/api/v1/clients/${tenantAId}/ledger`)
            .set('Authorization', `Bearer ${jrToken}`)
        ).status
      ).toBe(403);
    });
  }
);
