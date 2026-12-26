/* Verify SubscriptionLifecycleModal hooks fix — no crash on open/close/reopen */
const { chromium } = require('playwright');
const BASE = 'http://127.0.0.1:3001';
const EXEC = 'C:\\Users\\pc\\AppData\\Local\\ms-playwright\\chromium-1243\\chrome-win64\\chrome.exe';
const results = {};
const pageErrors = [];
const record = (n, ok, note = '') => { results[n] = { status: ok ? 'PASS' : 'FAIL', note }; console.log(`${ok ? 'PASS' : 'FAIL'} :: ${n} ${note}`); };

(async () => {
  const browser = await chromium.launch({ executablePath: EXEC });
  const page = await browser.newPage();
  page.on('pageerror', e => pageErrors.push(e.message));

  await page.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 60000 });
  await page.locator('input[type="email"]').fill('root@salonsys.pk');
  await page.locator('input[type="password"]').fill('RootGov#2026!Secure');
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.waitForURL(/dashboard/, { timeout: 30000 });
  record('login', true);

  await page.goto(BASE + '/subscriptions', { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(4000);

  const rows = await page.locator('table tbody tr').all();
  record('subscriptions page loaded', rows.length > 0, `${rows.length} rows`);

  // Click lifecycle button on first row
  const firstLifecycleBtn = page.locator('button[title*="Lifecycle"]').first();
  const count = await firstLifecycleBtn.count();
  if (count > 0) {
    await firstLifecycleBtn.click();
    await page.waitForTimeout(2000);
    const modalText = await page.evaluate(() => document.body.innerText);
    const modalOpen = modalText.includes('Lifecycle') || modalText.includes('Reactivate') || modalText.includes('Suspend');
    record('lifecycle modal opens (no hooks crash)', modalOpen && pageErrors.length === 0, modalOpen ? 'modal visible' : 'modal not found');

    // Try Suspend (may be disabled if no reason to suspend — that's valid)
    const suspendBtn = page.locator('button:has-text("Suspend")').first();
    if (await suspendBtn.count()) {
      await suspendBtn.click({ force: true }).catch(() => {});
      await page.waitForTimeout(400);
    }
    record('lifecycle modal interactable', pageErrors.length === 0, 'suspend btn clicked or skipped');

    // Close modal
    await page.keyboard.press('Escape');
    await page.waitForTimeout(800);

    // Reopen on same row
    if (count > 0) {
      await firstLifecycleBtn.click();
      await page.waitForTimeout(1500);
      record('lifecycle modal reopen (no crash)', pageErrors.length === 0, '');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(500);
    }
  } else {
    record('lifecycle modal opens (no hooks crash)', false, 'no lifecycle buttons found');
    record('lifecycle modal interactable', false, 'skipped');
    record('lifecycle modal reopen (no crash)', false, 'skipped');
  }

  // Browser refresh + persistent state
  await page.goto(BASE + '/subscriptions', { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(3000);
  const bodyAfterRefresh = await page.evaluate(() => document.body.innerText);
  record('subscriptions persist after refresh', bodyAfterRefresh.includes('E2E') || bodyAfterRefresh.includes('Aura') || bodyAfterRefresh.includes('Glow') || bodyAfterRefresh.includes('INV-'), bodyAfterRefresh.slice(0, 120));
  record('zero page errors total', pageErrors.length === 0, pageErrors.slice(0,2).join(' | ').slice(0,200));

  await page.screenshot({ path: 'e2e-lifecycle-verify.png', fullPage: true });
  console.log('SUMMARY=' + JSON.stringify(results, null, 1));
  await browser.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
