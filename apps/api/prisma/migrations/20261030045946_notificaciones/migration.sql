-- AlterTable
ALTER TABLE "cliente" ADD COLUMN     "telefono_busqueda" TEXT;

-- AlterTable
ALTER TABLE "notificacion" ADD COLUMN     "evento_id" UUID;

-- CreateIndex
CREATE UNIQUE INDEX "cliente_telefono_busqueda_key" ON "cliente"("telefono_busqueda");

-- CreateIndex
CREATE UNIQUE INDEX "notificacion_evento_id_canal_usuario_id_key" ON "notificacion"("evento_id", "canal", "usuario_id");
