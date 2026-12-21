-- 007_advance_monthly.sql — the ₹2,999 plan is monthly, matching the live
-- Paddle "Salon Advance" price (₹2,999 billed monthly). Kept as a migration so
-- existing databases (local + production) converge on the same plan catalog.

UPDATE plans
   SET code = 'advance',
       name = 'Advance',
       price = 2999.00,
       billing_cycle = 'monthly',
       duration_months = 1
 WHERE lower(code) = 'yearly';
