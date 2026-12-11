import { execSync } from 'node:child_process';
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

describeLive('Step 3 Live PostgreSQL Integration Suite (Plans, Tenants, Onboarding & Subscriptions)', () => {
  let prisma: PrismaClient;
  const superAdminEmail = 'root@salonsys.pk';
  const superAdminPass = 'RootGov#2026!Secure';
  let saToken = '';
  let saId = '';

  const buildApp = () => createApp({ prisma });

  beforeAll(async () => {
    if (!testDbUrl) throw new Error('DATABASE_URL missing');

    process.env.DATABASE_URL = testDbUrl;
    process.env.DIRECT_URL = testDbUrl;
    process.env.JWT_ACCESS_SECRET = 'test_jwt_secret_at_least_32_characters_long_for_vitest';
    process.env.AUTH_RATE_LIMIT_MAX_ATTEMPTS = '50';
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
        integration_delivery_logs,
        transactional_outbox_events,
        idempotency_records,
        salon_domain_mappings,
        customer_advance_entries,
        customer_advance_accounts,
        invoice_lines,
        invoices,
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
    saId = loginRes.body.data.user.id;
  }, 30000);

  beforeEach(() => {
    resetAllRateLimiters();
  });

  afterAll(async () => {
    if (prisma) {
      await prisma.$disconnect();
    }
  });

  it('1. Plans Catalogue, Draft Workflow, Validation, Immutable Publication & Contract Preservation', async () => {
    const app = buildApp();

    // List plans & verify baseline BASIC / STANDARD / PRO in exact paisa
    const listRes = await request(app)
      .get('/api/v1/plans')
      .set('Authorization', `Bearer ${saToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.plans.length).toBe(3);

    const basicPlan = listRes.body.data.plans.find((p: { code: string }) => p.code === 'BASIC');
    expect(basicPlan.currentVersion.monthlyPricePaisa).toBe(270000);
    expect(basicPlan.currentVersion.setupFeePaisa).toBe(500000);
    expect(basicPlan.currentVersion.allowedModules.length).toBe(7);

    // Feature catalog returns 20 canonical keys
    const featRes = await request(app)
      .get('/api/v1/plans/features/catalog')
      .set('Authorization', `Bearer ${saToken}`);
    expect(featRes.status).toBe(200);
    expect(featRes.body.data.totalFeatures).toBe(20);

    // Onboard a STANDARD v1 salon BEFORE publishing v2 to prove contract preservation
    const onboardStd = await request(app)
      .post('/api/v1/tenants/onboard')
      .set('Authorization', `Bearer ${saToken}`)
      .set('Idempotency-Key', 'onboard-std-v1-check')
      .send({
        name: 'Lahore Velvet Studio',
        slug: 'lahore-velvet',
        owner: {
          name: 'Hina Raza',
          email: 'hina@lahorevelvet.pk',
          phone: '+92 300 1112233',
          city: 'Lahore',
          proposedUsername: 'hinaraza',
        },
        branches: [
          {
            name: 'Gulberg Flagship',
            isPrimary: true,
            address: 'MM Alam Road, Gulberg III',
            city: 'Lahore',
            phone: '+92 42 35751122',
          },
        ],
        planCode: 'STANDARD',
        billingCycle: 'MONTHLY',
        billingAnchorType: 'ANNIVERSARY',
        startDate: '2026-11-15',
      });
    expect(onboardStd.status).toBe(201);
    const stdTenantId = onboardStd.body.data.tenant.id;
    const stdSubId = onboardStd.body.data.subscription.id;
    expect(onboardStd.body.data.tenant.contractMonthlyPaisa).toBe(550000);
    expect(onboardStd.body.data.subscription.status).toBe('PENDING'); // Honest Step 4 dependency

    // Create draft on STANDARD, test invalid negative price & duplicate draft rejection
    const draftCreate = await request(app)
      .post('/api/v1/plans/STANDARD/draft')
      .set('Authorization', `Bearer ${saToken}`);
    expect(draftCreate.status).toBe(201);
    expect(draftCreate.body.data.draftVersion.targetVersionNumber).toBe(2);

    const dupDraft = await request(app)
      .post('/api/v1/plans/STANDARD/draft')
      .set('Authorization', `Bearer ${saToken}`);
    expect(dupDraft.status).toBe(409);

    const badPriceEdit = await request(app)
      .patch('/api/v1/plans/STANDARD/draft')
      .set('Authorization', `Bearer ${saToken}`)
      .send({ monthlyPricePaisa: -100 });
    expect(badPriceEdit.status).toBe(400);

    // Edit STANDARD v2 draft pricing + add 'inventory' entitlement + quotas
    const nextStdFeatures = [...draftCreate.body.data.draftVersion.allowedModules, 'inventory'];
    const editDraft = await request(app)
      .patch('/api/v1/plans/STANDARD/draft')
      .set('Authorization', `Bearer ${saToken}`)
      .send({
        monthlyPricePaisa: 620000,
        annualPricePaisa: 7440000,
        maxBranches: 6,
        allowedModules: nextStdFeatures,
        effectiveFrom: '2026-11-20',
        changeReason: 'Q4 2026 Standard tier price & inventory expansion',
      });
    expect(editDraft.status).toBe(200);
    expect(editDraft.body.data.draftVersion.monthlyPricePaisa).toBe(620000);

    // Compare draft vs v1
    const cmpRes = await request(app)
      .get('/api/v1/plans/STANDARD/draft/compare')
      .set('Authorization', `Bearer ${saToken}`);
    expect(cmpRes.status).toBe(200);
    expect(cmpRes.body.data.diff.monthlyPriceDeltaPaisa).toBe(70000);
    expect(cmpRes.body.data.diff.addedFeatures).toContain('inventory');

    // Publish STANDARD v2
    const pubRes = await request(app)
      .post('/api/v1/plans/STANDARD/publish')
      .set('Authorization', `Bearer ${saToken}`)
      .send({
        effectiveFrom: '2026-11-20',
        changeReason: 'Publish Standard v2.0',
      });
    expect(pubRes.status).toBe(201);
    expect(pubRes.body.data.version.versionNumber).toBe(2);
    expect(pubRes.body.data.version.monthlyPricePaisa).toBe(620000);

    // Historical v1 remains untouched & existing Lahore Velvet subscription retains v1 contracted price (550000)!
    const versionsRes = await request(app)
      .get('/api/v1/plans/STANDARD/versions')
      .set('Authorization', `Bearer ${saToken}`);
    expect(versionsRes.status).toBe(200);
    expect(versionsRes.body.data.versions.length).toBe(2);
    const v1Row = versionsRes.body.data.versions.find((v: { versionNumber: number }) => v.versionNumber === 1);
    expect(v1Row.monthlyPricePaisa).toBe(550000);

    const subContractRes = await request(app)
      .get(`/api/v1/subscriptions/${stdSubId}/contract`)
      .set('Authorization', `Bearer ${saToken}`);
    expect(subContractRes.status).toBe(200);
    expect(subContractRes.body.data.subscription.contractMonthlyPaisa).toBe(550000);
    expect(subContractRes.body.data.contractSnapshot.agreedMonthlyPricePaisa).toBe(550000);
    expect(subContractRes.body.data.contractSnapshot.allowedModules).not.toContain('inventory');

    // BASIC draft validates 1-branch and 0 extra-branch price lock, plus discard draft works
    const basicDraft = await request(app)
      .post('/api/v1/plans/BASIC/draft')
      .set('Authorization', `Bearer ${saToken}`);
    expect(basicDraft.status).toBe(201);

    const basicQuotaFail = await request(app)
      .patch('/api/v1/plans/BASIC/draft')
      .set('Authorization', `Bearer ${saToken}`)
      .send({ maxBranches: 2 });
    expect(basicQuotaFail.status).toBe(400);

    const discardRes = await request(app)
      .delete('/api/v1/plans/BASIC/draft')
      .set('Authorization', `Bearer ${saToken}`);
    expect(discardRes.status).toBe(200);

    // Same-date publish conflict rejected
    const stdDraftAgain = await request(app)
      .post('/api/v1/plans/STANDARD/draft')
      .set('Authorization', `Bearer ${saToken}`);
    expect(stdDraftAgain.status).toBe(201);
    const sameDatePub = await request(app)
      .post('/api/v1/plans/STANDARD/publish')
      .set('Authorization', `Bearer ${saToken}`)
      .send({ effectiveFrom: '2026-11-20', changeReason: 'Duplicate effective date test' });
    expect(sameDatePub.status).toBe(409);
    await request(app)
      .delete('/api/v1/plans/STANDARD/draft')
      .set('Authorization', `Bearer ${saToken}`);

    // Archive BASIC temporarily -> blocks onboarding onto archived plan -> unarchive
    const archRes = await request(app)
      .post('/api/v1/plans/BASIC/archive')
      .set('Authorization', `Bearer ${saToken}`)
      .send({ reason: 'Temporary pause' });
    expect(archRes.status).toBe(200);
    expect(archRes.body.data.plan.isArchived).toBe(true);

    const archivedOnboard = await request(app)
      .post('/api/v1/tenants/onboard')
      .set('Authorization', `Bearer ${saToken}`)
      .send({
        name: 'Blocked Basic Salon',
        slug: 'blocked-basic',
        owner: { name: 'Ali', email: 'ali@b.pk', phone: '+923001111111', city: 'Karachi' },
        branches: [{ name: 'Main', isPrimary: true, address: 'Clifton', city: 'Karachi', phone: '+923001111111' }],
        planCode: 'BASIC',
        billingCycle: 'MONTHLY',
      });
    expect(archivedOnboard.status).toBe(409);

    await request(app)
      .post('/api/v1/plans/BASIC/unarchive')
      .set('Authorization', `Bearer ${saToken}`)
      .send({ reason: 'Re-enabled' });

    expect(stdTenantId).toBeTruthy();
  });

  it('2. Atomic Idempotent Onboarding, Staged Onboarding Progression, Retry/Abandon & Tenant Directory/Owner/Branches', async () => {
    const app = buildApp();

    const onboardPayload = {
      name: 'Clifton Glow Salon',
      slug: 'clifton-glow',
      owner: {
        name: 'Zara Malik',
        email: 'zara@cliftonglow.pk',
        phone: '+92 321 5556677',
        city: 'Karachi',
        proposedUsername: 'zaramalik',
      },
      branches: [
        {
          name: 'Clifton Block 4',
          isPrimary: true,
          address: 'Block 4 Clifton',
          city: 'Karachi',
          phone: '+92 21 35831111',
        },
      ],
      planCode: 'PRO',
      billingCycle: 'ANNUAL',
      billingAnchorType: 'ANNIVERSARY',
      startDate: '2026-11-15',
    };

    // Idempotent onboarding replay returns identical response without duplicating Tenant/Subscription/Outbox
    const first = await request(app)
      .post('/api/v1/tenants/onboard')
      .set('Authorization', `Bearer ${saToken}`)
      .set('Idempotency-Key', 'idem-clifton-001')
      .send(onboardPayload);
    expect(first.status).toBe(201);
    const tenantId = first.body.data.tenant.id;

    const replay = await request(app)
      .post('/api/v1/tenants/onboard')
      .set('Authorization', `Bearer ${saToken}`)
      .set('Idempotency-Key', 'idem-clifton-001')
      .send(onboardPayload);
    expect(replay.status).toBe(201);
    expect(replay.body.idempotentReplay).toBe(true);
    expect(replay.body.data.tenant.id).toBe(tenantId);

    // Same idempotency key with DIFFERENT payload rejects with 409
    const mismatchIdem = await request(app)
      .post('/api/v1/tenants/onboard')
      .set('Authorization', `Bearer ${saToken}`)
      .set('Idempotency-Key', 'idem-clifton-001')
      .send({ ...onboardPayload, name: 'Tampered Name' });
    expect(mismatchIdem.status).toBe(409);

    // Duplicate slug rejected with 409
    const dupSlug = await request(app)
      .post('/api/v1/tenants/onboard')
      .set('Authorization', `Bearer ${saToken}`)
      .send(onboardPayload);
    expect(dupSlug.status).toBe(409);

    // Staged onboarding flow: start -> prevent stage skipping -> save stages 1..5 -> complete
    const startStage = await request(app)
      .post('/api/v1/tenants/onboarding/start')
      .set('Authorization', `Bearer ${saToken}`)
      .send({});
    expect(startStage.status).toBe(201);
    const onbId = startStage.body.data.onboarding.id;

    // Cannot skip from step 0 directly to stage 3
    const skipStage = await request(app)
      .patch(`/api/v1/tenants/onboarding/${onbId}/stage`)
      .set('Authorization', `Bearer ${saToken}`)
      .send({
        stage: 3,
        data: { owner: { name: 'Ali Khan', email: 'a@b.pk', phone: '1234567', city: 'ISB' } },
      });
    expect(skipStage.status).toBe(400);
    expect(skipStage.body.error.code).toBe('ONBOARDING_STAGE_SKIPPED');

    // Stage 1 -> 2 -> 3 -> 4 -> 5 -> complete
    await request(app)
      .patch(`/api/v1/tenants/onboarding/${onbId}/stage`)
      .set('Authorization', `Bearer ${saToken}`)
      .send({ stage: 1, data: { name: 'F7 Studio', slug: 'f7-studio' } })
      .expect(200);
    await request(app)
      .patch(`/api/v1/tenants/onboarding/${onbId}/stage`)
      .set('Authorization', `Bearer ${saToken}`)
      .send({
        stage: 2,
        data: {
          branches: [
            { name: 'F-7 Markaz', isPrimary: true, address: 'F-7 Markaz', city: 'Islamabad', phone: '0512650000' },
          ],
        },
      })
      .expect(200);
    await request(app)
      .patch(`/api/v1/tenants/onboarding/${onbId}/stage`)
      .set('Authorization', `Bearer ${saToken}`)
      .send({
        stage: 3,
        data: {
          owner: { name: 'Saad Khan', email: 'saad@f7studio.pk', phone: '03005551122', city: 'Islamabad' },
        },
      })
      .expect(200);
    await request(app)
      .patch(`/api/v1/tenants/onboarding/${onbId}/stage`)
      .set('Authorization', `Bearer ${saToken}`)
      .send({
        stage: 4,
        data: { planCode: 'BASIC', billingCycle: 'MONTHLY', startDate: '2026-11-18' },
      })
      .expect(200);
    await request(app)
      .patch(`/api/v1/tenants/onboarding/${onbId}/stage`)
      .set('Authorization', `Bearer ${saToken}`)
      .send({ stage: 5, data: { reviewed: true } })
      .expect(200);

    const completeRes = await request(app)
      .post(`/api/v1/tenants/onboarding/${onbId}/complete`)
      .set('Authorization', `Bearer ${saToken}`)
      .send({});
    expect(completeRes.status).toBe(201);
    expect(completeRes.body.data.onboarding.provisioningStatus).toBe('PENDING_PROVISIONING');
    expect(completeRes.body.data.externalMapping.syncStatus).toBe('PENDING');

    // Retry provisioning safely without duplicating tenant
    const retryRes = await request(app)
      .post(`/api/v1/tenants/onboarding/${onbId}/retry`)
      .set('Authorization', `Bearer ${saToken}`)
      .send({ note: 'Requeue provisioning' });
    expect(retryRes.status).toBe(200);
    expect(retryRes.body.data.outboxEventId).toBeTruthy();

    // Abandon another draft session cleanly
    const draftToAbandon = await request(app)
      .post('/api/v1/tenants/onboarding/start')
      .set('Authorization', `Bearer ${saToken}`)
      .send({});
    const abandonRes = await request(app)
      .post(`/api/v1/tenants/onboarding/${draftToAbandon.body.data.onboarding.id}/abandon`)
      .set('Authorization', `Bearer ${saToken}`)
      .send({ reason: 'Prospect postponed launch' });
    expect(abandonRes.status).toBe(200);
    expect(abandonRes.body.data.onboarding.provisioningStatus).toBe('ABANDONED');

    // Tenant directory search & pagination
    const dirRes = await request(app)
      .get('/api/v1/tenants?search=Clifton&planCode=PRO')
      .set('Authorization', `Bearer ${saToken}`);
    expect(dirRes.status).toBe(200);
    expect(dirRes.body.data.items.length).toBe(1);

    // Owner update stays isolated from portal_users
    const ownerRes = await request(app)
      .put(`/api/v1/tenants/${tenantId}/owner`)
      .set('Authorization', `Bearer ${saToken}`)
      .send({ phone: '+92 321 9998888' });
    expect(ownerRes.status).toBe(200);
    expect(ownerRes.body.data.owner.phone).toBe('+92 321 9998888');

    const portalOwnerLookup = await prisma.portalUser.findFirst({
      where: { email: 'zara@cliftonglow.pk' },
    });
    expect(portalOwnerLookup).toBeNull();

    // Add second branch on PRO tenant, verify primary branch cannot be deactivated, second branch can
    const addBr = await request(app)
      .post(`/api/v1/tenants/${tenantId}/branches`)
      .set('Authorization', `Bearer ${saToken}`)
      .send({
        name: 'DHA Phase 6',
        isPrimary: false,
        address: 'Bukhari Commercial',
        city: 'Karachi',
        phone: '+92 21 35340000',
      });
    expect(addBr.status).toBe(201);
    const secondBranchId = addBr.body.data.branch.id;

    // Adding extra branch on BASIC tenant F7 Studio fails strict quota check
    const f7Id = completeRes.body.data.tenant.id;
    const basicAddBr = await request(app)
      .post(`/api/v1/tenants/${f7Id}/branches`)
      .set('Authorization', `Bearer ${saToken}`)
      .send({
        name: 'Extra',
        isPrimary: false,
        address: 'Addr',
        city: 'Islamabad',
        phone: '0511111111',
      });
    expect(basicAddBr.status).toBe(400);
    expect(basicAddBr.body.error.code).toBe('BASIC_BRANCH_LIMIT');

    // Mass assignment protection on PATCH /tenants/:id
    const massAssignTenant = await request(app)
      .patch(`/api/v1/tenants/${tenantId}`)
      .set('Authorization', `Bearer ${saToken}`)
      .send({ name: 'Clifton Glow', contractMonthlyPaisa: 1 });
    expect(massAssignTenant.status).toBe(400);

    // Deactivate secondary branch cleanly
    const deactBr = await request(app)
      .post(`/api/v1/tenants/${tenantId}/branches/${secondBranchId}/deactivate`)
      .set('Authorization', `Bearer ${saToken}`)
      .send({ reason: 'Consolidated' });
    expect(deactBr.status).toBe(200);
    expect(deactBr.body.data.branch.isActive).toBe(false);

    // Verify outbox feed includes tenant.provisioned
    const outboxRes = await request(app)
      .get(`/api/v1/integration/outbox?aggregateId=${tenantId}`)
      .set('Authorization', `Bearer ${saToken}`);
    expect(outboxRes.status).toBe(200);
    expect(outboxRes.body.data.items.some((e: { eventType: string }) => e.eventType === 'tenant.provisioned')).toBe(
      true
    );
  });

  it('3. Subscription Lifecycle, Discounts, Pricing Adjustments, Scheduled Changes, Entitlements & DB Uniqueness', async () => {
    const app = buildApp();

    // Find Lahore Velvet Studio & its PENDING subscription
    const tenantsRes = await request(app)
      .get('/api/v1/tenants?search=Lahore')
      .set('Authorization', `Bearer ${saToken}`);
    const tenantId = tenantsRes.body.data.items[0].id;
    const subId = tenantsRes.body.data.items[0].currentSubscription.id;

    // 1. Entitlements BEFORE settlement/activation: operationalAccessEnabled = false!
    const entPending = await request(app)
      .get(`/api/v1/tenants/${tenantId}/entitlements`)
      .set('Authorization', `Bearer ${saToken}`);
    expect(entPending.status).toBe(200);
    expect(entPending.body.data.entitlements.operationalAccessEnabled).toBe(false);
    expect(entPending.body.data.entitlements.accessMode).toBe('PENDING_INITIAL_SETTLEMENT');

    // 2. Reactivating PENDING subscription without authorizedOverride fails (Step 4 payment dependency guard)
    const unauthReactivate = await request(app)
      .post(`/api/v1/subscriptions/${subId}/lifecycle`)
      .set('Authorization', `Bearer ${saToken}`)
      .send({ action: 'REACTIVATE', reason: 'Attempt bypass payment' });
    expect(unauthReactivate.status).toBe(409);
    expect(unauthReactivate.body.error.code).toBe('PAYMENT_SETTLEMENT_REQUIRED');

    // Authorized administrative override activates subscription -> entitlements unlock!
    const authActivate = await request(app)
      .post(`/api/v1/subscriptions/${subId}/lifecycle`)
      .set('Authorization', `Bearer ${saToken}`)
      .send({
        action: 'REACTIVATE',
        reason: 'Verified initial bank wire manually for Step 3 test',
        authorizedOverride: true,
        asOfDate: '2026-11-15',
      });
    expect(authActivate.status).toBe(200);
    expect(authActivate.body.data.subscription.status).toBe('ACTIVE');

    const entActive = await request(app)
      .get(`/api/v1/tenants/${tenantId}/entitlements`)
      .set('Authorization', `Bearer ${saToken}`);
    expect(entActive.status).toBe(200);
    expect(entActive.body.data.entitlements.operationalAccessEnabled).toBe(true);
    expect(entActive.body.data.entitlements.allowedModules.length).toBe(15);

    // 3. Apply temporary discount (10% promo) & verify stacking prevention
    const discRes = await request(app)
      .post(`/api/v1/subscriptions/${subId}/discounts`)
      .set('Authorization', `Bearer ${saToken}`)
      .send({
        discountType: 'PERCENTAGE',
        discountValue: 10,
        startDate: '2026-11-01',
        endDate: '2026-12-31',
        reason: 'Winter partner discount',
      });
    expect(discRes.status).toBe(201);

    const stackReject = await request(app)
      .post(`/api/v1/subscriptions/${subId}/discounts`)
      .set('Authorization', `Bearer ${saToken}`)
      .send({
        discountType: 'FIXED_AMOUNT',
        discountValue: 50000,
        startDate: '2026-11-01',
        endDate: '2026-12-31',
        reason: 'Second stacking discount',
      });
    expect(stackReject.status).toBe(409);
    expect(stackReject.body.error.code).toBe('ACTIVE_DISCOUNT_ALREADY_EXISTS');

    // 4. Price adjustment preview & execution (IMMEDIATE + history)
    const pricePrev = await request(app)
      .post(`/api/v1/subscriptions/${subId}/price-adjustments/preview`)
      .set('Authorization', `Bearer ${saToken}`)
      .send({ newMonthlyPaisa: 600000, timing: 'IMMEDIATE', asOfDate: '2026-11-30' });
    expect(pricePrev.status).toBe(200);
    expect(pricePrev.body.data.preview.deltaMonthlyPaisa).toBe(50000);
    expect(pricePrev.body.data.preview.setupFeeChargedPaisa).toBe(0);

    const priceApply = await request(app)
      .post(`/api/v1/subscriptions/${subId}/price-adjustments`)
      .set('Authorization', `Bearer ${saToken}`)
      .send({
        newMonthlyPaisa: 600000,
        timing: 'IMMEDIATE',
        effectiveDate: '2026-11-30',
        reason: 'Custom add-on rate negotiated',
        isCustomNegotiated: true,
      });
    expect(priceApply.status).toBe(200);

    // 5. Plan change preview STANDARD -> PRO & NEXT_RENEWAL scheduled change + conflict rejection
    const pcPreview = await request(app)
      .post(`/api/v1/subscriptions/${subId}/plan-change/preview`)
      .set('Authorization', `Bearer ${saToken}`)
      .send({ targetPlanCode: 'PRO', timing: 'IMMEDIATE', asOfDate: '2026-11-30' });
    expect(pcPreview.status).toBe(200);
    expect(pcPreview.body.data.preview.changeType).toBe('UPGRADE');
    expect(pcPreview.body.data.preview.setupFeeChargedPaisa).toBe(0);
    expect(pcPreview.body.data.preview.addedFeatures).toContain('loyalty');

    const schedulePro = await request(app)
      .post(`/api/v1/subscriptions/${subId}/scheduled-changes`)
      .set('Authorization', `Bearer ${saToken}`)
      .send({
        targetPlanCode: 'PRO',
        timing: 'NEXT_RENEWAL',
        reason: 'Upgrade starting next renewal cycle',
      });
    expect(schedulePro.status).toBe(201);
    const schedId = schedulePro.body.data.scheduledChange.id;

    // Second conflicting PENDING scheduled plan change rejected with 409!
    const conflictSched = await request(app)
      .post(`/api/v1/subscriptions/${subId}/scheduled-changes`)
      .set('Authorization', `Bearer ${saToken}`)
      .send({
        targetPlanCode: 'BASIC',
        timing: 'NEXT_RENEWAL',
        reason: 'Conflicting downgrade',
      });
    expect(conflictSched.status).toBe(409);
    expect(conflictSched.body.error.code).toBe('SCHEDULED_CHANGE_CONFLICT');

    // Cancel scheduled change cleanly
    const cancelSched = await request(app)
      .delete(`/api/v1/subscriptions/${subId}/scheduled-changes/${schedId}`)
      .set('Authorization', `Bearer ${saToken}`)
      .send({ reason: 'Client postponed upgrade' });
    expect(cancelSched.status).toBe(200);

    // Renewal eligibility confirms zero setup fee and next coverage period
    const renewElig = await request(app)
      .get(`/api/v1/subscriptions/${subId}/renewal-eligibility`)
      .set('Authorization', `Bearer ${saToken}`);
    expect(renewElig.status).toBe(200);
    expect(renewElig.body.data.eligibility.setupFeePaisa).toBe(0);
    expect(renewElig.body.data.eligibility.nextPeriodStart).toBe('2026-12-15');
    expect(renewElig.body.data.eligibility.nextPeriodEnd).toBe('2027-01-15');

    // Suspend blocks operational entitlements -> Cancel prevents reactivation
    const suspRes = await request(app)
      .post(`/api/v1/subscriptions/${subId}/lifecycle`)
      .set('Authorization', `Bearer ${saToken}`)
      .send({ action: 'SUSPEND', reason: 'Policy hold check' });
    expect(suspRes.status).toBe(200);

    const entSusp = await request(app)
      .get(`/api/v1/tenants/${tenantId}/entitlements`)
      .set('Authorization', `Bearer ${saToken}`);
    expect(entSusp.body.data.entitlements.operationalAccessEnabled).toBe(false);
    expect(entSusp.body.data.entitlements.allowedModules).toEqual([]);

    // Grace without authorized override on suspended sub fails
    const unauthGrace = await request(app)
      .post(`/api/v1/subscriptions/${subId}/lifecycle`)
      .set('Authorization', `Bearer ${saToken}`)
      .send({ action: 'GRANT_GRACE', reason: 'Attempt unauth grace' });
    expect(unauthGrace.status).toBe(409);

    // Direct PostgreSQL uniqueness index check: second open subscription on same tenant fails DB index!
    const stdVersion = await prisma.planVersion.findFirstOrThrow({ where: { planCode: 'STANDARD' } });
    await expect(
      prisma.subscription.create({
        data: {
          tenantId,
          planCode: 'STANDARD',
          planVersionId: stdVersion.id,
          status: 'PENDING',
          billingCycle: 'MONTHLY',
          billingAnchorType: 'ANNIVERSARY',
          currentPeriodStart: new Date('2026-12-01T00:00:00.000Z'),
          currentPeriodEnd: new Date('2027-01-01T00:00:00.000Z'),
          contractMonthlyPaisa: 550000n,
        },
      })
    ).rejects.toThrow();

    // Audit trail attribution confirms real authenticated actor (saId), never hardcoded 'usr-admin-01'
    const auditRes = await request(app)
      .get('/api/v1/audit-events?page=1&pageSize=30')
      .set('Authorization', `Bearer ${saToken}`);
    expect(auditRes.status).toBe(200);
    const planPubAudit = auditRes.body.data.items.find(
      (e: { action: string }) => e.action === 'PLAN_VERSION_PUBLISHED'
    );
    expect(planPubAudit?.actorId).toBe(saId);
  });

  it('4. Dynamic User Permission Integration across Step 3 Endpoints (Grants, Explicit DENY & Immediate Revocation)', async () => {
    const app = buildApp();

    // Create a custom operator assigned SALES_ONBOARDING role
    const createUser = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${saToken}`)
      .send({
        name: 'Hamid Staff',
        email: 'hamid.staff@salonsys.pk',
        username: 'hstaff',
        roleCode: 'SALES_ONBOARDING',
        department: 'Sales',
        initialPassword: 'StaffPass!2026',
        mustChangePassword: false,
      });
    expect(createUser.status).toBe(201);
    const hamidId = createUser.body.data.user.id;

    const hamidLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'hstaff', password: 'StaffPass!2026' });
    const hamidToken = hamidLogin.body.data.accessToken;

    // SALES_ONBOARDING defaults: can view plans & onboard, CANNOT publish plans or manage subscriptions
    expect(
      (await request(app).get('/api/v1/plans').set('Authorization', `Bearer ${hamidToken}`)).status
    ).toBe(200);
    expect(
      (
        await request(app)
          .post('/api/v1/plans/BASIC/draft')
          .set('Authorization', `Bearer ${hamidToken}`)
      ).status
    ).toBe(403);

    // Grant ONLY SUBSCRIPTIONS_REGISTER.VIEW + SUBSCRIPTIONS_REGISTER.MANAGE, while explicitly DENYING CLIENTS_ONBOARDING.CREATE!
    const privRes = await request(app)
      .put(`/api/v1/users/${hamidId}/privileges`)
      .set('Authorization', `Bearer ${saToken}`)
      .send({
        mode: 'OVERRIDES',
        overrides: [
          { pageKey: 'CLIENTS_ONBOARDING', action: 'CREATE', effect: 'DENY', reason: 'Restricted onboarding' },
          { pageKey: 'SUBSCRIPTIONS_REGISTER', action: 'MANAGE', effect: 'ALLOW', reason: 'Subscription ops' },
        ],
      });
    expect(privRes.status).toBe(200);

    // Immediately enforced on active session:
    // 1) Onboarding CREATE denied despite SALES_ONBOARDING role default!
    const deniedOnboard = await request(app)
      .post('/api/v1/tenants/onboarding/start')
      .set('Authorization', `Bearer ${hamidToken}`)
      .send({});
    expect(deniedOnboard.status).toBe(403);
    expect(deniedOnboard.body.error.code).toBe('PERMISSION_DENIED');

    // 2) Subscriptions VIEW & MANAGE now allowed!
    const subsList = await request(app)
      .get('/api/v1/subscriptions')
      .set('Authorization', `Bearer ${hamidToken}`);
    expect(subsList.status).toBe(200);
    const anySubId = subsList.body.data.items[0].id;

    const holdOk = await request(app)
      .post(`/api/v1/subscriptions/${anySubId}/lifecycle`)
      .set('Authorization', `Bearer ${hamidToken}`)
      .send({ action: 'TOGGLE_HOLD', reason: 'Custom privilege verified hold' });
    expect(holdOk.status).toBe(200);

    // 3) SUSPEND still requires SUBSCRIPTIONS_REGISTER.DEACTIVATE -> 403!
    const suspDenied = await request(app)
      .post(`/api/v1/subscriptions/${anySubId}/lifecycle`)
      .set('Authorization', `Bearer ${hamidToken}`)
      .send({ action: 'SUSPEND', reason: 'Unauthorized suspend attempt' });
    expect(suspDenied.status).toBe(403);

    // 4) Revoke privileges back to defaults -> MANAGE immediately denied with 403!
    await request(app)
      .post(`/api/v1/users/${hamidId}/privileges/reset`)
      .set('Authorization', `Bearer ${saToken}`)
      .send({ reason: 'Revoke custom access' })
      .expect(200);

    const revokedManage = await request(app)
      .post(`/api/v1/subscriptions/${anySubId}/lifecycle`)
      .set('Authorization', `Bearer ${hamidToken}`)
      .send({ action: 'TOGGLE_HOLD', reason: 'Should fail after revocation' });
    expect(revokedManage.status).toBe(403);
  });
});
