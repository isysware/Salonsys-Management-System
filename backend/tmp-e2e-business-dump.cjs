// Batch 2 business record verification (read-only, salonsys_platform_test)
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient({ datasources: { db: { url: 'postgresql://postgres:admin123@127.0.0.1:5432/salonsys_platform_test?schema=public' } } });
const S = (v) => (typeof v === 'bigint' ? v.toString() : v);
(async () => {
  const tenants = await p.tenant.findMany({ where: { name: { startsWith: 'E2E ' } }, include: { owner: true, branches: true } });
  const out = [];
  for (const t of tenants) {
    const subs = await p.subscription.findMany({ where: { tenantId: t.id }, include: { priceHistory: true } });
    const invs = await p.invoice.findMany({ where: { tenantId: t.id }, include: { lines: true, allocations: true } });
    const pays = await p.payment.findMany({ where: { tenantId: t.id } });
    const sub = subs[0];
    const contract = sub ? await p.subscriptionContractSnapshot.findFirst({ where: { subscriptionId: sub.id } }) : null;
    out.push({
      tenant: { name: t.name, slug: t.slug, status: t.status, plan: t.contractPlanCode, branches: t.branches.length, owner: t.owner?.name },
      subscription: sub ? { status: sub.status, plan: sub.planCode, cycle: sub.billingCycle, start: sub.currentPeriodStart?.toISOString?.().slice(0, 10) } : null,
      contractSnapshot: contract ? { monthly: S(contract.monthlyPricePaisa), setup: S(contract.setupFeePaisa), extra: S(contract.extraBranchMonthlyPricePaisa), planVersionId: contract.planVersionId } : null,
      invoices: invs.map(i => ({
        number: i.invoiceNumber, status: i.status, purpose: i.purpose,
        gross: S(i.grossTotalPaisa), outstanding: S(i.outstandingPaisa),
        lines: i.lines.map(l => ({ purpose: l.purpose, amount: S(l.lineTotalPaisa) })),
        allocations: i.allocations.map(a => ({ net: S(a.netAllocatedPaisa), setup: S(a.setupFeePaisa), sub: S(a.subscriptionPaisa) })),
      })),
      payments: pays.map(pm => ({ amount: S(pm.amountPaisa), method: pm.paymentMethod, status: pm.status, isAdvance: pm.isAdvanceDeposit, receivedAt: pm.receivedAt?.toISOString?.().slice(0, 10) })),
    });
  }
  // account + ledger + audit
  const accounts = await p.paymentAccount.findMany({ select: { id: true, name: true, balancePaisa: true, isActive: true } });
  const ledger = await p.accountLedgerEntry.findMany({ orderBy: { id: 'asc' }, take: 30, select: { id: true, accountId: true, entryType: true, amountPaisa: true, balanceAfterPaisa: true, referenceType: true, createdAt: true } });
  const audit = await p.platformAuditEvent.count({ where: { action: { in: ['TENANT_ONBOARDED', 'PAYMENT_RECORDED', 'INVOICE_FIRST_ISSUE'] } } });
  const khata = await p.customerAdvanceEntry.count();
  console.log(JSON.stringify({ tenants: out, accounts: accounts.map(a => ({ name: a.name, balance: S(a.balancePaisa), active: a.isActive })), ledger: ledger.map(l => ({ type: l.entryType, amt: S(l.amountPaisa), balAfter: S(l.balanceAfterPaisa), ref: l.referenceType })), auditCount: audit, advanceEntries: khata }, null, 1));
  await p.$disconnect();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
