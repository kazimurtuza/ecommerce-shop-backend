CREATE TABLE "product_image_groups" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "product_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "group_key" TEXT NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_image_groups_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "product_image_groups_product_id_group_key_key" UNIQUE ("product_id", "group_key")
);

CREATE TABLE "product_images" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "image_group_id" UUID NOT NULL,
    "storage_path" TEXT NOT NULL,
    "original_filename" TEXT NOT NULL,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "processing_status" TEXT NOT NULL DEFAULT 'pending',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_images_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "product_image_groups_product_id_idx" ON "product_image_groups"("product_id");
CREATE INDEX "product_images_image_group_id_sort_order_idx" ON "product_images"("image_group_id", "sort_order");

ALTER TABLE "product_image_groups"
    ADD CONSTRAINT "product_image_groups_product_id_fkey"
    FOREIGN KEY ("product_id") REFERENCES "products"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "product_images"
    ADD CONSTRAINT "product_images_image_group_id_fkey"
    FOREIGN KEY ("image_group_id") REFERENCES "product_image_groups"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
