CREATE TABLE "variant_attribute_values" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "variant_id" UUID NOT NULL,
    "attribute_id" UUID NOT NULL,
    "attribute_value_id" UUID NOT NULL,

    CONSTRAINT "variant_attribute_values_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "variant_attribute_values_variant_id_idx" ON "variant_attribute_values"("variant_id");
CREATE INDEX "variant_attribute_values_attribute_id_idx" ON "variant_attribute_values"("attribute_id");
CREATE INDEX "variant_attribute_values_attribute_value_id_idx" ON "variant_attribute_values"("attribute_value_id");

ALTER TABLE "variant_attribute_values"
ADD CONSTRAINT "variant_attribute_values_variant_id_fkey"
FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "variant_attribute_values"
ADD CONSTRAINT "variant_attribute_values_attribute_id_fkey"
FOREIGN KEY ("attribute_id") REFERENCES "attributes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "variant_attribute_values"
ADD CONSTRAINT "variant_attribute_values_attribute_value_id_fkey"
FOREIGN KEY ("attribute_value_id") REFERENCES "attribute_values"("id") ON DELETE CASCADE ON UPDATE CASCADE;
