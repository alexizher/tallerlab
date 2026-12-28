CREATE TYPE "TipoComision" AS ENUM ('PORCENTAJE', 'FIJA');

ALTER TABLE linea_orden
  ADD COLUMN mecanico_id uuid REFERENCES usuario(id) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT linea_orden_mecanico_mano_obra CHECK (mecanico_id IS NULL OR tipo = 'MANO_OBRA');

CREATE TABLE tarifa_comision (
  taller_id uuid NOT NULL REFERENCES taller(id) ON DELETE CASCADE ON UPDATE CASCADE,
  mecanico_id uuid NOT NULL REFERENCES usuario(id) ON DELETE CASCADE ON UPDATE CASCADE,
  tipo "TipoComision" NOT NULL,
  valor decimal(12, 2) NOT NULL,
  PRIMARY KEY (taller_id, mecanico_id),
  CHECK (valor >= 0 AND (tipo <> 'PORCENTAJE' OR valor <= 100))
);

CREATE TABLE liquidacion_comision (
  taller_id uuid NOT NULL REFERENCES taller(id) ON DELETE CASCADE ON UPDATE CASCADE,
  mes date NOT NULL CHECK (EXTRACT(DAY FROM mes) = 1),
  liquidada_en timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  liquidada_por uuid NOT NULL REFERENCES usuario(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  movimientos jsonb NOT NULL,
  PRIMARY KEY (taller_id, mes)
);

ALTER TABLE tarifa_comision ENABLE ROW LEVEL SECURITY;
ALTER TABLE tarifa_comision FORCE ROW LEVEL SECURITY;
CREATE POLICY taller_aislado ON tarifa_comision
  USING (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid)
  WITH CHECK (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid);

ALTER TABLE liquidacion_comision ENABLE ROW LEVEL SECURITY;
ALTER TABLE liquidacion_comision FORCE ROW LEVEL SECURITY;
CREATE POLICY taller_aislado ON liquidacion_comision
  USING (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid)
  WITH CHECK (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid);
