-- Shop isolation (ADR 0003, spec § 4). The API connects as jaay_app, which owns no table and
-- cannot bypass RLS. Each request sets app.shop_id (or app.platform = 'on' for the back office
-- and sign-in) inside its transaction; without it, shop tables return no rows.
-- On Neon, create the role with SQL in the SQL editor (CREATE ROLE jaay_app WITH LOGIN PASSWORD
-- '...' NOBYPASSRLS), never in the console: a console role belongs to neon_superuser, which
-- bypasses RLS. Locally it is created here, without a login. The API refuses to start otherwise.
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'jaay_app') THEN
    CREATE ROLE jaay_app NOLOGIN NOBYPASSRLS;
  END IF;
END $$;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO jaay_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO jaay_app;
--> statement-breakpoint
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO jaay_app;
--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO jaay_app;
--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO jaay_app;
--> statement-breakpoint
ALTER TABLE shops ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE shops FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY shop_isolation ON shops
  USING (id = nullif(current_setting('app.shop_id', true), '')::uuid OR current_setting('app.platform', true) = 'on')
  WITH CHECK (id = nullif(current_setting('app.shop_id', true), '')::uuid OR current_setting('app.platform', true) = 'on');
--> statement-breakpoint
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE users FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY shop_isolation ON users
  USING (shop_id = nullif(current_setting('app.shop_id', true), '')::uuid OR current_setting('app.platform', true) = 'on')
  WITH CHECK (shop_id = nullif(current_setting('app.shop_id', true), '')::uuid OR current_setting('app.platform', true) = 'on');
--> statement-breakpoint
ALTER TABLE shop_modules ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE shop_modules FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY shop_isolation ON shop_modules
  USING (shop_id = nullif(current_setting('app.shop_id', true), '')::uuid OR current_setting('app.platform', true) = 'on')
  WITH CHECK (shop_id = nullif(current_setting('app.shop_id', true), '')::uuid OR current_setting('app.platform', true) = 'on');
--> statement-breakpoint
ALTER TABLE sales ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE sales FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY shop_isolation ON sales
  USING (shop_id = nullif(current_setting('app.shop_id', true), '')::uuid OR current_setting('app.platform', true) = 'on')
  WITH CHECK (shop_id = nullif(current_setting('app.shop_id', true), '')::uuid OR current_setting('app.platform', true) = 'on');
--> statement-breakpoint
ALTER TABLE ws_presence ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE ws_presence FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY shop_isolation ON ws_presence
  USING (shop_id = nullif(current_setting('app.shop_id', true), '')::uuid OR current_setting('app.platform', true) = 'on')
  WITH CHECK (shop_id = nullif(current_setting('app.shop_id', true), '')::uuid OR current_setting('app.platform', true) = 'on');
