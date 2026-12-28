CREATE TABLE "aviso_cobro" (
  "cobro_id" UUID NOT NULL REFERENCES "cobro"("id") ON DELETE CASCADE,
  "tipo" TEXT NOT NULL CHECK ("tipo" IN ('FALLO', 'PENDIENTE', 'ABANDONADO')),
  "canal" TEXT NOT NULL CHECK ("canal" IN ('TALLER', 'PLATAFORMA')),
  "enviado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("cobro_id", "tipo", "canal")
);
REVOKE ALL ON "aviso_cobro" FROM tallerlab_app;
