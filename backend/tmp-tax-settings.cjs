const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient({ datasources: { db: { url: 'postgresql://postgres:admin123@127.0.0.1:5432/salonsys_platform_test?schema=public' } } });
(async () => {
  const s = await p.systemSettings.findUnique({ where: { singletonKey: 'DEFAULT' } });
  console.log(JSON.stringify({ taxAndDiscountsJson: s?.taxAndDiscountsJson, gracePeriodDays: s?.gracePeriodDays, invoiceLeadDays: s?.invoiceLeadDays }, null, 1));
  await p.$disconnect();
})().catch(e => { console.error(e.message); process.exit(1); });
