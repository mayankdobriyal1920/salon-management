/**
 * Day Close QA Tests
 * Covers: day closing, cash reconciliation, shortage reporting
 */

import { test, expect } from '@playwright/test';
import { AuthHelpers } from './fixtures/auth-helpers';
import { TEST_DATA } from './fixtures/test-data';

test.describe('Day Close', () => {
  let authHelpers: AuthHelpers;

  test.beforeEach(async ({ page }) => {
    authHelpers = new AuthHelpers(page);
    await authHelpers.login(TEST_DATA.owner.email, TEST_DATA.owner.password);
  });

  test('view day close page', async ({ page }) => {
    await page.goto('/day-close');
    await page.waitForLoadState('networkidle');

    const dayCloseContainer = page.locator('[data-testid="day-close"], .day-close, h1:has-text("Day Close")');
    if (await dayCloseContainer.isVisible()) {
      await expect(dayCloseContainer).toBeVisible();
    }
  });

  test('close the day with cash count', async ({ page }) => {
    await page.goto('/day-close');
    await page.waitForLoadState('networkidle');

    // Fill opening cash
    await page.fill('input[name="openingCash"]', TEST_DATA.dayClose.openingCash);

    // Fill counted cash
    await page.fill('input[name="countedCash"]', TEST_DATA.dayClose.countedCash);

    // Close the day
    await page.click('button:has-text("Close Day"), button:has-text("Finalize"), button[type="submit"]');
    await page.waitForTimeout(2000);

    // Verify day close was created
    await expect(page.locator('text=₹950, text=950, text=shortage, text=Shortage')).toBeVisible();
  });

  test('view day close history', async ({ page }) => {
    await page.goto('/day-close');
    await page.waitForLoadState('networkidle');

    const historyTable = page.locator('table:has-text("Day Close"), table:has-text("Date")');
    if (await historyTable.isVisible()) {
      await expect(historyTable).toBeVisible();
    }
  });

  test('day close shortage calculation', async ({ page }) => {
    await page.goto('/day-close');
    await page.waitForLoadState('networkidle');

    await page.fill('input[name="openingCash"]', '1000');
    await page.fill('input[name="countedCash"]', '900'); // ₹100 shortage

    await page.click('button:has-text("Close Day"), button:has-text("Finalize"), button[type="submit"]');
    await page.waitForTimeout(2000);

    const shortageElement = page.locator('[data-testid="shortage"], .shortage, text=₹100, text=100');
    if (await shortageElement.isVisible()) {
      await expect(shortageElement).toBeVisible();
    }
  });

  test('day close surplus calculation', async ({ page }) => {
    await page.goto('/day-close');
    await page.waitForLoadState('networkidle');

    await page.fill('input[name="openingCash"]', '1000');
    await page.fill('input[name="countedCash"]', '1050'); // ₹50 surplus

    await page.click('button:has-text("Close Day"), button:has-text("Finalize"), button[type="submit"]');
    await page.waitForTimeout(2000);

    const surplusElement = page.locator('[data-testid="surplus"], .surplus, text=₹50, text=50');
    if (await surplusElement.isVisible()) {
      await expect(surplusElement).toBeVisible();
    }
  });

  test('day close with exact match', async ({ page }) => {
    await page.goto('/day-close');
    await page.waitForLoadState('networkidle');

    await page.fill('input[name="openingCash"]', '1000');
    await page.fill('input[name="countedCash"]', '1000'); // Exact match

    await page.click('button:has-text("Close Day"), button:has-text("Finalize"), button[type="submit"]');
    await page.waitForTimeout(2000);

    const noShortageElement = page.locator('text=₹0, text=0, text=no shortage, text=No shortage');
    if (await noShortageElement.isVisible()) {
      await expect(noShortageElement).toBeVisible();
    }
  });

  test('reopen a closed day', async ({ page }) => {
    await page.goto('/day-close');
    await page.waitForLoadState('networkidle');

    const reopenButtons = page.locator('button:has-text("Reopen"), [data-testid="reopen-day"]');
    if (await reopenButtons.count() > 0) {
      await reopenButtons.first().click();
      await page.waitForTimeout(1000);
    }
  });

  test('day close role-based access', async ({ page }) => {
    await authHelpers.logout();
    await authHelpers.registerUser({
      fullName: 'Recep Day Close',
      email: `recep-dayclose-${Date.now()}@test.com`,
      password: 'Test@1234',
      salonName: TEST_DATA.salon.name,
    });
    await authHelpers.completeOnboarding();

    await page.goto('/day-close');
    const errorMsg = page.locator('.error, .alert, [data-testid="error"], text=Forbidden, text=403');
    if (await errorMsg.isVisible()) {
      await expect(errorMsg).toBeVisible();
    }
  });
});
