-- Multi-taller: cada fila de negocio pertenece a un taller. Los datos que ya existen son
-- de Taller Inicial, que queda como el primer taller (PRO, ACTIVO y exento de cobro).

-- CreateEnum
CREATE TYPE "PlanTaller" AS ENUM ('BASICO', 'TALLER', 'PRO');
CREATE TYPE "EstadoTaller" AS ENUM ('PRUEBA', 'ACTIVO', 'SOLO_LECTURA', 'SUSPENDIDO');
CREATE TYPE "RolPersonal" AS ENUM ('ADMIN', 'RECEPCION', 'MECANICO');

-- CreateTable
CREATE TABLE "taller" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "plan" "PlanTaller" NOT NULL,
    "estado" "EstadoTaller" NOT NULL,
    "prueba_hasta" TIMESTAMP(3),
    "exento_cobro" BOOLEAN NOT NULL DEFAULT false,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "taller_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "taller_slug_key" ON "taller"("slug");

CREATE TABLE "membresia" (
    "usuario_id" UUID NOT NULL,
    "taller_id" UUID NOT NULL,
    "rol" "RolPersonal" NOT NULL,
    CONSTRAINT "membresia_pkey" PRIMARY KEY ("usuario_id","taller_id")
);

-- Taller Inicial, el taller que ya existía.
INSERT INTO "taller" ("id", "slug", "nombre", "plan", "estado", "exento_cobro")
VALUES (gen_random_uuid(), 'taller-inicial', 'Taller Inicial', 'PRO', 'ACTIVO', true);

