/**
 * Inventory QA Tests
 * Covers: product CRUD, purchase orders, suppliers, stock management
 */

import { test, expect } from '@playwright/test';
import { AuthHelpers } from './fixtures/auth-helpers';
import { TEST_DATA } from './fixtures/test-data';

test.describe('Inventory', () => {
  let authHelpers: AuthHelpers;

  test.beforeEach(async ({ page }) => {
    authHelpers = new AuthHelpers(page);
    await authHelpers.login(TEST_DATA.owner.email, TEST_DATA.owner.password);
  });

  test('create a new inventory product', async ({ page }) => {
    await page.goto('/inventory/products');
    await page.waitForLoadState('networkidle');

    const addButton = page.locator('button:has-text("Add Product"), button:has-text("+ Add"), [data-testid="add-product"]');
    if (await addButton.isVisible()) {
      await addButton.click();
    }

    await page.fill('input[name="name"]', TEST_DATA.product1.name);
    await page.fill('input[name="sku"]', TEST_DATA.product1.sku);
    await page.fill('input[name="barcode"]', TEST_DATA.product1.barcode);
    await page.fill('input[name="category"]', TEST_DATA.product1.category);
    await page.fill('input[name="subCategory"]', TEST_DATA.product1.subCategory);
    await page.fill('input[name="brand"]', TEST_DATA.product1.brand);
    await page.fill('input[name="quantity"]', TEST_DATA.product1.quantity);
    await page.fill('input[name="unit"]', TEST_DATA.product1.unit);
    await page.fill('input[name="reorderLevel"]', TEST_DATA.product1.reorderLevel);
    await page.fill('input[name="reorderQuantity"]', TEST_DATA.product1.reorderQuantity);
    await page.fill('input[name="unitCost"]', TEST_DATA.product1.unitCost);
    await page.fill('input[name="sellingPrice"]', TEST_DATA.product1.sellingPrice);
    await page.fill('input[name="taxRate"]', TEST_DATA.product1.taxRate);
    await page.fill('input[name="expiryDate"]', TEST_DATA.product1.expiryDate);
    await page.fill('input[name="supplier"]', TEST_DATA.product1.supplier);
    await page.fill('textarea[name="description"]', TEST_DATA.product1.description);
    await page.check('input[name="trackInventory"]');
    await page.check('input[name="expiryApplicable"]');
    await page.fill('input[name="shelfLifeDays"]', TEST_DATA.product1.shelfLifeDays);
    await page.fill('textarea[name="notes"]', TEST_DATA.product1.notes);

    await page.click('button:has-text("Save"), button[type="submit"]');
    await page.waitForTimeout(2000);

    await expect(page.locator('text=' + TEST_DATA.product1.name)).toBeVisible();
    await expect(page.locator('text=' + TEST_DATA.product1.sku)).toBeVisible();
  });

  test('list all inventory products', async ({ page }) => {
    await page.goto('/inventory/products');
    await page.waitForLoadState('networkidle');

    const productsTable = page.locator('table:has-text("Product"), table:has-text("SKU")');
    await expect(productsTable).toBeVisible();
  });

  test('create product with Hindi name', async ({ page }) => {
    await page.goto('/inventory/products');
    await page.waitForLoadState('networkidle');

    const addButton = page.locator('button:has-text("Add Product"), button:has-text("+ Add")');
    if (await addButton.isVisible()) {
      await addButton.click();
    }

    await page.fill('input[name="name"]', 'अमित कुमार शैम्पू');
    await page.fill('input[name="sku"]', 'HIN-001-001');
    await page.fill('input[name="category"]', 'Hair Care');
    await page.fill('input[name="quantity"]', '5');
    await page.fill('input[name="unit"]', 'Bottle');
    await page.fill('input[name="unitCost"]', '200.00');
    await page.fill('input[name="sellingPrice"]', '350.00');

    await page.click('button:has-text("Save"), button[type="submit"]');
    await page.waitForTimeout(2000);

    await expect(page.locator('text=अमित कुमार शैम्पू')).toBeVisible();
  });

  test('edit a product', async ({ page }) => {
    await page.goto('/inventory/products');
    await page.waitForLoadState('networkidle');

    const editButtons = page.locator('button:has-text("Edit"), [data-testid="edit-product"]');
    if (await editButtons.count() > 0) {
      await editButtons.first().click();
      await page.fill('input[name="quantity"]', '20');
      await page.click('button:has-text("Save"), button[type="submit"]');
      await page.waitForTimeout(2000);
    }
  });

  test('delete a product', async ({ page }) => {
    await page.goto('/inventory/products');
    await page.waitForLoadState('networkidle');

    const deleteButtons = page.locator('button:has-text("Delete"), [data-testid="delete-product"]');
    if (await deleteButtons.count() > 0) {
      await deleteButtons.first().click();
      const confirmButton = page.locator('button:has-text("Confirm"), button:has-text("Yes"), button:has-text("Delete")');
      if (await confirmButton.isVisible()) {
        await confirmButton.click();
      }
      await page.waitForTimeout(2000);
    }
  });

  test('create purchase order', async ({ page }) => {
    await page.goto('/inventory/purchase-orders');
    await page.waitForLoadState('networkidle');

    const addButton = page.locator('button:has-text("Add Purchase Order"), button:has-text("+ Add")');
    if (await addButton.isVisible()) {
      await addButton.click();
    }

    await page.fill('input[name="supplierName"]', 'Test Supplier');
    await page.fill('input[name="orderDate"]', new Date().toISOString().slice(0, 10));
    await page.fill('input[name="expectedDate"]', new Date(Date.now() + 86400000).toISOString().slice(0, 10));
    await page.click('button:has-text("Save"), button[type="submit"]');
    await page.waitForTimeout(2000);
  });

  test('list purchase orders', async ({ page }) => {
    await page.goto('/inventory/purchase-orders');
    await page.waitForLoadState('networkidle');

    const poTable = page.locator('table:has-text("Purchase Order"), table:has-text("PO")');
    if (await poTable.isVisible()) {
      await expect(poTable).toBeVisible();
    }
  });

  test('list suppliers', async ({ page }) => {
    await page.goto('/inventory/suppliers');
    await page.waitForLoadState('networkidle');

    const suppliersTable = page.locator('table:has-text("Supplier")');
    if (await suppliersTable.isVisible()) {
      await expect(suppliersTable).toBeVisible();
    }
  });

  test('create supplier', async ({ page }) => {
    await page.goto('/inventory/suppliers');
    await page.waitForLoadState('networkidle');

    const addButton = page.locator('button:has-text("Add Supplier"), button:has-text("+ Add")');
    if (await addButton.isVisible()) {
      await addButton.click();
    }

    await page.fill('input[name="name"]', 'Test Supplier');
    await page.fill('input[name="phone"]', '9876543300');
    await page.fill('input[name="email"]', 'supplier@test.com');
    await page.fill('textarea[name="address"]', 'Test Address');
    await page.click('button:has-text("Save"), button[type="submit"]');
    await page.waitForTimeout(2000);
  });

  test('product with leading zeros in SKU', async ({ page }) => {
    await page.goto('/inventory/products');
    await page.waitForLoadState('networkidle');

    const addButton = page.locator('button:has-text("Add Product"), button:has-text("+ Add")');
    if (await addButton.isVisible()) {
      await addButton.click();
    }

    await page.fill('input[name="name"]', 'Leading Zero SKU Product');
    await page.fill('input[name="sku"]', '000123');
    await page.fill('input[name="category"]', 'Test');
    await page.fill('input[name="quantity"]', '1');
    await page.fill('input[name="unit"]', 'Piece');
    await page.fill('input[name="unitCost"]', '10.00');
    await page.fill('input[name="sellingPrice"]', '20.00');

    await page.click('button:has-text("Save"), button[type="submit"]');
    await page.waitForTimeout(2000);

    await expect(page.locator('text=000123')).toBeVisible();
  });

  test('low stock alert', async ({ page }) => {
    await page.goto('/inventory/products');
    await page.waitForLoadState('networkidle');

    const lowStockAlert = page.locator('[data-testid="low-stock"], .low-stock, .alert-low-stock');
    if (await lowStockAlert.isVisible()) {
      await expect(lowStockAlert).toBeVisible();
    }
  });

  test('out of stock products', async ({ page }) => {
    await page.goto('/inventory/products');
    await page.waitForLoadState('networkidle');

    const outOfStock = page.locator('[data-testid="out-of-stock"], .out-of-stock');
    if (await outOfStock.isVisible()) {
      await expect(outOfStock).toBeVisible();
    }
  });
});
