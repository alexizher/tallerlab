-- Encuesta opcional al entregar la moto
CREATE TABLE "encuesta_orden" (
    "orden_id" UUID NOT NULL,
    "estrellas" SMALLINT NOT NULL,
    "comentario" TEXT,
    "creada_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "encuesta_orden_pkey" PRIMARY KEY ("orden_id"),
    CONSTRAINT "encuesta_orden_estrellas_check" CHECK ("estrellas" BETWEEN 1 AND 5)
);

ALTER TABLE "encuesta_orden" ADD CONSTRAINT "encuesta_orden_orden_id_fkey" FOREIGN KEY ("orden_id") REFERENCES "orden"("id") ON DELETE CASCADE ON UPDATE CASCADE;
