-- Espera creciente entre reintentos de avisos.
ALTER TABLE "outbox" ADD COLUMN "proximo_intento_en" TIMESTAMP(3);