-- taller_id: se agrega nulo, se llena con Taller Inicial y después se vuelve obligatorio.
ALTER TABLE "auditoria" ADD COLUMN "taller_id" UUID;
UPDATE "auditoria" SET "taller_id" = (SELECT "id" FROM "taller" WHERE "slug" = 'taller-inicial');
ALTER TABLE "aviso_mantenimiento" ADD COLUMN "taller_id" UUID;
UPDATE "aviso_mantenimiento" SET "taller_id" = (SELECT "id" FROM "taller" WHERE "slug" = 'taller-inicial');
ALTER TABLE "aviso_mantenimiento" ALTER COLUMN "taller_id" SET NOT NULL;
ALTER TABLE "bahia" ADD COLUMN "taller_id" UUID;
UPDATE "bahia" SET "taller_id" = (SELECT "id" FROM "taller" WHERE "slug" = 'taller-inicial');
ALTER TABLE "bahia" ALTER COLUMN "taller_id" SET NOT NULL;
ALTER TABLE "checklist_ingreso" ADD COLUMN "taller_id" UUID;
UPDATE "checklist_ingreso" SET "taller_id" = (SELECT "id" FROM "taller" WHERE "slug" = 'taller-inicial');
ALTER TABLE "checklist_ingreso" ALTER COLUMN "taller_id" SET NOT NULL;
ALTER TABLE "cliente" ADD COLUMN "taller_id" UUID;
UPDATE "cliente" SET "taller_id" = (SELECT "id" FROM "taller" WHERE "slug" = 'taller-inicial');
ALTER TABLE "cliente" ALTER COLUMN "taller_id" SET NOT NULL;
ALTER TABLE "configuracion_taller" ADD COLUMN "taller_id" UUID;
UPDATE "configuracion_taller" SET "taller_id" = (SELECT "id" FROM "taller" WHERE "slug" = 'taller-inicial');
ALTER TABLE "configuracion_taller" ALTER COLUMN "taller_id" SET NOT NULL;
ALTER TABLE "dia_cerrado" ADD COLUMN "taller_id" UUID;
UPDATE "dia_cerrado" SET "taller_id" = (SELECT "id" FROM "taller" WHERE "slug" = 'taller-inicial');
ALTER TABLE "dia_cerrado" ALTER COLUMN "taller_id" SET NOT NULL;
ALTER TABLE "encuesta_orden" ADD COLUMN "taller_id" UUID;
UPDATE "encuesta_orden" SET "taller_id" = (SELECT "id" FROM "taller" WHERE "slug" = 'taller-inicial');
ALTER TABLE "encuesta_orden" ALTER COLUMN "taller_id" SET NOT NULL;
ALTER TABLE "evidencia" ADD COLUMN "taller_id" UUID;
UPDATE "evidencia" SET "taller_id" = (SELECT "id" FROM "taller" WHERE "slug" = 'taller-inicial');
ALTER TABLE "evidencia" ALTER COLUMN "taller_id" SET NOT NULL;
ALTER TABLE "falla_conocida" ADD COLUMN "taller_id" UUID;
UPDATE "falla_conocida" SET "taller_id" = (SELECT "id" FROM "taller" WHERE "slug" = 'taller-inicial');
ALTER TABLE "falla_conocida" ALTER COLUMN "taller_id" SET NOT NULL;
ALTER TABLE "historial_estado_orden" ADD COLUMN "taller_id" UUID;
UPDATE "historial_estado_orden" SET "taller_id" = (SELECT "id" FROM "taller" WHERE "slug" = 'taller-inicial');
ALTER TABLE "historial_estado_orden" ALTER COLUMN "taller_id" SET NOT NULL;
ALTER TABLE "kit_arrastre_taller" ADD COLUMN "taller_id" UUID;
UPDATE "kit_arrastre_taller" SET "taller_id" = (SELECT "id" FROM "taller" WHERE "slug" = 'taller-inicial');
ALTER TABLE "kit_arrastre_taller" ALTER COLUMN "taller_id" SET NOT NULL;
ALTER TABLE "linea_orden" ADD COLUMN "taller_id" UUID;
UPDATE "linea_orden" SET "taller_id" = (SELECT "id" FROM "taller" WHERE "slug" = 'taller-inicial');
ALTER TABLE "linea_orden" ALTER COLUMN "taller_id" SET NOT NULL;
ALTER TABLE "moto" ADD COLUMN "taller_id" UUID;
UPDATE "moto" SET "taller_id" = (SELECT "id" FROM "taller" WHERE "slug" = 'taller-inicial');
ALTER TABLE "moto" ALTER COLUMN "taller_id" SET NOT NULL;
ALTER TABLE "movimiento_inventario" ADD COLUMN "taller_id" UUID;
UPDATE "movimiento_inventario" SET "taller_id" = (SELECT "id" FROM "taller" WHERE "slug" = 'taller-inicial');
ALTER TABLE "movimiento_inventario" ALTER COLUMN "taller_id" SET NOT NULL;
ALTER TABLE "notificacion" ADD COLUMN "taller_id" UUID;
UPDATE "notificacion" SET "taller_id" = (SELECT "id" FROM "taller" WHERE "slug" = 'taller-inicial');
ALTER TABLE "notificacion" ALTER COLUMN "taller_id" SET NOT NULL;
ALTER TABLE "orden" ADD COLUMN "taller_id" UUID;
UPDATE "orden" SET "taller_id" = (SELECT "id" FROM "taller" WHERE "slug" = 'taller-inicial');
ALTER TABLE "orden" ALTER COLUMN "taller_id" SET NOT NULL;
ALTER TABLE "outbox" ADD COLUMN "taller_id" UUID;
UPDATE "outbox" SET "taller_id" = (SELECT "id" FROM "taller" WHERE "slug" = 'taller-inicial');
ALTER TABLE "outbox" ALTER COLUMN "taller_id" SET NOT NULL;
ALTER TABLE "pago" ADD COLUMN "taller_id" UUID;
UPDATE "pago" SET "taller_id" = (SELECT "id" FROM "taller" WHERE "slug" = 'taller-inicial');
ALTER TABLE "pago" ALTER COLUMN "taller_id" SET NOT NULL;
ALTER TABLE "paquete_repuesto" ADD COLUMN "taller_id" UUID;
UPDATE "paquete_repuesto" SET "taller_id" = (SELECT "id" FROM "taller" WHERE "slug" = 'taller-inicial');
ALTER TABLE "paquete_repuesto" ALTER COLUMN "taller_id" SET NOT NULL;
ALTER TABLE "paquete_servicio" ADD COLUMN "taller_id" UUID;
UPDATE "paquete_servicio" SET "taller_id" = (SELECT "id" FROM "taller" WHERE "slug" = 'taller-inicial');
ALTER TABLE "paquete_servicio" ALTER COLUMN "taller_id" SET NOT NULL;
ALTER TABLE "propuesta_repuesto" ADD COLUMN "taller_id" UUID;
UPDATE "propuesta_repuesto" SET "taller_id" = (SELECT "id" FROM "taller" WHERE "slug" = 'taller-inicial');
ALTER TABLE "propuesta_repuesto" ALTER COLUMN "taller_id" SET NOT NULL;
ALTER TABLE "proveedor" ADD COLUMN "taller_id" UUID;
UPDATE "proveedor" SET "taller_id" = (SELECT "id" FROM "taller" WHERE "slug" = 'taller-inicial');
ALTER TABLE "proveedor" ALTER COLUMN "taller_id" SET NOT NULL;
ALTER TABLE "repuesto" ADD COLUMN "taller_id" UUID;
UPDATE "repuesto" SET "taller_id" = (SELECT "id" FROM "taller" WHERE "slug" = 'taller-inicial');
ALTER TABLE "repuesto" ALTER COLUMN "taller_id" SET NOT NULL;
ALTER TABLE "repuesto_instalado" ADD COLUMN "taller_id" UUID;
UPDATE "repuesto_instalado" SET "taller_id" = (SELECT "id" FROM "taller" WHERE "slug" = 'taller-inicial');
ALTER TABLE "repuesto_instalado" ALTER COLUMN "taller_id" SET NOT NULL;
ALTER TABLE "reserva" ADD COLUMN "taller_id" UUID;
UPDATE "reserva" SET "taller_id" = (SELECT "id" FROM "taller" WHERE "slug" = 'taller-inicial');
ALTER TABLE "reserva" ALTER COLUMN "taller_id" SET NOT NULL;

