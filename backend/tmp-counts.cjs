const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
(async () => {
  const counts = {};
  for (const m of ['plan','planVersion','planDraftVersion','tenant','subscription','invoice','payment','paymentProof','paymentAccount','accountLedgerEntry','platformAuditEvent','portalUser','transactionalOutboxEvent','infrastructureProvider','hostingEnvironment','salonDomainMapping']) {
    try { counts[m] = await p[m].count(); } catch (e) { counts[m] = 'N/A'; }
  }
  const draft = await p.planDraftVersion.findMany({ select: { targetVersionNumber: true, planId: true } });
  console.log(JSON.stringify({ counts, activeDrafts: draft.map(d => ({ planId: d.planId, target: d.targetVersionNumber })) }, null, 1));
  await p.$disconnect();
})().catch((e) => { console.error(e.message); process.exit(1); });
