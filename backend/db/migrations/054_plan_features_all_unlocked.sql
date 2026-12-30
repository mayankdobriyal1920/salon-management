-- 051_plan_features_all_unlocked.sql — every plan includes all features.
-- The monthly plan previously had inventory / reports_analytics /
-- marketing_dashboard gated off; unlock them so all three plans are identical
-- in features (differing only in price and billing cycle).
UPDATE plans
   SET features = '{
     "appointments": true,
     "billing": true,
     "customers": true,
     "dashboard": true,
     "services": true,
     "staff": true,
     "inventory": true,
     "reports_analytics": true,
     "marketing_dashboard": true
   }'::jsonb,
       updated_at = now()
 WHERE lower(code) = 'monthly';
