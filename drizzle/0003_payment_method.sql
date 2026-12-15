ALTER TABLE orders ADD COLUMN payment_method TEXT NOT NULL DEFAULT 'cash';
--> statement-breakpoint
ALTER TABLE orders ADD COLUMN payment_account TEXT NOT NULL DEFAULT '';
