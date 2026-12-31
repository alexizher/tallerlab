-- Un servicio puede dejar dicho cuándo volver y si esa visita ya va incluida. El plazo usa las
-- columnas de vida que la línea ya tiene.
ALTER TABLE "linea_orden"
  ADD COLUMN "regreso_sin_costo" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "regreso_cerrado_en" TIMESTAMP(3);
