// Role-based authorization middleware (T06).
//
// Maps backend `users.role` values to the actions each role may perform.
// Enforced server-side so the UI navigation hints are backed by real access
// control — not just hidden menu items.
//
// Role model (DB check constraint: owner | admin | receptionist | staff |
// super_admin):
//   owner        — full salon-level access (can also manage staff/settings)
//   admin        — same as owner (mapped to "manager" in frontend nav)
//   receptionist — appointments, customers, billing only
//   staff        — attendance (check-in/check-out) only
//   super_admin  — system-wide (future; treated like owner here)
//
// Each route group lists the roles allowed to call it. Mutating endpoints
// (POST/PUT/PATCH/DELETE) share the same group as their read counterpart.

const ApiError = require('../utils/ApiError');

// action → roles permitted
const PERMISSIONS = {
  // Salon profile & settings
  settings: ['owner', 'admin', 'super_admin'],
  // Customer records
  customers: ['owner', 'admin', 'super_admin', 'receptionist'],
  // Appointments & queue
  appointments: ['owner', 'admin', 'super_admin', 'receptionist', 'staff'],
  // Services & catalogue
  services: ['owner', 'admin', 'super_admin'],
  addons: ['owner', 'admin', 'super_admin'],
  bundles: ['owner', 'admin', 'super_admin'],
  // Billing records
  bills: ['owner', 'admin', 'super_admin', 'receptionist'],
  // Refunds of issued sales (T21) — money out, owner-level authorisation only
  refunds: ['owner', 'admin', 'super_admin'],
  // Inventory
  inventory: ['owner', 'admin', 'super_admin'],
  purchase_orders: ['owner', 'admin', 'super_admin'],
  suppliers: ['owner', 'admin', 'super_admin'],
  // Staff management
  staff: ['owner', 'admin', 'super_admin'],
  attendance: ['owner', 'admin', 'super_admin', 'receptionist', 'staff'],
  // T27: correcting attendance history is owner-level (reason recorded)
  attendance_corrections: ['owner', 'admin', 'super_admin'],
  // Payroll / commission
  commission: ['owner', 'admin', 'super_admin'],
  // Packages & offers — package sales/redemptions are front-desk tasks.
  packages: ['owner', 'admin', 'super_admin', 'receptionist'],
  offers: ['owner', 'admin', 'super_admin'],
  // T30: reminders & promotions — front-desk task.
  messages: ['owner', 'admin', 'super_admin', 'receptionist'],
  // Expenses
  expenses: ['owner', 'admin', 'super_admin'],
  // Reports & dashboard
  reports: ['owner', 'admin', 'super_admin'],
  dashboard: ['owner', 'admin', 'super_admin', 'receptionist'],
  // Documents
  documents: ['owner', 'admin', 'super_admin'],
  // Subscription / plan
  subscriptions: ['owner', 'admin', 'super_admin'],
};

// Derive the route group from the first path segment (e.g. /api/v1/bills → bills).
function routeGroup(path) {
  const match = path.match(/^\/api\/v1\/([a-z_]+)/);
  return match ? match[1] : null;
}

function roleAllowed(role, group) {
  const permitted = PERMISSIONS[group];
  if (!permitted) return true; // unknown group: allow (conservative, no false locks)
  return permitted.includes(role);
}

// Middleware factory: `authorize(group)` — use on routers where every route
// belongs to one group. For mixed routers, use `authorizeRoute` inline.
function authorize(group) {
  return function (req, _res, next) {
    const user = req.user;
    if (!user || !user.role) {
      return next(new ApiError(401, 'Authentication required.', { code: 'INVALID_TOKEN' }));
    }
    if (!roleAllowed(user.role, group)) {
      return next(
        new ApiError(403, `Your role (${user.role}) cannot access ${group}.`, {
          code: 'FORBIDDEN',
        })
      );
    }
    next();
  };
}

// Inline per-route variant: `authorizeRoute('bills')` inside a route definition.
function authorizeRoute(group) {
  return (req, _res, next) => {
    const user = req.user;
    if (!user || !user.role) {
      return next(new ApiError(401, 'Authentication required.', { code: 'INVALID_TOKEN' }));
    }
    if (!roleAllowed(user.role, group)) {
      return next(
        new ApiError(403, `Your role (${user.role}) cannot perform this action.`, {
          code: 'FORBIDDEN',
        })
      );
    }
    next();
  };
}

module.exports = { authorize, authorizeRoute, PERMISSIONS, routeGroup };