-- El admin oculto pasa a superadmin de la plataforma; el resto del personal recibe su membresía.
ALTER TABLE "usuario" ADD COLUMN "superadmin" BOOLEAN NOT NULL DEFAULT false;
UPDATE "usuario" SET "superadmin" = true WHERE "oculto";
INSERT INTO "membresia" ("usuario_id", "taller_id", "rol")
SELECT u."id", t."id", u."rol"::text::"RolPersonal"
FROM "usuario" u CROSS JOIN "taller" t
WHERE t."slug" = 'taller-inicial' AND NOT u."oculto" AND u."rol" IN ('ADMIN', 'RECEPCION', 'MECANICO');
ALTER TABLE "usuario" DROP COLUMN "oculto";

-- El número de orden es consecutivo por taller: lo asigna la aplicación.
ALTER TABLE "orden" ALTER COLUMN "numero" DROP DEFAULT;
DROP SEQUENCE "orden_numero_seq";

-- Llaves primarias por taller.
ALTER TABLE "dia_cerrado" DROP CONSTRAINT "dia_cerrado_pkey",
ADD CONSTRAINT "dia_cerrado_pkey" PRIMARY KEY ("taller_id", "fecha");
ALTER TABLE "kit_arrastre_taller" DROP CONSTRAINT "kit_arrastre_taller_pkey",
ADD CONSTRAINT "kit_arrastre_taller_pkey" PRIMARY KEY ("taller_id", "ficha_id");

-- Una sola configuración por taller. Si quedó más de una fila, manda la de id fijo que lee
-- la pantalla de configuración; si no está, la última actualizada.
DELETE FROM "configuracion_taller" WHERE "id" <> (
  SELECT "id" FROM "configuracion_taller"
  ORDER BY ("id" = '00000000-0000-4000-8000-0000000c0f1a') DESC, "actualizada_en" DESC
  LIMIT 1
);

