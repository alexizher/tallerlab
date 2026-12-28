-- AlterTable
ALTER TABLE "orden" ADD COLUMN "falla_reportada" TEXT;

-- CreateTable
CREATE TABLE "falla_conocida" (
    "id" UUID NOT NULL,
    "marca" TEXT NOT NULL,
    "modelo" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL,
    "solucion" TEXT,
    "veces" INTEGER NOT NULL DEFAULT 1,
    "orden_id" UUID NOT NULL,
    "creada_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "vista_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "falla_conocida_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "falla_conocida_marca_modelo_idx" ON "falla_conocida"("marca", "modelo");

-- CreateIndex
CREATE UNIQUE INDEX "falla_conocida_marca_modelo_descripcion_key" ON "falla_conocida"("marca", "modelo", "descripcion");

-- AddForeignKey
ALTER TABLE "falla_conocida" ADD CONSTRAINT "falla_conocida_orden_id_fkey" FOREIGN KEY ("orden_id") REFERENCES "orden"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
