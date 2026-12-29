ALTER TABLE subscription_payments
  ADD COLUMN provider TEXT NOT NULL DEFAULT 'clickpesa';