-- Únicas globales que pasan a ser por taller.
DROP INDEX "bahia_nombre_key";
DROP INDEX "cliente_telefono_busqueda_key";
DROP INDEX "cliente_usuario_id_key";
DROP INDEX "falla_conocida_marca_modelo_descripcion_key";
DROP INDEX "moto_placa_key";
DROP INDEX "orden_numero_key";
DROP INDEX "paquete_servicio_nombre_key";
DROP INDEX "proveedor_nit_key";
DROP INDEX "repuesto_sku_key";

-- CreateIndex
CREATE INDEX "membresia_taller_id_idx" ON "membresia"("taller_id");
CREATE INDEX "auditoria_taller_id_idx" ON "auditoria"("taller_id");
CREATE INDEX "aviso_mantenimiento_taller_id_idx" ON "aviso_mantenimiento"("taller_id");
CREATE UNIQUE INDEX "bahia_taller_id_nombre_key" ON "bahia"("taller_id", "nombre");
CREATE INDEX "checklist_ingreso_taller_id_idx" ON "checklist_ingreso"("taller_id");
CREATE UNIQUE INDEX "cliente_taller_id_usuario_id_key" ON "cliente"("taller_id", "usuario_id");
CREATE UNIQUE INDEX "cliente_taller_id_telefono_busqueda_key" ON "cliente"("taller_id", "telefono_busqueda");
CREATE UNIQUE INDEX "configuracion_taller_taller_id_key" ON "configuracion_taller"("taller_id");
CREATE INDEX "encuesta_orden_taller_id_idx" ON "encuesta_orden"("taller_id");
CREATE INDEX "evidencia_taller_id_idx" ON "evidencia"("taller_id");
CREATE UNIQUE INDEX "falla_conocida_taller_id_marca_modelo_descripcion_key" ON "falla_conocida"("taller_id", "marca", "modelo", "descripcion");
CREATE INDEX "historial_estado_orden_taller_id_idx" ON "historial_estado_orden"("taller_id");
CREATE INDEX "linea_orden_taller_id_idx" ON "linea_orden"("taller_id");
CREATE UNIQUE INDEX "moto_taller_id_placa_key" ON "moto"("taller_id", "placa");
CREATE INDEX "movimiento_inventario_taller_id_idx" ON "movimiento_inventario"("taller_id");
CREATE INDEX "notificacion_taller_id_idx" ON "notificacion"("taller_id");
CREATE UNIQUE INDEX "orden_taller_id_numero_key" ON "orden"("taller_id", "numero");
CREATE INDEX "outbox_taller_id_idx" ON "outbox"("taller_id");
CREATE INDEX "pago_taller_id_idx" ON "pago"("taller_id");
CREATE INDEX "paquete_repuesto_taller_id_idx" ON "paquete_repuesto"("taller_id");
CREATE UNIQUE INDEX "paquete_servicio_taller_id_nombre_key" ON "paquete_servicio"("taller_id", "nombre");
CREATE INDEX "propuesta_repuesto_taller_id_idx" ON "propuesta_repuesto"("taller_id");
CREATE UNIQUE INDEX "proveedor_taller_id_nit_key" ON "proveedor"("taller_id", "nit");
CREATE UNIQUE INDEX "repuesto_taller_id_sku_key" ON "repuesto"("taller_id", "sku");
CREATE INDEX "repuesto_instalado_taller_id_idx" ON "repuesto_instalado"("taller_id");
CREATE INDEX "reserva_taller_id_idx" ON "reserva"("taller_id");

