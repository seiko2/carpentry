CREATE TABLE customer_sessions(hash TEXT PRIMARY KEY, identity TEXT NOT NULL, label TEXT NOT NULL, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX customer_sessions_expiry ON customer_sessions(expires);
