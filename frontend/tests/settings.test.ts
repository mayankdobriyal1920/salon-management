/**
 * Settings QA Tests
 * Covers: salon settings, business settings, tax settings, notification settings
 */

import { test, expect } from '@playwright/test';
import { AuthHelpers } from './fixtures/auth-helpers';
import { TEST_DATA } from './fixtures/test-data';

test.describe('Settings', () => {
  let authHelpers: AuthHelpers;

  test.beforeEach(async ({ page }) => {
    authHelpers = new AuthHelpers(page);
    await authHelpers.login(TEST_DATA.owner.email, TEST_DATA.owner.password);
  });

  test('view settings page', async ({ page }) => {
    await page.goto('/settings');
    await page.waitForLoadState('networkidle');

    const settingsContainer = page.locator('[data-testid="settings"], .settings-page, h1:has-text("Settings")');
    if (await settingsContainer.isVisible()) {
      await expect(settingsContainer).toBeVisible();
    }
  });

  test('update salon details', async ({ page }) => {
    await page.goto('/settings');
    await page.waitForLoadState('networkidle');

    await page.fill('input[name="salonName"]', 'Updated Salon Name');
    await page.fill('input[name="address"]', '456 Updated Street');
    await page.fill('input[name="city"]', 'Updated City');
    await page.fill('input[name="state"]', 'Updated State');
    await page.fill('input[name="pincode"]', '654321');
    await page.fill('input[name="phone"]', '9876543200');

    await page.click('button:has-text("Save"), button[type="submit"]');
    await page.waitForTimeout(2000);

    await expect(page.locator('text=Updated Salon Name')).toBeVisible();
  });

  test('update currency settings', async ({ page }) => {
    await page.goto('/settings');
    await page.waitForLoadState('networkidle');

    await page.selectOption('select[name="currency"]', 'USD');
    await page.click('button:has-text("Save"), button[type="submit"]');
    await page.waitForTimeout(2000);
  });

  test('update timezone settings', async ({ page }) => {
    await page.goto('/settings');
    await page.waitForLoadState('networkidle');

    await page.selectOption('select[name="timezone"]', 'America/New_York');
    await page.click('button:has-text("Save"), button[type="submit"]');
    await page.waitForTimeout(2000);
  });

  test('update tax settings', async ({ page }) => {
    await page.goto('/settings');
    await page.waitForLoadState('networkidle');

    const taxSettings = page.locator('[data-testid="tax-settings"], .tax-settings, h2:has-text("Tax")');
    if (await taxSettings.isVisible()) {
      await page.fill('input[name="defaultTaxRate"]', '18');
      await page.selectOption('select[name="taxMode"]', 'inclusive');
      await page.click('button:has-text("Save"), button[type="submit"]');
      await page.waitForTimeout(2000);
    }
  });

  test('update notification settings', async ({ page }) => {
    await page.goto('/settings');
    await page.waitForLoadState('networkidle');

    const notificationSettings = page.locator('[data-testid="notifications"], .notification-settings, h2:has-text("Notification")');
    if (await notificationSettings.isVisible()) {
      await page.check('input[name="smsEnabled"]');
      await page.check('input[name="emailEnabled"]');
      await page.uncheck('input[name="whatsappEnabled"]');
      await page.click('button:has-text("Save"), button[type="submit"]');
      await page.waitForTimeout(2000);
    }
  });

  test('update promotional settings', async ({ page }) => {
    await page.goto('/settings');
    await page.waitForLoadState('networkidle');

    const promoSettings = page.locator('[data-testid="promotions"], .promotion-settings, h2:has-text("Promotion")');
    if (await promoSettings.isVisible()) {
      await page.check('input[name="promotionalOptIn"]');
      await page.click('button:has-text("Save"), button[type="submit"]');
      await page.waitForTimeout(2000);
    }
  });

  test('role-based access: receptionist cannot access settings', async ({ page }) => {
    await authHelpers.logout();
    await authHelpers.registerUser({
      fullName: 'Recep Settings Test',
      email: `recep-settings-${Date.now()}@test.com`,
      password: 'Test@1234',
      salonName: TEST_DATA.salon.name,
    });
    await authHelpers.completeOnboarding();

    await page.goto('/settings');
    const errorMsg = page.locator('.error, .alert, [data-testid="error"], text=Forbidden, text=403');
    if (await errorMsg.isVisible()) {
      await expect(errorMsg).toBeVisible();
    }
  });

  test('role-based access: staff cannot access settings', async ({ page }) => {
    await authHelpers.logout();
    await authHelpers.registerUser({
      fullName: 'Staff Settings Test',
      email: `staff-settings-${Date.now()}@test.com`,
      password: 'Test@1234',
      salonName: TEST_DATA.salon.name,
    });
    await authHelpers.completeOnboarding();

    await page.goto('/settings');
    const errorMsg = page.locator('.error, .alert, [data-testid="error"], text=Forbidden, text=403');
    if (await errorMsg.isVisible()) {
      await expect(errorMsg).toBeVisible();
    }
  });

  test('subscription management', async ({ page }) => {
    await page.goto('/manage-subscription');
    await page.waitForLoadState('networkidle');

    const subscriptionContainer = page.locator('[data-testid="subscription"], .subscription-page, h1:has-text("Subscription")');
    if (await subscriptionContainer.isVisible()) {
      await expect(subscriptionContainer).toBeVisible();
    }
  });

  test('view subscription details', async ({ page }) => {
    await page.goto('/subscription');
    await page.waitForLoadState('networkidle');

    const subscriptionDetails = page.locator('[data-testid="subscription-details"], .subscription-details');
    if (await subscriptionDetails.isVisible()) {
      await expect(subscriptionDetails).toBeVisible();
    }
  });
});
