-- Alta de taller pendiente del código del correo. Tabla de plataforma: sin RLS.
CREATE TABLE "registro_pendiente" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "hash_token" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "nombre_taller" TEXT NOT NULL,
    "nit" TEXT,
    "nombre_admin" TEXT NOT NULL,
    "hash_password" TEXT NOT NULL,
    "hash_codigo" TEXT NOT NULL,
    "intentos" INTEGER NOT NULL DEFAULT 0,
    "expira_en" TIMESTAMP(3) NOT NULL,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ip" TEXT,

    CONSTRAINT "registro_pendiente_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "registro_pendiente_hash_token_key" ON "registro_pendiente"("hash_token");
CREATE INDEX "registro_pendiente_email_creado_en_idx" ON "registro_pendiente"("email", "creado_en");
CREATE INDEX "registro_pendiente_ip_creado_en_idx" ON "registro_pendiente"("ip", "creado_en");
CREATE INDEX "registro_pendiente_creado_en_idx" ON "registro_pendiente"("creado_en");
