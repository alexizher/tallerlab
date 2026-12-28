-- Rol con el que corre el código de negocio (PrismaTaller). Sin SUPERUSER ni
-- BYPASSRLS y sin ser dueño de las tablas: así las políticas RLS lo alcanzan.
-- La clave es solo de desarrollo; los permisos los da la migración rol_aplicacion.
CREATE ROLE tallerlab_app LOGIN PASSWORD 'tallerlab_app' NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;

-- Dueño de taller_de_enlace (enlace público de la moto): BYPASSRLS para leer el taller de una
-- moto antes de saber el taller, sin LOGIN y solo con SELECT sobre dos columnas de moto.
CREATE ROLE tallerlab_enlace NOLOGIN NOSUPERUSER BYPASSRLS NOCREATEDB NOCREATEROLE;
