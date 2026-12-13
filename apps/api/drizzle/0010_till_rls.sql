-- Sale lines belong to one shop: same forced policy as the other shop tables (0001_rls.sql).
-- The app role gets the table through the default privileges of 0001_rls.sql.
ALTER TABLE sale_items ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE sale_items FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY shop_isolation ON sale_items
  USING (shop_id = nullif(current_setting('app.shop_id', true), '')::uuid OR current_setting('app.platform', true) = 'on')
  WITH CHECK (shop_id = nullif(current_setting('app.shop_id', true), '')::uuid OR current_setting('app.platform', true) = 'on');
