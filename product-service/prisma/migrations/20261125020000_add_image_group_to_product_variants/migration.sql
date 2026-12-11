ALTER TABLE "product_variants"
ADD COLUMN "image_group_id" UUID;

CREATE INDEX "product_variants_image_group_id_idx"
ON "product_variants"("image_group_id");

ALTER TABLE "product_variants"
ADD CONSTRAINT "product_variants_image_group_id_fkey"
FOREIGN KEY ("image_group_id") REFERENCES "product_image_groups"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
