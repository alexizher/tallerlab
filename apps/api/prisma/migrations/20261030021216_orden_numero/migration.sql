-- AlterTable
ALTER TABLE "orden" ADD COLUMN     "numero" SERIAL NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "orden_numero_key" ON "orden"("numero");
