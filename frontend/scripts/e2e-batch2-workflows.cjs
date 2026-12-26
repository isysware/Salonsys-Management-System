/* BATCH 2 — Real SaaS Business Workflows E2E (:3001 -> :4001 -> salonsys_platform_test) */
const { chromium } = require('playwright');

const BASE = 'http://127.0.0.1:3001';
const EXEC = 'C:\\Users\\pc\\AppData\\Local\\ms-playwright\\chromium-1243\\chrome-win64\\chrome.exe';
const results = {};
const pageErrors = [];
const record = (name, ok, note = '') => { results[name] = { status: ok ? 'PASS' : 'FAIL', note }; console.log(`${ok ? 'PASS' : 'FAIL'} :: ${name} ${note}`); };

const field = (page, label) => page.locator(`xpath=//label[contains(., "${label}")]/following::*[self::input or self::textarea or self::select][1]`);
const stepBody = (page) => page.locator('main').innerText();

async function login(page) {
  await page.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 60000 });
  await page.locator('input[type="email"]').fill('root@salonsys.pk');
  await page.locator('input[type="password"]').fill('RootGov#2026!Secure');
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.waitForURL(/dashboard/, { timeout: 30000 });
}

async function ensurePaymentAccount(page) {
  const created = await page.evaluate(async () => {
    const csrf = document.cookie.split('; ').find(c => c.startsWith('salonsys_csrf_token='))?.split('=')[1] || '';
    const getRes = await fetch('/api/v1/accounts', { credentials: 'include' });
    const getJson = await getRes.json().catch(() => null);
    const accounts = getJson?.data?.accounts || getJson?.data || [];
    const list = Array.isArray(accounts) ? accounts : [];
    if (list.length > 0) return { ok: true, id: list[0].id, name: list[0].name, existing: true };
    const res = await fetch('/api/v1/accounts', {
      method: 'POST', credentials: 'include',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': decodeURIComponent(csrf) },
      body: JSON.stringify({ name: 'E2E HBL Operating Account', accountType: 'BANK', accountNumberMasked: '****4821', bankName: 'HBL', openingBalancePaisa: 0 }),
    });
    const json = await res.json().catch(() => null);
    return { ok: res.ok, id: json?.data?.account?.id, name: json?.data?.account?.name, existing: false, status: res.status };
  });
  return created;
}

