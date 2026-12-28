-- AlterTable
ALTER TABLE "cliente"
  ADD COLUMN "aviso_push" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "aviso_correo" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "aviso_whatsapp" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "borrado_solicitado_en" TIMESTAMP(3);
