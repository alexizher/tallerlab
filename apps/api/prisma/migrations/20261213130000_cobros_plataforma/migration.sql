-- CreateEnum
CREATE TYPE "EstadoPerfilCobro" AS ENUM ('ACTIVO', 'EN_MORA', 'CANCELADO');

-- CreateEnum
CREATE TYPE "EstadoCobro" AS ENUM ('PENDIENTE', 'APROBADO', 'RECHAZADO', 'FALLIDO');

-- CreateTable
CREATE TABLE "perfil_cobro" (
    "taller_id" UUID NOT NULL,
    "pagosim_cliente_id" TEXT NOT NULL,
    "token_cifrado" TEXT NOT NULL,
    "marca" TEXT,
    "ultimos_cuatro" VARCHAR(4),
    "nombre" TEXT NOT NULL,
    "apellido" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "tipo_documento" TEXT NOT NULL,
    "documento_cifrado" TEXT NOT NULL,
    "estado" "EstadoPerfilCobro" NOT NULL DEFAULT 'ACTIVO',
    "renovacion_auto" BOOLEAN NOT NULL DEFAULT true,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "perfil_cobro_pkey" PRIMARY KEY ("taller_id")
);

-- CreateTable
CREATE TABLE "cobro" (
    "id" UUID NOT NULL,
    "taller_id" UUID NOT NULL,
    "periodo_inicio" TIMESTAMP(3) NOT NULL,
    "periodo_fin" TIMESTAMP(3) NOT NULL,
    "plan" "PlanTaller" NOT NULL,
    "valor_cop" INTEGER NOT NULL,
    "intento" INTEGER NOT NULL,
    "estado" "EstadoCobro" NOT NULL DEFAULT 'PENDIENTE',
    "bill" TEXT NOT NULL,
    "ref_pagosim" TEXT,
    "transaccion_id" TEXT,
    "proximo_reintento" TIMESTAMP(3),
    "revisar_desde" TIMESTAMP(3),
    "aplicado_en" TIMESTAMP(3),
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cobro_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "periodo_pagado" (
    "id" UUID NOT NULL,
    "taller_id" UUID NOT NULL,
    "cobro_id" UUID NOT NULL,
    "inicio" TIMESTAMP(3) NOT NULL,
    "fin" TIMESTAMP(3) NOT NULL,
    "plan" "PlanTaller" NOT NULL,

    CONSTRAINT "periodo_pagado_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "perfil_cobro_pagosim_cliente_id_key" ON "perfil_cobro"("pagosim_cliente_id");

-- CreateIndex
CREATE UNIQUE INDEX "cobro_bill_key" ON "cobro"("bill");

-- CreateIndex
CREATE UNIQUE INDEX "cobro_ref_pagosim_key" ON "cobro"("ref_pagosim");

-- CreateIndex
CREATE INDEX "cobro_estado_revisar_desde_idx" ON "cobro"("estado", "revisar_desde");

-- CreateIndex
CREATE INDEX "cobro_proximo_reintento_idx" ON "cobro"("proximo_reintento");

-- CreateIndex
CREATE UNIQUE INDEX "cobro_taller_id_id_key" ON "cobro"("taller_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "cobro_taller_id_periodo_inicio_intento_key" ON "cobro"("taller_id", "periodo_inicio", "intento");

-- CreateIndex
CREATE UNIQUE INDEX "periodo_pagado_taller_id_cobro_id_key" ON "periodo_pagado"("taller_id", "cobro_id");

-- CreateIndex
CREATE UNIQUE INDEX "periodo_pagado_taller_id_inicio_key" ON "periodo_pagado"("taller_id", "inicio");

-- AddForeignKey
ALTER TABLE "perfil_cobro" ADD CONSTRAINT "perfil_cobro_taller_id_fkey" FOREIGN KEY ("taller_id") REFERENCES "taller"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cobro" ADD CONSTRAINT "cobro_taller_id_fkey" FOREIGN KEY ("taller_id") REFERENCES "taller"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "periodo_pagado" ADD CONSTRAINT "periodo_pagado_taller_id_fkey" FOREIGN KEY ("taller_id") REFERENCES "taller"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "periodo_pagado" ADD CONSTRAINT "periodo_pagado_taller_id_cobro_id_fkey" FOREIGN KEY ("taller_id", "cobro_id") REFERENCES "cobro"("taller_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Una renovación no puede crear otro intento mientras hay uno pendiente o aprobado.
CREATE UNIQUE INDEX "cobro_periodo_en_curso_o_aprobado"
    ON "cobro" ("taller_id", "periodo_inicio")
    WHERE "estado" IN ('PENDIENTE', 'APROBADO');

ALTER TABLE "cobro"
    ADD CONSTRAINT "cobro_periodo_valido" CHECK ("periodo_inicio" < "periodo_fin"),
    ADD CONSTRAINT "cobro_valor_intento_positivos" CHECK ("valor_cop" > 0 AND "intento" > 0);

ALTER TABLE "periodo_pagado"
    ADD CONSTRAINT "periodo_pagado_rango_valido" CHECK ("inicio" < "fin");

-- La plataforma usa el dueño. El rol de negocio hereda permisos por defecto
-- para otras tablas nuevas, por lo que aquí se revocan de manera explícita.
REVOKE ALL ON TABLE "perfil_cobro", "cobro", "periodo_pagado" FROM tallerlab_app;
