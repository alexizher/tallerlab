-- El enlace público de la moto deja de guardarse en claro: queda su hash SHA-256 y un
-- vencimiento. sha256() viene con Postgres 11 o superior, no hace falta pgcrypto.
ALTER TABLE "moto" ADD COLUMN "enlace_hash" TEXT;
ALTER TABLE "moto" ADD COLUMN "enlace_vence_en" TIMESTAMP(3);

-- Los enlaces ya repartidos siguen sirviendo 30 días (periodo de gracia). Dentro de ese
-- plazo la ficha del taller genera uno nuevo y se lo manda al dueño. Las fechas sin zona
-- horaria se guardan en UTC, igual que las escribe Prisma.
UPDATE "moto"
SET "enlace_hash" = encode(sha256(convert_to("enlace_token", 'UTF8')), 'hex'),
    "enlace_vence_en" = (now() AT TIME ZONE 'UTC') + interval '30 days'
WHERE "enlace_token" IS NOT NULL;

CREATE UNIQUE INDEX "moto_enlace_hash_key" ON "moto"("enlace_hash");

-- taller_de_enlace pasa a buscar por hash y a ignorar los enlaces vencidos. Su dueño
-- (tallerlab_enlace) solo lee las columnas que usa.
DROP FUNCTION taller_de_enlace(text);
GRANT SELECT (taller_id, enlace_hash, enlace_vence_en) ON moto TO tallerlab_enlace;

CREATE FUNCTION taller_de_enlace(hash text) RETURNS uuid
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = public, pg_temp
AS $$
  SELECT taller_id FROM moto WHERE enlace_hash = hash AND enlace_vence_en > (now() AT TIME ZONE 'UTC')
$$;

REVOKE ALL ON FUNCTION taller_de_enlace(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION taller_de_enlace(text) TO tallerlab_app;
ALTER FUNCTION taller_de_enlace(text) OWNER TO tallerlab_enlace;

-- Al borrar la columna Postgres retira sus permisos de columna.
ALTER TABLE "moto" DROP COLUMN "enlace_token";
