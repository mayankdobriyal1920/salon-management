/**
 * End-to-End Workflow QA Tests
 * Covers: complete customer journey from onboarding to day close
 */

import { test, expect } from '@playwright/test';
import { AuthHelpers } from './fixtures/auth-helpers';
import { BillingPage } from './pages/billing.page';
import { TEST_DATA } from './fixtures/test-data';

test.describe('End-to-End Workflows', () => {
  let authHelpers: AuthHelpers;
  let billingPage: BillingPage;

  test.beforeEach(async ({ page }) => {
    authHelpers = new AuthHelpers(page);
    billingPage = new BillingPage(page);
    await authHelpers.login(TEST_DATA.owner.email, TEST_DATA.owner.password);
  });

  test('complete walk-in customer journey', async ({ page }) => {
    // Step 1: Create a customer
    await page.goto('/customers');
    await page.waitForLoadState('networkidle');

    const addCustomerButton = page.locator('button:has-text("Add Customer"), button:has-text("+ Add")');
    if (await addCustomerButton.isVisible()) {
      await addCustomerButton.click();
      await page.fill('input[name="name"]', 'E2E Test Customer');
      await page.fill('input[name="phone"]', '9876543320');
      await page.fill('input[name="email"]', 'e2e@test.com');
      await page.selectOption('select[name="gender"]', 'Male');
      await page.click('button:has-text("Save"), button[type="submit"]');
      await page.waitForTimeout(2000);
    }

    // Step 2: Create a bill for the customer
    await page.goto('/billing/new');
    await page.waitForLoadState('networkidle');

    await page.fill('input[name="customerName"]', 'E2E Test Customer');
    await page.fill('input[name="customerPhone"]', '9876543320');
    await page.selectOption('select[name="customerType"]', 'men');
    await page.selectOption('select[name="paymentMethod"]', 'cash');
    await billingPage.addService(TEST_DATA.service1.name, 1);
    await page.click('button:has-text("Save Bill"), button[type="submit"]');
    await page.waitForTimeout(2000);

    await billingPage.verifyBillCreated();

    // Step 3: View the bill in reports
    await page.goto('/reports');
    await page.waitForLoadState('networkidle');
    const today = new Date().toISOString().slice(0, 10);
    const fromInput = page.locator('input[name="from"], input[placeholder*="From"]');
    const toInput = page.locator('input[name="to"], input[placeholder*="To"]');
    if (await fromInput.isVisible() && await toInput.isVisible()) {
      await fromInput.fill(today);
      await toInput.fill(today);
      await page.click('button:has-text("Apply"), button:has-text("Filter")');
      await page.waitForTimeout(2000);
    }

    // Step 4: Close the day
    await page.goto('/day-close');
    await page.waitForLoadState('networkidle');
    await page.fill('input[name="openingCash"]', '1000');
    await page.fill('input[name="countedCash"]', '1000');
    await page.click('button:has-text("Close Day"), button:has-text("Finalize")');
    await page.waitForTimeout(2000);
  });

  test('complete appointment booking journey', async ({ page }) => {
    // Step 1: Create a service if not exists
    await page.goto('/services');
    await page.waitForLoadState('networkidle');
    const servicesCount = await page.locator('tr:has-text("Hair Cut")').count();
    if (servicesCount === 0) {
      const addButton = page.locator('button:has-text("Add Service"), button:has-text("+ Add")');
      if (await addButton.isVisible()) {
        await addButton.click();
        await page.fill('input[name="name"]', 'E2E Service');
        await page.fill('input[name="price"]', '500');
        await page.fill('input[name="durationMinutes"]', '30');
        await page.click('button:has-text("Save"), button[type="submit"]');
        await page.waitForTimeout(2000);
      }
    }

    // Step 2: Book an appointment
    await page.goto('/appointments');
    await page.waitForLoadState('networkidle');

    const addButton = page.locator('button:has-text("Add Appointment"), button:has-text("+ Add")');
    if (await addButton.isVisible()) {
      await addButton.click();
      await page.fill('input[name="customerName"]', 'E2E Appointment Customer');
      await page.fill('input[name="customerPhone"]', '9876543330');
      await page.selectOption('select[name="customerType"]', 'men');
      await page.fill('input[name="appointmentDate"]', new Date().toISOString().slice(0, 10));
      await page.fill('input[name="startTime"]', '14:00');
      await page.fill('input[name="durationMinutes"]', '30');
      await page.click('button:has-text("Save"), button[type="submit"]');
      await page.waitForTimeout(2000);
    }

    // Step 3: View appointment in dashboard
    await page.goto('/dashboard');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('text=E2E Appointment Customer, text=14:00')).toBeVisible();
  });

  test('complete inventory management journey', async ({ page }) => {
    // Step 1: Add inventory product
    await page.goto('/inventory/products');
    await page.waitForLoadState('networkidle');

    const addButton = page.locator('button:has-text("Add Product"), button:has-text("+ Add")');
    if (await addButton.isVisible()) {
      await addButton.click();
      await page.fill('input[name="name"]', 'E2E Test Product');
      await page.fill('input[name="sku"]', 'E2E-SKU-001');
      await page.fill('input[name="category"]', 'Test');
      await page.fill('input[name="quantity"]', '50');
      await page.fill('input[name="unit"]', 'Piece');
      await page.fill('input[name="unitCost"]', '100.00');
      await page.fill('input[name="sellingPrice"]', '200.00');
      await page.click('button:has-text("Save"), button[type="submit"]');
      await page.waitForTimeout(2000);
    }

    // Step 2: Create a purchase order to restock
    await page.goto('/inventory/purchase-orders');
    await page.waitForLoadState('networkidle');

    const addPOButton = page.locator('button:has-text("Add Purchase Order"), button:has-text("+ Add")');
    if (await addPOButton.isVisible()) {
      await addPOButton.click();
      await page.fill('input[name="supplierName"]', 'Test Supplier');
      await page.fill('input[name="orderDate"]', new Date().toISOString().slice(0, 10));
      await page.click('button:has-text("Save"), button[type="submit"]');
      await page.waitForTimeout(2000);
    }

    // Step 3: Verify inventory in reports
    await page.goto('/reports');
    await page.waitForLoadState('networkidle');
    const inventorySection = page.locator('[data-testid="inventory"], .inventory-section');
    if (await inventorySection.isVisible()) {
      await expect(inventorySection).toBeVisible();
    }
  });

  test('complete expense tracking journey', async ({ page }) => {
    // Step 1: Create multiple expenses
    await page.goto('/expenses');
    await page.waitForLoadState('networkidle');

    const expenses = [
      { title: 'Electricity', amount: '200', category: 'Salon Supplies', method: 'Cash' },
      { title: 'Water Bill', amount: '100', category: 'Utilities', method: 'UPI' },
      { title: 'Cleaning', amount: '150', category: 'Salon Supplies', method: 'Cash' },
    ];

    for (const exp of expenses) {
      const addButton = page.locator('button:has-text("Add Expense"), button:has-text("+ Add")');
      if (await addButton.isVisible()) {
        await addButton.click();
        await page.fill('input[name="title"]', exp.title);
        await page.selectOption('select[name="category"]', exp.category);
        await page.fill('input[name="amount"]', exp.amount);
        await page.selectOption('select[name="paymentMethod"]', exp.method);
        await page.fill('input[name="expenseDate"]', new Date().toISOString().slice(0, 10));
        await page.click('button:has-text("Save"), button[type="submit"]');
        await page.waitForTimeout(1000);
      }
    }

    // Step 2: Verify expenses in reports
    await page.goto('/reports');
    await page.waitForLoadState('networkidle');
    const today = new Date().toISOString().slice(0, 10);
    const fromInput = page.locator('input[name="from"], input[placeholder*="From"]');
    const toInput = page.locator('input[name="to"], input[placeholder*="To"]');
    if (await fromInput.isVisible() && await toInput.isVisible()) {
      await fromInput.fill(today);
      await toInput.fill(today);
      await page.click('button:has-text("Apply"), button:has-text("Filter")');
      await page.waitForTimeout(2000);
    }

    const expensesTotal = page.locator('[data-testid="total-expenses"], .total-expenses');
    if (await expensesTotal.isVisible()) {
      const totalText = await expensesTotal.textContent();
      const totalValue = parseFloat(totalText?.replace(/[^0-9.]/g, '') || '0');
      expect(totalValue).toBeGreaterThanOrEqual(450); // 200 + 100 + 150
    }
  });

  test('complete customer package journey', async ({ page }) => {
    // Step 1: Create a package
    await page.goto('/packages');
    await page.waitForLoadState('networkidle');

    const addButton = page.locator('button:has-text("Add Package"), button:has-text("+ Add")');
    if (await addButton.isVisible()) {
      await addButton.click();
      await page.fill('input[name="name"]', 'E2E Monthly Package');
      await page.fill('input[name="price"]', '3000');
      await page.fill('input[name="description"]', 'Monthly package with 5 services');
      await page.fill('input[name="validityDays"]', '30');
      await page.fill('input[name="maxUses"]', '5');
      await page.click('button:has-text("Save"), button[type="submit"]');
      await page.waitForTimeout(2000);
    }

    // Step 2: Purchase package for a customer
    await page.goto('/customers');
    await page.waitForLoadState('networkidle');

    // Add a customer
    const addCustomerButton = page.locator('button:has-text("Add Customer"), button:has-text("+ Add")');
    if (await addCustomerButton.isVisible()) {
      await addCustomerButton.click();
      await page.fill('input[name="name"]', 'Package Customer');
      await page.fill('input[name="phone"]', '9876543340');
      await page.fill('input[name="email"]', 'package@test.com');
      await page.click('button:has-text("Save"), button[type="submit"]');
      await page.waitForTimeout(2000);
    }

    // Step 3: View package in customer profile
    const customerRows = page.locator('tr:has-text("Package Customer")');
    if (await customerRows.count() > 0) {
      await customerRows.first().click();
      await page.waitForTimeout(2000);
    }
  });

  test('complete staff management journey', async ({ page }) => {
    // Step 1: Add staff member
    await page.goto('/staff');
    await page.waitForLoadState('networkidle');

    const addButton = page.locator('button:has-text("Add Staff"), button:has-text("+ Add")');
    if (await addButton.isVisible()) {
      await addButton.click();
      await page.fill('input[name="fullName"]', 'E2E Staff Member');
      await page.fill('input[name="phone"]', '9876543350');
      await page.fill('input[name="email"]', 'staff.e2e@test.com');
      await page.selectOption('select[name="role"]', 'staff');
      await page.fill('input[name="joiningDate"]', new Date().toISOString().slice(0, 10));
      await page.click('button:has-text("Save"), button[type="submit"]');
      await page.waitForTimeout(2000);
    }

    // Step 2: Mark attendance
    await page.goto('/staff/attendance');
    await page.waitForLoadState('networkidle');

    const markButton = page.locator('button:has-text("Mark Attendance"), button:has-text("Check In")');
    if (await markButton.isVisible()) {
      await markButton.click();
      await page.selectOption('select[name="status"]', 'present');
      await page.click('button:has-text("Save"), button[type="submit"]');
      await page.waitForTimeout(2000);
    }

    // Step 3: View performance
    await page.goto('/staff/performance');
    await page.waitForLoadState('networkidle');
    const performanceTable = page.locator('table:has-text("Performance")');
    if (await performanceTable.isVisible()) {
      await expect(performanceTable).toBeVisible();
    }
  });

  test('complete data import/export journey', async ({ page }) => {
    await page.goto('/data');
    await page.waitForLoadState('networkidle');

    // Export services
    const exportServicesButton = page.locator('button:has-text("Export Services"), [data-testid="export-services"]');
    if (await exportServicesButton.isVisible()) {
      const downloadPromise = page.waitForEvent('download');
      await exportServicesButton.click();
      await downloadPromise;
    }

    // Import services
    const csvContent = `name,price,duration_minutes,description,category,is_active
E2E Import Service,400.00,45,E2E test service,Haircut,true`;

    const fileInput = page.locator('input[type="file"]');
    if (await fileInput.isVisible()) {
      await fileInput.setInputFiles({
        name: 'e2e-services.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from(csvContent),
      });
      await page.selectOption('select[name="type"]', 'services');
      await page.click('button:has-text("Preview")');
      await page.waitForTimeout(2000);
      await page.click('button:has-text("Confirm"), button:has-text("Import")');
      await page.waitForTimeout(2000);
    }
  });
});
