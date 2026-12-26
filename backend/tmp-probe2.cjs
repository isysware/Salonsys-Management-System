process.env.DATABASE_URL = 'postgresql://postgres:admin123@127.0.0.1:5432/salonsys_platform_test?schema=public';
process.env.DIRECT_URL = process.env.DATABASE_URL;
const { PrismaClient } = require('@prisma/client');
(async () => {
  const p = new PrismaClient();
  const db = await p.$queryRaw`SELECT current_database() AS db`;
  console.log('DB:', db[0].db);
  const tenants = await p.tenant.findMany({ select: { id: true, name: true, status: true, contractPlanCode: true } });
  for (const t of tenants) {
    const invs = await p.invoice.findMany({ where: { tenantId: t.id }, select: { invoiceNumber: true, status: true, purpose: true, grossTotalPaisa: true, outstandingPaisa: true, taxPaisa: true } });
    const pays = await p.payment.findMany({ where: { tenantId: t.id }, select: { amountPaisa: true, status: true } });
    const subs = await p.subscription.findMany({ where: { tenantId: t.id }, select: { status: true, planCode: true } });
    const adv  = await p.customerAdvanceAccount.findUnique({ where: { tenantId: t.id }, select: { unappliedBalancePaisa: true } });
    const S = v => typeof v === 'bigint' ? v.toString() : v;
    console.log(JSON.stringify({ name: t.name, plan: t.contractPlanCode, subs: subs.map(s=>s.status), invoices: invs.map(i=>({ num: i.invoiceNumber, status: i.status, purpose: i.purpose, gross: S(i.grossTotalPaisa), outstanding: S(i.outstandingPaisa), tax: S(i.taxPaisa) })), payments: pays.map(p=>S(p.amountPaisa)), advance: S(adv?.unappliedBalancePaisa ?? 0n) }, null, 2));
  }
  const accounts = await p.paymentAccount.findMany({ select: { name: true, balancePaisa: true } });
  const S2 = v => typeof v === 'bigint' ? v.toString() : v;
  console.log('accounts:', accounts.map(a=>({ name: a.name, balance: S2(a.balancePaisa) })));
  const ledger = await p.accountLedgerEntry.findMany({ select: { entryType: true, amountPaisa: true, balanceAfterPaisa: true, referenceType: true }, orderBy: { createdAt: 'asc' } });
  console.log('ledger entries:', ledger.length, ledger.map(l=>({ type: l.entryType, amt: S2(l.amountPaisa), ref: l.referenceType })));
  await p.$disconnect();
})().catch(e => { console.error(e.message); process.exit(1); });
