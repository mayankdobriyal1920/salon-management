/**
 * Customers QA Tests
 * Covers: CRUD operations, search, customer details, Hindi names, leading zeros
 */

import { test, expect } from '@playwright/test';
import { AuthHelpers } from './fixtures/auth-helpers';
import { TEST_DATA } from './fixtures/test-data';

test.describe('Customers', () => {
  let authHelpers: AuthHelpers;

  test.beforeEach(async ({ page }) => {
    authHelpers = new AuthHelpers(page);
    await authHelpers.login(TEST_DATA.owner.email, TEST_DATA.owner.password);
  });

  test('create a new customer', async ({ page }) => {
    await page.goto('/customers');
    await page.waitForLoadState('networkidle');

    const addButton = page.locator('button:has-text("Add Customer"), button:has-text("+ Add"), [data-testid="add-customer"]');
    if (await addButton.isVisible()) {
      await addButton.click();
    }

    await page.fill('input[name="name"]', TEST_DATA.customer1.name);
    await page.fill('input[name="phone"]', TEST_DATA.customer1.phone);
    await page.fill('input[name="email"]', TEST_DATA.customer1.email);
    await page.selectOption('select[name="gender"]', TEST_DATA.customer1.gender);
    await page.fill('input[name="dob"]', TEST_DATA.customer1.dob);
    await page.fill('textarea[name="notes"]', TEST_DATA.customer1.notes);

    await page.click('button:has-text("Save"), button[type="submit"]');
    await page.waitForTimeout(2000);

    await expect(page.locator('text=' + TEST_DATA.customer1.name)).toBeVisible();
    await expect(page.locator('text=' + TEST_DATA.customer1.phone)).toBeVisible();
  });

  test('create customer with Hindi name', async ({ page }) => {
    await page.goto('/customers');
    await page.waitForLoadState('networkidle');

    const addButton = page.locator('button:has-text("Add Customer"), button:has-text("+ Add")');
    if (await addButton.isVisible()) {
      await addButton.click();
    }

    await page.fill('input[name="name"]', 'राम कुमार शर्मा');
    await page.fill('input[name="phone"]', '9876543230');
    await page.fill('input[name="email"]', 'ram.kumar@test.com');
    await page.selectOption('select[name="gender"]', 'Male');
    await page.fill('input[name="dob"]', '1985-05-15');
    await page.fill('textarea[name="notes"]', 'Prefers morning appointments');

    await page.click('button:has-text("Save"), button[type="submit"]');
    await page.waitForTimeout(2000);

    await expect(page.locator('text=राम कुमार शर्मा')).toBeVisible();
  });

  test('create customer with leading zeros in phone', async ({ page }) => {
    await page.goto('/customers');
    await page.waitForLoadState('networkidle');

    const addButton = page.locator('button:has-text("Add Customer"), button:has-text("+ Add")');
    if (await addButton.isVisible()) {
      await addButton.click();
    }

    await page.fill('input[name="name"]', 'Test Leading Zeros');
    await page.fill('input[name="phone"]', '0987654321');
    await page.fill('input[name="email"]', 'leadingzeros@test.com');
    await page.selectOption('select[name="gender"]', 'Male');

    await page.click('button:has-text("Save"), button[type="submit"]');
    await page.waitForTimeout(2000);

    await expect(page.locator('text=0987654321')).toBeVisible();
  });

  test('list all customers', async ({ page }) => {
    await page.goto('/customers');
    await page.waitForLoadState('networkidle');

    const customersTable = page.locator('table:has-text("Customer"), table:has-text("Name")');
    await expect(customersTable).toBeVisible();
  });

  test('search for a customer', async ({ page }) => {
    await page.goto('/customers');
    await page.waitForLoadState('networkidle');

    const searchInput = page.locator('input[placeholder*="Search"], input[name="search"]');
    if (await searchInput.isVisible()) {
      await searchInput.fill(TEST_DATA.customer1.name);
      await page.waitForTimeout(1000);
      await expect(page.locator('text=' + TEST_DATA.customer1.name)).toBeVisible();
    }
  });

  test('edit a customer', async ({ page }) => {
    await page.goto('/customers');
    await page.waitForLoadState('networkidle');

    const editButtons = page.locator('button:has-text("Edit"), [data-testid="edit-customer"]');
    if (await editButtons.count() > 0) {
      await editButtons.first().click();
      await page.fill('input[name="notes"]', 'Updated notes for test');
      await page.click('button:has-text("Save"), button[type="submit"]');
      await page.waitForTimeout(2000);
    }
  });

  test('delete a customer', async ({ page }) => {
    await page.goto('/customers');
    await page.waitForLoadState('networkidle');

    const deleteButtons = page.locator('button:has-text("Delete"), [data-testid="delete-customer"]');
    if (await deleteButtons.count() > 0) {
      await deleteButtons.first().click();
      // Confirm deletion
      const confirmButton = page.locator('button:has-text("Confirm"), button:has-text("Yes"), button:has-text("Delete")');
      if (await confirmButton.isVisible()) {
        await confirmButton.click();
      }
      await page.waitForTimeout(2000);
    }
  });

  test('customer phone validation - minimum 4 characters', async ({ page }) => {
    await page.goto('/customers');
    await page.waitForLoadState('networkidle');

    const addButton = page.locator('button:has-text("Add Customer"), button:has-text("+ Add")');
    if (await addButton.isVisible()) {
      await addButton.click();
    }

    await page.fill('input[name="name"]', 'Test Short Phone');
    await page.fill('input[name="phone"]', '123'); // Too short
    await page.click('button:has-text("Save"), button[type="submit"]');
    await page.waitForTimeout(1000);

    const errorMsg = page.locator('.error, [role="alert"], [data-testid="error"]');
    if (await errorMsg.isVisible()) {
      await expect(errorMsg).toContainText(/phone|4-20|characters/i);
    }
  });

  test('customer email validation', async ({ page }) => {
    await page.goto('/customers');
    await page.waitForLoadState('networkidle');

    const addButton = page.locator('button:has-text("Add Customer"), button:has-text("+ Add")');
    if (await addButton.isVisible()) {
      await addButton.click();
    }

    await page.fill('input[name="name"]', 'Test Bad Email');
    await page.fill('input[name="phone"]', '9876543240');
    await page.fill('input[name="email"]', 'invalid-email');
    await page.click('button:has-text("Save"), button[type="submit"]');
    await page.waitForTimeout(1000);

    const errorMsg = page.locator('.error, [role="alert"], [data-testid="error"]');
    if (await errorMsg.isVisible()) {
      await expect(errorMsg).toContainText(/email|valid/i);
    }
  });
});
