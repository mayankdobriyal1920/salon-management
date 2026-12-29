-- 050_plan_pricing_fix.sql — align plan catalog to 3 plans:
--   free    — ₹0, 1 month, all features unlocked
--   monthly — ₹999, 1 month, limited (no Inventory / Reports & Analytics / Marketing Dashboard)
--   yearly  — ₹9,999, 12 months, all features unlocked
--
-- Removes the legacy 'advance' plan and corrects prices on existing rows.

-- Rename legacy 'advance' back to 'yearly' and restore yearly billing.
UPDATE plans
   SET code = 'yearly',
       name = 'Yearly',
       price = 9999.00,
       currency = 'INR',
       billing_cycle = 'yearly',
       duration_months = 12,
       updated_at = now()
 WHERE lower(code) = 'advance';

-- Correct monthly price to ₹999.
UPDATE plans
   SET price = 999.00,
       currency = 'INR',
       billing_cycle = 'monthly',
       duration_months = 1,
       updated_at = now()
 WHERE lower(code) = 'monthly';

-- Ensure free plan is correct.
UPDATE plans
   SET price = 0.00,
       currency = 'INR',
       billing_cycle = 'monthly',
       duration_months = 1,
       updated_at = now()
 WHERE lower(code) = 'free';

-- Deactivate any plans that are not free / monthly / yearly.
UPDATE plans
   SET is_active = false,
       updated_at = now()
 WHERE lower(code) NOT IN ('free', 'monthly', 'yearly');
