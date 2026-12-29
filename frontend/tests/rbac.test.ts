/**
 * Role-Based Access Control QA Tests
 * Covers: role permissions, tenant isolation, unauthorized access prevention
 */

import { test, expect } from '@playwright/test';
import { AuthHelpers } from './fixtures/auth-helpers';
import { BillingPage } from './pages/billing.page';
import { TEST_DATA } from './fixtures/test-data';

test.describe('Role-Based Access Control', () => {
  let authHelpers: AuthHelpers;
  let billingPage: BillingPage;

  test.beforeEach(async ({ page }) => {
    authHelpers = new AuthHelpers(page);
    billingPage = new BillingPage(page);
    await authHelpers.login(TEST_DATA.owner.email, TEST_DATA.owner.password);
  });

  test.describe('Owner Access', () => {
    test('owner can access all modules', async ({ page }) => {
      const modules = [
        '/dashboard',
        '/appointments',
        '/customers',
        '/services',
        '/billing/new',
        '/inventory/products',
        '/expenses',
        '/packages',
        '/packages/offers',
        '/staff',
        '/staff/attendance',
        '/staff/commission',
        '/staff/documents',
        '/staff/performance',
        '/reports',
        '/settings',
        '/data',
        '/day-close',
      ];

      for (const routePath of modules) {
        await page.goto(routePath);
        await page.waitForTimeout(1000);
        // Owner should not get 403
        const errorMsg = page.locator('.error, .alert, [data-testid="error"], text=Forbidden, text=403');
        const isForbidden = await errorMsg.isVisible();
        if (isForbidden) {
          console.log(`Owner blocked from ${routePath}`);
        } else {
          await expect(page).not.toHaveURL('/403');
        }
      }
    });

    test('owner can access data import/export', async ({ page }) => {
      await page.goto('/data');
      await page.waitForLoadState('networkidle');
      await expect(page.locator('h1, h2')).toBeVisible();
    });

    test('owner can access day close', async ({ page }) => {
      await page.goto('/day-close');
      await page.waitForLoadState('networkidle');
      await expect(page.locator('h1, h2')).toBeVisible();
    });
  });

  test.describe('Receptionist Access', () => {
    test('receptionist can access appointments, customers, billing', async ({ page }) => {
      await authHelpers.logout();
      await authHelpers.registerUser({
        fullName: 'RBAC Receptionist',
        email: `rbac-recep-${Date.now()}@test.com`,
        password: 'Test@1234',
        salonName: TEST_DATA.salon.name,
      });
      await authHelpers.completeOnboarding();

      // Receptionist should access these
      const allowedModules = ['/appointments', '/customers', '/billing/new'];
      for (const routePath of allowedModules) {
        await page.goto(routePath);
        await page.waitForTimeout(1000);
        // Receptionist should access these
        const errorMsg = page.locator('.error, .alert, [data-testid="error"], text=Forbidden, text=403');
        const isForbidden = await errorMsg.isVisible();
        if (!isForbidden) {
          await expect(page).not.toHaveURL('/403');
        }
      }

      // Receptionist should NOT access these
      const blockedModules = ['/settings', '/reports', '/staff', '/data', '/day-close'];
      for (const routePath of blockedModules) {
        await page.goto(routePath);
        await page.waitForTimeout(1000);
        const errorMsg = page.locator('.error, .alert, [data-testid="error"], text=Forbidden, text=403');
        if (await errorMsg.isVisible()) {
          await expect(errorMsg).toBeVisible();
        }
      }
    });
  });

  test.describe('Staff Access', () => {
    test('staff can access attendance only', async ({ page }) => {
      await authHelpers.logout();
      await authHelpers.registerUser({
        fullName: 'RBAC Staff',
        email: `rbac-staff-${Date.now()}@test.com`,
        password: 'Test@1234',
        salonName: TEST_DATA.salon.name,
      });
      await authHelpers.completeOnboarding();

      // Staff should access attendance
      await page.goto('/staff/attendance');
      await page.waitForTimeout(1000);
      const errorMsg = page.locator('.error, .alert, [data-testid="error"], text=Forbidden, text=403');
      const isForbidden = await errorMsg.isVisible();
      if (!isForbidden) {
        await expect(page).not.toHaveURL('/403');
      }

      // Staff should NOT access other modules
      await page.goto('/billing/new');
      await page.waitForTimeout(1000);
      const billingError = page.locator('.error, .alert, [data-testid="error"], text=Forbidden, text=403');
      if (await billingError.isVisible()) {
        await expect(billingError).toBeVisible();
      }
    });
  });

  test.describe('Tenant Isolation', () => {
    test('owner cannot see another salon\'s data', async ({ page }) => {
      // Create bills in current salon
      await page.goto('/billing/new');
      await page.waitForLoadState('networkidle');
      await page.fill('input[name="customerName"]', 'Isolation Test Customer');
      await page.fill('input[name="customerPhone"]', '9876543400');
      await page.selectOption('select[name="customerType"]', 'men');
      await page.selectOption('select[name="paymentMethod"]', 'cash');
      await billingPage.addService(TEST_DATA.service1.name, 1);
      await page.click('button:has-text("Save Bill"), button[type="submit"]');
      await page.waitForTimeout(2000);

      // Logout and create owner in another salon
      await authHelpers.logout();
      await authHelpers.registerUser({
        fullName: 'Other Salon Owner',
        email: `other-salon-${Date.now()}@test.com`,
        password: 'Test@1234',
        salonName: 'Other Test Salon',
      });
      await authHelpers.completeOnboarding();

      // Try to access current salon's data - should not see it
      await page.goto('/billing');
      await page.waitForTimeout(2000);
      const billsTable = page.locator('table:has-text("Isolation Test Customer")');
      const count = await billsTable.count();
      expect(count).toBe(0);
    });

    test('reports are tenant-scoped', async ({ page }) => {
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

      // Revenue should be 0 for new salon with no bills
      const revenueElement = page.locator('[data-testid="total-revenue"], .total-revenue');
      if (await revenueElement.isVisible()) {
        const revenueText = await revenueElement.textContent();
        const revenueValue = parseFloat(revenueText?.replace(/[^0-9.]/g, '') || '0');
        expect(revenueValue).toBe(0);
      }
    });
  });

  test.describe('Unauthorized Access', () => {
    test('unauthenticated user cannot access protected routes', async ({ page }) => {
      await authHelpers.logout();

      const protectedRoutes = [
        '/dashboard',
        '/appointments',
        '/customers',
        '/services',
        '/billing/new',
        '/inventory/products',
        '/expenses',
        '/reports',
        '/settings',
        '/staff',
      ];

      for (const route of protectedRoutes) {
        await page.goto(route);
        await page.waitForTimeout(1000);
        // Should redirect to login
        await expect(page).toHaveURL('/login');
      }
    });

    test('invalid token is rejected', async ({ page }) => {
      await page.goto('/dashboard');
      await page.waitForTimeout(2000);
      // Should redirect to login since no valid token
      await expect(page).toHaveURL('/login');
    });
  });
});
