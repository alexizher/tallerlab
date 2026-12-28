-- CreateEnum
CREATE TYPE "TipoPago" AS ENUM ('ABONO_RECEPCION', 'ANTICIPO_PROPUESTA', 'CIERRE');

-- AlterEnum
ALTER TYPE "EstadoPropuesta" ADD VALUE 'ESPERANDO_PAGO';

-- AlterEnum
ALTER TYPE "MetodoPago" ADD VALUE 'TARJETA';

-- AlterTable
ALTER TABLE "orden" ADD COLUMN     "medio_previsto" "MetodoPago";

-- AlterTable
ALTER TABLE "pago" ADD COLUMN     "propuesta_id" UUID,
ADD COLUMN     "tipo" "TipoPago" NOT NULL DEFAULT 'CIERRE';

-- AlterTable
ALTER TABLE "propuesta_repuesto" ADD COLUMN     "comprobante_key" TEXT,
ADD COLUMN     "requiere_pago_anticipado" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE UNIQUE INDEX "pago_propuesta_id_key" ON "pago"("propuesta_id");

-- AddForeignKey
ALTER TABLE "pago" ADD CONSTRAINT "pago_propuesta_id_fkey" FOREIGN KEY ("propuesta_id") REFERENCES "propuesta_repuesto"("id") ON DELETE SET NULL ON UPDATE CASCADE;

