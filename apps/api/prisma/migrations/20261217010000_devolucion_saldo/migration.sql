-- AlterEnum
ALTER TYPE "TipoPago" ADD VALUE 'DEVOLUCION';

-- AlterTable
ALTER TABLE "pago" ADD COLUMN     "nota" TEXT;
