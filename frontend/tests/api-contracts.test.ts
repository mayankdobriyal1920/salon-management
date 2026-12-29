/**
 * API Contract QA Tests
 * Covers: all backend API endpoints, input validation, error handling, idempotency
 */

import { test, expect } from '@playwright/test';
import { ApiHelpers } from './fixtures/api-helpers';
import { TEST_DATA } from './fixtures/test-data';

test.describe('API Contracts', () => {
  let apiHelpers: ApiHelpers;
  let token: string;
  let salonId: string;
  let serviceId: string;
  let billId: string;

  test.beforeAll(async ({ request }) => {
    apiHelpers = new ApiHelpers(request, process.env.BACKEND_URL || 'http://localhost:4000');

    // Register and login as owner
    await apiHelpers.register({
      salonName: 'API Test Salon',
      fullName: 'API Owner',
      email: `api-owner-${Date.now()}@test.com`,
      password: 'Test@1234',
    });

    token = await apiHelpers.login('api-owner-1@test.com', 'Test@1234');

    // Get salon ID
    const meResponse = await apiHelpers.apiCall('GET', '/api/v1/auth/me', undefined, token);
    const meBody = await meResponse.json();
    salonId = meBody.user?.salon_id || meBody.user?.id;

    // Create a service
    const serviceRes = await apiHelpers.createService(token, {
      name: 'API Test Service',
      price: '500',
      duration_minutes: '30',
      description: 'API test service',
      category: 'Haircut',
      is_active: true,
    });
    serviceId = serviceRes.service?.id || serviceRes.id;

    // Create a bill
    const billRes = await apiHelpers.createBill(token, {
      customerType: 'men',
      billDate: new Date().toISOString().slice(0, 10),
      paymentMethod: 'cash',
      customerName: 'API Test Customer',
      services: [{ id: serviceId, quantity: 1 }],
      addons: [],
      discount: 0,
    });
    billId = billRes.bill?.id || billRes.id;
  });

  test.describe('Authentication API', () => {
    test('POST /api/v1/auth/login - valid credentials', async ({ request }) => {
      const response = await request.post(`${process.env.BACKEND_URL || 'http://localhost:4000'}/api/v1/auth/login`, {
        data: { email: 'api-owner-1@test.com', password: 'Test@1234' },
      });
      apiHelpers.expectSuccess(response, 200);
      const body = await response.json();
      expect(body.token || body.accessToken).toBeTruthy();
    });

    test('POST /api/v1/auth/login - invalid credentials', async ({ request }) => {
      const response = await request.post(`${process.env.BACKEND_URL || 'http://localhost:4000'}/api/v1/auth/login`, {
        data: { email: 'wrong@test.com', password: 'wrongpassword' },
      });
      apiHelpers.expectValidationError(response);
    });

    test('GET /api/v1/auth/me - with valid token', async ({ request }) => {
      const response = await apiHelpers.apiCall('GET', '/api/v1/auth/me', undefined, token);
      apiHelpers.expectSuccess(response, 200);
      const body = await response.json();
      expect(body.user).toBeTruthy();
    });

    test('GET /api/v1/auth/me - without token', async ({ request }) => {
      const response = await request.get(`${process.env.BACKEND_URL || 'http://localhost:4000'}/api/v1/auth/me`);
      apiHelpers.expectUnauthorized(response);
    });

    test('POST /api/v1/auth/logout - valid token', async ({ request }) => {
      const response = await apiHelpers.apiCall('POST', '/api/v1/auth/logout', undefined, token);
      apiHelpers.expectSuccess(response, 200);
    });
  });

  test.describe('Services API', () => {
    test('GET /api/v1/services - list services', async ({ request }) => {
      const response = await apiHelpers.apiCall('GET', '/api/v1/services', undefined, token);
      apiHelpers.expectSuccess(response, 200);
      const body = await response.json();
      expect(Array.isArray(body.services || body)).toBeTruthy();
    });

    test('POST /api/v1/services - create service', async ({ request }) => {
      const response = await apiHelpers.apiCall('POST', '/api/v1/services', {
        name: 'API Create Service',
        price: '300',
        duration_minutes: '20',
        description: 'Created via API test',
        category: 'Grooming',
        is_active: true,
      }, token);
      apiHelpers.expectSuccess(response, 201);
    });

    test('POST /api/v1/services - invalid price', async ({ request }) => {
      const response = await apiHelpers.apiCall('POST', '/api/v1/services', {
        name: 'Invalid Price Service',
        price: '-100',
        duration_minutes: '30',
        description: 'Test',
        category: 'Test',
        is_active: true,
      }, token);
      apiHelpers.expectValidationError(response);
    });

    test('POST /api/v1/services - invalid duration', async ({ request }) => {
      const response = await apiHelpers.apiCall('POST', '/api/v1/services', {
        name: 'Invalid Duration Service',
        price: '100',
        duration_minutes: '0',
        description: 'Test',
        category: 'Test',
        is_active: true,
      }, token);
      apiHelpers.expectValidationError(response);
    });

    test('GET /api/v1/services/:id - get single service', async ({ request }) => {
      const response = await apiHelpers.apiCall('GET', `/api/v1/services/${serviceId}`, undefined, token);
      apiHelpers.expectSuccess(response, 200);
    });

    test('GET /api/v1/services/:id - non-existent service', async ({ request }) => {
      const response = await apiHelpers.apiCall('GET', '/api/v1/services/999999', undefined, token);
      apiHelpers.expectNotFound(response);
    });
  });

  test.describe('Customers API', () => {
    test('GET /api/v1/customers - list customers', async ({ request }) => {
      const response = await apiHelpers.apiCall('GET', '/api/v1/customers', undefined, token);
      apiHelpers.expectSuccess(response, 200);
    });

    test('POST /api/v1/customers - create customer', async ({ request }) => {
      const response = await apiHelpers.apiCall('POST', '/api/v1/customers', {
        name: 'API Customer',
        phone: '9876543410',
        email: 'api-customer@test.com',
        gender: 'Male',
        dob: '1985-01-01',
        notes: 'API test customer',
      }, token);
      apiHelpers.expectSuccess(response, 201);
    });

    test('POST /api/v1/customers - missing name', async ({ request }) => {
      const response = await apiHelpers.apiCall('POST', '/api/v1/customers', {
        phone: '9876543411',
        email: 'no-name@test.com',
      }, token);
      apiHelpers.expectValidationError(response);
    });

    test('POST /api/v1/customers - invalid phone', async ({ request }) => {
      const response = await apiHelpers.apiCall('POST', '/api/v1/customers', {
        name: 'Bad Phone',
        phone: '123',
        email: 'badphone@test.com',
      }, token);
      apiHelpers.expectValidationError(response);
    });
  });

  test.describe('Bills API', () => {
    test('GET /api/v1/bills - list bills', async ({ request }) => {
      const response = await apiHelpers.apiCall('GET', '/api/v1/bills', undefined, token);
      apiHelpers.expectSuccess(response, 200);
    });

    test('POST /api/v1/bills - create bill', async ({ request }) => {
      const response = await apiHelpers.apiCall('POST', '/api/v1/bills', {
        customerType: 'men',
        billDate: new Date().toISOString().slice(0, 10),
        paymentMethod: 'cash',
        customerName: 'API Bill Customer',
        services: [{ id: serviceId, quantity: 1 }],
        addons: [],
        discount: 0,
      }, token);
      apiHelpers.expectSuccess(response, 201);
    });

    test('POST /api/v1/bills - missing customerType', async ({ request }) => {
      const response = await apiHelpers.apiCall('POST', '/api/v1/bills', {
        billDate: new Date().toISOString().slice(0, 10),
        paymentMethod: 'cash',
        customerName: 'No Type Customer',
        services: [{ id: serviceId, quantity: 1 }],
        addons: [],
        discount: 0,
      }, token);
      apiHelpers.expectValidationError(response);
    });

    test('POST /api/v1/bills - excessive discount', async ({ request }) => {
      const response = await apiHelpers.apiCall('POST', '/api/v1/bills', {
        customerType: 'men',
        billDate: new Date().toISOString().slice(0, 10),
        paymentMethod: 'cash',
        customerName: 'Discount Customer',
        services: [{ id: serviceId, quantity: 1 }],
        addons: [],
        discount: 999999,
      }, token);
      apiHelpers.expectValidationError(response);
    });

    test('GET /api/v1/bills/:id - get single bill', async ({ request }) => {
      const response = await apiHelpers.apiCall('GET', `/api/v1/bills/${billId}`, undefined, token);
      apiHelpers.expectSuccess(response, 200);
    });

    test('GET /api/v1/bills/:id/receipt - get bill receipt', async ({ request }) => {
      const response = await apiHelpers.apiCall('GET', `/api/v1/bills/${billId}/receipt`, undefined, token);
      apiHelpers.expectSuccess(response, 200);
    });
  });

  test.describe('Appointments API', () => {
    test('GET /api/v1/appointments - list appointments', async ({ request }) => {
      const response = await apiHelpers.apiCall('GET', '/api/v1/appointments', undefined, token);
      apiHelpers.expectSuccess(response, 200);
    });

    test('POST /api/v1/appointments - create appointment', async ({ request }) => {
      const response = await apiHelpers.apiCall('POST', '/api/v1/appointments', {
        customerType: 'men',
        appointment_date: new Date().toISOString().slice(0, 10),
        start_time: '10:00',
        duration_minutes: '30',
        customer_name: 'API Appointment Customer',
        customer_phone: '9876543420',
        services: [{ id: serviceId, quantity: 1 }],
      }, token);
      apiHelpers.expectSuccess(response, 201);
    });

    test('POST /api/v1/appointments - missing date', async ({ request }) => {
      const response = await apiHelpers.apiCall('POST', '/api/v1/appointments', {
        customerType: 'men',
        start_time: '10:00',
        duration_minutes: '30',
        customer_name: 'No Date Customer',
        services: [{ id: serviceId, quantity: 1 }],
      }, token);
      apiHelpers.expectValidationError(response);
    });
  });

  test.describe('Expenses API', () => {
    test('GET /api/v1/expenses - list expenses', async ({ request }) => {
      const response = await apiHelpers.apiCall('GET', '/api/v1/expenses', undefined, token);
      apiHelpers.expectSuccess(response, 200);
    });

    test('POST /api/v1/expenses - create expense', async ({ request }) => {
      const response = await apiHelpers.apiCall('POST', '/api/v1/expenses', {
        title: 'API Expense',
        category: 'Salon Supplies',
        amount: '200',
        payment_method: 'Cash',
        expense_date: new Date().toISOString().slice(0, 10),
        status: 'paid',
      }, token);
      apiHelpers.expectSuccess(response, 201);
    });

    test('POST /api/v1/expenses - negative amount', async ({ request }) => {
      const response = await apiHelpers.apiCall('POST', '/api/v1/expenses', {
        title: 'Negative Expense',
        category: 'Salon Supplies',
        amount: '-50',
        payment_method: 'Cash',
        expense_date: new Date().toISOString().slice(0, 10),
        status: 'paid',
      }, token);
      apiHelpers.expectValidationError(response);
    });
  });

  test.describe('Dashboard API', () => {
    test('GET /api/v1/dashboard - get dashboard data', async ({ request }) => {
      const response = await apiHelpers.apiCall('GET', '/api/v1/dashboard', undefined, token);
      apiHelpers.expectSuccess(response, 200);
      const body = await response.json();
      expect(body.stats).toBeTruthy();
      expect(body.stats.todayRevenue).toBeDefined();
      expect(body.stats.todayBills).toBeDefined();
    });
  });

  test.describe('Reports API', () => {
    test('GET /api/v1/reports - get reports', async ({ request }) => {
      const today = new Date().toISOString().slice(0, 10);
      const response = await apiHelpers.apiCall('GET', `/api/v1/reports?from=${today}&to=${today}`, undefined, token);
      apiHelpers.expectSuccess(response, 200);
      const body = await response.json();
      expect(body.range).toBeTruthy();
      expect(body.overview).toBeTruthy();
    });

    test('GET /api/v1/reports - invalid date range', async ({ request }) => {
      const response = await apiHelpers.apiCall('GET', '/api/v1/reports?from=2026-12-31&to=2026-12-01', undefined, token);
      apiHelpers.expectValidationError(response);
    });
  });

  test.describe('Data Import/Export API', () => {
    test('GET /api/v1/data/sample - get sample CSV', async ({ request }) => {
      for (const type of ['services', 'customers', 'inventory']) {
        const response = await apiHelpers.apiCall('GET', `/api/v1/data/sample?type=${type}`, undefined, token);
        apiHelpers.expectSuccess(response, 200);
        expect(response.headers()['content-type'] || '').toContain('text/csv');
      }
    });

    test('GET /api/v1/data/export - export data', async ({ request }) => {
      for (const type of ['services', 'customers', 'inventory']) {
        const response = await apiHelpers.apiCall('GET', `/api/v1/data/export?type=${type}`, undefined, token);
        apiHelpers.expectSuccess(response, 200);
      }
    });

    test('POST /api/v1/data/import/preview - preview import', async ({ request }) => {
      const csvContent = `name,price,duration_minutes,description,category,is_active
API Import Service,300.00,30,API import test,Haircut,true`;

      const formData = {
        type: 'services',
        file: {
          name: 'api-import.csv',
          mimeType: 'text/csv',
          buffer: Buffer.from(csvContent),
        },
      };

      const response = await request.post(`${process.env.BACKEND_URL || 'http://localhost:4000'}/api/v1/data/import/preview`, {
        headers: { Authorization: `Bearer ${token}` },
        multipart: formData,
      });
      apiHelpers.expectSuccess(response, 200);
      const body = await response.json();
      expect(body.importId).toBeDefined();
      expect(body.validCount).toBeGreaterThanOrEqual(0);
    });

    test('POST /api/v1/data/import/preview - invalid type', async ({ request }) => {
      const response = await apiHelpers.apiCall('POST', '/api/v1/data/import/preview', {
        type: 'invalid_type',
      }, token);
      apiHelpers.expectValidationError(response);
    });
  });

  test.describe('Day Close API', () => {
    test('POST /api/v1/day-close - close day', async ({ request }) => {
      const response = await apiHelpers.apiCall('POST', '/api/v1/day-close', {
        openingCash: '1000',
        countedCash: '950',
      }, token);
      apiHelpers.expectSuccess(response, 200);
    });

    test('GET /api/v1/day-close - list day closes', async ({ request }) => {
      const response = await apiHelpers.apiCall('GET', '/api/v1/day-close', undefined, token);
      apiHelpers.expectSuccess(response, 200);
    });
  });

  test.describe('Role-Based Access API', () => {
    test('receptionist cannot access settings API', async ({ request }) => {
      // Register receptionist
      await apiHelpers.register({
        salonName: 'RBAC Test Salon',
        fullName: 'RBAC Receptionist',
        email: `rbac-recep-${Date.now()}@test.com`,
        password: 'Test@1234',
      });

      const recepToken = await apiHelpers.login(`rbac-recep-1@test.com`, 'Test@1234');

      const response = await apiHelpers.apiCall('GET', '/api/v1/settings', undefined, recepToken);
      apiHelpers.expectForbidden(response);
    });

    test('staff cannot access reports API', async ({ request }) => {
      await apiHelpers.register({
        salonName: 'RBAC Staff Salon',
        fullName: 'RBAC Staff',
        email: `rbac-staff-${Date.now()}@test.com`,
        password: 'Test@1234',
      });

      const staffToken = await apiHelpers.login(`rbac-staff-1@test.com`, 'Test@1234');

      const response = await apiHelpers.apiCall('GET', '/api/v1/reports?from=2026-01-01&to=2026-12-31', undefined, staffToken);
      apiHelpers.expectForbidden(response);
    });
  });

  test.describe('Tenant Isolation API', () => {
    test('owner cannot access another salon\'s data', async ({ request }) => {
      // Create a bill in current salon
      await apiHelpers.createBill(token, {
        customerType: 'men',
        billDate: new Date().toISOString().slice(0, 10),
        paymentMethod: 'cash',
        customerName: 'Isolation Test',
        services: [{ id: serviceId, quantity: 1 }],
        addons: [],
        discount: 0,
      }, token);

      // Register another salon owner
      await apiHelpers.register({
        salonName: 'Other Salon',
        fullName: 'Other Owner',
        email: `other-salon-${Date.now()}@test.com`,
        password: 'Test@1234',
      });

      const otherToken = await apiHelpers.login(`other-salon-1@test.com`, 'Test@1234');

      // Try to access current salon's bills
      const response = await apiHelpers.apiCall('GET', '/api/v1/bills', undefined, otherToken);
      apiHelpers.expectSuccess(response, 200);
      const body = await response.json();
      const isolationTestBill = body.bills?.find((b: Record<string, unknown>) => b.customer_name === 'Isolation Test');
      expect(isolationTestBill).toBeUndefined();
    });
  });

  test.describe('Idempotency API', () => {
    test('POST /api/v1/bills - idempotent key prevents duplicate', async ({ request }) => {
      const idempotencyKey = 'idempotent-test-001';

      // First request
      const response1 = await apiHelpers.apiCall('POST', '/api/v1/bills', {
        customerType: 'men',
        billDate: new Date().toISOString().slice(0, 10),
        paymentMethod: 'cash',
        customerName: 'Idempotent Customer',
        services: [{ id: serviceId, quantity: 1 }],
        addons: [],
        discount: 0,
        idempotencyKey,
      }, token);
      apiHelpers.expectSuccess(response1, 201);

      // Second request with same key
      const response2 = await apiHelpers.apiCall('POST', '/api/v1/bills', {
        customerType: 'men',
        billDate: new Date().toISOString().slice(0, 10),
        paymentMethod: 'cash',
        customerName: 'Idempotent Customer',
        services: [{ id: serviceId, quantity: 1 }],
        addons: [],
        discount: 0,
        idempotencyKey,
      }, token);

      // Should return the same bill (idempotent replay)
      apiHelpers.expectSuccess(response2, 200);
      const body2 = await response2.json();
      expect(body2.idempotentReplay).toBeTruthy();
    });
  });
});
