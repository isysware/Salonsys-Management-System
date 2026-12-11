/* Reproduction: navigate /plans, click Edit Version, capture the first uncaught error. */
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ executablePath: 'C:\\Users\\pc\\AppData\\Local\\ms-playwright\\chromium-1243\\chrome-win64\\chrome.exe' });
  const page = await browser.newPage();

  const consoleErrors = [];
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push({ message: err.message, stack: err.stack }));
  page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
  page.on('requestfailed', (req) => consoleErrors.push('REQFAIL ' + req.url() + ' ' + (req.failure() || {}).errorText));

  await page.goto('http://localhost:3000/', { waitUntil: 'networkidle', timeout: 60000 });

  // Login if needed
  if (await page.locator('input[type="password"]').count() > 0) {
    const emailInput = page.locator('input[type="text"], input[type="email"], input[name="email"], input[name="username"]').first();
    await emailInput.fill('kiro.e2e@salonsys.test');
    await page.locator('input[type="password"]').fill('Kiro-E2e-2026!Debug');
    await page.getByRole('button', { name: /sign in|log in|login/i }).first().click();
    await page.waitForURL(/dashboard|plans/, { timeout: 30000 }).catch(() => {});
  }

  await page.goto('http://localhost:3000/plans', { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(4000);
  const planCards = await page.locator('button:has-text("Edit Version"), button:has-text("Resume Draft")').count();
  console.log('PLAN_CARDS_EDIT_BUTTONS=' + planCards);

  // Click Edit Version on the first plan card
  const btn = page.locator('button:has-text("Edit Version"), button:has-text("Resume Draft")').first();
  await btn.click();
  await page.waitForTimeout(5000);

  const bodyText = await page.evaluate(() => document.body.innerText.slice(0, 300));
  console.log('AFTER_CLICK_BODY_TEXT=' + JSON.stringify(bodyText));
  console.log('PAGE_ERRORS=' + JSON.stringify(pageErrors, null, 2));
  console.log('CONSOLE_ERRORS=' + JSON.stringify(consoleErrors.slice(0, 10), null, 2));
  await page.screenshot({ path: 'repro-plans-edit.png', fullPage: true });

  const drawerVisible = await page.locator('text=Commercial Pricing & Editor').count();
  const usageTab = await page.locator('text=Usage & Limits').count();
  const modulesTab = await page.locator('text=Module Entitlements').count();
  const historyTab = await page.locator('text=Version History').count();
  const salonsTab = await page.locator('text=Subscribed Salons').count();
  console.log('TABS_VISIBLE=', JSON.stringify({ drawerVisible, usageTab, modulesTab, historyTab, salonsTab }));

  const drawerText = await page.evaluate(() => document.body.innerText);
  console.log('HAS_DRAFT_MODE=' + drawerText.includes('Draft Mode Active'));
  console.log('HAS_PUBLISHED_VIEW=' + drawerText.includes('Viewing Published Catalogue Version'));
  console.log('HAS_CREATE_DRAFT=' + drawerText.includes('Create New Version Draft'));
  console.log('DRAWER_SECTION=' + JSON.stringify(drawerText.slice(drawerText.indexOf('Commercial Pricing & Editor') - 200, drawerText.indexOf('Commercial Pricing & Editor') + 900)));
  const priceMatches = drawerText.match(/PKR\s?[\d,]+/g) || [];
  console.log('PRICE_SNIPPETS=' + JSON.stringify(priceMatches.slice(0, 12)));

  await browser.close();
})().catch((e) => { console.error('SCRIPT_FAILURE', e); process.exit(1); });
