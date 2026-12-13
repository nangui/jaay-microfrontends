CREATE TYPE "public"."sale_payment" AS ENUM('cash', 'credit');--> statement-breakpoint
CREATE TABLE "sale_items" (
	"sale_id" bigint NOT NULL,
	"shop_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	"unit_price_fcfa" integer NOT NULL,
	CONSTRAINT "sale_items_sale_id_product_id_pk" PRIMARY KEY("sale_id","product_id"),
	CONSTRAINT "sale_items_quantity_positive" CHECK ("sale_items"."quantity" >= 1),
	CONSTRAINT "sale_items_price_not_negative" CHECK ("sale_items"."unit_price_fcfa" >= 0)
);
--> statement-breakpoint
ALTER TABLE "sales" ADD COLUMN "payment" "sale_payment" DEFAULT 'cash' NOT NULL;--> statement-breakpoint
ALTER TABLE "sales" ADD COLUMN "customer_id" uuid;--> statement-breakpoint
ALTER TABLE "sales" ADD COLUMN "idempotency_key" uuid;--> statement-breakpoint
ALTER TABLE "sale_items" ADD CONSTRAINT "sale_items_sale_id_sales_id_fk" FOREIGN KEY ("sale_id") REFERENCES "public"."sales"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sale_items" ADD CONSTRAINT "sale_items_shop_id_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."shops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sale_items" ADD CONSTRAINT "sale_items_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "sales_shop_idempotency_key" ON "sales" USING btree ("shop_id","idempotency_key");