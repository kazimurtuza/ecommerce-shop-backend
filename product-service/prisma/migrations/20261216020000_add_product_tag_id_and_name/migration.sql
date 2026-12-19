ALTER TABLE "product_tags"
ADD COLUMN "id" UUID,
ADD COLUMN "name" TEXT;

UPDATE "product_tags" AS product_tag
SET "id" = gen_random_uuid(),
    "name" = tag."name"
FROM "tags" AS tag
WHERE tag."id" = product_tag."tag_id";

ALTER TABLE "product_tags"
ALTER COLUMN "id" SET NOT NULL,
ALTER COLUMN "name" SET NOT NULL;

ALTER TABLE "product_tags"
DROP CONSTRAINT "product_tags_pkey";

ALTER TABLE "product_tags"
ADD CONSTRAINT "product_tags_pkey" PRIMARY KEY ("id");

ALTER TABLE "product_tags"
ADD CONSTRAINT "product_tags_product_id_tag_id_key" UNIQUE ("product_id", "tag_id");
