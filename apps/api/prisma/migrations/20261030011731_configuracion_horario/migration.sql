-- AlterTable
ALTER TABLE "configuracion_taller" ADD COLUMN     "actualizada_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "horario" JSONB;
