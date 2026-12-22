-- 017_drop_roster.sql — remove the shift & roster feature entirely.
-- The standalone roster page and its API were removed; drop the tables so no
-- orphaned shifts/rules/assignments remain.

DROP TABLE IF EXISTS roster_assignments;
DROP TABLE IF EXISTS roster_rules;
DROP TABLE IF EXISTS roster_shifts;