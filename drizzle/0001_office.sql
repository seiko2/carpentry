CREATE TABLE IF NOT EXISTS payments (
 id TEXT PRIMARY KEY, reference TEXT NOT NULL REFERENCES orders(reference),
 amount INTEGER NOT NULL CHECK(amount > 0), note TEXT NOT NULL, created TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS payments_reference ON payments(reference);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS expenses (
 id TEXT PRIMARY KEY, category TEXT NOT NULL, note TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount > 0), day TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS employees (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL, contact TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS staff_leave (
 id TEXT PRIMARY KEY, employee_id TEXT NOT NULL REFERENCES employees(id),
 start TEXT NOT NULL, end TEXT NOT NULL, reason TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending'
);
