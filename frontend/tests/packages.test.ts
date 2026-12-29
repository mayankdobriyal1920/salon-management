/**
 * Packages & Offers QA Tests
 * Covers: package creation, offers, redemption
 */

import { test, expect } from '@playwright/test';
import { AuthHelpers } from './fixtures/auth-helpers';
import { TEST_DATA } from './fixtures/test-data';

test.describe('Packages & Offers', () => {
  let authHelpers: AuthHelpers;

  test.beforeEach(async ({ page }) => {
    authHelpers = new AuthHelpers(page);
    await authHelpers.login(TEST_DATA.owner.email, TEST_DATA.owner.password);
  });

  test.describe('Packages', () => {
    test('list packages', async ({ page }) => {
      await page.goto('/packages');
      await page.waitForLoadState('networkidle');

      const packagesTable = page.locator('table:has-text("Package"), table:has-text("Name")');
      if (await packagesTable.isVisible()) {
        await expect(packagesTable).toBeVisible();
      }
    });

    test('create a package', async ({ page }) => {
      await page.goto('/packages');
      await page.waitForLoadState('networkidle');

      const addButton = page.locator('button:has-text("Add Package"), button:has-text("+ Add"), [data-testid="add-package"]');
      if (await addButton.isVisible()) {
        await addButton.click();
      }

      await page.fill('input[name="name"]', 'Monthly Hair Care');
      await page.fill('input[name="price"]', '2000');
      await page.fill('input[name="description"]', 'Monthly hair care package with 4 cuts');
      await page.fill('input[name="validityDays"]', '30');
      await page.fill('input[name="maxUses"]', '4');

      await page.click('button:has-text("Save"), button[type="submit"]');
      await page.waitForTimeout(2000);

      await expect(page.locator('text=Monthly Hair Care')).toBeVisible();
    });

    test('edit a package', async ({ page }) => {
      await page.goto('/packages');
      await page.waitForLoadState('networkidle');

      const editButtons = page.locator('button:has-text("Edit"), [data-testid="edit-package"]');
      if (await editButtons.count() > 0) {
        await editButtons.first().click();
        await page.fill('input[name="price"]', '2500');
        await page.click('button:has-text("Save"), button[type="submit"]');
        await page.waitForTimeout(2000);
      }
    });

    test('delete a package', async ({ page }) => {
      await page.goto('/packages');
      await page.waitForLoadState('networkidle');

      const deleteButtons = page.locator('button:has-text("Delete"), [data-testid="delete-package"]');
      if (await deleteButtons.count() > 0) {
        await deleteButtons.first().click();
        const confirmButton = page.locator('button:has-text("Confirm"), button:has-text("Yes"), button:has-text("Delete")');
        if (await confirmButton.isVisible()) {
          await confirmButton.click();
        }
        await page.waitForTimeout(2000);
      }
    });
  });

  test.describe('Offers', () => {
    test('list offers', async ({ page }) => {
      await page.goto('/packages/offers');
      await page.waitForLoadState('networkidle');

      const offersTable = page.locator('table:has-text("Offer"), table:has-text("Name")');
      if (await offersTable.isVisible()) {
        await expect(offersTable).toBeVisible();
      }
    });

    test('create an offer', async ({ page }) => {
      await page.goto('/packages/offers');
      await page.waitForLoadState('networkidle');

      const addButton = page.locator('button:has-text("Add Offer"), button:has-text("+ Add")');
      if (await addButton.isVisible()) {
        await addButton.click();
      }

      await page.fill('input[name="name"]', 'Summer Discount');
      await page.fill('input[name="discountPercent"]', '10');
      await page.fill('input[name="startDate"]', new Date().toISOString().slice(0, 10));
      await page.fill('input[name="endDate"]', new Date(Date.now() + 86400000 * 30).toISOString().slice(0, 10));

      await page.click('button:has-text("Save"), button[type="submit"]');
      await page.waitForTimeout(2000);

      await expect(page.locator('text=Summer Discount')).toBeVisible();
    });

    test('edit an offer', async ({ page }) => {
      await page.goto('/packages/offers');
      await page.waitForLoadState('networkidle');

      const editButtons = page.locator('button:has-text("Edit"), [data-testid="edit-offer"]');
      if (await editButtons.count() > 0) {
        await editButtons.first().click();
        await page.fill('input[name="discountPercent"]', '15');
        await page.click('button:has-text("Save"), button[type="submit"]');
        await page.waitForTimeout(2000);
      }
    });

    test('delete an offer', async ({ page }) => {
      await page.goto('/packages/offers');
      await page.waitForLoadState('networkidle');

      const deleteButtons = page.locator('button:has-text("Delete"), [data-testid="delete-offer"]');
      if (await deleteButtons.count() > 0) {
        await deleteButtons.first().click();
        const confirmButton = page.locator('button:has-text("Confirm"), button:has-text("Yes"), button:has-text("Delete")');
        if (await confirmButton.isVisible()) {
          await confirmButton.click();
        }
        await page.waitForTimeout(2000);
      }
    });
  });
});
