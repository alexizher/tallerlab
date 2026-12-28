-- Subdominios que no pueden ser de un taller, y el mismo formato que exige el front.
ALTER TABLE "taller" ADD CONSTRAINT "taller_slug_valido"
  CHECK (
    "slug" ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?$'
    AND "slug" NOT IN ('www', 'api', 'app', 'admin', 'tallerlab', 'soporte')
  );
