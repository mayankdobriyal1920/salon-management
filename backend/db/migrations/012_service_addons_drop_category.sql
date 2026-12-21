-- 012_service_addons_drop_category.sql — remove the add-on category grouping.
--
-- Add-ons no longer carry a category (the form field, rail and filter were
-- removed as unneeded), so the column is dropped outright.

ALTER TABLE service_addons DROP COLUMN IF EXISTS category;