-- Fotos de la pieza retirada y de la nueva: una de cada una por repuesto de la orden.
CREATE TYPE "MomentoFoto" AS ENUM ('RETIRADA', 'NUEVA');

CREATE TABLE foto_instalacion (
  id uuid NOT NULL PRIMARY KEY,
  taller_id uuid NOT NULL REFERENCES taller(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  linea_orden_id uuid NOT NULL REFERENCES linea_orden(id) ON DELETE CASCADE ON UPDATE CASCADE,
  momento "MomentoFoto" NOT NULL,
  key_r2 text NOT NULL,
  mime text NOT NULL,
  bytes integer NOT NULL,
  creada_por uuid NOT NULL,
  creada_en timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX foto_instalacion_linea_orden_id_momento_key ON foto_instalacion(linea_orden_id, momento);
CREATE INDEX foto_instalacion_taller_id_idx ON foto_instalacion(taller_id);

ALTER TABLE foto_instalacion ENABLE ROW LEVEL SECURITY;
ALTER TABLE foto_instalacion FORCE ROW LEVEL SECURITY;
CREATE POLICY taller_aislado ON foto_instalacion
  USING (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid)
  WITH CHECK (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid);

-- El repuesto instalado nace al entregar: con su línea se llega a las fotos desde el historial.
ALTER TABLE repuesto_instalado
  ADD COLUMN linea_orden_id uuid REFERENCES linea_orden(id) ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX repuesto_instalado_linea_orden_id_idx ON repuesto_instalado(linea_orden_id);
