process.env.DATABASE_URL = 'postgresql://postgres:admin123@127.0.0.1:5432/salonsys_platform_test?schema=public';
process.env.DIRECT_URL   = process.env.DATABASE_URL;
const { PrismaClient } = require('@prisma/client');
(async () => {
  const p = new PrismaClient();
  const db = await p.$queryRaw`SELECT current_database() AS db`;
  console.log('DB:', db[0].db);
  const tc = await p.tenant.count();
  const ic = await p.invoice.count();
  const pc = await p.payment.count();
  const ac = await p.paymentAccount.count();
  const le = await p.accountLedgerEntry.count();
  const ae = await p.customerAdvanceEntry.count();
  const all = await p.tenant.findMany({ select: { name: true, status: true, contractPlanCode: true } });
  console.log({ tenantCount: tc, invoiceCount: ic, paymentCount: pc, accountCount: ac, ledgerCount: le, advanceEntries: ae, tenantNames: all.map(t=>t.name) });
  await p.$disconnect();
})().catch(e => { console.error(e.message); process.exit(1); });