-- AddForeignKey
ALTER TABLE "membresia" ADD CONSTRAINT "membresia_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "membresia" ADD CONSTRAINT "membresia_taller_id_fkey" FOREIGN KEY ("taller_id") REFERENCES "taller"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "cliente" ADD CONSTRAINT "cliente_taller_id_fkey" FOREIGN KEY ("taller_id") REFERENCES "taller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "moto" ADD CONSTRAINT "moto_taller_id_fkey" FOREIGN KEY ("taller_id") REFERENCES "taller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "bahia" ADD CONSTRAINT "bahia_taller_id_fkey" FOREIGN KEY ("taller_id") REFERENCES "taller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "paquete_servicio" ADD CONSTRAINT "paquete_servicio_taller_id_fkey" FOREIGN KEY ("taller_id") REFERENCES "taller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "paquete_repuesto" ADD CONSTRAINT "paquete_repuesto_taller_id_fkey" FOREIGN KEY ("taller_id") REFERENCES "taller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "reserva" ADD CONSTRAINT "reserva_taller_id_fkey" FOREIGN KEY ("taller_id") REFERENCES "taller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "orden" ADD CONSTRAINT "orden_taller_id_fkey" FOREIGN KEY ("taller_id") REFERENCES "taller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "encuesta_orden" ADD CONSTRAINT "encuesta_orden_taller_id_fkey" FOREIGN KEY ("taller_id") REFERENCES "taller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "checklist_ingreso" ADD CONSTRAINT "checklist_ingreso_taller_id_fkey" FOREIGN KEY ("taller_id") REFERENCES "taller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "linea_orden" ADD CONSTRAINT "linea_orden_taller_id_fkey" FOREIGN KEY ("taller_id") REFERENCES "taller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "propuesta_repuesto" ADD CONSTRAINT "propuesta_repuesto_taller_id_fkey" FOREIGN KEY ("taller_id") REFERENCES "taller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "evidencia" ADD CONSTRAINT "evidencia_taller_id_fkey" FOREIGN KEY ("taller_id") REFERENCES "taller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "repuesto" ADD CONSTRAINT "repuesto_taller_id_fkey" FOREIGN KEY ("taller_id") REFERENCES "taller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "movimiento_inventario" ADD CONSTRAINT "movimiento_inventario_taller_id_fkey" FOREIGN KEY ("taller_id") REFERENCES "taller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "proveedor" ADD CONSTRAINT "proveedor_taller_id_fkey" FOREIGN KEY ("taller_id") REFERENCES "taller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "repuesto_instalado" ADD CONSTRAINT "repuesto_instalado_taller_id_fkey" FOREIGN KEY ("taller_id") REFERENCES "taller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pago" ADD CONSTRAINT "pago_taller_id_fkey" FOREIGN KEY ("taller_id") REFERENCES "taller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "configuracion_taller" ADD CONSTRAINT "configuracion_taller_taller_id_fkey" FOREIGN KEY ("taller_id") REFERENCES "taller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "notificacion" ADD CONSTRAINT "notificacion_taller_id_fkey" FOREIGN KEY ("taller_id") REFERENCES "taller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "outbox" ADD CONSTRAINT "outbox_taller_id_fkey" FOREIGN KEY ("taller_id") REFERENCES "taller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "auditoria" ADD CONSTRAINT "auditoria_taller_id_fkey" FOREIGN KEY ("taller_id") REFERENCES "taller"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "historial_estado_orden" ADD CONSTRAINT "historial_estado_orden_taller_id_fkey" FOREIGN KEY ("taller_id") REFERENCES "taller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "falla_conocida" ADD CONSTRAINT "falla_conocida_taller_id_fkey" FOREIGN KEY ("taller_id") REFERENCES "taller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "aviso_mantenimiento" ADD CONSTRAINT "aviso_mantenimiento_taller_id_fkey" FOREIGN KEY ("taller_id") REFERENCES "taller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "kit_arrastre_taller" ADD CONSTRAINT "kit_arrastre_taller_taller_id_fkey" FOREIGN KEY ("taller_id") REFERENCES "taller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "dia_cerrado" ADD CONSTRAINT "dia_cerrado_taller_id_fkey" FOREIGN KEY ("taller_id") REFERENCES "taller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
