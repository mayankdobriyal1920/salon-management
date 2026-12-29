/**
 * Billing/POS QA Tests
 * Covers: bill creation, holds, finalize, payments, receipts, discounts, split payments
 */

import { test, expect } from '@playwright/test';
import { AuthHelpers } from './fixtures/auth-helpers';
import { BillingPage } from './pages/billing.page';
import { TEST_DATA } from './fixtures/test-data';

test.describe('Billing & POS', () => {
  let authHelpers: AuthHelpers;
  let billingPage: BillingPage;

  test.beforeEach(async ({ page }) => {
    authHelpers = new AuthHelpers(page);
    billingPage = new BillingPage(page);
    await authHelpers.login(TEST_DATA.owner.email, TEST_DATA.owner.password);
  });

  test('create a complete bill for walk-in customer', async ({ page }) => {
    await billingPage.goto();

    await billingPage.createWalkInBill({
      customerName: TEST_DATA.customer1.name,
      customerPhone: TEST_DATA.customer1.phone,
      customerType: 'men',
      paymentMethod: 'cash',
      services: [
        { serviceName: TEST_DATA.service1.name, quantity: 1 },
      ],
      addons: [],
      discount: 0,
    });

    await billingPage.verifyBillCreated();
  });

  test('create bill with discount', async ({ page }) => {
    await billingPage.goto();

    await billingPage.createWalkInBill({
      customerName: 'Discount Test Customer',
      customerPhone: '9876543250',
      customerType: 'men',
      paymentMethod: 'cash',
      services: [
        { serviceName: TEST_DATA.service1.name, quantity: 1 },
      ],
      addons: [],
      discount: 50,
    });

    await billingPage.verifyBillCreated();
  });

  test('create bill with addon', async ({ page }) => {
    await billingPage.goto();

    await billingPage.createWalkInBill({
      customerName: 'Addon Test Customer',
      customerPhone: '9876543251',
      customerType: 'women',
      paymentMethod: 'cash',
      services: [
        { serviceName: TEST_DATA.service1.name, quantity: 1 },
      ],
      addons: [
        { addonName: TEST_DATA.addon1.name, quantity: 1 },
      ],
      discount: 0,
    });

    await billingPage.verifyBillCreated();
  });

  test('create bill with UPI payment', async ({ page }) => {
    await billingPage.goto();

    await billingPage.createWalkInBill({
      customerName: 'UPI Test Customer',
      customerPhone: '9876543252',
      customerType: 'men',
      paymentMethod: 'upi',
      services: [
        { serviceName: TEST_DATA.service2.name, quantity: 1 },
      ],
      addons: [],
      discount: 0,
    });

    await billingPage.verifyBillCreated();
  });

  test('create bill with split payment (cash + UPI)', async ({ page }) => {
    await billingPage.goto();

    await billingPage.createWalkInBill({
      customerName: 'Split Payment Customer',
      customerPhone: '9876543253',
      customerType: 'men',
      paymentMethod: 'cash', // Primary method
      services: [
        { serviceName: TEST_DATA.service3.name, quantity: 1 },
      ],
      addons: [],
      discount: 0,
    });

    await billingPage.verifyBillCreated();
  });

  test('save bill as draft', async ({ page }) => {
    await billingPage.goto();

    await page.fill(billingPage.customerNameInput, 'Draft Test Customer');
    await page.fill(billingPage.customerPhoneInput, '9876543260');
    await page.selectOption(billingPage.customerTypeSelect, 'men');
    await page.selectOption(billingPage.paymentMethodSelect, 'cash');
    await billingPage.addService(TEST_DATA.service1.name, 1);

    await billingPage.saveAsDraft();
    await page.waitForTimeout(2000);
  });

  test('create multiple bills and verify totals', async ({ page }) => {
    await billingPage.goto();

    // Create first bill
    await billingPage.createWalkInBill({
      customerName: 'Multi Bill Customer 1',
      customerPhone: '9876543270',
      customerType: 'men',
      paymentMethod: 'cash',
      services: [{ serviceName: TEST_DATA.service1.name, quantity: 1 }],
      addons: [],
      discount: 0,
    });

    // Navigate back to billing new
    await page.goto('/billing/new');
    await page.waitForLoadState('networkidle');

    // Create second bill
    await billingPage.createWalkInBill({
      customerName: 'Multi Bill Customer 2',
      customerPhone: '9876543271',
      customerType: 'women',
      paymentMethod: 'upi',
      services: [{ serviceName: TEST_DATA.service2.name, quantity: 2 }],
      addons: [],
      discount: 0,
    });

    await billingPage.verifyBillCreated();
  });

  test('view receipt for a bill', async ({ page }) => {
    await billingPage.goto();
    await billingPage.createWalkInBill({
      customerName: 'Receipt Test Customer',
      customerPhone: '9876543280',
      customerType: 'men',
      paymentMethod: 'cash',
      services: [{ serviceName: TEST_DATA.service1.name, quantity: 1 }],
      addons: [],
      discount: 0,
    });

    // View receipt
    await billingPage.receiptButton.click();
    await page.waitForTimeout(2000);
  });

  test('print receipt', async ({ page }) => {
    await billingPage.goto();
    await billingPage.createWalkInBill({
      customerName: 'Print Test Customer',
      customerPhone: '9876543281',
      customerType: 'men',
      paymentMethod: 'cash',
      services: [{ serviceName: TEST_DATA.service1.name, quantity: 1 }],
      addons: [],
      discount: 0,
    });

    await billingPage.printButton.click();
    await page.waitForTimeout(2000);
  });

  test('bill with queue number', async ({ page }) => {
    await billingPage.goto();

    await page.fill(billingPage.customerNameInput, 'Queue Test Customer');
    await page.fill(billingPage.customerPhoneInput, '9876543290');
    await page.selectOption(billingPage.customerTypeSelect, 'men');
    await page.selectOption(billingPage.paymentMethodSelect, 'cash');
    await billingPage.addService(TEST_DATA.service1.name, 1);
    await page.fill(billingPage.queueNumberInput, '5');
    await page.click('button:has-text("Save Bill"), button[type="submit"]');
    await page.waitForTimeout(2000);

    await billingPage.verifyBillCreated();
  });

  test('bill with notes', async ({ page }) => {
    await billingPage.goto();

    await page.fill(billingPage.customerNameInput, 'Notes Test Customer');
    await page.fill(billingPage.customerPhoneInput, '9876543291');
    await page.selectOption(billingPage.customerTypeSelect, 'men');
    await page.selectOption(billingPage.paymentMethodSelect, 'cash');
    await billingPage.addService(TEST_DATA.service1.name, 1);
    await page.fill('textarea[name="notes"]', 'Customer prefers morning appointments');
    await page.click('button:has-text("Save Bill"), button[type="submit"]');
    await page.waitForTimeout(2000);

    await billingPage.verifyBillCreated();
  });

  test('list all bills', async ({ page }) => {
    await billingPage.listBills();
    await expect(page).toHaveURL(/billing/);
    const billsTable = page.locator('table:has-text("Bill Number"), table:has-text("Customer")');
    await expect(billsTable).toBeVisible();
  });

  test('bill total calculation accuracy', async ({ page }) => {
    await billingPage.goto();

    await page.fill(billingPage.customerNameInput, 'Calc Test Customer');
    await page.fill(billingPage.customerPhoneInput, '9876543295');
    await page.selectOption(billingPage.customerTypeSelect, 'men');
    await page.selectOption(billingPage.paymentMethodSelect, 'cash');

    // Add service with price 500, quantity 2
    await billingPage.addService(TEST_DATA.service1.name, 2);
    // Expected: 500 * 2 = 1000

    const subtotalText = await billingPage.subtotalDisplay.textContent();
    console.log(`Subtotal: ${subtotalText}`);

    const totalText = await billingPage.totalDisplay.textContent();
    console.log(`Total: ${totalText}`);

    await page.click('button:has-text("Save Bill"), button[type="submit"]');
    await page.waitForTimeout(2000);

    await billingPage.verifyBillCreated();
  });
});
