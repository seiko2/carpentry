CREATE TABLE products(id TEXT PRIMARY KEY,name TEXT NOT NULL,category TEXT NOT NULL,description TEXT NOT NULL,image TEXT NOT NULL,price INTEGER CHECK(price>0));
--> statement-breakpoint
CREATE TABLE settings(id INTEGER PRIMARY KEY,delivery INTEGER,checkout TEXT NOT NULL,pickup TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE orders(reference TEXT PRIMARY KEY,name TEXT NOT NULL,phone TEXT NOT NULL,fulfilment TEXT NOT NULL,address TEXT NOT NULL,items TEXT NOT NULL,total INTEGER NOT NULL,created TEXT NOT NULL,request_key TEXT NOT NULL UNIQUE);
--> statement-breakpoint
CREATE TABLE quotes(reference TEXT PRIMARY KEY,token TEXT UNIQUE NOT NULL,name TEXT NOT NULL,phone TEXT NOT NULL,description TEXT NOT NULL,file_key TEXT,file_type TEXT,status TEXT NOT NULL,price INTEGER,expires TEXT,order_ref TEXT,created TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE events(day TEXT NOT NULL,kind TEXT NOT NULL,product TEXT NOT NULL,visitor TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX events_by_day ON events(day,kind);
--> statement-breakpoint
CREATE TABLE credentials(id INTEGER PRIMARY KEY,salt TEXT NOT NULL,digest TEXT NOT NULL,rotate INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE sessions(hash TEXT PRIMARY KEY,expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE limits(key TEXT PRIMARY KEY,count INTEGER NOT NULL,expires INTEGER NOT NULL);
