/**
 * Billing/POS page object model
 */

import { Page, Locator, expect } from '@playwright/test';

export class BillingPage {
  readonly page: Page;

  // Selectors
  readonly customerNameInput: Locator;
  readonly customerPhoneInput: Locator;
  readonly customerTypeSelect: Locator;
  readonly paymentMethodSelect: Locator;
  readonly serviceSelect: Locator;
  readonly serviceQuantityInput: Locator;
    readonly addServiceButton: Locator;
  readonly addonSelect: Locator;
  readonly addonQuantityInput: Locator;
  readonly addAddonButton: Locator;
  readonly discountInput: Locator;
  readonly subtotalDisplay: Locator;
  readonly totalDisplay: Locator;
  readonly saveBillButton: Locator;
  readonly draftBillButton: Locator;
  readonly finalizeBillButton: Locator;
  readonly billItemsTable: Locator;
  readonly receiptButton: Locator;
  readonly printButton: Locator;
  readonly queueNumberInput: Locator;
  readonly billsTable: Locator;

  constructor(page: Page) {
    this.page = page;
    this.customerNameInput = page.locator('input[name="customerName"], input[placeholder*="Customer name"]');
    this.customerPhoneInput = page.locator('input[name="customerPhone"], input[placeholder*="Phone"]');
    this.customerTypeSelect = page.locator('select[name="customerType"]');
    this.paymentMethodSelect = page.locator('select[name="paymentMethod"]');
    this.serviceSelect = page.locator('select[name="service"], select[placeholder*="Service"]');
    this.serviceQuantityInput = page.locator('input[name="quantity"], input[placeholder*="Qty"]');
    this.addServiceButton = page.locator('button:has-text("Add Service"), button:has-text("+ Add")');
    this.addonSelect = page.locator('select[name="addon"]');
    this.addonQuantityInput = page.locator('input[name="addonQuantity"]');
    this.addAddonButton = page.locator('button:has-text("Add Addon")');
    this.discountInput = page.locator('input[name="discount"]');
    this.subtotalDisplay = page.locator('[data-testid="subtotal"], .subtotal');
    this.totalDisplay = page.locator('[data-testid="total"], .total, .bill-total');
    this.saveBillButton = page.locator('button:has-text("Save Bill"), button:has-text("Save")');
    this.draftBillButton = page.locator('button:has-text("Draft"), button:has-text("Save Draft")');
    this.finalizeBillButton = page.locator('button:has-text("Finalize"), button:has-text("Complete Bill")');
    this.billItemsTable = page.locator('table:has-text("Service"), table:has-text("Item")');
    this.receiptButton = page.locator('button:has-text("Receipt"), button:has-text("Print Receipt")');
    this.printButton = page.locator('button:has-text("Print")');
    this.queueNumberInput = page.locator('input[name="queueNumber"], input[placeholder*="Queue"]');
    this.billsTable = page.locator('table:has-text("Bill Number"), table:has-text("Customer")');
  }

  /**
   * Navigate to billing page
   */
    async goto() {
    await this.page.goto('/billing/new');
    await this.page.waitForLoadState('networkidle');
  }

  /**
   * Create a complete bill for a walk-in customer
   */
    async createWalkInBill(data: {
    customerName: string;
    customerPhone: string;
    customerType: string;
    paymentMethod: string;
    services: Array<{ serviceName: string; quantity: number }>;
    addons?: Array<{ addonName: string; quantity: number }>;
    discount?: number;
    notes?: string;
  }) {
    // Fill customer details
    await this.customerNameInput.fill(data.customerName);
    await this.customerPhoneInput.fill(data.customerPhone);
    await this.customerTypeSelect.selectOption(data.customerType);
    await this.paymentMethodSelect.selectOption(data.paymentMethod);

    // Add services
    for (const svc of data.services) {
      await this.addService(svc.serviceName, svc.quantity);
    }

    // Add addons if any
    if (data.addons) {
      for (const addon of data.addons) {
        await this.addAddon(addon.addonName, addon.quantity);
      }
    }

    // Set discount if any
    if (data.discount) {
      await this.discountInput.fill(String(data.discount));
    }

    // Add notes if any
    if (data.notes) {
      await this.page.fill('input[name="notes"], textarea[name="notes"]', data.notes);
    }

    // Verify total is calculated
    await this.page.waitForTimeout(1000);
    const totalText = await this.totalDisplay.textContent();
    console.log(`Bill total: ${totalText}`);

    // Save the bill
    await this.saveBillButton.click();
    await this.page.waitForTimeout(2000);
  }

  /**
   * Add a service to the bill
   */
  async addService(serviceName: string, quantity: number = 1) {
    await this.serviceSelect.selectOption({ label: serviceName });
    await this.serviceQuantityInput.fill(String(quantity));
    await this.addServiceButton.click();
    await this.page.waitForTimeout(500);
  }

  /**
   * Add an addon to the bill
   */
  async addAddon(addonName: string, quantity: number = 1) {
    await this.addonSelect.selectOption({ label: addonName });
    await this.addonQuantityInput.fill(String(quantity));
    await this.addAddonButton.click();
    await this.page.waitForTimeout(500);
  }

  /**
   * Save bill as draft
   */
    async saveAsDraft() {
    await this.draftBillButton.click();
    await this.page.waitForTimeout(2000);
  }

  /**
   * Finalize the bill
   */
    async finalizeBill() {
    await this.finalizeBillButton.click();
    await this.page.waitForTimeout(2000);
  }

  /**
   * Verify bill was created successfully
   */
    async verifyBillCreated(billNumber?: string) {
    await expect(this.page).not.toHaveURL('/billing/new');
    // Check for success message or redirect
    const successMsg = this.page.locator('.success, .toast, [data-testid="success"]');
    if (await successMsg.isVisible()) {
      await expect(successMsg).toContainText(/bill|created|saved/i);
    }
  }

  /**
   * View receipt for a bill
   */
    async viewReceipt(billNumber: string) {
    await this.receiptButton.click();
    await this.page.waitForTimeout(2000);
  }

  /**
   * Print receipt
   */
    async printReceipt() {
    await this.printButton.click();
    await this.page.waitForTimeout(2000);
  }

  /**
   * List all bills
   */
  async listBills() {
    await this.page.goto('/billing');
    await this.page.waitForLoadState('networkidle');
    return this.billsTable;
  }

  /**
   * Search for a bill by customer name
   */
    async searchBill(customerName: string) {
    const searchInput = this.page.locator('input[placeholder*="Search"], input[name="search"]');
    if (await searchInput.isVisible()) {
      await searchInput.fill(customerName);
      await this.page.waitForTimeout(1000);
    }
  }

  /**
   * Get bill total from display
   */
    async getBillTotal(): Promise<string> {
    const text = await this.totalDisplay.textContent();
    return text?.replace(/[^0-9.]/g, '') || '0';
  }

  /**
   * Verify service is in bill items table
   */
    async verifyServiceInBill(serviceName: string) {
    await expect(this.billItemsTable).toContainText(serviceName);
  }
}
