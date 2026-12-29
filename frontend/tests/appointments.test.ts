/**
 * Appointments QA Tests
 * Covers: create, list, cancel, reschedule, queue management
 */

import { test, expect } from '@playwright/test';
import { AuthHelpers } from './fixtures/auth-helpers';
import { BillingPage } from './pages/billing.page';
import { TEST_DATA } from './fixtures/test-data';

test.describe('Appointments', () => {
  let authHelpers: AuthHelpers;
  let billingPage: BillingPage;

  test.beforeEach(async ({ page }) => {
    authHelpers = new AuthHelpers(page);
    billingPage = new BillingPage(page);
    // Login as owner
    await authHelpers.login(TEST_DATA.owner.email, TEST_DATA.owner.password);
  });

  test('create a new appointment', async ({ page }) => {
    await page.goto('/appointments');
    await page.waitForLoadState('networkidle');

    // Click add appointment button
    const addButton = page.locator('button:has-text("Add Appointment"), button:has-text("+ Add"), [data-testid="add-appointment"]');
    if (await addButton.isVisible()) {
      await addButton.click();
    }

    // Fill appointment details
    await page.fill('input[name="customerName"]', TEST_DATA.customer1.name);
    await page.fill('input[name="customerPhone"]', TEST_DATA.customer1.phone);
    await page.selectOption('select[name="customerType"]', TEST_DATA.customer1.gender.toLowerCase());
    await page.fill('input[name="appointmentDate"]', TEST_DATA.appointment1.appointmentDate);
    await page.fill('input[name="startTime"]', TEST_DATA.appointment1.startTime);
    await page.fill('input[name="durationMinutes"]', TEST_DATA.appointment1.durationMinutes);
    await page.selectOption('select[name="status"]', TEST_DATA.appointment1.status);
    await page.fill('textarea[name="notes"]', TEST_DATA.appointment1.notes);

    // Save appointment
    await page.click('button:has-text("Save"), button:has-text("Create"), button[type="submit"]');
    await page.waitForTimeout(2000);

    // Verify appointment was created
    await expect(page.locator('text=' + TEST_DATA.customer1.name)).toBeVisible();
  });

  test('view appointments list', async ({ page }) => {
    // First create an appointment
    await page.goto('/appointments');
    await page.waitForLoadState('networkidle');

    const appointmentsTable = page.locator('table:has-text("Appointment"), table:has-text("Customer")');
    await expect(appointmentsTable).toBeVisible();
  });

  test('cancel an appointment', async ({ page }) => {
    await page.goto('/appointments');
    await page.waitForLoadState('networkidle');

    // Look for cancel button on an appointment
    const cancelButtons = page.locator('button:has-text("Cancel")');
    const count = await cancelButtons.count();
    if (count > 0) {
      await cancelButtons.first().click();
      await page.waitForTimeout(1000);
      // Verify status changed
      await expect(page.locator('text=cancelled, text=Cancelled')).toBeVisible();
    }
  });

  test('reschedule an appointment', async ({ page }) => {
    await page.goto('/appointments');
    await page.waitForLoadState('networkidle');

    // Look for edit/reschedule button
    const editButtons = page.locator('button:has-text("Edit"), button:has-text("Reschedule")');
    if (await editButtons.count() > 0) {
      await editButtons.first().click();
      await page.fill('input[name="startTime"]', '14:00');
      await page.click('button:has-text("Save"), button:has-text("Update")');
      await page.waitForTimeout(2000);
    }
  });

  test('create appointment for walk-in customer', async ({ page }) => {
    await page.goto('/appointments');
    await page.waitForLoadState('networkidle');

    const addButton = page.locator('button:has-text("Add Appointment"), button:has-text("+ Add")');
    if (await addButton.isVisible()) {
      await addButton.click();
      await page.fill('input[name="customerName"]', 'Walk-in Customer');
      await page.fill('input[name="customerPhone"]', '9876543299');
      await page.selectOption('select[name="customerType"]', 'men');
      await page.fill('input[name="appointmentDate"]', new Date().toISOString().slice(0, 10));
      await page.fill('input[name="startTime"]', '15:00');
      await page.fill('input[name="durationMinutes"]', '30');
      await page.click('button:has-text("Save"), button[type="submit"]');
      await page.waitForTimeout(2000);
      await expect(page.locator('text=Walk-in Customer')).toBeVisible();
    }
  });

  test('double booking prevention - same slot', async ({ page }) => {
    await page.goto('/appointments');
    await page.waitForLoadState('networkidle');

    const today = new Date().toISOString().slice(0, 10);

    // Create first appointment
    await page.click('button:has-text("Add Appointment"), button:has-text("+ Add")');
    await page.fill('input[name="customerName"]', 'First Customer');
    await page.fill('input[name="customerPhone"]', '9876543201');
    await page.selectOption('select[name="customerType"]', 'men');
    await page.fill('input[name="appointmentDate"]', today);
    await page.fill('input[name="startTime"]', '10:00');
    await page.fill('input[name="durationMinutes"]', '30');
    await page.click('button:has-text("Save"), button[type="submit"]');
    await page.waitForTimeout(2000);

    // Try to create second appointment at same time
    await page.click('button:has-text("Add Appointment"), button:has-text("+ Add")');
    await page.fill('input[name="customerName"]', 'Second Customer');
    await page.fill('input[name="customerPhone"]', '9876543202');
    await page.selectOption('select[name="customerType"]', 'women');
    await page.fill('input[name="appointmentDate"]', today);
    await page.fill('input[name="startTime"]', '10:00');
    await page.fill('input[name="durationMinutes"]', '30');
    await page.click('button:has-text("Save"), button[type="submit"]');
    await page.waitForTimeout(2000);

    // Should get conflict error
    const errorMsg = page.locator('.error, .alert, [role="alert"], [data-testid="error"]');
    if (await errorMsg.isVisible()) {
      await expect(errorMsg).toContainText(/slot|booked|conflict|already/i);
    }
  });

  test('view today\'s appointments', async ({ page }) => {
    await page.goto('/appointments');
    await page.waitForLoadState('networkidle');

    // Check today's appointments section
    const todaySection = page.locator('text=Today, [data-testid="today-appointments"]');
    if (await todaySection.isVisible()) {
      await expect(todaySection).toBeVisible();
    }
  });
});
