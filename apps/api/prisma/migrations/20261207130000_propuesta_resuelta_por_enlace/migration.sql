-- Distingue las decisiones tomadas desde el enlace de la moto, sin cuenta.
ALTER TABLE "propuesta_repuesto" ADD COLUMN "resuelta_por_enlace" BOOLEAN NOT NULL DEFAULT false;
