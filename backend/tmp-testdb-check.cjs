// Verifies isolation + current contents of salonsys_platform_test (read-only counts).
const { PrismaClient } = require('@prisma/client');
const url = process.env.TEST_DB_URL;
const p = new PrismaClient({ datasources: { db: { url } } });
(async () => {
  const counts = {};
  for (const m of ['plan','planVersion','planDraftVersion','tenant','subscription','invoice','payment','portalUser','paymentAccount']) {
    try { counts[m] = await p[m].count(); } catch (e) { counts[m] = 'ERR ' + e.message.slice(0, 80); }
  }
  console.log(JSON.stringify({ db: url.split('@')[1], counts }, null, 1));
  await p.$disconnect();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
