-- CreateTable
CREATE TABLE "historial_estado_orden" (
    "id" UUID NOT NULL,
    "orden_id" UUID NOT NULL,
    "de" "EstadoOrden",
    "a" "EstadoOrden" NOT NULL,
    "usuario_id" UUID,
    "en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "historial_estado_orden_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "historial_estado_orden_orden_id_en_idx" ON "historial_estado_orden"("orden_id", "en");

-- AddForeignKey
ALTER TABLE "historial_estado_orden" ADD CONSTRAINT "historial_estado_orden_orden_id_fkey" FOREIGN KEY ("orden_id") REFERENCES "orden"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
