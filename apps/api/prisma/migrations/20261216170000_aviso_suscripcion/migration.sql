-- Marca de los avisos de fin de prueba. Es de plataforma: la usa el dueño, no tallerlab_app.
CREATE TABLE "aviso_suscripcion" (
    "taller_id" UUID NOT NULL,
    "tipo" TEXT NOT NULL,
    "enviado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "aviso_suscripcion_pkey" PRIMARY KEY ("taller_id","tipo"),
    CONSTRAINT "aviso_suscripcion_tipo_valido" CHECK ("tipo" IN ('PRUEBA_3_DIAS', 'PRUEBA_1_DIA', 'SOLO_LECTURA'))
);

ALTER TABLE "aviso_suscripcion" ADD CONSTRAINT "aviso_suscripcion_taller_id_fkey" FOREIGN KEY ("taller_id") REFERENCES "taller"("id") ON DELETE CASCADE ON UPDATE CASCADE;

REVOKE ALL ON TABLE "aviso_suscripcion" FROM tallerlab_app;
