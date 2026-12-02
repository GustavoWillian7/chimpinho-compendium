-- Agrupa o que já estava apagado antes da lixeira: cada tópico apagado aponta
-- para o ancestral apagado mais alto, e os items dentro dele vão junto.
UPDATE "nodes" AS n SET "trash_id" = (
  SELECT a."id" FROM "nodes" AS a
  WHERE a."user_id" = n."user_id" AND a."deleted_at" IS NOT NULL
    AND strpos(n."path", a."id"::text) > 0
  ORDER BY strpos(n."path", a."id"::text)
  LIMIT 1
) WHERE n."deleted_at" IS NOT NULL;--> statement-breakpoint
UPDATE "items" AS i SET "trash_id" = n."trash_id"
FROM "nodes" AS n
WHERE i."node_id" = n."id" AND i."deleted_at" IS NOT NULL AND n."deleted_at" IS NOT NULL;
