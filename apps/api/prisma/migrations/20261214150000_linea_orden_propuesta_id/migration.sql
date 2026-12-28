ALTER TABLE "linea_orden" ADD COLUMN "propuesta_id" UUID;

CREATE UNIQUE INDEX "linea_orden_propuesta_id_key" ON "linea_orden"("propuesta_id");

-- Liga las líneas históricas que coinciden exactamente con una propuesta aprobada.
-- Los números de fila separan correctamente propuestas y líneas idénticas repetidas.
WITH lineas AS (
  SELECT id, orden_id, tipo, repuesto_id, descripcion, cantidad, precio_unitario,
         row_number() OVER (
           PARTITION BY orden_id, tipo, repuesto_id, descripcion, cantidad, precio_unitario
           ORDER BY id
         ) AS posicion
  FROM linea_orden
  WHERE origen = 'ADICIONAL'
), propuestas AS (
  SELECT id, orden_id, tipo, repuesto_id, descripcion, cantidad, precio_unitario,
         row_number() OVER (
           PARTITION BY orden_id, tipo, repuesto_id, descripcion, cantidad, precio_unitario
           ORDER BY resuelta_en NULLS LAST, creada_en, id
         ) AS posicion
  FROM propuesta_repuesto
  WHERE estado = 'APROBADA'
)
UPDATE linea_orden AS linea
SET propuesta_id = propuesta.id
FROM lineas
JOIN propuestas AS propuesta
  USING (orden_id, tipo, repuesto_id, descripcion, cantidad, precio_unitario, posicion)
WHERE linea.id = lineas.id;

ALTER TABLE "linea_orden"
ADD CONSTRAINT "linea_orden_propuesta_id_fkey"
FOREIGN KEY ("propuesta_id") REFERENCES "propuesta_repuesto"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
