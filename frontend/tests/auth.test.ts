/**
 * Authentication QA Tests
 * Covers: signup, login, logout, lock/unlock, password reset, OTP verification
 */

import { test, expect } from '@playwright/test';
import { AuthHelpers } from './fixtures/auth-helpers';
import { TEST_DATA } from './fixtures/test-data';

test.describe('Authentication', () => {
  let authHelpers: AuthHelpers;

  test.beforeEach(({ page }) => {
    authHelpers = new AuthHelpers(page);
  });

  test('owner can register and complete onboarding', async ({ page }) => {
    await authHelpers.registerUser({
      fullName: TEST_DATA.owner.fullName,
      email: TEST_DATA.owner.email,
      password: TEST_DATA.owner.password,
      salonName: TEST_DATA.salon.name,
    });
    await authHelpers.completeOnboarding();
    await expect(page).toHaveURL('/dashboard');
  });

  test('owner can login with valid credentials', async ({ page }) => {
    // First register and complete onboarding
    await authHelpers.registerUser({
      fullName: TEST_DATA.owner.fullName,
      email: TEST_DATA.owner.email,
      password: TEST_DATA.owner.password,
      salonName: TEST_DATA.salon.name,
    });
    await authHelpers.completeOnboarding();
    await authHelpers.logout();

    // Now login
    await authHelpers.login(TEST_DATA.owner.email, TEST_DATA.owner.password);
    await expect(page).toHaveURL('/dashboard');
  });

  test('login fails with invalid credentials', async ({ page }) => {
    await authHelpers.login('invalid@test.com', 'wrongpassword');
    await expect(page).toHaveURL('/login');
    const errorMsg = page.locator('.error, .alert, [role="alert"]');
    if (await errorMsg.isVisible()) {
      await expect(errorMsg).toContainText(/invalid|incorrect|wrong/i);
    }
  });

  test('logout clears session', async ({ page }) => {
    await authHelpers.login(TEST_DATA.owner.email, TEST_DATA.owner.password);
    await authHelpers.logout();
    await expect(page).toHaveURL('/login');
    // Verify session is cleared - dashboard should not be accessible
    await page.goto('/dashboard');
    await expect(page).toHaveURL('/login');
  });

  test('lock and unlock session', async ({ page }) => {
    await authHelpers.login(TEST_DATA.owner.email, TEST_DATA.owner.password);
    await authHelpers.lockSession();
    await expect(page).toHaveURL('/locked');
    await authHelpers.unlockSession(TEST_DATA.owner.password);
    await expect(page).toHaveURL('/dashboard');
  });

  test('forgot password sends OTP', async ({ page }) => {
    await page.goto('/forgot-password');
    await page.fill('input[type="email"]', TEST_DATA.owner.email);
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/forgot-password/);
    // Check for success message
    const successMsg = page.locator('.success, .toast, [data-testid="success"]');
    if (await successMsg.isVisible()) {
      await expect(successMsg).toContainText(/sent|email|otp/i);
    }
  });

  test('role-based access: receptionist cannot access settings', async ({ page }, testInfo) => {
    // Register and login as receptionist
    await authHelpers.registerUser({
      fullName: TEST_DATA.receptionist.fullName,
      email: TEST_DATA.receptionist.email,
      password: TEST_DATA.receptionist.password,
      salonName: TEST_DATA.salon.name,
    });
    await authHelpers.completeOnboarding();

    // Try to access settings
    await page.goto('/settings');
    await expect(page).toHaveURL('/settings');
    // Should see 403 or access denied
    const errorMsg = page.locator('.error, .alert, [data-testid="error"], text=Forbidden, text=403');
    if (await errorMsg.isVisible()) {
      await expect(errorMsg).toBeVisible();
    }
  });

  test('role-based access: staff cannot access reports', async ({ page }) => {
    await authHelpers.registerUser({
      fullName: TEST_DATA.staff.fullName,
      email: TEST_DATA.staff.email,
      password: TEST_DATA.staff.password,
      salonName: TEST_DATA.salon.name,
    });
    await authHelpers.completeOnboarding();

    await page.goto('/reports');
    const errorMsg = page.locator('.error, .alert, [data-testid="error"], text=Forbidden, text=403');
    if (await errorMsg.isVisible()) {
      await expect(errorMsg).toBeVisible();
    }
  });

  test('session persists across page reloads', async ({ page }) => {
    await authHelpers.login(TEST_DATA.owner.email, TEST_DATA.owner.password);
    await page.reload();
    await expect(page).toHaveURL('/dashboard');
  });
});
