ALTER TABLE "unit" RENAME TO "units";

ALTER INDEX "unit_pkey" RENAME TO "units_pkey";
ALTER INDEX "unit_name_key" RENAME TO "units_name_key";
ALTER INDEX "unit_symbol_key" RENAME TO "units_symbol_key";
ALTER INDEX "unit_is_active_deleted_at_idx" RENAME TO "units_is_active_deleted_at_idx";

ALTER TABLE "products"
ADD COLUMN "unit_id" UUID;

CREATE INDEX "products_unit_id_idx" ON "products"("unit_id");

ALTER TABLE "products"
ADD CONSTRAINT "products_unit_id_fkey"
FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
