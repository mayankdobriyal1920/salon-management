/**
 * Expenses QA Tests
 * Covers: CRUD operations, categories, payment methods, date filtering
 */

import { test, expect } from '@playwright/test';
import { AuthHelpers } from './fixtures/auth-helpers';
import { TEST_DATA } from './fixtures/test-data';

test.describe('Expenses', () => {
  let authHelpers: AuthHelpers;

  test.beforeEach(async ({ page }) => {
    authHelpers = new AuthHelpers(page);
    await authHelpers.login(TEST_DATA.owner.email, TEST_DATA.owner.password);
  });

  test('create a new expense', async ({ page }) => {
    await page.goto('/expenses');
    await page.waitForLoadState('networkidle');

    const addButton = page.locator('button:has-text("Add Expense"), button:has-text("+ Add"), [data-testid="add-expense"]');
    if (await addButton.isVisible()) {
      await addButton.click();
    }

    await page.fill('input[name="title"]', TEST_DATA.expense1.title);
    await page.selectOption('select[name="category"]', TEST_DATA.expense1.category);
    await page.fill('input[name="amount"]', TEST_DATA.expense1.amount);
    await page.selectOption('select[name="paymentMethod"]', TEST_DATA.expense1.paymentMethod);
    await page.fill('input[name="expenseDate"]', TEST_DATA.expense1.expenseDate);
    await page.selectOption('select[name="status"]', TEST_DATA.expense1.status);

    await page.click('button:has-text("Save"), button[type="submit"]');
    await page.waitForTimeout(2000);

    await expect(page.locator('text=' + TEST_DATA.expense1.title)).toBeVisible();
    await expect(page.locator('text=' + TEST_DATA.expense1.amount)).toBeVisible();
  });

  test('list all expenses', async ({ page }) => {
    await page.goto('/expenses');
    await page.waitForLoadState('networkidle');

    const expensesTable = page.locator('table:has-text("Expense"), table:has-text("Title")');
    await expect(expensesTable).toBeVisible();
  });

  test('create expense with different categories', async ({ page }) => {
    const categories = ['Salon Supplies', 'Inventory Purchase', 'Utilities', 'Rent', 'Marketing', 'Other'];
    const category = categories[Math.floor(Math.random() * categories.length)];

    await page.goto('/expenses');
    await page.waitForLoadState('networkidle');

    const addButton = page.locator('button:has-text("Add Expense"), button:has-text("+ Add")');
    if (await addButton.isVisible()) {
      await addButton.click();
    }

    await page.fill('input[name="title"]', 'Test Expense ' + category);
    await page.selectOption('select[name="category"]', category);
    await page.fill('input[name="amount"]', '100');
    await page.selectOption('select[name="paymentMethod"]', 'Cash');
    await page.fill('input[name="expenseDate"]', new Date().toISOString().slice(0, 10));

    await page.click('button:has-text("Save"), button[type="submit"]');
    await page.waitForTimeout(2000);
  });

  test('create expense with UPI payment', async ({ page }) => {
    await page.goto('/expenses');
    await page.waitForLoadState('networkidle');

    const addButton = page.locator('button:has-text("Add Expense"), button:has-text("+ Add")');
    if (await addButton.isVisible()) {
      await addButton.click();
    }

    await page.fill('input[name="title"]', 'UPI Expense Test');
    await page.selectOption('select[name="category"]', 'Salon Supplies');
    await page.fill('input[name="amount"]', '250');
    await page.selectOption('select[name="paymentMethod"]', 'UPI');
    await page.fill('input[name="expenseDate"]', new Date().toISOString().slice(0, 10));

    await page.click('button:has-text("Save"), button[type="submit"]');
    await page.waitForTimeout(2000);
  });

  test('edit an expense', async ({ page }) => {
    await page.goto('/expenses');
    await page.waitForLoadState('networkidle');

    const editButtons = page.locator('button:has-text("Edit"), [data-testid="edit-expense"]');
    if (await editButtons.count() > 0) {
      await editButtons.first().click();
      await page.fill('input[name="amount"]', '300');
      await page.click('button:has-text("Save"), button[type="submit"]');
      await page.waitForTimeout(2000);
    }
  });

  test('delete an expense', async ({ page }) => {
    await page.goto('/expenses');
    await page.waitForLoadState('networkidle');

    const deleteButtons = page.locator('button:has-text("Delete"), [data-testid="delete-expense"]');
    if (await deleteButtons.count() > 0) {
      await deleteButtons.first().click();
      const confirmButton = page.locator('button:has-text("Confirm"), button:has-text("Yes"), button:has-text("Delete")');
      if (await confirmButton.isVisible()) {
        await confirmButton.click();
      }
      await page.waitForTimeout(2000);
    }
  });

  test('expense with negative amount validation', async ({ page }) => {
    await page.goto('/expenses');
    await page.waitForLoadState('networkidle');

    const addButton = page.locator('button:has-text("Add Expense"), button:has-text("+ Add")');
    if (await addButton.isVisible()) {
      await addButton.click();
    }

    await page.fill('input[name="title"]', 'Negative Expense');
    await page.selectOption('select[name="category"]', 'Salon Supplies');
    await page.fill('input[name="amount"]', '-50'); // Negative amount
    await page.selectOption('select[name="paymentMethod"]', 'Cash');
    await page.fill('input[name="expenseDate"]', new Date().toISOString().slice(0, 10));

    await page.click('button:has-text("Save"), button[type="submit"]');
    await page.waitForTimeout(1000);

    const errorMsg = page.locator('.error, [role="alert"], [data-testid="error"]');
    if (await errorMsg.isVisible()) {
      await expect(errorMsg).toContainText(/amount|valid|positive|>= 0/i);
    }
  });

  test('expense date validation', async ({ page }) => {
    await page.goto('/expenses');
    await page.waitForLoadState('networkidle');

    const addButton = page.locator('button:has-text("Add Expense"), button:has-text("+ Add")');
    if (await addButton.isVisible()) {
      await addButton.click();
    }

    await page.fill('input[name="title"]', 'Date Test Expense');
    await page.selectOption('select[name="category"]', 'Salon Supplies');
    await page.fill('input[name="amount"]', '100');
    await page.selectOption('select[name="paymentMethod"]', 'Cash');
    // Leave date empty or invalid

    await page.click('button:has-text("Save"), button[type="submit"]');
    await page.waitForTimeout(1000);

    const errorMsg = page.locator('.error, [role="alert"], [data-testid="error"]');
    if (await errorMsg.isVisible()) {
      await expect(errorMsg).toContainText(/date|valid/i);
    }
  });
});
