ALTER TABLE "credit_entries" DROP CONSTRAINT "credit_entries_sale_id_sales_id_fk";
--> statement-breakpoint
ALTER TABLE "credit_entries" ADD COLUMN "created_by" uuid;--> statement-breakpoint
ALTER TABLE "sales" ADD COLUMN "created_by" uuid;--> statement-breakpoint
ALTER TABLE "credit_entries" ADD CONSTRAINT "credit_entries_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
-- Built before the foreign key that needs it (drizzle-kit writes it after); over every sale, about 120,000 rows on Neon.
ALTER TABLE "sales" ADD CONSTRAINT "sales_id_shop" UNIQUE("id","shop_id");--> statement-breakpoint
ALTER TABLE "credit_entries" ADD CONSTRAINT "credit_entries_sale_fk" FOREIGN KEY ("sale_id","shop_id") REFERENCES "public"."sales"("id","shop_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales" ADD CONSTRAINT "sales_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credit_entries" ADD CONSTRAINT "credit_entries_sale_only_for_purchase" CHECK ("credit_entries"."kind" = 'purchase' or "credit_entries"."sale_id" is null);