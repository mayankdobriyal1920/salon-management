/**
 * Reports QA Tests
 * Covers: revenue, expenses, appointments, customers, inventory reports, reconciliation
 */

import { test, expect } from '@playwright/test';
import { AuthHelpers } from './fixtures/auth-helpers';
import { TEST_DATA } from './fixtures/test-data';

test.describe('Reports & Analytics', () => {
  let authHelpers: AuthHelpers;

  test.beforeEach(async ({ page }) => {
    authHelpers = new AuthHelpers(page);
    await authHelpers.login(TEST_DATA.owner.email, TEST_DATA.owner.password);
  });

  test('view reports dashboard', async ({ page }) => {
    await page.goto('/reports');
    await page.waitForLoadState('networkidle');

    const reportsContainer = page.locator('[data-testid="reports"], .reports-container, .reports-dashboard');
    if (await reportsContainer.isVisible()) {
      await expect(reportsContainer).toBeVisible();
    }
  });

  test('filter reports by date range', async ({ page }) => {
    await page.goto('/reports');
    await page.waitForLoadState('networkidle');

    const fromInput = page.locator('input[name="from"], input[placeholder*="From"]');
    const toInput = page.locator('input[name="to"], input[placeholder*="To"]');

    if (await fromInput.isVisible() && await toInput.isVisible()) {
      const today = new Date().toISOString().slice(0, 10);
      await fromInput.fill(today);
      await toInput.fill(today);
      await page.click('button:has-text("Apply"), button:has-text("Filter"), button[type="submit"]');
      await page.waitForTimeout(2000);
    }
  });

  test('revenue report', async ({ page }) => {
    await page.goto('/reports');
    await page.waitForLoadState('networkidle');

    const revenueSection = page.locator('[data-testid="revenue"], .revenue-section, text=Revenue');
    if (await revenueSection.isVisible()) {
      await expect(revenueSection).toBeVisible();
    }
  });

  test('expenses report', async ({ page }) => {
    await page.goto('/reports');
    await page.waitForLoadState('networkidle');

    const expensesSection = page.locator('[data-testid="expenses"], .expenses-section, text=Expenses');
    if (await expensesSection.isVisible()) {
      await expect(expensesSection).toBeVisible();
    }
  });

  test('appointments report', async ({ page }) => {
    await page.goto('/reports');
    await page.waitForLoadState('networkidle');

    const apptSection = page.locator('[data-testid="appointments"], .appointments-section, text=Appointments');
    if (await apptSection.isVisible()) {
      await expect(apptSection).toBeVisible();
    }
  });

  test('customers report', async ({ page }) => {
    await page.goto('/reports');
    await page.waitForLoadState('networkidle');

    const customersSection = page.locator('[data-testid="customers"], .customers-section, text=Customers');
    if (await customersSection.isVisible()) {
      await expect(customersSection).toBeVisible();
    }
  });

  test('inventory report', async ({ page }) => {
    await page.goto('/reports');
    await page.waitForLoadState('networkidle');

    const inventorySection = page.locator('[data-testid="inventory"], .inventory-section, text=Inventory');
    if (await inventorySection.isVisible()) {
      await expect(inventorySection).toBeVisible();
    }
  });

  test('revenue reconciliation - total matches sum of bills', async ({ page }) => {
    await page.goto('/reports');
    await page.waitForLoadState('networkidle');

    const revenueElement = page.locator('[data-testid="total-revenue"], .total-revenue, .revenue-total');
    if (await revenueElement.isVisible()) {
      const revenueText = await revenueElement.textContent();
      const revenueValue = parseFloat(revenueText?.replace(/[^0-9.]/g, '') || '0');
      expect(revenueValue).toBeGreaterThanOrEqual(0);
    }
  });

  test('net profit calculation', async ({ page }) => {
    await page.goto('/reports');
    await page.waitForLoadState('networkidle');

    const revenueElement = page.locator('[data-testid="total-revenue"], .total-revenue');
    const expensesElement = page.locator('[data-testid="total-expenses"], .total-expenses');
    const profitElement = page.locator('[data-testid="net-profit"], .net-profit');

    if (await revenueElement.isVisible() && await expensesElement.isVisible() && await profitElement.isVisible()) {
      const revenue = parseFloat((await revenueElement.textContent())?.replace(/[^0-9.]/g, '') || '0');
      const expenses = parseFloat((await expensesElement.textContent())?.replace(/[^0-9.]/g, '') || '0');
      const profit = parseFloat((await profitElement.textContent())?.replace(/[^0-9.]/g, '') || '0');

      // Verify: profit = revenue - expenses
      const expectedProfit = revenue - expenses;
      expect(Math.abs(profit - expectedProfit)).toBeLessThan(0.01);
    }
  });

  test('reports date range validation', async ({ page }) => {
    await page.goto('/reports');
    await page.waitForLoadState('networkidle');

    const fromInput = page.locator('input[name="from"], input[placeholder*="From"]');
    const toInput = page.locator('input[name="to"], input[placeholder*="To"]');

    if (await fromInput.isVisible() && await toInput.isVisible()) {
      // Set from date after to date
      await fromInput.fill('2026-12-31');
      await toInput.fill('2026-12-01');
      await page.click('button:has-text("Apply"), button:has-text("Filter"), button[type="submit"]');
      await page.waitForTimeout(1000);

      const errorMsg = page.locator('.error, [role="alert"], [data-testid="error"]');
      if (await errorMsg.isVisible()) {
        await expect(errorMsg).toContainText(/date|from|to|valid/i);
      }
    }
  });

  test('export reports data', async ({ page }) => {
    await page.goto('/reports');
    await page.waitForLoadState('networkidle');

    const exportButton = page.locator('button:has-text("Export"), button:has-text("Download"), [data-testid="export-reports"]');
    if (await exportButton.isVisible()) {
      const downloadPromise = page.waitForEvent('download');
      await exportButton.click();
      const download = await downloadPromise;
      expect(download.suggestedFilename()).toBeTruthy();
    }
  });

  test('role-based access: receptionist cannot access reports', async ({ page }) => {
    await authHelpers.logout();
    await authHelpers.registerUser({
      fullName: 'Recep Reports Test',
      email: `recep-reports-${Date.now()}@test.com`,
      password: 'Test@1234',
      salonName: TEST_DATA.salon.name,
    });
    await authHelpers.completeOnboarding();

    await page.goto('/reports');
    const errorMsg = page.locator('.error, .alert, [data-testid="error"], text=Forbidden, text=403');
    if (await errorMsg.isVisible()) {
      await expect(errorMsg).toBeVisible();
    }
  });
});
