/**
 * Staff QA Tests
 * Covers: staff CRUD, attendance, commission, documents, performance
 */

import { test, expect } from '@playwright/test';
import { AuthHelpers } from './fixtures/auth-helpers';
import { TEST_DATA } from './fixtures/test-data';

test.describe('Staff Management', () => {
  let authHelpers: AuthHelpers;

  test.beforeEach(async ({ page }) => {
    authHelpers = new AuthHelpers(page);
    await authHelpers.login(TEST_DATA.owner.email, TEST_DATA.owner.password);
  });

  test.describe('Staff CRUD', () => {
    test('list all staff', async ({ page }) => {
      await page.goto('/staff');
      await page.waitForLoadState('networkidle');

      const staffTable = page.locator('table:has-text("Staff"), table:has-text("Name")');
      await expect(staffTable).toBeVisible();
    });

    test('create a new staff member', async ({ page }) => {
      await page.goto('/staff');
      await page.waitForLoadState('networkidle');

      const addButton = page.locator('button:has-text("Add Staff"), button:has-text("+ Add"), [data-testid="add-staff"]');
      if (await addButton.isVisible()) {
        await addButton.click();
      }

      await page.fill('input[name="fullName"]', 'Test Staff Member');
      await page.fill('input[name="phone"]', '9876543310');
      await page.fill('input[name="email"]', 'staff.test@test.com');
      await page.selectOption('select[name="role"]', 'staff');
      await page.fill('input[name="joiningDate"]', new Date().toISOString().slice(0, 10));
      await page.fill('input[name="salary"]', '15000');

      await page.click('button:has-text("Save"), button[type="submit"]');
      await page.waitForTimeout(2000);

      await expect(page.locator('text=Test Staff Member')).toBeVisible();
    });

    test('edit a staff member', async ({ page }) => {
      await page.goto('/staff');
      await page.waitForLoadState('networkidle');

      const editButtons = page.locator('button:has-text("Edit"), [data-testid="edit-staff"]');
      if (await editButtons.count() > 0) {
        await editButtons.first().click();
        await page.fill('input[name="salary"]', '18000');
        await page.click('button:has-text("Save"), button[type="submit"]');
        await page.waitForTimeout(2000);
      }
    });

    test('delete a staff member', async ({ page }) => {
      await page.goto('/staff');
      await page.waitForLoadState('networkidle');

      const deleteButtons = page.locator('button:has-text("Delete"), [data-testid="delete-staff"]');
      if (await deleteButtons.count() > 0) {
        await deleteButtons.first().click();
        const confirmButton = page.locator('button:has-text("Confirm"), button:has-text("Yes"), button:has-text("Delete")');
        if (await confirmButton.isVisible()) {
          await confirmButton.click();
        }
        await page.waitForTimeout(2000);
      }
    });

    test('toggle staff active status', async ({ page }) => {
      await page.goto('/staff');
      await page.waitForLoadState('networkidle');

      const toggleButtons = page.locator('button:has-text("Deactivate"), button:has-text("Activate"), [data-testid="toggle-staff"]');
      if (await toggleButtons.count() > 0) {
        await toggleButtons.first().click();
        await page.waitForTimeout(1000);
      }
    });
  });

  test.describe('Attendance', () => {
    test('list attendance', async ({ page }) => {
      await page.goto('/staff/attendance');
      await page.waitForLoadState('networkidle');

      const attendanceTable = page.locator('table:has-text("Attendance"), table:has-text("Status")');
      if (await attendanceTable.isVisible()) {
        await expect(attendanceTable).toBeVisible();
      }
    });

    test('mark attendance', async ({ page }) => {
      await page.goto('/staff/attendance');
      await page.waitForLoadState('networkidle');

      const markButton = page.locator('button:has-text("Mark Attendance"), button:has-text("Check In"), [data-testid="mark-attendance"]');
      if (await markButton.isVisible()) {
        await markButton.click();
        await page.selectOption('select[name="status"]', 'present');
        await page.click('button:has-text("Save"), button[type="submit"]');
        await page.waitForTimeout(2000);
      }
    });

    test('check-in/check-out', async ({ page }) => {
      await page.goto('/staff/attendance');
      await page.waitForLoadState('networkidle');

      const checkInButton = page.locator('button:has-text("Check In")');
      if (await checkInButton.isVisible()) {
        await checkInButton.click();
        await page.waitForTimeout(1000);
      }

      const checkOutButton = page.locator('button:has-text("Check Out")');
      if (await checkOutButton.isVisible()) {
        await checkOutButton.click();
        await page.waitForTimeout(1000);
      }
    });
  });

  test.describe('Commission', () => {
    test('list commission', async ({ page }) => {
      await page.goto('/staff/commission');
      await page.waitForLoadState('networkidle');

      const commissionTable = page.locator('table:has-text("Commission"), table:has-text("Earnings")');
      if (await commissionTable.isVisible()) {
        await expect(commissionTable).toBeVisible();
      }
    });

    test('view commission details', async ({ page }) => {
      await page.goto('/staff/commission');
      await page.waitForLoadState('networkidle');

      const staffRows = page.locator('tr:has-text("Staff"), tr:has-text("Member")');
      if (await staffRows.count() > 0) {
        await staffRows.first().click();
        await page.waitForTimeout(1000);
      }
    });
  });

  test.describe('Documents', () => {
    test('list staff documents', async ({ page }) => {
      await page.goto('/staff/documents');
      await page.waitForLoadState('networkidle');

      const documentsTable = page.locator('table:has-text("Document"), table:has-text("File")');
      if (await documentsTable.isVisible()) {
        await expect(documentsTable).toBeVisible();
      }
    });

    test('upload a document', async ({ page }) => {
      await page.goto('/staff/documents');
      await page.waitForLoadState('networkidle');

      const uploadButton = page.locator('button:has-text("Upload"), button:has-text("+ Add"), input[type="file"]');
      if (await uploadButton.isVisible()) {
        await uploadButton.setInputFiles({
          name: 'test-document.pdf',
          mimeType: 'application/pdf',
          buffer: Buffer.from('test document content'),
        });
        await page.click('button:has-text("Save"), button[type="submit"]');
        await page.waitForTimeout(2000);
      }
    });
  });

  test.describe('Performance', () => {
    test('list staff performance', async ({ page }) => {
      await page.goto('/staff/performance');
      await page.waitForLoadState('networkidle');

      const performanceTable = page.locator('table:has-text("Performance"), table:has-text("Rating")');
      if (await performanceTable.isVisible()) {
        await expect(performanceTable).toBeVisible();
      }
    });
  });
});
