CREATE TABLE "home_sections" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "title" VARCHAR(255) NOT NULL,
    "layout_type" VARCHAR(50) NOT NULL,
    "source_type" VARCHAR(30) NOT NULL,
    "source_id" UUID,
    "item_limit" INTEGER NOT NULL DEFAULT 10,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "home_sections_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "home_sections_layout_type_check"
        CHECK ("layout_type" IN ('list_view', 'brand_slider', 'grid_2_col', 'grid_4_col')),
    CONSTRAINT "home_sections_source_type_check"
        CHECK ("source_type" IN ('category', 'brand', 'featured', 'custom')),
    CONSTRAINT "home_sections_item_limit_check"
        CHECK ("item_limit" > 0),
    CONSTRAINT "home_sections_source_id_check"
        CHECK (("source_type" IN ('category', 'brand') AND "source_id" IS NOT NULL)
            OR ("source_type" IN ('featured', 'custom') AND "source_id" IS NULL))
);

CREATE TABLE "section_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "section_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "section_items_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "section_items_section_product_key" UNIQUE ("section_id", "product_id")
);

CREATE INDEX "home_sections_active_sort_order_idx"
    ON "home_sections"("is_active", "sort_order");
CREATE INDEX "section_items_section_sort_order_idx"
    ON "section_items"("section_id", "sort_order");
CREATE INDEX "section_items_product_id_idx" ON "section_items"("product_id");

ALTER TABLE "section_items"
    ADD CONSTRAINT "section_items_section_id_fkey"
    FOREIGN KEY ("section_id") REFERENCES "home_sections"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "section_items"
    ADD CONSTRAINT "section_items_product_id_fkey"
    FOREIGN KEY ("product_id") REFERENCES "products"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
