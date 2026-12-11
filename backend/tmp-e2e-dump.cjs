// E2E DB state dump for salonsys_platform_test (read-only).
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient({ datasources: { db: { url: 'postgresql://postgres:admin123@127.0.0.1:5432/salonsys_platform_test?schema=public' } } });
(async () => {
  const plans = await p.plan.findMany({ orderBy: { code: 'asc' }, include: { versions: true, draftVersion: true, currentVersion: true } });
  const out = plans.map(pl => ({
    code: pl.code,
    currentVersionId: pl.currentVersionId,
    versions: pl.versions.map(v => ({ n: v.versionNumber, monthly: v.monthlyPricePaisa.toString(), annual: v.annualPricePaisa.toString(), setup: v.setupFeePaisa.toString(), extra: v.extraBranchMonthlyPricePaisa.toString(), eff: v.effectiveFrom.toISOString().slice(0, 10), published: v.isPublished, reason: v.changeReason })),
    draft: pl.draftVersion ? { target: pl.draftVersion.targetVersionNumber, monthly: pl.draftVersion.monthlyPricePaisa.toString(), annual: pl.draftVersion.annualPricePaisa.toString(), setup: pl.draftVersion.setupFeePaisa.toString(), extra: pl.draftVersion.extraBranchMonthlyPricePaisa.toString(), maxB: pl.draftVersion.maxBranches, maxS: pl.draftVersion.maxStaff, maxD: pl.draftVersion.maxDevices, modules: pl.draftVersion.allowedModules.length, reason: pl.draftVersion.changeReason, v: pl.draftVersion.version } : null,
  }));
  console.log(JSON.stringify(out, null, 1));
  await p.$disconnect();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
