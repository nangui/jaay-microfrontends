-- Customers and their ledger belong to one shop: same forced policy as the other shop tables (0001_rls.sql).
-- The app role gets the tables through the default privileges of 0001_rls.sql.
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE customers FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY shop_isolation ON customers
  USING (shop_id = nullif(current_setting('app.shop_id', true), '')::uuid OR current_setting('app.platform', true) = 'on')
  WITH CHECK (shop_id = nullif(current_setting('app.shop_id', true), '')::uuid OR current_setting('app.platform', true) = 'on');
--> statement-breakpoint
ALTER TABLE credit_entries ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE credit_entries FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY shop_isolation ON credit_entries
  USING (shop_id = nullif(current_setting('app.shop_id', true), '')::uuid OR current_setting('app.platform', true) = 'on')
  WITH CHECK (shop_id = nullif(current_setting('app.shop_id', true), '')::uuid OR current_setting('app.platform', true) = 'on');
