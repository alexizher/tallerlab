-- Nombre del personal y enlaces para poner la contraseña.
ALTER TABLE "usuario" ADD COLUMN "nombre" TEXT;

CREATE TABLE "enlace_clave" (
    "id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "hash" TEXT NOT NULL,
    "expira_en" TIMESTAMP(3) NOT NULL,
    "usado_en" TIMESTAMP(3),
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "enlace_clave_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "enlace_clave_hash_key" ON "enlace_clave"("hash");
CREATE INDEX "enlace_clave_usuario_id_idx" ON "enlace_clave"("usuario_id");

ALTER TABLE "enlace_clave" ADD CONSTRAINT "enlace_clave_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;
