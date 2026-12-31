-- Entrega de la pieza que trae el cliente: cuándo llegó al taller y quién la recibió.
ALTER TABLE "propuesta_repuesto"
  ADD COLUMN "pieza_entregada_en" TIMESTAMP(3),
  ADD COLUMN "pieza_recibida_por" UUID;

-- Lo aprobado antes de este cambio nunca esperó la pieza: se da por entregada al aprobarla.
UPDATE "propuesta_repuesto"
SET "pieza_entregada_en" = COALESCE("resuelta_en", "creada_en")
WHERE "procedencia" = 'TRAIDO_POR_CLIENTE' AND "estado" = 'APROBADA';
