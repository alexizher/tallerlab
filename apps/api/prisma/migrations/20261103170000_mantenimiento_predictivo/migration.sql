-- CreateTable
CREATE TABLE "aviso_mantenimiento" (
    "id" UUID NOT NULL,
    "moto_id" UUID NOT NULL,
    "clave" TEXT NOT NULL,
    "enviado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "aviso_mantenimiento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tarea_diaria" (
    "nombre" TEXT NOT NULL,
    "dia" TEXT NOT NULL,
    "corrida_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tarea_diaria_pkey" PRIMARY KEY ("nombre","dia")
);

-- CreateIndex
CREATE INDEX "aviso_mantenimiento_moto_id_clave_idx" ON "aviso_mantenimiento"("moto_id", "clave");

-- AddForeignKey
ALTER TABLE "aviso_mantenimiento" ADD CONSTRAINT "aviso_mantenimiento_moto_id_fkey" FOREIGN KEY ("moto_id") REFERENCES "moto"("id") ON DELETE CASCADE ON UPDATE CASCADE;
