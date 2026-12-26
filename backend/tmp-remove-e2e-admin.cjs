const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
p.portalUser.delete({ where: { email: 'kiro.e2e@salonsys.test' } })
  .then((u) => { console.log('Removed E2E admin:', u.email); return p.$disconnect(); })
  .catch((e) => { console.error(e.message); process.exit(1); });
