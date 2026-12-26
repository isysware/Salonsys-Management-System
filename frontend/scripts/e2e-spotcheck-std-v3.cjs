const { chromium } = require('playwright');
const EXEC = 'C:\\Users\\pc\\AppData\\Local\\ms-playwright\\chromium-1243\\chrome-win64\\chrome.exe';
(async () => {
  const browser = await chromium.launch({ executablePath: EXEC });
  const page = await browser.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto('http://127.0.0.1:3001/', { waitUntil: 'networkidle' });
  await page.locator('input[type="email"]').fill('root@salonsys.pk');
  await page.locator('input[type="password"]').fill('RootGov#2026!Secure');
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.waitForURL(/dashboard/);
  await page.goto('http://127.0.0.1:3001/plans', { waitUntil: 'networkidle' });
  await page.waitForTimeout(3000);
  const card = page.locator('div.rounded-2xl:has(span:has-text("STANDARD TIER"))').first();
  await card.locator('button:has-text("Edit Version"), button:has-text("Resume Draft")').first().click();
  await page.waitForSelector('text=Commercial Pricing & Editor');
  await page.waitForTimeout(1000);
  const body = await page.locator('div.fixed.inset-0').first().innerText();
  const monthly = await page.locator('xpath=//label[contains(., "Monthly Recurring Price")]/following::input[1]').inputValue();
  const extra = await page.locator('xpath=//label[contains(., "Additional Branch Monthly Rate")]/following::input[1]').inputValue();
  const disabled = await page.locator('xpath=//label[contains(., "Monthly Recurring Price")]/following::input[1]').isDisabled();
  console.log(JSON.stringify({
    currentV3: body.includes('Current: v3.0'),
    noDraft: !body.includes('Draft Mode Active'),
    monthly, extra, disabled,
    viewPublished: body.includes('Viewing Published Catalogue Version v3.0'),
    pageErrors: errs,
  }, null, 1));
  await browser.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
