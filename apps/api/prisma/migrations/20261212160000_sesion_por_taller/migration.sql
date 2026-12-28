-- Las sesiones abiertas no saben su taller: se cierran y cada quien vuelve a entrar.
DELETE FROM "refresh_token";

ALTER TABLE "refresh_token" ADD COLUMN "taller_id" UUID NOT NULL;
ALTER TABLE "refresh_token" ADD CONSTRAINT "refresh_token_taller_id_fkey"
  FOREIGN KEY ("taller_id") REFERENCES "taller"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- El rol sale de la membresía en cada taller.
ALTER TABLE "usuario" DROP COLUMN "rol";
DROP TYPE "Rol";
