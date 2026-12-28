BEGIN;

CREATE TYPE "EstadoCompra" AS ENUM ('PENDIENTE', 'PAGADA');
ALTER TABLE proveedor ADD COLUMN correo text;

CREATE TABLE compra (
  id uuid PRIMARY KEY,
  taller_id uuid NOT NULL REFERENCES taller(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  proveedor_id uuid NOT NULL REFERENCES proveedor(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  numero text NOT NULL,
  fecha date NOT NULL,
  vence_el date,
  estado "EstadoCompra" NOT NULL,
  archivo_key text,
  registrada_por_id uuid NOT NULL REFERENCES usuario(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  pagada_por_id uuid REFERENCES usuario(id) ON DELETE SET NULL ON UPDATE CASCADE,
  pagada_en timestamp(3),
  creada_en timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT compra_estado_valido CHECK (
    (estado = 'PENDIENTE' AND vence_el IS NOT NULL AND pagada_en IS NULL AND pagada_por_id IS NULL)
    OR (estado = 'PAGADA' AND pagada_en IS NOT NULL)
  ),
  CONSTRAINT compra_vencimiento_valido CHECK (vence_el IS NULL OR vence_el >= fecha)
);
CREATE UNIQUE INDEX compra_taller_id_proveedor_id_numero_key ON compra(taller_id, proveedor_id, numero);
CREATE INDEX compra_taller_id_fecha_id_idx ON compra(taller_id, fecha, id);

CREATE TABLE linea_compra (
  id uuid PRIMARY KEY,
  taller_id uuid NOT NULL REFERENCES taller(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  compra_id uuid NOT NULL REFERENCES compra(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  repuesto_id uuid NOT NULL REFERENCES repuesto(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  posicion integer NOT NULL,
  cantidad decimal(10,2) NOT NULL CHECK (cantidad > 0),
  costo_unitario decimal(12,2) NOT NULL CHECK (costo_unitario >= 0)
);
CREATE UNIQUE INDEX linea_compra_compra_id_posicion_key ON linea_compra(compra_id, posicion);
CREATE INDEX linea_compra_taller_id_idx ON linea_compra(taller_id);

ALTER TABLE movimiento_inventario ADD COLUMN linea_compra_id uuid
  REFERENCES linea_compra(id) ON DELETE SET NULL ON UPDATE CASCADE;
CREATE UNIQUE INDEX movimiento_inventario_linea_compra_id_key ON movimiento_inventario(linea_compra_id);

ALTER TABLE compra ENABLE ROW LEVEL SECURITY;
ALTER TABLE compra FORCE ROW LEVEL SECURITY;
CREATE POLICY taller_aislado ON compra FOR ALL
  USING (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid)
  WITH CHECK (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid);
ALTER TABLE linea_compra ENABLE ROW LEVEL SECURITY;
ALTER TABLE linea_compra FORCE ROW LEVEL SECURITY;
CREATE POLICY taller_aislado ON linea_compra FOR ALL
  USING (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid)
  WITH CHECK (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid);

COMMIT;
