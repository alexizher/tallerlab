-- taller_de_enlace corre con los permisos de su dueño. Con FORCE RLS en moto, un dueño sin
-- BYPASSRLS vería la política sin app.taller_id y devolvería null para todo token. El dueño
-- es tallerlab_enlace (lo crea la infraestructura: crear un rol BYPASSRLS exige superusuario),
-- con SELECT solo sobre las columnas que la función lee.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tallerlab_enlace') THEN
    RAISE EXCEPTION 'Falta el rol tallerlab_enlace: créalo antes de migrar (infra/db/init/02-rol-aplicacion.sql)';
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO tallerlab_enlace;
GRANT SELECT (taller_id, enlace_token) ON moto TO tallerlab_enlace;
ALTER FUNCTION taller_de_enlace(text) OWNER TO tallerlab_enlace;
