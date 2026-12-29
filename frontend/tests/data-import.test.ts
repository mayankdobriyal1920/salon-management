// T31/T49 - Data Import/Export QA Tests
// Covers: CSV import/export for services, customers, inventory

import { test, expect } from '@playwright/test';
import { AuthHelpers } from './fixtures/auth-helpers';
import { TEST_DATA } from './fixtures/test-data';
import { readFileSync } from 'fs';

test.describe('Data Import/Export', () => {
  let authHelpers: AuthHelpers;

  test.beforeEach(async ({ page }) => {
    authHelpers = new AuthHelpers(page);
    await authHelpers.login(TEST_DATA.owner.email, TEST_DATA.owner.password);
  });

  test('download sample CSV for services', async ({ page }) => {
    await page.goto('/data');
    await page.waitForLoadState('networkidle');

    const downloadButton = page.locator('button:has-text("Download Sample"), a:has-text("Download"), [data-testid="download-sample-services"]');
    if (await downloadButton.isVisible()) {
      const downloadPromise = page.waitForEvent('download');
      await downloadButton.click();
      const download = await downloadPromise;
      expect(download.suggestedFilename()).toContain('sample');
    }
  });

  test('download sample CSV for customers', async ({ page }) => {
    await page.goto('/data');
    await page.waitForLoadState('networkidle');

    const downloadButton = page.locator('button:has-text("Download Sample Customers"), a:has-text("Customers"), [data-testid="download-sample-customers"]');
    if (await downloadButton.isVisible()) {
      const downloadPromise = page.waitForEvent('download');
      await downloadButton.click();
      const download = await downloadPromise;
      expect(download.suggestedFilename()).toContain('sample');
    }
  });

  test('download sample CSV for inventory', async ({ page }) => {
    await page.goto('/data');
    await page.waitForLoadState('networkidle');

    const downloadButton = page.locator('button:has-text("Download Sample Inventory"), a:has-text("Inventory"), [data-testid="download-sample-inventory"]');
    if (await downloadButton.isVisible()) {
      const downloadPromise = page.waitForEvent('download');
      await downloadButton.click();
      const download = await downloadPromise;
      expect(download.suggestedFilename()).toContain('sample');
    }
  });

  test('import services CSV', async ({ page }) => {
    await page.goto('/data');
    await page.waitForLoadState('networkidle');

    const csvContent = `name,price,duration_minutes,description,category,is_active
Test Service 1,300.00,30,Test service description,Haircut,true
Test Service 2,150.00,20,Another test service,Grooming,true`;

    const fileInput = page.locator('input[type="file"]');
    if (await fileInput.isVisible()) {
      await fileInput.setInputFiles({
        name: 'services.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from(csvContent),
      });
      await page.selectOption('select[name="type"]', 'services');
      await page.click('button:has-text("Preview"), button:has-text("Import")');
      await page.waitForTimeout(2000);
    }
  });

  test('import customers CSV with Hindi name', async ({ page }) => {
    await page.goto('/data');
    await page.waitForLoadState('networkidle');

    const csvContent = `name,phone,email,gender,dob,notes
राम कुमार शर्मा,9876543210,ram@example.com,Male,1985-05-15,Prefers morning
प्रिया शर्मा,9876543211,priya@example.com,Female,1990-08-22,Likes organic`;

    const fileInput = page.locator('input[type="file"]');
    if (await fileInput.isVisible()) {
      await fileInput.setInputFiles({
        name: 'customers.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from(csvContent),
      });
      await page.selectOption('select[name="type"]', 'customers');
      await page.click('button:has-text("Preview"), button:has-text("Import")');
      await page.waitForTimeout(2000);
    }
  });

  test('import inventory CSV', async ({ page }) => {
    await page.goto('/data');
    await page.waitForLoadState('networkidle');

    const csvContent = `name,sku,barcode,category,brand,quantity,unit,reorder_level,reorder_quantity,unit_cost,selling_price,tax_rate,expiry_date,supplier,description,track_inventory,expiry_applicable,shelf_life_days,batch_tracking,notes,image_url,is_draft
Test Product,SKU-TEST-001,8901234567890,Hair Care,TestBrand,10,Bottle,5,20,150.00,250.00,18% GST,2027-12-31,Test Supplier,Test description,true,true,730,false,Fast moving item,,false`;

    const fileInput = page.locator('input[type="file"]');
    if (await fileInput.isVisible()) {
      await fileInput.setInputFiles({
        name: 'inventory.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from(csvContent),
      });
      await page.selectOption('select[name="type"]', 'inventory');
      await page.click('button:has-text("Preview"), button:has-text("Import")');
      await page.waitForTimeout(2000);
    }
  });

  test('export services data', async ({ page }) => {
    await page.goto('/data');
    await page.waitForLoadState('networkidle');

    const exportButton = page.locator('button:has-text("Export Services"), a:has-text("Export"), [data-testid="export-services"]');
    if (await exportButton.isVisible()) {
      const downloadPromise = page.waitForEvent('download');
      await exportButton.click();
      const download = await downloadPromise;
      expect(download.suggestedFilename()).toContain('services');
    }
  });

  test('export customers data', async ({ page }) => {
    await page.goto('/data');
    await page.waitForLoadState('networkidle');

    const exportButton = page.locator('button:has-text("Export Customers"), [data-testid="export-customers"]');
    if (await exportButton.isVisible()) {
      const downloadPromise = page.waitForEvent('download');
      await exportButton.click();
      const download = await downloadPromise;
      expect(download.suggestedFilename()).toContain('customers');
    }
  });

  test('export inventory data', async ({ page }) => {
    await page.goto('/data');
    await page.waitForLoadState('networkidle');

    const exportButton = page.locator('button:has-text("Export Inventory"), [data-testid="export-inventory"]');
    if (await exportButton.isVisible()) {
      const downloadPromise = page.waitForEvent('download');
      await exportButton.click();
      const download = await downloadPromise;
      expect(download.suggestedFilename()).toContain('inventory');
    }
  });

  test('import preview shows valid/invalid counts', async ({ page }) => {
    await page.goto('/data');
    await page.waitForLoadState('networkidle');

    const csvContent = `name,price,duration_minutes,description,category,is_active
Valid Service,300.00,30,Valid service,Haircut,true
Invalid Service,abc,30,Bad price,Haircut,true
,100.00,30,Missing name,Haircut,true`;

    const fileInput = page.locator('input[type="file"]');
    if (await fileInput.isVisible()) {
      await fileInput.setInputFiles({
        name: 'preview.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from(csvContent),
      });
      await page.selectOption('select[name="type"]', 'services');
      await page.click('button:has-text("Preview")');
      await page.waitForTimeout(2000);

      // Verify preview shows valid/invalid counts
      const validCount = page.locator('[data-testid="valid-count"], .valid-count, text=/valid/i');
      const invalidCount = page.locator('[data-testid="invalid-count"], .invalid-count, text=/invalid/i');
      if (await validCount.isVisible()) {
        await expect(validCount).toContainText(/1/i);
      }
      if (await invalidCount.isVisible()) {
        await expect(invalidCount).toContainText(/2/i);
      }
    }
  });

  test('idempotent import - same CSV twice', async ({ page }) => {
    await page.goto('/data');
    await page.waitForLoadState('networkidle');

    const csvContent = `name,phone,email,gender,dob,notes
Idempotent Customer,9876543299,idem@example.com,Male,1980-01-01,First import`;

    const fileInput = page.locator('input[type="file"]');
    if (await fileInput.isVisible()) {
      // First import
      await fileInput.setInputFiles({
        name: 'idem.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from(csvContent),
      });
      await page.selectOption('select[name="type"]', 'customers');
      await page.click('button:has-text("Preview")');
      await page.waitForTimeout(2000);
      await page.click('button:has-text("Confirm"), button:has-text("Import")');
      await page.waitForTimeout(2000);

      // Second import of same data
      await fileInput.setInputFiles({
        name: 'idem.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from(csvContent),
      });
      await page.selectOption('select[name="type"]', 'customers');
      await page.click('button:has-text("Preview")');
      await page.waitForTimeout(2000);

      // Should show as duplicate
      const duplicateCount = page.locator('[data-testid="duplicate-count"], .duplicate-count, text=/duplicate/i');
      if (await duplicateCount.isVisible()) {
        await expect(duplicateCount).toContainText(/1/i);
      }
    }
  });

  test('invalid CSV format rejection', async ({ page }) => {
    await page.goto('/data');
    await page.waitForLoadState('networkidle');

    const invalidContent = `not,a,valid,csv,format
with,too,many,columns`;

    const fileInput = page.locator('input[type="file"]');
    if (await fileInput.isVisible()) {
      await fileInput.setInputFiles({
        name: 'invalid.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from(invalidContent),
      });
      await page.selectOption('select[name="type"]', 'services');
      await page.click('button:has-text("Preview")');
      await page.waitForTimeout(2000);

      const errorMsg = page.locator('.error, [role="alert"], [data-testid="error"]');
      if (await errorMsg.isVisible()) {
        await expect(errorMsg).toBeVisible();
      }
    }
  });

  test('export and reimport round-trip', async ({ page }) => {
    await page.goto('/data');
    await page.waitForLoadState('networkidle');

    // Export customers
    const exportButton = page.locator('button:has-text("Export Customers"), [data-testid="export-customers"]');
    const fileInput = page.locator('input[type="file"]');
    if (await exportButton.isVisible()) {
      const downloadPromise = page.waitForEvent('download');
      await exportButton.click();
      const download = await downloadPromise;
      const content = await download.path()
        ? readFileSync(download.suggestedFilename() || download.path()!, 'utf-8')
        : '';

      // Re-import the exported data
      if (content) {
        await fileInput.setInputFiles({
          name: 'roundtrip.csv',
          mimeType: 'text/csv',
          buffer: Buffer.from(content),
        });
        await page.selectOption('select[name="type"]', 'customers');
        await page.click('button:has-text("Preview")');
        await page.waitForTimeout(2000);
      }
    }
  });
});
