// Creates (or resets) a dedicated E2E super admin for browser automation. Removed by tmp-remove-e2e-admin.cjs.
const { PrismaClient } = require('@prisma/client');
const argon2 = require('argon2');
const p = new PrismaClient();

const EMAIL = 'kiro.e2e@salonsys.test';
const PASSWORD = 'Kiro-E2e-2026!Debug';

(async () => {
  const role = await p.role.findUnique({ where: { code: 'SUPER_ADMIN' } });
  if (!role) throw new Error('SUPER_ADMIN role not found');
  const hash = await argon2.hash(PASSWORD, { type: argon2.argon2id });
  const data = {
    name: 'Kiro E2E Test Admin',
    email: EMAIL,
    username: 'kiro-e2e',
    passwordHash: hash,
    roleId: role.id,
    status: 'ACTIVE',
    department: 'QA Automation',
  };
  const user = await p.portalUser.upsert({
    where: { email: EMAIL },
    update: data,
    create: data,
  });
  console.log('E2E admin ready:', user.email, user.id);
  await p.$disconnect();
})().catch((e) => { console.error(e.message); process.exit(1); });
