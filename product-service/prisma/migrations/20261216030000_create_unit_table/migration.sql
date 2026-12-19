CREATE TABLE "unit" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "unit_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "unit_name_key" ON "unit"("name");
CREATE UNIQUE INDEX "unit_symbol_key" ON "unit"("symbol");
CREATE INDEX "unit_is_active_deleted_at_idx" ON "unit"("is_active", "deleted_at");
