ALTER TABLE orders ADD COLUMN admin_reply TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE orders ADD COLUMN admin_reply_at TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE quotes ADD COLUMN admin_reply TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE quotes ADD COLUMN admin_reply_at TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS customer_notifications (
  id TEXT PRIMARY KEY,
  customer_identity TEXT NOT NULL DEFAULT '',
  customer_email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  order_ref TEXT NOT NULL DEFAULT '',
  quote_ref TEXT NOT NULL DEFAULT '',
  order_id INTEGER,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  read INTEGER NOT NULL DEFAULT 0,
  created TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_cust_notif_identity ON customer_notifications(customer_identity, read, created);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_cust_notif_ref ON customer_notifications(order_ref, quote_ref);
