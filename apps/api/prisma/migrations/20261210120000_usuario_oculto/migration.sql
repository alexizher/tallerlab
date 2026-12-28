-- AlterTable
ALTER TABLE "usuario" ADD COLUMN "oculto" BOOLEAN NOT NULL DEFAULT false;

-- Hasta hoy el único admin posible era el que crea ADMIN_EMAIL: la app no dejaba nombrar otro.
UPDATE "usuario" SET "oculto" = true WHERE "rol" = 'ADMIN';
