/**
 * READ-ONLY final reconciliation against salonsys_platform_test.
 * Sets DATABASE_URL in process.env BEFORE requiring @prisma/client so the
 * dotenv call inside the Prisma binary generator does not overwrite it.
 * Aborts immediately if connection resolves to any database other than
 * salonsys_platform_test.
 */
'use strict';

const TEST_DB_URL = 'postgresql://postgres:admin123@127.0.0.1:5432/salonsys_platform_test?schema=public';

// Must be set before any require('@prisma/client') so prisma binary sees it
process.env.DATABASE_URL = TEST_DB_URL;
process.env.DIRECT_URL   = TEST_DB_URL;

// Now safe to require
const { PrismaClient } = require('@prisma/client');

const S = v => (typeof v === 'bigint' ? v.toString() : v);

(async () => {
  const p = new PrismaClient();

  // ── Isolation guard ───────────────────────────────────────────────────────
  // Verify we're really talking to salonsys_platform_test before any query
  const dbRow = await p.$queryRaw`SELECT current_database() AS db`;
  const actualDb = dbRow[0]?.db;
  if (actualDb !== 'salonsys_platform_test') {
    console.error(`ABORT: connected to '${actualDb}', expected 'salonsys_platform_test'. Refusing to run.`);
    await p.$disconnect();
    process.exit(2);
  }
  console.log(`ISOLATION_CONFIRMED: database=${actualDb}`);

  // ── Tenant records ────────────────────────────────────────────────────────
  const tenants = await p.tenant.findMany({
    where: { name: { startsWith: 'E2E' } },
    select: { id: true, name: true, status: true, contractPlanCode: true },
    orderBy: { name: 'asc' },
  });

  const out = { dbName: actualDb, tenants: [], accounts: [], ledger: [] };

  for (const t of tenants) {
    const subs  = await p.subscription.findMany({ where: { tenantId: t.id }, select: { id: true, status: true, planCode: true, billingCycle: true } });
    const invs  = await p.invoice.findMany({ where: { tenantId: t.id }, orderBy: { createdAt: 'asc' }, select: { invoiceNumber: true, status: true, purpose: true, grossTotalPaisa: true, outstandingPaisa: true, taxPaisa: true } });
    const pays  = await p.payment.findMany({ where: { tenantId: t.id }, orderBy: { createdAt: 'asc' }, select: { amountPaisa: true, status: true, paymentMethod: true, isAdvanceDeposit: true } });
    const advAcc = await p.customerAdvanceAccount.findUnique({ where: { tenantId: t.id }, select: { unappliedBalancePaisa: true } });
    const advEntries = await p.customerAdvanceEntry.findMany({ where: { tenantId: t.id }, select: { entryType: true, amountPaisa: true } });

    out.tenants.push({
      name: t.name, status: t.status, plan: t.contractPlanCode,
      subscriptions: subs.map(s => ({ status: s.status, plan: s.planCode, cycle: s.billingCycle })),
      invoices: invs.map(i => ({
        number:   i.invoiceNumber,
        status:   i.status,
        purpose:  i.purpose,
        gross:    S(i.grossTotalPaisa),
        outstanding: S(i.outstandingPaisa),
        tax:      S(i.taxPaisa),
      })),
      payments: pays.map(pay => ({ amt: S(pay.amountPaisa), status: pay.status, advance: pay.isAdvanceDeposit })),
      advanceKhata: { unapplied: S(advAcc?.unappliedBalancePaisa ?? 0n), entries: advEntries.map(e => ({ type: e.entryType, amt: S(e.amountPaisa) })) },
    });
  }

  // ── Payment accounts ──────────────────────────────────────────────────────
  const accounts = await p.paymentAccount.findMany({ where: { name: { startsWith: 'E2E' } }, select: { name: true, balancePaisa: true, isActive: true } });
  out.accounts = accounts.map(a => ({ name: a.name, balance: S(a.balancePaisa), active: a.isActive }));

  // ── Ledger entries ────────────────────────────────────────────────────────
  const ledger = await p.accountLedgerEntry.findMany({
    orderBy: { createdAt: 'asc' },
    select: { entryType: true, amountPaisa: true, balanceAfterPaisa: true, referenceType: true },
  });
  out.ledger = ledger.map(l => ({ type: l.entryType, amt: S(l.amountPaisa), balAfter: S(l.balanceAfterPaisa), ref: l.referenceType }));

  // ── Renewal invoices ──────────────────────────────────────────────────────
  const renewals = await p.invoice.findMany({
    where: { purpose: 'MONTHLY_RENEWAL' },
    select: { invoiceNumber: true, status: true, grossTotalPaisa: true, taxPaisa: true, outstandingPaisa: true, lines: { select: { purpose: true, subtotalPaisa: true } } },
  });
  out.renewalInvoices = renewals.map(r => ({
    number: r.invoiceNumber, status: r.status, gross: S(r.grossTotalPaisa), tax: S(r.taxPaisa), outstanding: S(r.outstandingPaisa),
    lines: r.lines.map(l => ({ purpose: l.purpose, subtotal: S(l.subtotalPaisa) })),
  }));

  // ── Counts ────────────────────────────────────────────────────────────────
  out.totalTenants  = await p.tenant.count({ where: { name: { startsWith: 'E2E' } } });
  out.totalInvoices = await p.invoice.count({ where: { tenantId: { in: tenants.map(t => t.id) } } });
  out.totalPayments = await p.payment.count({ where: { tenantId: { in: tenants.map(t => t.id) } } });
  out.auditEvents   = await p.platformAuditEvent.count({ where: { action: { in: ['TENANT_ONBOARDED', 'PAYMENT_RECORDED', 'INVOICE_FIRST_ISSUE', 'SUBSCRIPTION_LIFECYCLE_CHANGED', 'INVOICE_RENEWAL_ISSUED'] } } });

  console.log(JSON.stringify(out, null, 2));
  await p.$disconnect();
})().catch(e => { console.error('FAIL:', e.message); process.exit(1); });
