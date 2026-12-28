-- 050_customer_packages.sql — T29: customer package purchases, redemptions
-- and reversals (prepaid visit balances).
--
-- A customer buys a package (e.g. a 5-visit haircut pack) and receives a
-- `customer_packages` row with `sessions_remaining`. Each redemption
-- decrements `sessions_remaining` by the sessions used; each reversal
-- restores them. Balances are derived from the ledger (redemptions minus
-- reversals) so they can never drift.
--
-- `package_redemptions` is the append-only ledger: every redemption and
-- reversal is a row. `sessions_used` is positive for a redemption, negative
-- for a reversal. `sessions_remaining` on customer_packages is the cached
-- cache (recomputed from the ledger on every write for safety).
--
-- Concurrency: every redemption/reversal locks the customer_packages row
-- (FOR UPDATE) and updates with a conditional `WHERE sessions_remaining >=
-- $sessions_used`, so two devices attempting the final visit cannot both
-- succeed — exactly one wins, the other gets 409.

CREATE TABLE IF NOT EXISTS customer_packages (
  id                BIGSERIAL PRIMARY KEY,
  salon_id          BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  customer_id       BIGINT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  package_id        BIGINT NOT NULL REFERENCES packages(id) ON DELETE RESTRICT,
  -- Sessions the customer paid for (derived from package_items.sessions at
  -- purchase time, snapshotted here so catalog changes never rewrite history).
  sessions_purchased INTEGER NOT NULL CHECK (sessions_purchased > 0),
  -- Sessions still available for redemption.
  sessions_remaining INTEGER NOT NULL CHECK (sessions_remaining >= 0),
  expiry_date       DATE NOT NULL,
  status            TEXT NOT NULL DEFAULT 'active'
                      CHECK (status IN ('active', 'expired', 'completed')),
  purchased_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  purchased_by      BIGINT REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS customer_packages_customer_idx
  ON customer_packages (customer_id, status);
CREATE INDEX IF NOT EXISTS customer_packages_expiry_idx
  ON customer_packages (salon_id, expiry_date) WHERE status = 'active';

-- Append-only ledger of every redemption and reversal.
-- `sessions_used` is positive for a redemption, negative for a reversal.
-- `reversed_at`/`reversed_by` are set when a redemption is reversed.
CREATE TABLE IF NOT EXISTS package_redemptions (
  id               BIGSERIAL PRIMARY KEY,
  salon_id         BIGINT NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  customer_package_id BIGINT NOT NULL REFERENCES customer_packages(id) ON DELETE CASCADE,
  sessions_used    INTEGER NOT NULL CHECK (sessions_used <> 0),
  redeemed_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  redeemed_by      BIGINT REFERENCES users(id) ON DELETE SET NULL,
  -- Optional link to the appointment/bill this redemption pays for.
  reference_type   TEXT NOT NULL CHECK (reference_type IN ('appointment', 'bill')),
  reference_id     BIGINT NOT NULL,
  reversed_at      TIMESTAMPTZ,
  reversed_by      BIGINT REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS package_redemptions_customer_package_idx
  ON package_redemptions (customer_package_id, redeemed_at);
CREATE INDEX IF NOT EXISTS package_redemptions_reference_idx
  ON package_redemptions (reference_type, reference_id);
CREATE INDEX IF NOT EXISTS package_redemptions_reversed_idx
  ON package_redemptions (customer_package_id) WHERE reversed_at IS NOT NULL;