-- Enlace secreto por moto: el dueño ve el avance sin cuenta ni correo.
ALTER TABLE "moto" ADD COLUMN "enlace_token" TEXT;
CREATE UNIQUE INDEX "moto_enlace_token_key" ON "moto"("enlace_token");
