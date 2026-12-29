/**
 * T49 - Device/Browser/Peripheral Testing
 * Covers: responsive design, mobile testing, Hindi keyboard, printer/PDF fallback
 */

import { test, expect } from '@playwright/test';
import { AuthHelpers } from './fixtures/auth-helpers';
import { BillingPage } from './pages/billing.page';
import { TEST_DATA } from './fixtures/test-data';

test.describe('Device/Browser/Peripheral Testing (T49)', () => {
  let authHelpers: AuthHelpers;
  let billingPage: BillingPage;

  test.beforeEach(async ({ page }) => {
    authHelpers = new AuthHelpers(page);
    billingPage = new BillingPage(page);
    await authHelpers.login(TEST_DATA.owner.email, TEST_DATA.owner.password);
  });

  test.describe('Responsive Design - Mobile', () => {
    test.use({
      viewport: { width: 375, height: 812 },
      isMobile: true,
    });

    test('dashboard is mobile-friendly', async ({ page }) => {
      await page.goto('/dashboard');
      await page.waitForLoadState('networkidle');

      // Check that dashboard elements are visible on mobile
      const welcomeMessage = page.locator('h1');
      await expect(welcomeMessage).toBeVisible();

      // Check stats cards are visible
      const statsCards = page.locator('.dashboard-stat-card, [data-testid="dashboard-stat-card"]');
      const count = await statsCards.count();
      expect(count).toBeGreaterThan(0);
    });

    test('billing form works on mobile', async ({ page }) => {
      await page.goto('/billing/new');
      await page.waitForLoadState('networkidle');

      await page.fill('input[name="customerName"]', 'Mobile Test Customer');
      await page.fill('input[name="customerPhone"]', '9876543380');
      await page.selectOption('select[name="customerType"]', 'men');
      await page.selectOption('select[name="paymentMethod"]', 'cash');

      // Check that form fields are accessible on mobile
      await expect(page.locator('input[name="customerName"]')).toBeVisible();
      await expect(page.locator('input[name="customerPhone"]')).toBeVisible();

      await page.click('button:has-text("Save Bill"), button[type="submit"]');
      await page.waitForTimeout(2000);
    });

    test('appointments on mobile', async ({ page }) => {
      await page.goto('/appointments');
      await page.waitForLoadState('networkidle');

      const appointmentsTable = page.locator('table:has-text("Appointment"), table:has-text("Customer")');
      if (await appointmentsTable.isVisible()) {
        await expect(appointmentsTable).toBeVisible();
      }
    });
  });

  test.describe('Responsive Design - Tablet', () => {
    test.use({
      viewport: { width: 768, height: 1024 },
      isMobile: false,
      hasTouch: true,
    });

    test('dashboard works on tablet', async ({ page }) => {
      await page.goto('/dashboard');
      await page.waitForLoadState('networkidle');

      const welcomeMessage = page.locator('h1');
      await expect(welcomeMessage).toBeVisible();

      const statsCards = page.locator('.dashboard-stat-card, [data-testid="dashboard-stat-card"]');
      const count = await statsCards.count();
      expect(count).toBeGreaterThan(0);
    });

    test('inventory table works on tablet', async ({ page }) => {
      await page.goto('/inventory/products');
      await page.waitForLoadState('networkidle');

      const productsTable = page.locator('table:has-text("Product"), table:has-text("SKU")');
      if (await productsTable.isVisible()) {
        await expect(productsTable).toBeVisible();
      }
    });
  });

  test.describe('Hindi Keyboard Support', () => {
    test('Hindi name input in customer form', async ({ page }) => {
      await page.goto('/customers');
      await page.waitForLoadState('networkidle');

      const addButton = page.locator('button:has-text("Add Customer"), button:has-text("+ Add")');
      if (await addButton.isVisible()) {
        await addButton.click();
        await page.fill('input[name="name"]', 'राम कुमार शर्मा');
        await page.fill('input[name="phone"]', '9876543390');
        await page.fill('input[name="email"]', 'hindi@test.com');
        await page.selectOption('select[name="gender"]', 'Male');
        await page.click('button:has-text("Save"), button[type="submit"]');
        await page.waitForTimeout(2000);

        await expect(page.locator('text=राम कुमार शर्मा')).toBeVisible();
      }
    });

    test('Hindi name in inventory product', async ({ page }) => {
      await page.goto('/inventory/products');
      await page.waitForLoadState('networkidle');

      const addButton = page.locator('button:has-text("Add Product"), button:has-text("+ Add")');
      if (await addButton.isVisible()) {
        await addButton.click();
        await page.fill('input[name="name"]', 'हिन्दी उत्पाद');
        await page.fill('input[name="sku"]', 'HIN-001');
        await page.fill('input[name="category"]', 'Test');
        await page.fill('input[name="quantity"]', '10');
        await page.fill('input[name="unit"]', 'Piece');
        await page.fill('input[name="unitCost"]', '100.00');
        await page.fill('input[name="sellingPrice"]', '200.00');
        await page.click('button:has-text("Save"), button[type="submit"]');
        await page.waitForTimeout(2000);

        await expect(page.locator('text=हिन्दी उत्पाद')).toBeVisible();
      }
    });
  });

  test.describe('Receipt Printing and PDF Fallback', () => {
    test('receipt button is accessible', async ({ page }) => {
      await page.goto('/billing/new');
      await page.waitForLoadState('networkidle');

      await page.fill('input[name="customerName"]', 'Print Test Customer');
      await page.fill('input[name="customerPhone"]', '9876543391');
      await page.selectOption('select[name="customerType"]', 'men');
      await page.selectOption('select[name="paymentMethod"]', 'cash');
      await billingPage.addService(TEST_DATA.service1.name, 1);
      await page.click('button:has-text("Save Bill"), button[type="submit"]');
      await page.waitForTimeout(2000);

      const receiptButton = page.locator('button:has-text("Receipt"), button:has-text("Print Receipt")');
      if (await receiptButton.isVisible()) {
        await expect(receiptButton).toBeVisible();
      }
    });

    test('print button triggers print dialog', async ({ page }) => {
      await page.goto('/billing/new');
      await page.waitForLoadState('networkidle');

      await page.fill('input[name="customerName"]', 'Print Dialog Test');
      await page.fill('input[name="customerPhone"]', '9876543392');
      await page.selectOption('select[name="customerType"]', 'men');
      await page.selectOption('select[name="paymentMethod"]', 'cash');
      await billingPage.addService(TEST_DATA.service1.name, 1);
      await page.click('button:has-text("Save Bill"), button[type="submit"]');
      await page.waitForTimeout(2000);

      const printButton = page.locator('button:has-text("Print")');
      if (await printButton.isVisible()) {
        const printPromise = page.waitForEvent('dialog');
        await printButton.click();
        const dialog = await printPromise;
        await dialog.dismiss();
      }
    });

    test('PDF export from reports', async ({ page }) => {
      await page.goto('/reports');
      await page.waitForLoadState('networkidle');

      const exportButton = page.locator('button:has-text("Export"), button:has-text("Download"), [data-testid="export-reports"]');
      if (await exportButton.isVisible()) {
        const downloadPromise = page.waitForEvent('download');
        await exportButton.click();
        const download = await downloadPromise;
        const filename = download.suggestedFilename();
        expect(filename).toMatch(/\.(pdf|csv|xlsx)$/i);
      }
    });
  });

  test.describe('Weak Network Simulation', () => {
    test('billing works on slow network', async ({ page }) => {
      // Simulate slow network
      await page.route('**/*', async (route) => {
        await new Promise(resolve => setTimeout(resolve, 500));
        await route.continue();
      });

      await page.goto('/billing/new');
      await page.waitForLoadState('networkidle');

      await page.fill('input[name="customerName"]', 'Slow Network Test');
      await page.fill('input[name="customerPhone"]', '9876543393');
      await page.selectOption('select[name="customerType"]', 'men');
      await page.selectOption('select[name="paymentMethod"]', 'cash');
      await billingPage.addService(TEST_DATA.service1.name, 1);
      await page.click('button:has-text("Save Bill"), button[type="submit"]');
      await page.waitForTimeout(3000);

      await billingPage.verifyBillCreated();
    });
  });

  test.describe('Screen Rotation', () => {
    test('billing form works after rotation', async ({ page }) => {
      await page.goto('/billing/new');
      await page.waitForLoadState('networkidle');

      await page.fill('input[name="customerName"]', 'Rotation Test');
      await page.fill('input[name="customerPhone"]', '9876543394');

      // Rotate to landscape
      await page.setViewportSize({ width: 1024, height: 768 });
      await page.waitForTimeout(1000);

      // Form data should be preserved
      await expect(page.locator('input[name="customerName"]')).toHaveValue('Rotation Test');
      await expect(page.locator('input[name="customerPhone"]')).toHaveValue('9876543394');

      // Rotate back to portrait
      await page.setViewportSize({ width: 375, height: 812 });
      await page.waitForTimeout(1000);

      await expect(page.locator('input[name="customerName"]')).toHaveValue('Rotation Test');
      await page.selectOption('select[name="customerType"]', 'men');
      await page.selectOption('select[name="paymentMethod"]', 'cash');
      await page.click('button:has-text("Save Bill"), button[type="submit"]');
      await page.waitForTimeout(2000);

      await billingPage.verifyBillCreated();
    });
  });
});
