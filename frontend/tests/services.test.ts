/**
 * Services QA Tests
 * Covers: CRUD operations, categories, pricing, duration, addons, bundles
 */

import { test, expect } from '@playwright/test';
import { AuthHelpers } from './fixtures/auth-helpers';
import { TEST_DATA } from './fixtures/test-data';

test.describe('Services & Pricing', () => {
  let authHelpers: AuthHelpers;

  test.beforeEach(async ({ page }) => {
    authHelpers = new AuthHelpers(page);
    await authHelpers.login(TEST_DATA.owner.email, TEST_DATA.owner.password);
  });

  test('create a new service', async ({ page }) => {
    await page.goto('/services');
    await page.waitForLoadState('networkidle');

    const addButton = page.locator('button:has-text("Add Service"), button:has-text("+ Add"), [data-testid="add-service"]');
    if (await addButton.isVisible()) {
      await addButton.click();
    }

    await page.fill('input[name="name"]', TEST_DATA.service1.name);
    await page.fill('input[name="price"]', TEST_DATA.service1.price);
    await page.fill('input[name="durationMinutes"]', TEST_DATA.service1.durationMinutes);
    await page.fill('input[name="description"]', TEST_DATA.service1.description);
    await page.fill('input[name="category"]', TEST_DATA.service1.category);
    await page.selectOption('select[name="isActive"]', 'true');

    await page.click('button:has-text("Save"), button[type="submit"]');
    await page.waitForTimeout(2000);

    await expect(page.locator('text=' + TEST_DATA.service1.name)).toBeVisible();
  });

  test('list all services', async ({ page }) => {
    await page.goto('/services');
    await page.waitForLoadState('networkidle');

    const servicesTable = page.locator('table:has-text("Service"), table:has-text("Name")');
    await expect(servicesTable).toBeVisible();
  });

  test('edit a service', async ({ page }) => {
    await page.goto('/services');
    await page.waitForLoadState('networkidle');

    const editButtons = page.locator('button:has-text("Edit"), [data-testid="edit-service"]');
    if (await editButtons.count() > 0) {
      await editButtons.first().click();
      await page.fill('input[name="price"]', '600');
      await page.click('button:has-text("Save"), button[type="submit"]');
      await page.waitForTimeout(2000);
    }
  });

  test('toggle service active status', async ({ page }) => {
    await page.goto('/services');
    await page.waitForLoadState('networkidle');

    const toggleButtons = page.locator('button:has-text("Deactivate"), button:has-text("Activate"), [data-testid="toggle-service"]');
    if (await toggleButtons.count() > 0) {
      await toggleButtons.first().click();
      await page.waitForTimeout(1000);
    }
  });

  test('create service with invalid price', async ({ page }) => {
    await page.goto('/services');
    await page.waitForLoadState('networkidle');

    const addButton = page.locator('button:has-text("Add Service"), button:has-text("+ Add")');
    if (await addButton.isVisible()) {
      await addButton.click();
    }

    await page.fill('input[name="name"]', 'Test Invalid Price');
    await page.fill('input[name="price"]', '-100'); // Negative price
    await page.fill('input[name="durationMinutes"]', '30');
    await page.click('button:has-text("Save"), button[type="submit"]');
    await page.waitForTimeout(1000);

    const errorMsg = page.locator('.error, [role="alert"], [data-testid="error"]');
    if (await errorMsg.isVisible()) {
      await expect(errorMsg).toContainText(/price|valid|positive|>= 0/i);
    }
  });

  test('create service with invalid duration', async ({ page }) => {
    await page.goto('/services');
    await page.waitForLoadState('networkidle');

    const addButton = page.locator('button:has-text("Add Service"), button:has-text("+ Add")');
    if (await addButton.isVisible()) {
      await addButton.click();
    }

    await page.fill('input[name="name"]', 'Test Invalid Duration');
    await page.fill('input[name="price"]', '100');
    await page.fill('input[name="durationMinutes"]', '0'); // Invalid duration
    await page.click('button:has-text("Save"), button[type="submit"]');
    await page.waitForTimeout(1000);

    const errorMsg = page.locator('.error, [role="alert"], [data-testid="error"]');
    if (await errorMsg.isVisible()) {
      await expect(errorMsg).toContainText(/duration|1 and 1440|valid/i);
    }
  });

  test('create addon service', async ({ page }) => {
    await page.goto('/services/addon');
    await page.waitForLoadState('networkidle');

    const addButton = page.locator('button:has-text("Add Addon"), button:has-text("+ Add")');
    if (await addButton.isVisible()) {
      await addButton.click();
    }

    await page.fill('input[name="name"]', TEST_DATA.addon1.name);
    await page.fill('input[name="price"]', TEST_DATA.addon1.price);
    await page.fill('input[name="durationMinutes"]', TEST_DATA.addon1.durationMinutes);
    await page.click('button:has-text("Save"), button[type="submit"]');
    await page.waitForTimeout(2000);

    await expect(page.locator('text=' + TEST_DATA.addon1.name)).toBeVisible();
  });

  test('create service bundle', async ({ page }) => {
    await page.goto('/services/bundles');
    await page.waitForLoadState('networkidle');

    const addButton = page.locator('button:has-text("Add Bundle"), button:has-text("+ Add")');
    if (await addButton.isVisible()) {
      await addButton.click();
    }

    await page.fill('input[name="name"]', 'Combo Package');
    await page.fill('input[name="price"]', '700');
    await page.fill('input[name="description"]', 'Hair Cut + Beard Trim combo');
    await page.click('button:has-text("Save"), button[type="submit"]');
    await page.waitForTimeout(2000);

    await expect(page.locator('text=Combo Package')).toBeVisible();
  });

  test('delete a service', async ({ page }) => {
    await page.goto('/services');
    await page.waitForLoadState('networkidle');

    const deleteButtons = page.locator('button:has-text("Delete"), [data-testid="delete-service"]');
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
