const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient({ datasources: { db: { url: 'postgresql://postgres:admin123@127.0.0.1:5432/salonsys_platform_test?schema=public' } } });
const S = v => (typeof v === 'bigint' ? v.toString() : v);
(async () => {
  const tenants = await p.tenant.findMany({ where: { name: { startsWith: 'E2E' } }, select: { id: true, name: true, status: true, contractPlanCode: true } });
  for (const t of tenants) {
    const subs   = await p.subscription.findMany({ where: { tenantId: t.id }, select: { id: true, status: true, planCode: true, billingCycle: true } });
    const invs   = await p.invoice.findMany({ where: { tenantId: t.id }, orderBy: { createdAt: 'asc' }, select: { invoiceNumber: true, status: true, purpose: true, grossTotalPaisa: true, outstandingPaisa: true, taxPaisa: true } });
    const pays   = await p.payment.findMany({ where: { tenantId: t.id }, select: { amountPaisa: true, status: true, paymentMethod: true, isAdvanceDeposit: true } });
    const adv    = await p.customerAdvanceAccount.findUnique({ where: { tenantId: t.id }, select: { unappliedBalancePaisa: true } });
    console.log(JSON.stringify({ name: t.name, status: t.status, plan: t.contractPlanCode, subscriptions: subs.map(s=>({status:s.status,plan:s.planCode,cycle:s.billingCycle})), invoices: invs.map(i=>({num:i.invoiceNumber,status:i.status,purpose:i.purpose,gross:S(i.grossTotalPaisa),outstanding:S(i.outstandingPaisa),tax:S(i.taxPaisa)})), payments: pays.map(p=>({amt:S(p.amountPaisa),status:p.status,advance:p.isAdvanceDeposit})), advanceKhata: S(adv?.unappliedBalancePaisa) }, null, 1));
  }
  const acc = await p.paymentAccount.findMany({ where: { name: { startsWith: 'E2E' } }, select: { name: true, balancePaisa: true, isActive: true } });
  const ledger = await p.accountLedgerEntry.findMany({ where: { referenceType: 'PAYMENT' }, select: { entryType: true, amountPaisa: true, balanceAfterPaisa: true }, orderBy: { createdAt: 'asc' } });
  console.log(JSON.stringify({ accounts: acc.map(a=>({name:a.name,balance:S(a.balancePaisa),active:a.isActive})), ledgerEntries: ledger.map(l=>({type:l.entryType,amt:S(l.amountPaisa),balAfter:S(l.balanceAfterPaisa)})) }, null, 1));
  await p.$disconnect();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
