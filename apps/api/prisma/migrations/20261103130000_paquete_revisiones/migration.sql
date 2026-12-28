-- AlterTable
ALTER TABLE "paquete_servicio" ADD COLUMN "kilometraje" INTEGER,
ADD COLUMN "revisiones" TEXT[] DEFAULT ARRAY[]::TEXT[];
