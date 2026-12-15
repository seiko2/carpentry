ALTER TABLE orders ADD COLUMN status TEXT NOT NULL DEFAULT 'confirmed';
--> statement-breakpoint
ALTER TABLE orders ADD COLUMN quote_ref TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE orders ADD COLUMN customer_identity TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE orders ADD COLUMN customer_email TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE quotes ADD COLUMN customer_identity TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE quotes ADD COLUMN customer_email TEXT NOT NULL DEFAULT '';
