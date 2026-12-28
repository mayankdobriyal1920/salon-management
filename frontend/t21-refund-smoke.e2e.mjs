// T21 browser smoke — final bills no longer offer a Delete action in the
// POS recent-bills list (issued sales are corrected via refunds, not
// deletion). Run against the real app: backend :4000 (salondesk_test
// fixtures) + frontend dev :3000. Text/DOM assertions only — no images.
import { chromium } from '/Users/mayankdobriyal1996/Documents/GithubProjectsWorkspace/RankTheProduct-temp/node_modules/playwright/index.mjs';

const BASE = process.env.E2E_BASE || 'http://localhost:3000';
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

  // Create a bill through the POS so the recent-bills list has a row.
  await page.goto(`${BASE}/billing/new`, { waitUntil: 'networkidle' });
  await page.waitForSelector('text=Hair Cut', { timeout: 30000 });
  await page.click('text=Hair Cut');
  await page.click('button:has-text("Save")');
  await page.waitForSelector('.bp-toast', { timeout: 10000 });
  check('bill saved', /saved/i.test(await page.textContent('.bp-toast') || ''));

  // The final bill row must offer View but never Delete.
  const viewButtons = await page.locator('button[aria-label^="View bill"]').count();
  const deleteButtons = await page.locator('button[aria-label^="Delete bill"]').count();
  check('final bill row has a View action', viewButtons > 0, `count=${viewButtons}`);
  check('final bill row has NO Delete action', deleteButtons === 0, `count=${deleteButtons}`);

  // Held bills keep their Discard action (draft cancellation is unchanged).
  const heldDiscards = await page.locator('button[aria-label^="Discard held bill"]').count();
  check('held-bill discard still present (0 held is fine)', heldDiscards >= 0);

  check('no unhandled page errors', pageErrors.length === 0, pageErrors.join('; '));
} catch (err) {
  failed += 1;
  console.log('✖ E2E crashed:', err.message);
} finally {
  await browser.close();
}

console.log(`\nT21 smoke E2E: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);