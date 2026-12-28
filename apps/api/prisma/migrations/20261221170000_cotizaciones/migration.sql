BEGIN;

CREATE TYPE "EstadoCotizacion" AS ENUM ('ENVIADA', 'ACEPTADA', 'RECHAZADA', 'CONVERTIDA');

CREATE TABLE cotizacion (
  id uuid PRIMARY KEY,
  taller_id uuid NOT NULL REFERENCES taller(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  moto_id uuid NOT NULL REFERENCES moto(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  cliente_id uuid NOT NULL REFERENCES cliente(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  orden_id uuid REFERENCES orden(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  estado "EstadoCotizacion" NOT NULL DEFAULT 'ENVIADA',
  enlace_hash text NOT NULL,
  enlace_cifrado text NOT NULL,
  notas text,
  lineas jsonb NOT NULL,
  total decimal(12, 2) NOT NULL CHECK (total >= 0),
  creada_en timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  vence_en timestamp(3) NOT NULL,
  CONSTRAINT cotizacion_conversion CHECK ((estado = 'CONVERTIDA') = (orden_id IS NOT NULL))
);

CREATE UNIQUE INDEX cotizacion_orden_id_key ON cotizacion(orden_id);
CREATE UNIQUE INDEX cotizacion_enlace_hash_key ON cotizacion(enlace_hash);
CREATE INDEX cotizacion_taller_id_creada_en_idx ON cotizacion(taller_id, creada_en);
CREATE INDEX cotizacion_moto_id_idx ON cotizacion(moto_id);
ALTER TABLE cotizacion ENABLE ROW LEVEL SECURITY;
ALTER TABLE cotizacion FORCE ROW LEVEL SECURITY;
CREATE POLICY taller_aislado ON cotizacion FOR ALL
  USING (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid)
  WITH CHECK (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid);

COMMIT;
