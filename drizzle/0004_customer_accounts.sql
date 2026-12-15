CREATE TABLE customer_accounts(
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  location TEXT NOT NULL,
  whatsapp TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX customer_accounts_email ON customer_accounts(email);
