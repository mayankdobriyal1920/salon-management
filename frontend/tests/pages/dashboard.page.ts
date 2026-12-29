/**
 * Dashboard page object model
 */

import { Page, Locator, expect } from '@playwright/test';

export class DashboardPage {
  readonly page: Page;

  // Selectors
  readonly welcomeMessage: Locator;
  readonly todayRevenue: Locator;
  readonly todayBills: Locator;
    readonly todayAppointments: Locator;
  readonly todayExpenses: Locator;
  readonly lowStock: Locator;
  readonly outOfStock: Locator;
  readonly revenueTrendChart: Locator;
  readonly todayAppointmentsList: Locator;
  readonly recentBillsList: Locator;
  readonly syncStatus: Locator;
  readonly syncOnline: Locator;
  readonly syncOffline: Locator;
  readonly syncSaving: Locator;
  readonly syncUnsaved: Locator;
  readonly lastSaved: Locator;

  constructor(page: Page) {
    this.page = page;
    this.welcomeMessage = page.locator('h1');
    this.todayRevenue = page.locator('[data-testid="today-revenue"], .dashboard-stat-card:has-text("Today\'s Revenue")');
    this.todayBills = page.locator('[data-testid="today-bills"]');
    this.todayAppointments = page.locator('[data-testid="today-appointments"]');
    this.todayExpenses = page.locator('[data-testid="today-expenses"]');
    this.lowStock = page.locator('[data-testid="low-stock"]');
    this.outOfStock = page.locator('[data-testid="out-of-stock"]');
    this.revenueTrendChart = page.locator('[data-testid="revenue-trend"], .revenue-trend svg');
    this.todayAppointmentsList = page.locator('[data-testid="today-appointments-list"], table:has-text("Today\'s Appointments")');
    this.recentBillsList = page.locator('[data-testid="recent-bills"], table:has-text("Recent Bills")');
    this.syncStatus = page.locator('[data-testid="sync-status"], .dashboard-sync-status');
    this.syncOnline = page.locator('.sync-online');
    this.syncOffline = page.locator('.sync-offline');
    this.syncSaving = page.locator('.sync-pulse, .sync-saving');
    this.syncUnsaved = page.locator('.sync-unsaved');
    this.lastSaved = page.locator('.sync-saved');
  }

  /**
   * Navigate to dashboard
   */
  async goto() {
    await this.page.goto('/dashboard');
    await this.page.waitForLoadState('networkidle');
  }

  /**
   * Verify dashboard loads with expected data
   */
  async verifyDashboardLoaded() {
    await expect(this.page).toHaveURL('/dashboard');
    await expect(this.welcomeMessage).toBeVisible();
    await expect(this.todayRevenue).toBeVisible();
    await expect(this.todayBills).toBeVisible();
    await expect(this.todayAppointments).toBeVisible();
    await expect(this.todayExpenses).toBeVisible();
  }

  /**
   * Get today's revenue value
   */
  async getTodayRevenue(): Promise<string> {
    const text = await this.todayRevenue.textContent();
    return text?.replace(/[^0-9.]/g, '') || '0';
  }

  /**
   * Verify sync status indicators
   */
  async verifySyncStatus() {
    await expect(this.syncStatus).toBeVisible();
    // Either online or offline should be visible
    const isOnline = await this.syncOnline.isVisible();
    const isOffline = await this.syncOffline.isVisible();
    if (!isOnline && !isOffline) {
      throw new Error('Neither online nor offline sync status is visible');
    }
  }

  /**
   * Click on a recent bill
   */
  async clickRecentBill(billNumber: string) {
    await this.page.click(`text=${billNumber}`);
  }

  /**
   * Click on today's appointment
   */
  async clickTodayAppointment(customerName: string) {
    await this.page.click(`text=${customerName}`);
  }

  /**
   * Navigate to appointments
   */
    async gotoAppointments() {
    await this.page.click('a:has-text("Appointments"), [href="/appointments"]');
    await this.page.waitForURL('/appointments');
  }

  /**
   * Navigate to billing
   */
  async gotoBilling() {
    await this.page.click('a:has-text("Billing"), [href="/billing/new"]');
    await this.page.waitForURL('/billing/new');
  }

  /**
   * Navigate to customers
   */
  async gotoCustomers() {
    await this.page.click('a:has-text("Customers"), [href="/customers"]');
    await this.page.waitForURL('/customers');
  }

  /**
   * Navigate to services
   */
  async gotoServices() {
    await this.page.click('a:has-text("Services"), [href="/services"]');
    await this.page.waitForURL('/services');
  }

  /**
   * Navigate to inventory
   */
  async gotoInventory() {
    await this.page.click('a:has-text("Inventory"), [href="/inventory"]');
    await this.page.waitForURL('/inventory');
  }

  /**
   * Navigate to expenses
   */
  async gotoExpenses() {
    await this.page.click('a:has-text("Expenses"), [href="/expenses"]');
    await this.page.waitForURL('/expenses');
  }

  /**
   * Navigate to reports
   */
  async gotoReports() {
    await this.page.click('a:has-text("Reports"), [href="/reports"]');
    await this.page.waitForURL('/reports');
  }

  /**
   * Navigate to settings
   */
  async gotoSettings() {
    await this.page.click('a:has-text("Settings"), [href="/settings"]');
    await this.page.waitForURL('/settings');
  }
}
