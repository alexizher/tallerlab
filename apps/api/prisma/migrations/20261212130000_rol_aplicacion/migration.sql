-- Permisos del rol de aplicación (PrismaTaller). El rol lo crea la infraestructura
-- (infra/db/init/02-rol-aplicacion.sql en local, un paso previo en CI y en producción):
-- la migración corre con el rol dueño, que no necesita CREATEROLE.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tallerlab_app') THEN
    RAISE EXCEPTION 'Falta el rol tallerlab_app: créalo antes de migrar (infra/db/init/02-rol-aplicacion.sql)';
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO tallerlab_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO tallerlab_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO tallerlab_app;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO tallerlab_app;
REVOKE ALL ON TABLE "_prisma_migrations" FROM tallerlab_app;

-- Tablas y secuencias que creen las migraciones siguientes (con el mismo rol dueño).
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO tallerlab_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO tallerlab_app;
