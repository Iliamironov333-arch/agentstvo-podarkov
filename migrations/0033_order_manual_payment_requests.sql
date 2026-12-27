CREATE TABLE IF NOT EXISTS order_manual_payment_requests (
  order_id TEXT PRIMARY KEY,
  telegram_id TEXT NOT NULL,
  requested_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  confirmed_at TEXT,
  confirmed_by TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_order_manual_payment_requests_telegram
  ON order_manual_payment_requests(telegram_id, requested_at);