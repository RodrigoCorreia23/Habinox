-- Galeria de fotografias do produto. A imagem que cada produto já tinha passa a ser
-- a primeira fotografia (posição 0); products.image_url continua a ser a principal.
CREATE TABLE "product_images" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"url" text NOT NULL,
	"focus" jsonb,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "product_images" ADD CONSTRAINT "product_images_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "product_images_product_idx" ON "product_images" USING btree ("product_id","position");--> statement-breakpoint
INSERT INTO "product_images" ("product_id", "url", "focus", "position")
SELECT "id", "image_url", "image_focus", 0 FROM "products" WHERE "image_url" IS NOT NULL;