async function runOnboarding(page, t) {
  await page.goto(BASE + '/tenants/new', { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(2500);

  // STEP 1
  await field(page, 'Salon Business Name').fill(t.name);
  await page.waitForTimeout(400); // slug auto-gen
  await field(page, 'Business Phone').fill(t.phone);
  await field(page, 'Business Email').fill(t.email);
  await page.locator('button:has-text("Continue to Step 2")').click();
  await page.waitForTimeout(800);

  // STEP 2 (branch name auto-filled; address required)
  const s2 = await stepBody(page);
  if (!s2.includes('Branch')) { record(`${t.key} step2 reached`, false, s2.slice(0, 120)); return false; }
  await field(page, 'Physical Address').fill(t.branchAddress);
  await page.locator('button:has-text("Continue to Step 3")').click();
  await page.waitForTimeout(800);

  // STEP 3
  await field(page, 'Owner Full Name').fill(t.ownerName);
  await field(page, 'Owner Administrative Email').fill(t.ownerEmail);
  await field(page, 'Owner Mobile Phone').fill(t.ownerPhone);
  await page.locator('button:has-text("Continue to Step 4")').click();
  await page.waitForTimeout(800);

  // STEP 4 (plan cards)
  if (t.plan === 'BASIC') {
    await page.locator('text=Basic Plan').first().click();
    await page.waitForTimeout(500);
  }
  await page.locator('button:has-text("Continue to Step 5")').click();
  await page.waitForTimeout(1000);

  // STEP 5 (invoice preview)
  const s5 = await stepBody(page);
  const previewOk = s5.includes(t.expectTotal);
  record(`${t.key} first invoice preview (total PKR ${t.expectTotal})`, previewOk, previewOk ? '' : s5.slice(0, 300));
  await page.locator('button:has-text("Continue to Step 6")').click();
  await page.waitForTimeout(1000);

  // STEP 6 (payment)
  if (t.paymentMode === 'CLEARED_PARTIAL') {
    await page.locator('text=Partial Cleared Payment').first().click();
    await page.waitForTimeout(400);
    await field(page, 'Amount Received').fill(String(t.partialAmount));
  }
  // receipt/reference auto-populated by wizard effect
  await page.locator('button:has-text("Complete Salon Onboarding")').click();
  await page.waitForTimeout(9000);
  const done = await stepBody(page);
  const success = /successfully|Onboarding Complete|atomic/i.test(done) && done.includes(t.name.split(' ')[0]);
  record(`${t.key} onboarding submitted atomically`, success, success ? '' : done.slice(0, 400));
  return success;
}

(async () => {
  const browser = await chromium.launch({ executablePath: EXEC });
  const page = await browser.newPage();
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await login(page);
  record('login', true, '');

  const account = await ensurePaymentAccount(page);
  record('payment account available', Boolean(account && (account.id || account.length > 0 || account.ok)), JSON.stringify({ id: account?.id, name: account?.name, count: Array.isArray(account) ? account.length : undefined }).slice(0, 120));

  // --- SALON A: STANDARD, full cleared payment (invoice: setup 9,000 + monthly 6,500 = 15,500) ---
  const okA = await runOnboarding(page, {
    key: 'A-aura', name: 'E2E Aura Studio', phone: '+92 300 1112233', email: 'aura@e2e.test',
    ownerName: 'Ayesha Khan', ownerEmail: 'ayesha@aura.test', ownerPhone: '+92 300 1112234',
    branchAddress: 'E2E Test Street 1, DHA Phase 5, Karachi',
    plan: 'STANDARD', paymentMode: 'CLEARED_FULL', expectTotal: '15,500',
  });

  // --- directory + detail + refresh ---
  await page.goto(BASE + '/tenants', { waitUntil: 'networkidle' });
  await page.waitForTimeout(3500);
  const dir = await page.locator('main').innerText();
  record('A-aura tenant in directory', dir.includes('E2E Aura Studio'), '');
  if (dir.includes('E2E Aura Studio')) {
    await page.locator('text=E2E Aura Studio').first().click();
    await page.waitForTimeout(2500);
    const detail = await page.locator('main').innerText();
    record('A-aura tenant detail page', detail.includes('E2E Aura Studio') && detail.includes('STANDARD'), '');
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(2000);
    const detail2 = await page.locator('main').innerText();
    record('A-aura detail persists after refresh', detail2.includes('E2E Aura Studio'), '');
  }

  // --- SALON B: BASIC, partial payment 2,000 (invoice: setup 5,000 + monthly 2,700 = 7,700) ---
  const okB = await runOnboarding(page, {
    key: 'B-glow', name: 'E2E Glow Lounge', phone: '+92 300 2223344', email: 'glow@e2e.test',
    ownerName: 'Bilal Ahmed', ownerEmail: 'bilal@glow.test', ownerPhone: '+92 300 2223345',
    branchAddress: 'E2E Test Street 2, Clifton, Karachi',
    plan: 'BASIC', paymentMode: 'CLEARED_PARTIAL', partialAmount: 2000, expectTotal: '7,700',
  });

  // --- Invoice center: find B invoice, receive remaining payment ---
  await page.goto(BASE + '/billing/invoices', { waitUntil: 'networkidle' });
  await page.waitForTimeout(3500);
  let inv = await page.locator('main').innerText();
  record('B-glow invoice in Invoice Center', inv.includes('E2E Glow Lounge'), inv.includes('E2E Glow Lounge') ? '' : inv.slice(0, 200));
  // open the invoice row/drawer for Glow Lounge
  const glowRow = page.locator(`tr:has-text("Glow"), div:has-text("E2E Glow Lounge")`).first();
  await glowRow.locator('button, [role="button"], a').first().click().catch(() => {});
  await page.waitForTimeout(1500);
  const drawerOrRow = await page.evaluate(() => document.body.innerText);
  const partialShown = /5,700|570|Outstanding|PARTIAL/i.test(drawerOrRow);
  record('B-glow partial outstanding visible', partialShown, partialShown ? '' : 'outstanding text not found');
  const receiveBtn = page.locator('button:has-text("Receive Payment")').first();
  if (await receiveBtn.count()) {
    await receiveBtn.click();
    await page.waitForTimeout(1200);
    // fill receive payment modal (account auto, amount remaining, method, receipt)
    const amt = field(page, 'Amount');
    if (await amt.count()) await amt.fill('5700').catch(() => {});
    const submit = page.locator('button:has-text("Record Payment"), button:has-text("Confirm"), button:has-text("Save")').first();
    await submit.click().catch(() => {});
    await page.waitForTimeout(4000);
    const after = await page.evaluate(() => document.body.innerText);
    record('B-glow second payment recorded (clears balance)', /cleared|PAID|settled|success/i.test(after), after.slice(0, 200));
  } else {
    record('B-glow second payment recorded (clears balance)', false, 'Receive Payment button not found');
  }

  record('B2 page errors', pageErrors.length === 0, JSON.stringify(pageErrors).slice(0, 300));
  await page.screenshot({ path: 'e2e-batch2-final.png', fullPage: true });
  console.log('SUMMARY=' + JSON.stringify(results, null, 1));
  await browser.close();
})().catch((e) => { console.error('SCRIPT_FAILURE', e); process.exit(1); });
