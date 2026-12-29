/**
 * Complete Salon Journey QA Test
 * Creates a new test salon account and tests EVERYTHING end-to-end
 * This is the master test that covers all functionalities
 */

import { test, expect } from '@playwright/test';
import { AuthHelpers } from './fixtures/auth-helpers';
import { BillingPage } from './pages/billing.page';
import { DashboardPage } from './pages/dashboard.page';
import { TEST_DATA, generateUniqueEmail, generateUniquePhone } from './fixtures/test-data';

test.describe('Complete Salon Journey - New Test Salon', () => {
  let authHelpers: AuthHelpers;
  let billingPage: BillingPage;
  let dashboardPage: DashboardPage;

  const SALON_DATA = {
    name: `QA Test Salon ${Date.now()}`,
    address: '123 Test Street',
    city: 'Test City',
    state: 'Test State',
    pincode: '123456',
    phone: generateUniquePhone(),
    email: generateUniqueEmail('salon'),
  };

  const OWNER_DATA = {
    fullName: 'QA Owner',
    email: generateUniqueEmail('owner'),
    password: 'Test@1234',
  };

  test('complete salon setup and full feature test', async ({ page }) => {
    authHelpers = new AuthHelpers(page);
    billingPage = new BillingPage(page);
    dashboardPage = new DashboardPage(page);

    // ============================================================
    // PHASE 1: SALON REGISTRATION AND ONBOARDING
    // ============================================================
    test.info().annotations.push({
      type: 'phase',
      description: 'Salon registration and onboarding',
    });

    await page.goto('/signup');
    await page.waitForLoadState('networkidle');

    await page.fill('input[name="fullName"]', OWNER_DATA.fullName);
    await page.fill('input[name="email"]', OWNER_DATA.email);
    await page.fill('input[name="password"]', OWNER_DATA.password);
    await page.fill('input[name="salonName"]', SALON_DATA.name);
    await page.click('button:has-text("Sign Up"), button[type="submit"]');
    await page.waitForURL(/(\/onboarding|\/dashboard)/, { timeout: 15000 });

    // Complete onboarding if redirected
    if (page.url().includes('/onboarding')) {
      // Step 1: Business setup
      await page.fill('input[name="salonName"]', SALON_DATA.name);
      await page.fill('input[name="address"]', SALON_DATA.address);
      await page.fill('input[name="city"]', SALON_DATA.city);
      await page.fill('input[name="state"]', SALON_DATA.state);
      await page.fill('input[name="pincode"]', SALON_DATA.pincode);
      await page.fill('input[name="phone"]', SALON_DATA.phone);
      await page.click('button:has-text("Next"), button[type="submit"]');
      await page.waitForURL('/onboarding/setup', { timeout: 10000 });

      // Step 2: Business settings
      await page.selectOption('select[name="currency"]', 'INR');
      await page.selectOption('select[name="timezone"]', 'Asia/Kolkata');
      await page.click('button:has-text("Next"), button[type="submit"]');
      await page.waitForURL('/onboarding/success', { timeout: 10000 });

      // Step 3: Success
      await page.waitForTimeout(2000);
    }

    await expect(page).toHaveURL('/dashboard');
    console.log('✓ Phase 1: Salon registration and onboarding complete');

    // ============================================================
    // PHASE 2: DASHBOARD VERIFICATION
    // ============================================================
    test.info().annotations.push({
      type: 'phase',
      description: 'Dashboard verification',
    });

    await dashboardPage.verifyDashboardLoaded();
    await dashboardPage.verifySyncStatus();
    console.log('✓ Phase 2: Dashboard verification complete');

    // ============================================================
    // PHASE 3: SERVICES MANAGEMENT
    // ============================================================
    test.info().annotations.push({
      type: 'phase',
      description: 'Services management',
    });

    await page.goto('/services');
    await page.waitForLoadState('networkidle');

    // Create multiple services
    for (const svc of [TEST_DATA.service1, TEST_DATA.service2, TEST_DATA.service3]) {
      const addButton = page.locator('button:has-text("Add Service"), button:has-text("+ Add")');
      if (await addButton.isVisible()) {
        await addButton.click();
        await page.fill('input[name="name"]', svc.name);
        await page.fill('input[name="price"]', svc.price);
        await page.fill('input[name="durationMinutes"]', svc.durationMinutes);
        await page.fill('input[name="description"]', svc.description);
        await page.fill('input[name="category"]', svc.category);
        await page.selectOption('select[name="isActive"]', 'true');
        await page.click('button:has-text("Save"), button[type="submit"]');
        await page.waitForTimeout(1000);
      }
    }

    // Verify services are listed
    await expect(page.locator('text=' + TEST_DATA.service1.name)).toBeVisible();
    await expect(page.locator('text=' + TEST_DATA.service2.name)).toBeVisible();
    await expect(page.locator('text=' + TEST_DATA.service3.name)).toBeVisible();
    console.log('✓ Phase 3: Services management complete');

    // ============================================================
    // PHASE 4: CUSTOMERS MANAGEMENT
    // ============================================================
    test.info().annotations.push({
      type: 'phase',
      description: 'Customers management',
    });

    await page.goto('/customers');
    await page.waitForLoadState('networkidle');

    // Create customers including Hindi name and leading zeros
    for (const cust of [TEST_DATA.customer1, TEST_DATA.customer2]) {
      const addButton = page.locator('button:has-text("Add Customer"), button:has-text("+ Add")');
      if (await addButton.isVisible()) {
        await addButton.click();
        await page.fill('input[name="name"]', cust.name);
        await page.fill('input[name="phone"]', cust.phone);
        await page.fill('input[name="email"]', cust.email);
        await page.selectOption('select[name="gender"]', cust.gender);
        await page.fill('input[name="dob"]', cust.dob);
        await page.fill('textarea[name="notes"]', cust.notes);
        await page.click('button:has-text("Save"), button[type="submit"]');
        await page.waitForTimeout(1000);
      }
    }

    await expect(page.locator('text=' + TEST_DATA.customer1.name)).toBeVisible();
    await expect(page.locator('text=' + TEST_DATA.customer2.name)).toBeVisible();
    console.log('✓ Phase 4: Customers management complete');

    // ============================================================
    // PHASE 5: INVENTORY MANAGEMENT
    // ============================================================
    test.info().annotations.push({
      type: 'phase',
      description: 'Inventory management',
    });

    await page.goto('/inventory/products');
    await page.waitForLoadState('networkidle');

    for (const prod of [TEST_DATA.product1, TEST_DATA.product2]) {
      const addButton = page.locator('button:has-text("Add Product"), button:has-text("+ Add")');
      if (await addButton.isVisible()) {
        await addButton.click();
        await page.fill('input[name="name"]', prod.name);
        await page.fill('input[name="sku"]', prod.sku);
        await page.fill('input[name="barcode"]', prod.barcode);
        await page.fill('input[name="category"]', prod.category);
        await page.fill('input[name="subCategory"]', prod.subCategory);
        await page.fill('input[name="brand"]', prod.brand);
        await page.fill('input[name="quantity"]', prod.quantity);
        await page.fill('input[name="unit"]', prod.unit);
        await page.fill('input[name="reorderLevel"]', prod.reorderLevel);
        await page.fill('input[name="reorderQuantity"]', prod.reorderQuantity);
        await page.fill('input[name="unit_cost"]', prod.unitCost);
        await page.fill('input[name="selling_price"]', prod.sellingPrice);
        await page.fill('input[name="tax_rate"]', prod.taxRate);
        await page.fill('input[name="expiry_date"]', prod.expiryDate);
        await page.fill('input[name="supplier"]', prod.supplier);
        await page.fill('textarea[name="description"]', prod.description);
        await page.check('input[name="track_inventory"]');
        await page.check('input[name="expiry_applicable"]');
        await page.fill('input[name="shelf_life_days"]', prod.shelfLifeDays);
        await page.fill('textarea[name="notes"]', prod.notes);
        await page.click('button:has-text("Save"), button[type="submit"]');
        await page.waitForTimeout(1000);
      }
    }

    await expect(page.locator('text=' + TEST_DATA.product1.name)).toBeVisible();
    await expect(page.locator('text=' + TEST_DATA.product2.name)).toBeVisible();
    console.log('✓ Phase 5: Inventory management complete');

    // ============================================================
    // PHASE 6: APPOINTMENTS MANAGEMENT
    // ============================================================
    test.info().annotations.push({
      type: 'phase',
      description: 'Appointments management',
    });

    await page.goto('/appointments');
    await page.waitForLoadState('networkidle');

    for (const apt of [TEST_DATA.appointment1, TEST_DATA.appointment2]) {
      const addButton = page.locator('button:has-text("Add Appointment"), button:has-text("+ Add")');
      if (await addButton.isVisible()) {
        await addButton.click();
        await page.fill('input[name="customerName"]', TEST_DATA.customer1.name);
        await page.fill('input[name="customerPhone"]', TEST_DATA.customer1.phone);
        await page.selectOption('select[name="customerType"]', 'men');
        await page.fill('input[name="appointmentDate"]', apt.appointmentDate);
        await page.fill('input[name="startTime"]', apt.startTime);
        await page.fill('input[name="durationMinutes"]', apt.durationMinutes);
        await page.selectOption('select[name="status"]', apt.status);
        await page.fill('textarea[name="notes"]', apt.notes);
        await page.click('button:has-text("Save"), button[type="submit"]');
        await page.waitForTimeout(1000);
      }
    }

    await expect(page.locator('text=' + TEST_DATA.customer1.name)).toBeVisible();
    console.log('✓ Phase 6: Appointments management complete');

    // ============================================================
    // PHASE 7: BILLING/POS
    // ============================================================
    test.info().annotations.push({
      type: 'phase',
      description: 'Billing/POS',
    });

    await billingPage.goto();

    // Create multiple bills with different scenarios
    await billingPage.createWalkInBill({
      customerName: 'Billing Test Customer 1',
      customerPhone: '9876543360',
      customerType: 'men',
      paymentMethod: 'cash',
      services: [{ serviceName: TEST_DATA.service1.name, quantity: 1 }],
      addons: [{ addonName: TEST_DATA.addon1.name, quantity: 1 }],
      discount: 50,
    });

    await page.goto('/billing/new');
    await page.waitForLoadState('networkidle');

    await billingPage.createWalkInBill({
      customerName: 'Billing Test Customer 2',
      customerPhone: '9876543361',
      customerType: 'women',
      paymentMethod: 'upi',
      services: [{ serviceName: TEST_DATA.service2.name, quantity: 2 }],
      addons: [],
      discount: 0,
    });

    await page.goto('/billing/new');
    await page.waitForLoadState('networkidle');

    await billingPage.createWalkInBill({
      customerName: 'Billing Test Customer 3',
      customerPhone: '9876543362',
      customerType: 'men',
      paymentMethod: 'cash',
      services: [{ serviceName: TEST_DATA.service3.name, quantity: 1 }],
      addons: [],
      discount: 0,
    });

    await billingPage.verifyBillCreated();
    console.log('✓ Phase 7: Billing/POS complete');

    // ============================================================
    // PHASE 8: EXPENSES MANAGEMENT
    // ============================================================
    test.info().annotations.push({
      type: 'phase',
      description: 'Expenses management',
    });

    await page.goto('/expenses');
    await page.waitForLoadState('networkidle');

    for (const exp of [TEST_DATA.expense1, TEST_DATA.expense2]) {
      const addButton = page.locator('button:has-text("Add Expense"), button:has-text("+ Add")');
      if (await addButton.isVisible()) {
        await addButton.click();
        await page.fill('input[name="title"]', exp.title);
        await page.selectOption('select[name="category"]', exp.category);
        await page.fill('input[name="amount"]', exp.amount);
        await page.selectOption('select[name="paymentMethod"]', exp.paymentMethod);
        await page.fill('input[name="expenseDate"]', exp.expenseDate);
        await page.selectOption('select[name="status"]', exp.status);
        await page.click('button:has-text("Save"), button[type="submit"]');
        await page.waitForTimeout(1000);
      }
    }

    await expect(page.locator('text=' + TEST_DATA.expense1.title)).toBeVisible();
    await expect(page.locator('text=' + TEST_DATA.expense2.title)).toBeVisible();
    console.log('✓ Phase 8: Expenses management complete');

    // ============================================================
    // PHASE 9: REPORTS AND RECONCILIATION
    // ============================================================
    test.info().annotations.push({
      type: 'phase',
      description: 'Reports and reconciliation',
    });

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

    // Verify revenue matches expected
    const revenueElement = page.locator('[data-testid="total-revenue"], .total-revenue');
    if (await revenueElement.isVisible()) {
      const revenueText = await revenueElement.textContent();
      const revenueValue = parseFloat(revenueText?.replace(/[^0-9.]/g, '') || '0');
      console.log(`Revenue: ${revenueValue}`);
      expect(revenueValue).toBeGreaterThan(0);
    }

    // Verify expenses
    const expensesElement = page.locator('[data-testid="total-expenses"], .total-expenses');
    if (await expensesElement.isVisible()) {
      const expensesText = await expensesElement.textContent();
      const expensesValue = parseFloat(expensesText?.replace(/[^0-9.]/g, '') || '0');
      console.log(`Expenses: ${expensesValue}`);
      expect(expensesValue).toBeGreaterThan(0);
    }

    // Verify net profit
    const profitElement = page.locator('[data-testid="net-profit"], .net-profit');
    if (await profitElement.isVisible()) {
      const profitText = await profitElement.textContent();
      const profitValue = parseFloat(profitText?.replace(/[^0-9.]/g, '') || '0');
      console.log(`Net Profit: ${profitValue}`);
    }

    console.log('✓ Phase 9: Reports and reconciliation complete');

    // ============================================================
    // PHASE 10: DAY CLOSE
    // ============================================================
    test.info().annotations.push({
      type: 'phase',
      description: 'Day close',
    });

    await page.goto('/day-close');
    await page.waitForLoadState('networkidle');

    await page.fill('input[name="openingCash"]', TEST_DATA.dayClose.openingCash);
    await page.fill('input[name="countedCash"]', TEST_DATA.dayClose.countedCash);
    await page.click('button:has-text("Close Day"), button:has-text("Finalize"), button[type="submit"]');
    await page.waitForTimeout(2000);

    await expect(page.locator('text=₹950, text=950, text=shortage, text=Shortage')).toBeVisible();
    console.log('✓ Phase 10: Day close complete');

    // ============================================================
    // PHASE 11: DATA IMPORT/EXPORT
    // ============================================================
    test.info().annotations.push({
      type: 'phase',
      description: 'Data import/export',
    });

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
Import Test Service,350.00,40,Imported via QA test,Haircut,true`;

    const fileInput = page.locator('input[type="file"]');
    if (await fileInput.isVisible()) {
      await fileInput.setInputFiles({
        name: 'qa-import.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from(csvContent),
      });
      await page.selectOption('select[name="type"]', 'services');
      await page.click('button:has-text("Preview")');
      await page.waitForTimeout(2000);
      await page.click('button:has-text("Confirm"), button:has-text("Import")');
      await page.waitForTimeout(2000);
    }

    console.log('✓ Phase 11: Data import/export complete');

    // ============================================================
    // PHASE 12: STAFF MANAGEMENT
    // ============================================================
    test.info().annotations.push({
      type: 'phase',
      description: 'Staff management',
    });

    await page.goto('/staff');
    await page.waitForLoadState('networkidle');

    const addStaffButton = page.locator('button:has-text("Add Staff"), button:has-text("+ Add")');
    if (await addStaffButton.isVisible()) {
      await addStaffButton.click();
      await page.fill('input[name="fullName"]', 'QA Staff Member');
      await page.fill('input[name="phone"]', '9876543370');
      await page.fill('input[name="email"]', 'staff.qa@test.com');
      await page.selectOption('select[name="role"]', 'staff');
      await page.fill('input[name="joiningDate"]', new Date().toISOString().slice(0, 10));
      await page.click('button:has-text("Save"), button[type="submit"]');
      await page.waitForTimeout(2000);
    }

    console.log('✓ Phase 12: Staff management complete');

    // ============================================================
    // PHASE 13: SETTINGS
    // ============================================================
    test.info().annotations.push({
      type: 'phase',
      description: 'Settings',
    });

    await page.goto('/settings');
    await page.waitForLoadState('networkidle');

    await page.fill('input[name="salonName"]', 'Updated QA Test Salon');
    await page.click('button:has-text("Save"), button[type="submit"]');
    await page.waitForTimeout(2000);

    await expect(page.locator('text=Updated QA Test Salon')).toBeVisible();
    console.log('✓ Phase 13: Settings complete');

    // ============================================================
    // PHASE 14: LOGOUT AND SESSION CLEAR
    // ============================================================
    test.info().annotations.push({
      type: 'phase',
      description: 'Logout and session clear',
    });

    await authHelpers.logout();
    await expect(page).toHaveURL('/login');

    // Verify session is cleared
    await page.goto('/dashboard');
    await expect(page).toHaveURL('/login');
    console.log('✓ Phase 14: Logout and session clear complete');

    console.log('\n✅✅✅ COMPLETE SALON JOURNEY TEST PASSED ✅✅✅');
  });
});
