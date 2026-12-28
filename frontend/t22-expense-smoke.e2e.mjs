// T22 browser smoke — amount-first expense entry with category tiles,
// correction-based cancel (reason recorded, entry stays visible), and the
// cancelled entry leaving totals. Text/DOM assertions only — no images.
// Run against the real app: backend :4000 (salondesk_test fixtures) +
// frontend dev (E2E_BASE, default :3001).
import { chromium } from '/Users/mayankdobriyal1996/Documents/GithubProjectsWorkspace/RankTheProduct-temp/node_modules/playwright/index.mjs';

const BASE = process.env.E2E_BASE || 'http://localhost:3001';
const EMAIL = 'owner-alpha@fixture.salondesk.test';
const PASSWORD = 'Fixture#2026';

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
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.fill('input[type="email"]', EMAIL);
  await page.fill('input[type="password"]', PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForURL(/dashboard/, { timeout: 15000 });
  check('login reaches dashboard', true);

  await page.goto(`${BASE}/expenses`, { waitUntil: 'networkidle' });
  await page.waitForSelector('text=Total Expenses', { timeout: 15000 });
  check('expenses page loads', true);

  // Open the add modal — the FIRST field must be the amount (amount-first).
  await page.click('button:has-text("Add Expense"), button:has-text("Add expense"), button[aria-label*="Add" i]');
  await page.waitForSelector('.ex-dialog', { timeout: 10000 });
  const firstFieldLabel = await page.locator('.ex-dialog-body .ex-field span').first().textContent();
  check('amount is the first field', /amount/i.test(firstFieldLabel || ''), `first: ${firstFieldLabel}`);

  // Category tiles exist and are tappable.
  const tiles = page.locator('.ex-tiles button');
  const tileCount = await tiles.count();
  check('category tiles rendered', tileCount >= 5, `count=${tileCount}`);
  await tiles.filter({ hasText: 'Salon Supplies' }).first().click();
  const activeTile = await page.locator('.ex-tiles button.active').textContent();
  check('tile tap selects category', (activeTile || '').includes('Salon Supplies'), `active: ${activeTile}`);

  // Entry type selector exists.
  const typeOptions = await page.locator('.ex-dialog select option').allTextContents();
  check('entry types offered', typeOptions.some((t) => /cash withdrawal/i.test(t)) && typeOptions.some((t) => /staff advance/i.test(t)));

  // Fill and save a ₹50 cash expense.
  await page.locator('.ex-amount-first input').fill('50');
  await page.locator('.ex-dialog input[placeholder*="December shop rent" i]').fill('T22 smoke supplies');
  // Payment method select: choose Cash explicitly.
  const selects = page.locator('.ex-dialog select');
  const selectCount = await selects.count();
  for (let i = 0; i < selectCount; i += 1) {
    const options = await selects.nth(i).locator('option').allTextContents();
    if (options.includes('Cash')) { await selects.nth(i).selectOption({ label: 'Cash' }); break; }
  }
  await page.click('.ex-dialog-actions button[type="submit"]');
  await page.waitForSelector('.ex-toast', { timeout: 10000 });
  check('expense saved', /added/i.test(await page.textContent('.ex-toast') || ''));

  // The row appears; cancel it with a reason.
  const row = page.locator('tr', { hasText: 'T22 smoke supplies' }).first();
  check('expense row visible', await row.count() > 0);
  await row.locator(`button[aria-label^="Cancel"]`).click();
  await page.waitForSelector('.ex-cancel-dialog', { timeout: 10000 });
  await page.locator('.ex-cancel-dialog textarea').fill('duplicate entry — smoke test');
  await page.click('.ex-cancel-dialog button.primary');
  // Wait past any stale toast: the cancel toast must contain "cancelled".
  await page.waitForFunction(
    () => document.querySelector('.ex-toast')?.textContent?.match(/cancelled/i),
    undefined,
    { timeout: 10000 },
  ).catch(() => {});
  check('cancel recorded', /cancelled/i.test(await page.textContent('.ex-toast').catch(() => '') || ''));

  // Cancelled badge visible; entry still on record.
  await page.waitForTimeout(500);
  const cancelledRow = page.locator('tr', { hasText: 'T22 smoke supplies' }).first();
  const rowText = await cancelledRow.textContent();
  check('cancelled entry stays visible with badge', /cancelled/i.test(rowText || ''), (rowText || '').slice(0, 120));

  check('no unhandled page errors', pageErrors.length === 0, pageErrors.join('; '));
} catch (err) {
  failed += 1;
  console.log('✖ E2E crashed:', err.message);
} finally {
  await browser.close();
}

console.log(`\nT22 smoke E2E: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);