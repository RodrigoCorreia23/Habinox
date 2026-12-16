-- Retirar as regras da biblioteca (sem versão de produto) sem mudar nada na loja:
-- cada uma é copiada, com a mesma posição, a mensagem e o estado das traduções,
-- para cada versão de produto onde hoje se aplica. Aplica-se quando todas as opções
-- de que fala (condições, medida comparada e opção afetada) são opções da biblioteca
-- dessa versão: a regra que o motor usava (ruleOptionKeys + applicableLibraryRules,
-- retirada com esta migração).
WITH "copies" AS (
  SELECT gen_random_uuid() AS "new_id", r."id" AS "old_id", v."id" AS "version_id"
  FROM "option_rules" r
  CROSS JOIN "product_versions" v
  WHERE r."product_version_id" IS NULL
    AND NOT EXISTS (
      SELECT 1
      FROM (
        SELECT c->>'option' AS "key" FROM jsonb_array_elements(r."conditions") c
        UNION
        SELECT c->'value'->>'option' FROM jsonb_array_elements(r."conditions") c
          WHERE jsonb_typeof(c->'value') = 'object'
        UNION
        SELECT r."effect"->>'option' WHERE r."effect" ? 'option'
      ) k
      WHERE k."key" IS NOT NULL
        AND k."key" NOT IN (
          SELECT d."key"
          FROM "product_options" po
          JOIN "option_definitions" d ON d."id" = po."option_id"
          WHERE po."product_version_id" = v."id" AND d."product_id" IS NULL
        )
    )
),
"inserted" AS (
  INSERT INTO "option_rules" ("id", "product_version_id", "position", "conditions", "effect", "message")
  SELECT c."new_id", c."version_id", r."position", r."conditions", r."effect", r."message"
  FROM "copies" c
  JOIN "option_rules" r ON r."id" = c."old_id"
  RETURNING "id"
)
INSERT INTO "translation_states" ("field", "row_id", "locale", "source_hash", "origin", "updated_at")
SELECT t."field", c."new_id", t."locale", t."source_hash", t."origin", t."updated_at"
FROM "copies" c
JOIN "translation_states" t ON t."field" = 'rule.message' AND t."row_id" = c."old_id";--> statement-breakpoint
DELETE FROM "translation_states"
WHERE "field" = 'rule.message'
  AND "row_id" IN (SELECT "id" FROM "option_rules" WHERE "product_version_id" IS NULL);--> statement-breakpoint
DELETE FROM "option_rules" WHERE "product_version_id" IS NULL;--> statement-breakpoint
ALTER TABLE "option_rules" ALTER COLUMN "product_version_id" SET NOT NULL;
