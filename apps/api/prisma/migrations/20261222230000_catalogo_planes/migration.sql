CREATE TYPE "FuncionPlan" AS ENUM ('INVENTARIO', 'RECORDATORIOS_KM', 'CAJA_COMPLETA', 'DOMINIO_PROPIO');

-- Tablas de plataforma: sin taller_id ni RLS. El rol de la aplicación no las usa.
CREATE TABLE "catalogo_plan" (
    "plan" "PlanTaller" NOT NULL,
    "nombre" TEXT NOT NULL,
    "precio_mensual_cop" INTEGER NOT NULL CHECK ("precio_mensual_cop" > 0),
    "usuarios" INTEGER CHECK ("usuarios" > 0),
    "bahias" INTEGER CHECK ("bahias" > 0),
    "whatsapp_mes" INTEGER NOT NULL CHECK ("whatsapp_mes" >= 0),
    "funciones" "FuncionPlan"[],

    CONSTRAINT "catalogo_plan_pkey" PRIMARY KEY ("plan")
);

INSERT INTO "catalogo_plan" VALUES
  ('BASICO', 'Básico', 69000, 2, 2, 0, '{}'),
  ('TALLER', 'Taller', 119000, 6, 5, 300, '{INVENTARIO,RECORDATORIOS_KM,CAJA_COMPLETA}'),
  ('PRO', 'Pro', 199000, NULL, NULL, 1000, '{INVENTARIO,RECORDATORIOS_KM,CAJA_COMPLETA,DOMINIO_PROPIO}');

-- Una sola fila. Con dias en NULL rige REGISTRO_DIAS_PRUEBA.
CREATE TABLE "condiciones_prueba" (
    "id" INTEGER NOT NULL DEFAULT 1 CHECK ("id" = 1),
    "plan" "PlanTaller" NOT NULL,
    "dias" INTEGER CHECK ("dias" >= 0),

    CONSTRAINT "condiciones_prueba_pkey" PRIMARY KEY ("id")
);

INSERT INTO "condiciones_prueba" ("plan") VALUES ('TALLER');

REVOKE ALL ON "catalogo_plan", "condiciones_prueba" FROM tallerlab_app;

ALTER TABLE "taller" ADD COLUMN "plan_siguiente" "PlanTaller";
ALTER TABLE "taller" ADD COLUMN "ajustes_plan" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "cobro" ADD COLUMN "condiciones" JSONB;
ALTER TABLE "periodo_pagado" ADD COLUMN "condiciones" JSONB;

-- Lo ya pagado conserva los límites que el taller usa hoy, aunque el catálogo cambie después.
UPDATE "periodo_pagado" p
SET "condiciones" = jsonb_build_object(
  'plan', c."plan",
  'nombre', c."nombre",
  'usuarios', c."usuarios",
  'bahias', c."bahias",
  'whatsappMes', c."whatsapp_mes",
  'funciones', to_jsonb(c."funciones")
)
FROM "taller" t
JOIN "catalogo_plan" c ON c."plan" = t."plan"
WHERE t."id" = p."taller_id";
