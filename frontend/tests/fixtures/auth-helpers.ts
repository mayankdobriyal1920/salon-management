/**
 * Authentication helpers for Playwright tests
 * Handles signup, login, logout, and session management
 */

import { Page, expect } from '@playwright/test';
import { TEST_DATA } from './test-data';

export class AuthHelpers {
  constructor(private page: Page) {}

  /**
   * Navigate to login page and login with given credentials
   */
  async login(email: string, password: string) {
    await this.page.goto('/login');
    await this.page.fill('input[type="email"]', email);
    await this.page.fill('input[type="password"]', password);
    await this.page.click('button[type="submit"]');
    // Wait for navigation to dashboard or onboarding
    await this.page.waitForURL(/(\/dashboard|\/onboarding)/, { timeout: 10000 });
  }

  /**
   * Quick login using API directly (for setting up state)
   */
  async apiLogin(email: string, password: string) {
    const response = await this.page.request.post('/api/v1/auth/login', {
      data: { email, password },
    });
    if (response.ok()) {
      const body = await response.json();
      // Store token in localStorage
      await this.page.evaluate((token) => {
        localStorage.setItem('token', token);
      }, body.token || body.accessToken);
      return body;
    }
    throw new Error(`Login failed: ${response.status()}`);
  }

  /**
   * Register a new user (owner signup flow)
   */
  async registerUser(userData: {
    fullName: string;
    email: string;
    password: string;
    salonName: string;
  }) {
    await this.page.goto('/signup');
    await this.page.fill('input[name="fullName"]', userData.fullName);
    await this.page.fill('input[name="email"]', userData.email);
    await this.page.fill('input[name="password"]', userData.password);
    await this.page.fill('input[name="salonName"]', userData.salonName);
    await this.page.click('button[type="submit"]');
    await this.page.waitForURL(/(\/dashboard|\/onboarding|\/verify)/, { timeout: 10000 });
  }

  /**
   * Complete onboarding flow
   */
  async completeOnboarding() {
    // Wait for onboarding page
    await this.page.waitForURL('/onboarding', { timeout: 10000 });

    // Step 1: Business setup
    await this.page.fill('input[name="salonName"]', TEST_DATA.salon.name);
    await this.page.fill('input[name="address"]', TEST_DATA.salon.address);
    await this.page.fill('input[name="city"]', TEST_DATA.salon.city);
    await this.page.fill('input[name="state"]', TEST_DATA.salon.state);
    await this.page.fill('input[name="pincode"]', TEST_DATA.salon.pincode);
    await this.page.fill('input[name="phone"]', TEST_DATA.salon.phone);
    await this.page.click('button[type="submit"]');
    await this.page.waitForURL('/onboarding/setup', { timeout: 10000 });

    // Step 2: Business setup details
    await this.page.selectOption('select[name="currency"]', 'INR');
    await this.page.selectOption('select[name="timezone"]', 'Asia/Kolkata');
    await this.page.click('button[type="submit"]');
    await this.page.waitForURL('/onboarding/success', { timeout: 10000 });

    // Step 3: Success
    await this.page.waitForTimeout(2000);
    await this.page.waitForURL('/dashboard', { timeout: 10000 });
  }

  /**
   * Logout
   */
  async logout() {
    // Look for logout button in user menu or sidebar
    const logoutButton = this.page.locator('button:has-text("Logout"), a:has-text("Logout"), [data-testid="logout"]');
    if (await logoutButton.isVisible()) {
      await logoutButton.click();
    } else {
      // Try clicking user profile menu first
      const userMenu = this.page.locator('[data-testid="user-menu"], button:has-text("Profile"), .user-menu');
      if (await userMenu.isVisible()) {
        await userMenu.click();
        await this.page.click('text=Logout');
      }
    }
    await this.page.waitForURL('/login', { timeout: 10000 });
  }

  /**
   * Lock session
   */
  async lockSession() {
    const lockButton = this.page.locator('button:has-text("Lock"), [data-testid="lock-session"]');
    if (await lockButton.isVisible()) {
      await lockButton.click();
      await this.page.waitForURL('/locked', { timeout: 10000 });
    }
  }

  /**
   * Unlock session
   */
  async unlockSession(password: string) {
    await this.page.fill('input[type="password"]', password);
    await this.page.click('button[type="submit"]');
    await this.page.waitForURL('/dashboard', { timeout: 10000 });
  }

  /**
   * Check if user is logged in
   */
  async isLoggedIn(): Promise<boolean> {
    return !this.page.url().includes('/login');
  }

  /**
   * Get current user role from page
   */
  async getUserRole(): Promise<string> {
    const roleElement = this.page.locator('[data-testid="user-role"], .user-role');
    if (await roleElement.isVisible()) {
      return roleElement.textContent() || '';
    }
    return '';
  }
}
