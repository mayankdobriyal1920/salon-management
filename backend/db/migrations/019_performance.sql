-- 019_performance.sql — staff performance metrics by period.
--
-- One row per staff member per month. The summary table holds the category
-- revenue split and the daily trend points used by the dashboard charts.

CREATE TABLE IF NOT EXISTS staff_performance (
  id         BIGSERIAL PRIMARY KEY,
  salon_id   BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  staff_id   BIGINT NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  period     TEXT NOT NULL CHECK (period ~ '^\d{4}-\d{2}$'),
  revenue    NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (revenue >= 0),
  services   INTEGER NOT NULL DEFAULT 0 CHECK (services >= 0),
  packages   INTEGER NOT NULL DEFAULT 0 CHECK (packages >= 0),
  score      NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (score >= 0 AND score <= 100),
  target     NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (target >= 0),
  rating     NUMERIC(3,2) NOT NULL DEFAULT 0 CHECK (rating >= 0 AND rating <= 5),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (salon_id, staff_id, period)
);
CREATE INDEX IF NOT EXISTS staff_performance_salon_period_idx
  ON staff_performance (salon_id, period);

DROP TRIGGER IF EXISTS staff_performance_set_updated_at ON staff_performance;
CREATE TRIGGER staff_performance_set_updated_at
  BEFORE UPDATE ON staff_performance
  FOR EACH ROW EXECUTE FUNCTION salondesk_set_updated_at();

CREATE TABLE IF NOT EXISTS performance_summaries (
  salon_id        BIGINT PRIMARY KEY REFERENCES salons(id) ON DELETE CASCADE,
  period          TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM'),
  category_split  JSONB NOT NULL DEFAULT '[]'::jsonb,
  trend           JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);