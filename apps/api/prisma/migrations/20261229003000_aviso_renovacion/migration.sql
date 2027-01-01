-- Recordatorios antes de renovar o terminar un periodo pagado: uno por fecha anunciada, tipo y canal.
CREATE TABLE "aviso_renovacion" (
  "taller_id" UUID NOT NULL,
  "fecha" TIMESTAMP(3) NOT NULL,
  "tipo" TEXT NOT NULL,
  "canal" TEXT NOT NULL,
  "enviado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "aviso_renovacion_pkey" PRIMARY KEY ("taller_id", "fecha", "tipo", "canal"),
  CONSTRAINT "aviso_renovacion_tipo_check" CHECK ("tipo" IN ('TARJETA_VENCE', 'RENOVACION', 'TERMINA')),
  CONSTRAINT "aviso_renovacion_canal_check" CHECK ("canal" IN ('TALLER', 'TELEGRAM')),
  CONSTRAINT "aviso_renovacion_taller_id_fkey" FOREIGN KEY ("taller_id") REFERENCES "taller"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

REVOKE ALL ON TABLE "aviso_renovacion" FROM tallerlab_app;
