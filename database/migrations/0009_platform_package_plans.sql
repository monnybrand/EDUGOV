CREATE TABLE IF NOT EXISTS platform_package_plans (
  plan_key TEXT PRIMARY KEY CHECK (plan_key IN ('Starter', 'Growth', 'Enterprise')),
  display_name TEXT NOT NULL CHECK (length(trim(display_name)) BETWEEN 1 AND 40),
  monthly_price INTEGER NOT NULL CHECK (monthly_price > 0 AND monthly_price <= 1000000000),
  sort_order INTEGER NOT NULL UNIQUE CHECK (sort_order BETWEEN 1 AND 3),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT OR IGNORE INTO platform_package_plans (plan_key, display_name, monthly_price, sort_order)
VALUES
  ('Starter', 'Starter', 50000, 1),
  ('Growth', 'Growth', 95000, 2),
  ('Enterprise', 'Enterprise', 180000, 3);
