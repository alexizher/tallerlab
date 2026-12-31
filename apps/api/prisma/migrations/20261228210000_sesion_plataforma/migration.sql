-- Sesiones del panel de plataforma: permiten cerrarlas en el servidor, no solo borrar la cookie.
CREATE TABLE "sesion_plataforma" (
    "id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "expira_en" TIMESTAMP(3) NOT NULL,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sesion_plataforma_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "sesion_plataforma_usuario_id_idx" ON "sesion_plataforma"("usuario_id");

ALTER TABLE "sesion_plataforma" ADD CONSTRAINT "sesion_plataforma_usuario_id_fkey"
    FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Solo la usa la conexión de plataforma: el rol de los talleres no la lee.
REVOKE ALL ON "sesion_plataforma" FROM tallerlab_app;
