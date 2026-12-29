/**
 * API test helpers for backend testing via Playwright request
 * Tests all backend API endpoints comprehensively
 */

import { APIRequestContext, APIResponse, expect } from '@playwright/test';

export class ApiHelpers {
  constructor(private request: APIRequestContext, private baseURL: string) {}

  /**
   * Helper to make API calls with error handling
   */
  async apiCall(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    path: string,
    data?: Record<string, unknown>,
    token?: string,
  ): Promise<APIResponse> {
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;

    const response = await this.request[method.toLowerCase()](`${this.baseURL}${path}`, {
      headers,
      data,
    });
    return response;
  }

  /**
   * Login via API and return token
   */
  async login(email: string, password: string): Promise<string> {
    const response = await this.apiCall('POST', '/api/v1/auth/login', { email, password });
    if (!response.ok()) {
      throw new Error(`Login failed: ${response.status()}`);
    }
    const body = await response.json();
    return body.token || body.accessToken;
  }

  /**
   * Register a new salon owner
   */
  async register(data: {
    salonName: string;
    fullName: string;
    email: string;
    password: string;
  }): Promise<Record<string, unknown>> {
    const response = await this.apiCall('POST', '/api/v1/auth/register', data);
    if (!response.ok()) {
      const body = await response.json().catch(() => ({}));
      throw new Error(`Registration failed: ${response.status()} ${JSON.stringify(body)}`);
    }
    return response.json();
  }

  /**
   * Create a service
   */
  async createService(token: string, data: Record<string, unknown>): Promise<Record<string, unknown>> {
    const response = await this.apiCall('POST', '/api/v1/services', data, token);
    if (!response.ok()) {
      const body = await response.json().catch(() => ({}));
      throw new Error(`Create service failed: ${response.status()} ${JSON.stringify(body)}`);
    }
    return response.json();
  }

  /**
   * List services
   */
  async listServices(token: string): Promise<Record<string, unknown>> {
    const response = await this.apiCall('GET', '/api/v1/services', undefined, token);
    return response.json();
  }

  /**
   * Create a customer
   */
  async createCustomer(token: string, data: Record<string, unknown>): Promise<Record<string, unknown>> {
    const response = await this.apiCall('POST', '/api/v1/customers', data, token);
    return response.json();
  }

  /**
   * List customers
   */
  async listCustomers(token: string): Promise<Record<string, unknown>> {
    const response = await this.apiCall('GET', '/api/v1/customers', undefined, token);
    return response.json();
  }

  /**
   * Create an inventory product
   */
  async createProduct(token: string, data: Record<string, unknown>): Promise<Record<string, unknown>> {
    const response = await this.apiCall('POST', '/api/v1/inventory/products', data, token);
    return response.json();
  }

  /**
   * List products
   */
  async listProducts(token: string): Promise<Record<string, unknown>> {
    const response = await this.apiCall('GET', '/api/v1/inventory/products', undefined, token);
    return response.json();
  }

  /**
   * Create a bill
   */
  async createBill(token: string, data: Record<string, unknown>): Promise<Record<string, unknown>> {
    const response = await this.apiCall('POST', '/api/v1/bills', data, token);
    return response.json();
  }

  /**
   * List bills
   */
  async listBills(token: string): Promise<Record<string, unknown>> {
    const response = await this.apiCall('GET', '/api/v1/bills', undefined, token);
    return response.json();
  }

  /**
   * Create an appointment
   */
  async createAppointment(token: string, data: Record<string, unknown>): Promise<Record<string, unknown>> {
    const response = await this.apiCall('POST', '/api/v1/appointments', data, token);
    return response.json();
  }

  /**
   * List appointments
   */
  async listAppointments(token: string): Promise<Record<string, unknown>> {
    const response = await this.apiCall('GET', '/api/v1/appointments', undefined, token);
    return response.json();
  }

  /**
   * Create an expense
   */
  async createExpense(token: string, data: Record<string, unknown>): Promise<Record<string, unknown>> {
    const response = await this.apiCall('POST', '/api/v1/expenses', data, token);
    return response.json();
  }

  /**
   * List expenses
   */
  async listExpenses(token: string): Promise<Record<string, unknown>> {
    const response = await this.apiCall('GET', '/api/v1/expenses', undefined, token);
    return response.json();
  }

  /**
   * Get dashboard data
   */
  async getDashboard(token: string): Promise<Record<string, unknown>> {
    const response = await this.apiCall('GET', '/api/v1/dashboard', undefined, token);
    return response.json();
  }

  /**
   * Get reports data
   */
  async getReports(token: string, from: string, to: string): Promise<Record<string, unknown>> {
    const response = await this.apiCall('GET', `/api/v1/reports?from=${from}&to=${to}`, undefined, token);
    return response.json();
  }

  /**
   * Export data
   */
  async exportData(token: string, type: string): Promise<APIResponse> {
    const response = await this.apiCall('GET', `/api/v1/data/export?type=${type}`, undefined, token);
    return response;
  }

  /**
   * Import data preview
   */
  async previewImport(token: string, type: string, csvContent: string): Promise<Record<string, unknown>> {
    const formData = {
      type,
      file: {
        name: 'import.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from(csvContent),
      },
    };
    const response = await this.request.post(`${this.baseURL}/api/v1/data/import/preview`, {
      headers: { Authorization: `Bearer ${token}` },
      multipart: formData,
    });
    return response.json();
  }

  /**
   * Day close
   */
  async closeDay(token: string, data: Record<string, unknown>): Promise<Record<string, unknown>> {
    const response = await this.apiCall('POST', '/api/v1/day-close', data, token);
    return response.json();
  }

  /**
   * Verify role-based access - should return 403
   */
  async expectForbidden(response: APIResponse) {
    expect(response.status()).toBe(403);
  }

  /**
   * Verify unauthorized access - should return 401
   */
  async expectUnauthorized(response: APIResponse) {
    expect(response.status()).toBe(401);
  }

  /**
   * Verify successful response
   */
  async expectSuccess(response: APIResponse, expectedStatus: number = 200) {
    expect(response.status()).toBe(expectedStatus);
  }

  /**
   * Verify validation error (400)
   */
  async expectValidationError(response: APIResponse) {
    expect(response.status()).toBe(400);
  }

  /**
   * Verify not found (404)
   */
  async expectNotFound(response: APIResponse) {
    expect(response.status()).toBe(404);
  }

  /**
   * Verify conflict (409)
   */
  async expectConflict(response: APIResponse) {
    expect(response.status()).toBe(409);
  }
}
