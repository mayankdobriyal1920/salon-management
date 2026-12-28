// T20 browser E2E — receipt preview: Hindi long name, totals, 58/80 mm
// paper widths, print isolation, reprint stability. Run against the real
// app: backend :4000 (salondesk_test fixtures) + frontend dev :3000.
import { chromium } from '/Users/mayankdobriyal1996/Documents/GithubProjectsWorkspace/RankTheProduct-temp/node_modules/playwright/index.mjs';

const BASE = 'http://localhost:3000';
const EMAIL = 'owner-alpha@fixture.salondesk.test';
const PASSWORD = 'Fixture#2026';
const HINDI_NAME = 'बहुत लंबा भारतीय ग्राहक नाम परीक्षण शर्मा';

let passed = 0;
let failed = 0;
function check(name, ok, extra = '') {
  if (ok) { passed += 1; console.log(`✔ ${name}`); }
  else { failed += 1; console.log(`✖ ${name} ${extra}`); }
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const pageErrors = [];
page.on('pageerror', (err) => pageErrors.push(String(err)));

try {
  // Login
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.fill('input[type="email"]', EMAIL);
  await page.fill('input[type="password"]', PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForURL(/dashboard/, { timeout: 15000 });
  check('login reaches dashboard', true);

  // Create a bill with the long Hindi name via the POS
  await page.goto(`${BASE}/billing/new`, { waitUntil: 'networkidle' });
  await page.waitForSelector('text=Hair Cut', { timeout: 30000 });
  await page.click('text=Hair Cut');
  const nameInput = page.locator('input[placeholder="Walk-in customer"]').first();
  if (await nameInput.count()) await nameInput.fill(HINDI_NAME);
  await page.click('button:has-text("Save")');
  await page.waitForSelector('.bp-toast', { timeout: 10000 });
  const toast = await page.textContent('.bp-toast');
  check('bill saved toast', /saved/i.test(toast || ''), `got: ${toast}`);

  // Open the bill from the recent-bills list and then the receipt
  await page.click('button[aria-label^="View bill"]');
  await page.waitForSelector('.bp-modal', { timeout: 10000 });
  const receiptButton = page.locator('.bp-modal-head button:has-text("Receipt")');
  check('Receipt button visible in bill modal', await receiptButton.count() > 0);
  await receiptButton.first().click();

  await page.waitForSelector('.receipt-paper', { timeout: 10000 });
  const paperText = await page.textContent('.receipt-paper');
  check('receipt shows salon name', /Fixture Salon Alpha/i.test(paperText || ''));
  check('receipt shows receipt number', /SD-\d{6}/.test(paperText || ''), `text: ${(paperText || '').slice(0, 120)}`);
  check('receipt shows ₹300 total', paperText.includes('300'), `text: ${(paperText || '').slice(0, 200)}`);
  check('long Hindi name renders fully', (paperText || '').includes(HINDI_NAME));

  // 80mm vs 58mm widths
  const width80 = await page.locator('.receipt-paper').evaluate((el) => el.getBoundingClientRect().width);
  await page.click('.receipt-paper-toggle button:has-text("58mm")');
  await page.waitForTimeout(200);
  const width58 = await page.locator('.receipt-paper').evaluate((el) => el.getBoundingClientRect().width);
  check('80mm paper wider than 58mm', width80 > width58, `80mm=${width80} 58mm=${width58}`);
  check('58mm width ≈ 219px', Math.abs(width58 - 219) < 4, `got ${width58}`);

  // Print isolation: in print media only the receipt paper is visible
  await page.emulateMedia({ media: 'print' });
  const sidebarVisible = await page.locator('.receipt-print-area').evaluate(() => true);
  const bodyHidden = await page.evaluate(() => {
    const el = document.querySelector('aside, nav, .bp-toast, header');
    if (!el) return true;
    return getComputedStyle(el).visibility === 'hidden';
  });
  const receiptVisible = await page.evaluate(() => {
    const el = document.querySelector('.receipt-print-area');
    return el ? getComputedStyle(el).visibility === 'visible' : false;
  });
  check('print media hides page chrome', bodyHidden && sidebarVisible);
  check('print media shows receipt', receiptVisible);
  await page.emulateMedia({ media: 'screen' });

  // Reprint stability: close the receipt and reopen it from the bill modal
  // that is still open underneath — same receipt number, refetched snapshot.
  const firstNumber = (await page.textContent('.receipt-paper')).match(/SD-\d{6}/)?.[0];
  await page.click('.receipt-modal button[aria-label="Close"]');
  await page.waitForSelector('.receipt-paper', { state: 'detached', timeout: 5000 }).catch(() => {});
  await page.locator('.bp-modal-head button:has-text("Receipt")').first().click();
  await page.waitForSelector('.receipt-paper', { timeout: 10000 });
  const secondNumber = (await page.textContent('.receipt-paper')).match(/SD-\d{6}/)?.[0];
  check('reprint keeps the same receipt number', firstNumber && firstNumber === secondNumber, `${firstNumber} vs ${secondNumber}`);

  check('no unhandled page errors', pageErrors.length === 0, pageErrors.join('; '));
} catch (err) {
  failed += 1;
  console.log('✖ E2E crashed:', err.message);
} finally {
  await browser.close();
}

console.log(`\nT20 E2E: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);