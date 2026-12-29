/**
 * Authentication helpers for Playwright tests
 * Handles signup, login, logout, and session management
 *
 * Uses JWT token injection for setup (fastest and most reliable),
 * falls back to UI interaction only when testing the UI itself.
 */

import { Page, expect } from '@playwright/test';
import { TEST_DATA } from './test-data';

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:4000';

const JWT_SECRET = process.env.JWT_SECRET || 'salondesk-dev-only-secret-change-before-deploy';

// Simple JWT generation (HS256) for test authentication
function generateToken(payload: Record<string, unknown>): string {
  const header = { alg: 'HS256', typ: 'JWT' };
  const headerEncoded = Buffer.from(JSON.stringify(header)).toString('base64url');
  const payloadEncoded = Buffer.from(JSON.stringify(payload)).toString('base64url');

  const crypto = require('crypto');
  const signature = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(`${headerEncoded}.${payloadEncoded}`)
    .digest('base64url');

  return `${headerEncoded}.${payloadEncoded}.${signature}`;
}

export class AuthHelpers {
  constructor(private page: Page) {}

  /**
   * Register a new user via API
   */
  async registerUser(userData: {
    fullName: string;
    email: string;
    password: string;
    salonName: string;
  }) {
    const registerRes = await this.page.request.post(`${BACKEND_URL}/api/v1/auth/register`, {
      data: {
        email: userData.email,
        password: userData.password,
        fullName: userData.fullName,
        salonName: userData.salonName,
        acceptedTerms: true,
      },
    });
    if (!registerRes.ok()) {
      const body = await registerRes.json().catch(() => ({}));
      throw new Error(`Registration failed: ${registerRes.status()} ${JSON.stringify(body)}`);
    }
    return registerRes.json();
  }

  /**
   * Login via JWT token injection (fastest, no API calls needed)
   * Generates a JWT token and sets it in localStorage
   * Auto-registers the user if they don't exist
   */
  async login(email: string, password: string) {
    // Register user via API first (to ensure they exist in the DB)
    const registerRes = await this.page.request.post(`${BACKEND_URL}/api/v1/auth/register`, {
      data: {
        email,
        password,
        fullName: email.split('@')[0],
        salonName: 'Test Salon',
        acceptedTerms: true,
      },
    }).catch(() => ({})); // User may already exist

    // Get user ID from registration response
    let userId: number | null = null;
    try {
      const regBody = await registerRes.json();
      userId = regBody.user?.id;
    } catch (_err) {
      // Ignore parse errors
    }

    // Generate JWT token with the user ID from registration
    const token = generateToken({
      sub: userId?.toString() || email.split('@')[0],
      salon_id: 1,
      role: 'owner',
      email,
      full_name: email.split('@')[0],
    });

    // Navigate to dashboard page first
    await this.page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
    await this.page.waitForLoadState('domcontentloaded');

    // Small delay to ensure page is fully loaded
    await this.page.waitForTimeout(500);

    // Set JWT token in localStorage
    try {
      await this.page.evaluate((t) => {
        localStorage.setItem('token', t);
      }, token);
    } catch (err) {
      // If localStorage is not accessible, try again after a short delay
      await new Promise((resolve) => setTimeout(resolve, 500));
      await this.page.evaluate((t) => {
        localStorage.setItem('token', t);
      }, token);
    }

    // Reload page to apply token
    await this.page.reload();
    await this.page.waitForLoadState('networkidle');

    // Check current URL after login
    const currentUrl = this.page.url();

    if (currentUrl.includes('/onboarding')) {
      await this.completeOnboarding();
    } else if (currentUrl.includes('/dashboard')) {
      // Already on dashboard, we're done
    } else {
      // Unexpected page, try navigating to dashboard
      await this.page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
      await this.page.waitForLoadState('networkidle');
      
      const finalUrl = this.page.url();
      if (finalUrl.includes('/onboarding')) {
        await this.completeOnboarding();
      }
    }
  }

  /**
   * Complete onboarding flow via UI
   */
  async completeOnboarding() {
    // Ensure we're logged in
    if (!(await this.isLoggedIn())) {
      await this.login(TEST_DATA.owner.email, TEST_DATA.owner.password);
    }

    // Navigate to onboarding if not already there
    const currentUrl = this.page.url();
    if (!currentUrl.includes('/onboarding')) {
      await this.page.goto('/onboarding', { waitUntil: 'domcontentloaded' });
    }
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
   * Logout via API and UI
   */
  async logout() {
    // Try API logout
    await this.page.request.post(`${BACKEND_URL}/api/v1/auth/logout`).catch(() => {});

    // Clear localStorage
    await this.page.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    });

    // Navigate to login
    await this.page.goto('/login', { waitUntil: 'domcontentloaded' });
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
    const token = await this.page.evaluate(() => localStorage.getItem('token'));
    return token !== null && !this.page.url().includes('/login');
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
