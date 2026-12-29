/**
 * Test data fixtures for comprehensive QA testing
 * Creates test salon, owner, staff, customers, services, inventory, etc.
 */

export const TEST_DATA = {
  // Salon data
  salon: {
    name: 'QA Test Salon',
    address: '123 Test Street',
    city: 'Test City',
    state: 'Test State',
    pincode: '123456',
    phone: '9876543210',
    email: `qa-salon-${Date.now()}@test.com`,
    currency: 'INR',
    timezone: 'Asia/Kolkata',
  },

  // Owner user
  owner: {
    fullName: 'QA Owner',
    email: `qa-owner-${Date.now()}@test.com`,
    phone: '9876543211',
    password: 'Test@1234',
    role: 'owner' as const,
  },

  // Receptionist user
  receptionist: {
    fullName: 'QA Receptionist',
    email: `qa-recep-${Date.now()}@test.com`,
    phone: '9876543212',
    password: 'Test@1234',
    role: 'receptionist' as const,
  },

  // Staff user
  staff: {
    fullName: 'QA Staff',
    email: `qa-staff-${Date.now()}@test.com`,
    phone: '9876543213',
    password: 'Test@1234',
    role: 'staff' as const,
  },

  // Customer data (for appointments/bills)
  customer1: {
    name: 'Ramesh Kumar',
    phone: '9876543220',
    email: 'ramesh@test.com',
    gender: 'Male' as const,
    dob: '1985-05-15',
    notes: 'Prefers morning appointments',
  },
  customer2: {
    name: 'Priya Sharma',
    phone: '9876543221',
    email: 'priya@test.com',
    gender: 'Female' as const,
    dob: '1990-08-22',
    notes: 'Likes organic products',
  },

  // Service data
  service1: {
    name: 'Hair Cut',
    price: '500',
    durationMinutes: '30',
    description: "Gentlemen's haircut",
    category: 'Haircut',
    isActive: true,
  },
  service2: {
    name: 'Beard Trim',
    price: '300',
    durationMinutes: '20',
    description: 'Beard shaping and trim',
    category: 'Grooming',
    isActive: true,
  },
  service3: {
    name: 'Hair Coloring',
    price: '2500',
    durationMinutes: '120',
    description: 'Full hair coloring with highlights',
    category: 'Color',
    isActive: true,
  },

  // Addon data
  addon1: {
    name: 'Hair Wash',
    price: '100',
    durationMinutes: '15',
  },
  addon2: {
    name: 'Head Massage',
    price: '200',
    durationMinutes: '20',
  },

  // Inventory product data
  product1: {
    name: 'Shampoo 500ml',
    sku: 'SHM-500-001',
    barcode: '8901234567890',
    category: 'Hair Care',
    subCategory: '',
    brand: 'TestBrand',
    quantity: '10',
    unit: 'Bottle',
    reorderLevel: '5',
    reorderQuantity: '20',
    unitCost: '150.00',
    sellingPrice: '250.00',
    taxRate: '18% GST',
    expiryDate: '2027-12-31',
    supplier: 'Test Supplier',
    description: 'Gentle daily use shampoo',
    trackInventory: true,
    expiryApplicable: true,
    shelfLifeDays: '730',
    batchTracking: false,
    notes: 'Fast moving item',
    imageUrl: '',
    isDraft: false,
  },
  product2: {
    name: 'Hair Color Dye',
    sku: 'CLR-100-002',
    barcode: '8901234567891',
    category: 'Color',
    subCategory: '',
    brand: 'ColorPro',
    quantity: '5',
    unit: 'Tube',
    reorderLevel: '3',
    reorderQuantity: '10',
    unitCost: '400.00',
    sellingPrice: '600.00',
    taxRate: '18% GST',
    expiryDate: '2026-06-30',
    supplier: 'ColorPro Distributors',
    description: 'Ammonia-free hair color',
    trackInventory: true,
    expiryApplicable: true,
    shelfLifeDays: '365',
    batchTracking: true,
    notes: 'Keep refrigerated',
    imageUrl: '',
    isDraft: false,
  },

  // Expense data
  expense1: {
    title: 'Electricity Bill',
    category: 'Salon Supplies',
    amount: '200',
    paymentMethod: 'Cash',
    expenseDate: new Date().toISOString().slice(0, 10),
    status: 'paid' as const,
  },
  expense2: {
    title: 'Cleaning Supplies',
    category: 'Inventory Purchase',
    amount: '150',
    paymentMethod: 'UPI',
    expenseDate: new Date().toISOString().slice(0, 10),
    status: 'paid' as const,
  },

  // Appointment data
  appointment1: {
    customerType: 'men' as const,
    appointmentDate: new Date().toISOString().slice(0, 10),
    startTime: '10:00',
    durationMinutes: '30',
    status: 'confirmed' as const,
    notes: 'Test appointment',
  },
  appointment2: {
    customerType: 'women' as const,
    appointmentDate: new Date().toISOString().slice(0, 10),
    startTime: '11:00',
    durationMinutes: '30',
    status: 'confirmed' as const,
    notes: 'Another test appointment',
  },

  // Day close data
  dayClose: {
    openingCash: '1000',
    countedCash: '940',
  },

  // Budget/expected values for reconciliation tests
  expectedRevenue: 1300, // 500 + 300 + 500
  expectedExpenses: 350, // 200 + 150
  expectedNetProfit: 950, // 1300 - 350
};

export function generateUniqueEmail(base: string): string {
  const timestamp = Date.now();
  const random = Math.floor(Math.random() * 10000);
  return `qa-${base}-${timestamp}-${random}@test.com`;
}

export function generateUniquePhone(): string {
  const timestamp = Date.now().toString().slice(-6);
  return `98765${timestamp}`;
}

export function generateUniqueSKU(): string {
  const timestamp = Date.now().toString().slice(-6);
  return `SKU-${timestamp}`;
}
