ALTER TABLE "option_definitions" ADD COLUMN "margin" numeric(5, 4);--> statement-breakpoint
ALTER TABLE "option_values" ADD COLUMN "cost" jsonb;--> statement-breakpoint
ALTER TABLE "product_versions" ADD COLUMN "has_measures" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "option_definitions" ADD CONSTRAINT "option_definitions_margin_not_negative" CHECK ("option_definitions"."margin" >= 0);--> statement-breakpoint
-- Versões que já existiam sem as medidas L e H (chaminés, caixas de correio…) não levam largura e altura: sem isto deixavam de se poder publicar.
UPDATE "product_versions" pv SET "has_measures" = false WHERE NOT (
  EXISTS (SELECT 1 FROM "product_options" po JOIN "option_definitions" od ON od."id" = po."option_id" WHERE po."product_version_id" = pv."id" AND od."type" = 'dimension' AND po."var" = 'L')
  AND EXISTS (SELECT 1 FROM "product_options" po JOIN "option_definitions" od ON od."id" = po."option_id" WHERE po."product_version_id" = pv."id" AND od."type" = 'dimension' AND po."var" = 'H')
);
