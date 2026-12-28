-- Enlace de un solo uso para calificar la orden entregada. La base guarda el hash para
-- buscarlo y el token cifrado para enviarlo; nunca el token en claro.
CREATE TABLE enlace_encuesta (
  orden_id uuid PRIMARY KEY REFERENCES orden(id) ON DELETE CASCADE ON UPDATE CASCADE,
  taller_id uuid NOT NULL REFERENCES taller(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  hash text NOT NULL,
  token_cifrado text NOT NULL,
  vence_en timestamp(3) NOT NULL
);

CREATE UNIQUE INDEX enlace_encuesta_hash_key ON enlace_encuesta(hash);
CREATE INDEX enlace_encuesta_taller_id_idx ON enlace_encuesta(taller_id);
ALTER TABLE enlace_encuesta ENABLE ROW LEVEL SECURITY;
ALTER TABLE enlace_encuesta FORCE ROW LEVEL SECURITY;
CREATE POLICY taller_aislado ON enlace_encuesta FOR ALL
  USING (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid)
  WITH CHECK (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid);

-- El resumen de calificaciones filtra por taller y fecha.
CREATE INDEX encuesta_orden_taller_id_creada_en_idx ON encuesta_orden(taller_id, creada_en);
DROP INDEX encuesta_orden_taller_id_idx;

ALTER TABLE configuracion_taller ADD COLUMN resena_url text;
