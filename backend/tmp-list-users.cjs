const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
p.portalUser.findMany({ select: { email: true, username: true, status: true, role: { select: { code: true } } } })
  .then((u) => { console.log(JSON.stringify(u, null, 1)); return p.$disconnect(); })
  .catch((e) => { console.error(e.message); process.exit(1); });
