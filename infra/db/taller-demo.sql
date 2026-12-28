-- Taller de demostración, exento de cobro. Se puede correr varias veces.
WITH nuevo AS (
  INSERT INTO taller (id, slug, nombre, plan, estado, exento_cobro)
  VALUES (gen_random_uuid(), 'taller-demo', 'Taller Demo', 'PRO', 'ACTIVO', true)
  ON CONFLICT (slug) DO UPDATE SET nombre = EXCLUDED.nombre
  RETURNING id, nombre
)
INSERT INTO configuracion_taller (id, taller_id, nombre, actualizada_en)
SELECT gen_random_uuid(), id, nombre, now() FROM nuevo
ON CONFLICT (taller_id) DO NOTHING;
