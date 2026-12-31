-- Otros códigos de barras del mismo repuesto, aparte del SKU.
CREATE TABLE codigo_repuesto (
  id uuid NOT NULL PRIMARY KEY,
  taller_id uuid NOT NULL REFERENCES taller(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  repuesto_id uuid NOT NULL REFERENCES repuesto(id) ON DELETE CASCADE ON UPDATE CASCADE,
  codigo text NOT NULL,
  creado_en timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX codigo_repuesto_taller_id_codigo_key ON codigo_repuesto(taller_id, codigo);
CREATE INDEX codigo_repuesto_repuesto_id_idx ON codigo_repuesto(repuesto_id);

ALTER TABLE codigo_repuesto ENABLE ROW LEVEL SECURITY;
ALTER TABLE codigo_repuesto FORCE ROW LEVEL SECURITY;
CREATE POLICY taller_aislado ON codigo_repuesto
  USING (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid)
  WITH CHECK (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid);
