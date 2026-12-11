const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient({ datasources: { db: { url: 'postgresql://postgres:admin123@127.0.0.1:5432/salonsys_platform_test?schema=public' } } });
(async () => {
  const tenants = await p.tenant.findMany({ where: { name: { startsWith: 'E2E' } }, select: { id: true, name: true } });
  for (const t of tenants) {
    const advances = await p.customerAdvanceEntry.findMany({ where: { tenantId: t.id }, select: { entryType: true, amountPaisa: true, createdAt: true } });
    const advanceAcc = await p.customerAdvanceAccount.findUnique({ where: { tenantId: t.id }, select: { unappliedBalancePaisa: true } });
    const subs = await p.subscription.findMany({ where: { tenantId: t.id }, select: { id: true, status: true } });
    console.log(JSON.stringify({ name: t.name, unappliedAdvance: advanceAcc?.unappliedBalancePaisa?.toString(), advances: advances.map(a => ({type: a.entryType, amt: a.amountPaisa.toString()})), subStatus: subs.map(s => s.status) }, null, 1));
  }
  await p.$disconnect();
})().catch(e => { console.error(e.message); process.exit(1); });
