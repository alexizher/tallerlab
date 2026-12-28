BEGIN;

ALTER TYPE "MetodoPago" ADD VALUE 'TRANSFERENCIA';

CREATE TABLE caja_diaria (
  id uuid PRIMARY KEY,
  taller_id uuid NOT NULL REFERENCES taller(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  fecha date NOT NULL,
  base_efectivo decimal(12, 2) NOT NULL CHECK (base_efectivo >= 0),
  abierta_por_id uuid NOT NULL REFERENCES usuario(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  abierta_en timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  cierre jsonb
);
CREATE UNIQUE INDEX caja_diaria_taller_id_fecha_key ON caja_diaria(taller_id, fecha);
CREATE UNIQUE INDEX caja_diaria_taller_id_id_key ON caja_diaria(taller_id, id);

CREATE TABLE egreso_caja (
  id uuid PRIMARY KEY,
  taller_id uuid NOT NULL REFERENCES taller(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  caja_id uuid NOT NULL,
  valor decimal(12, 2) NOT NULL CHECK (valor > 0),
  motivo text NOT NULL,
  registrado_por_id uuid NOT NULL REFERENCES usuario(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  registrado_en timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT egreso_caja_taller_id_caja_id_fkey FOREIGN KEY (taller_id, caja_id)
    REFERENCES caja_diaria(taller_id, id) ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX egreso_caja_taller_id_caja_id_idx ON egreso_caja(taller_id, caja_id);

ALTER TABLE caja_diaria ENABLE ROW LEVEL SECURITY;
ALTER TABLE caja_diaria FORCE ROW LEVEL SECURITY;
CREATE POLICY taller_aislado ON caja_diaria FOR ALL
  USING (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid)
  WITH CHECK (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid);

ALTER TABLE egreso_caja ENABLE ROW LEVEL SECURITY;
ALTER TABLE egreso_caja FORCE ROW LEVEL SECURITY;
CREATE POLICY taller_aislado ON egreso_caja FOR ALL
  USING (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid)
  WITH CHECK (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid);

COMMIT;
