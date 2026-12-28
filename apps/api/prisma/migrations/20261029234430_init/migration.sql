-- CreateEnum
CREATE TYPE "Rol" AS ENUM ('ADMIN', 'RECEPCION', 'MECANICO', 'CLIENTE');

-- CreateEnum
CREATE TYPE "EstadoReserva" AS ENUM ('ACTIVA', 'CUMPLIDA', 'CANCELADA');

-- CreateEnum
CREATE TYPE "EstadoOrden" AS ENUM ('RESERVADA', 'RECIBIDA', 'EN_DIAGNOSTICO', 'EN_REPARACION', 'ESPERANDO_APROBACION', 'ESPERANDO_REPUESTO', 'CONTROL_CALIDAD', 'LISTA_PARA_ENTREGA', 'PAGADA', 'ENTREGADA', 'CANCELADA');

-- CreateEnum
CREATE TYPE "TipoLinea" AS ENUM ('MANO_OBRA', 'REPUESTO');

-- CreateEnum
CREATE TYPE "OrigenLinea" AS ENUM ('PAQUETE', 'ADICIONAL');

-- CreateEnum
CREATE TYPE "EstadoPropuesta" AS ENUM ('PENDIENTE', 'APROBADA', 'RECHAZADA');

-- CreateEnum
CREATE TYPE "TipoMovimiento" AS ENUM ('ENTRADA', 'SALIDA', 'AJUSTE');

-- CreateEnum
CREATE TYPE "MetodoPago" AS ENUM ('BREB', 'EFECTIVO', 'OTRO');

-- CreateEnum
CREATE TYPE "Canal" AS ENUM ('PUSH', 'CORREO', 'WHATSAPP');

-- CreateTable
CREATE TABLE "usuario" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "rol" "Rol" NOT NULL,
    "hash_password" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "usuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cliente" (
    "id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "documento_cifrado" TEXT,
    "telefono_cifrado" TEXT,
    "acepta_tratamiento_datos_en" TIMESTAMP(3) NOT NULL,
    "ultimo_mensaje_whatsapp_en" TIMESTAMP(3),

    CONSTRAINT "cliente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "moto" (
    "id" UUID NOT NULL,
    "cliente_id" UUID NOT NULL,
    "placa" TEXT NOT NULL,
    "marca" TEXT NOT NULL,
    "modelo" TEXT NOT NULL,
    "anio" INTEGER NOT NULL,
    "cilindraje" INTEGER NOT NULL,
    "km_actual" INTEGER NOT NULL,
    "km_actual_en" TIMESTAMP(3) NOT NULL,
    "km_diario" DECIMAL(8,2),
    "vence_soat" DATE,
    "vence_tecnomecanica" DATE,

    CONSTRAINT "moto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bahia" (
    "id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "activa" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "bahia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "paquete_servicio" (
    "id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT,
    "precio_mano_obra" DECIMAL(12,2) NOT NULL,
    "minutos_estimados" INTEGER NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "paquete_servicio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "paquete_repuesto" (
    "paquete_id" UUID NOT NULL,
    "repuesto_id" UUID NOT NULL,
    "cantidad" DECIMAL(10,2) NOT NULL,

    CONSTRAINT "paquete_repuesto_pkey" PRIMARY KEY ("paquete_id","repuesto_id")
);

-- CreateTable
CREATE TABLE "reserva" (
    "id" UUID NOT NULL,
    "moto_id" UUID NOT NULL,
    "paquete_id" UUID NOT NULL,
    "bahia_id" UUID NOT NULL,
    "inicio" TIMESTAMP(3) NOT NULL,
    "fin" TIMESTAMP(3) NOT NULL,
    "estado" "EstadoReserva" NOT NULL DEFAULT 'ACTIVA',
    "creada_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reserva_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orden" (
    "id" UUID NOT NULL,
    "reserva_id" UUID,
    "moto_id" UUID NOT NULL,
    "mecanico_id" UUID,
    "estado" "EstadoOrden" NOT NULL,
    "km_ingreso" INTEGER NOT NULL,
    "gasolina_ingreso" INTEGER NOT NULL,
    "firma_ingreso_key" TEXT NOT NULL,
    "firma_entrega_key" TEXT,
    "total" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 0,
    "creada_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizada_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "orden_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "checklist_ingreso" (
    "id" UUID NOT NULL,
    "orden_id" UUID NOT NULL,
    "item" TEXT NOT NULL,
    "estado" TEXT NOT NULL,
    "foto_key" TEXT,

    CONSTRAINT "checklist_ingreso_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "linea_orden" (
    "id" UUID NOT NULL,
    "orden_id" UUID NOT NULL,
    "tipo" "TipoLinea" NOT NULL,
    "repuesto_id" UUID,
    "descripcion" TEXT NOT NULL,
    "cantidad" DECIMAL(10,2) NOT NULL,
    "precio_unitario" DECIMAL(12,2) NOT NULL,
    "origen" "OrigenLinea" NOT NULL,

    CONSTRAINT "linea_orden_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "propuesta_repuesto" (
    "id" UUID NOT NULL,
    "orden_id" UUID NOT NULL,
    "repuesto_id" UUID,
    "descripcion" TEXT NOT NULL,
    "cantidad" DECIMAL(10,2) NOT NULL,
    "precio_unitario" DECIMAL(12,2) NOT NULL,
    "motivo" TEXT NOT NULL,
    "estado" "EstadoPropuesta" NOT NULL DEFAULT 'PENDIENTE',
    "resuelta_en" TIMESTAMP(3),
    "resuelta_por" UUID,
    "creada_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "propuesta_repuesto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evidencia" (
    "id" UUID NOT NULL,
    "propuesta_id" UUID,
    "orden_id" UUID NOT NULL,
    "key_r2" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "bytes" INTEGER NOT NULL,
    "creada_por" UUID NOT NULL,
    "creada_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "evidencia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "repuesto" (
    "id" UUID NOT NULL,
    "sku" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "marca" TEXT,
    "costo_promedio" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "precio_venta" DECIMAL(12,2) NOT NULL,
    "stock" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "stock_minimo" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "vida_km" INTEGER,
    "vida_dias" INTEGER,

    CONSTRAINT "repuesto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "movimiento_inventario" (
    "id" UUID NOT NULL,
    "repuesto_id" UUID NOT NULL,
    "tipo" "TipoMovimiento" NOT NULL,
    "cantidad" DECIMAL(10,2) NOT NULL,
    "costo_unitario" DECIMAL(12,2) NOT NULL,
    "orden_id" UUID,
    "proveedor_id" UUID,
    "usuario_id" UUID NOT NULL,
    "motivo" TEXT NOT NULL,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "movimiento_inventario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proveedor" (
    "id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "nit" TEXT,
    "telefono" TEXT,

    CONSTRAINT "proveedor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "repuesto_instalado" (
    "id" UUID NOT NULL,
    "moto_id" UUID NOT NULL,
    "repuesto_id" UUID NOT NULL,
    "orden_id" UUID NOT NULL,
    "km_instalacion" INTEGER NOT NULL,
    "instalado_en" TIMESTAMP(3) NOT NULL,
    "garantia_hasta" DATE,
    "reemplazado_en" TIMESTAMP(3),

    CONSTRAINT "repuesto_instalado_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pago" (
    "id" UUID NOT NULL,
    "orden_id" UUID NOT NULL,
    "valor" DECIMAL(12,2) NOT NULL,
    "metodo" "MetodoPago" NOT NULL,
    "comprobante_key" TEXT,
    "registrado_por" UUID NOT NULL,
    "registrado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pago_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "configuracion_taller" (
    "id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "nit" TEXT,
    "llave_breb" TEXT,
    "qr_breb_key" TEXT,
    "banco" TEXT,

    CONSTRAINT "configuracion_taller_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notificacion" (
    "id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "canal" "Canal" NOT NULL,
    "tipo" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "enviada_en" TIMESTAMP(3),
    "error" TEXT,
    "creada_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notificacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "suscripcion_push" (
    "id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,

    CONSTRAINT "suscripcion_push_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outbox" (
    "id" UUID NOT NULL,
    "tipo" TEXT NOT NULL,
    "agregado_id" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "ocurrido_en" TIMESTAMP(3) NOT NULL,
    "procesado_en" TIMESTAMP(3),
    "intentos" INTEGER NOT NULL DEFAULT 0,
    "ultimo_error" TEXT,
    "fallido_en" TIMESTAMP(3),

    CONSTRAINT "outbox_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evento_procesado" (
    "evento_id" UUID NOT NULL,
    "suscriptor" TEXT NOT NULL,
    "procesado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "evento_procesado_pkey" PRIMARY KEY ("evento_id","suscriptor")
);

-- CreateTable
CREATE TABLE "auditoria" (
    "id" UUID NOT NULL,
    "usuario_id" UUID,
    "accion" TEXT NOT NULL,
    "entidad" TEXT NOT NULL,
    "entidad_id" TEXT,
    "datos" JSONB,
    "ip" TEXT,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auditoria_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "usuario_email_key" ON "usuario"("email");

-- CreateIndex
CREATE UNIQUE INDEX "cliente_usuario_id_key" ON "cliente"("usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "moto_placa_key" ON "moto"("placa");

-- CreateIndex
CREATE INDEX "moto_cliente_id_idx" ON "moto"("cliente_id");

-- CreateIndex
CREATE UNIQUE INDEX "bahia_nombre_key" ON "bahia"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "paquete_servicio_nombre_key" ON "paquete_servicio"("nombre");

-- CreateIndex
CREATE INDEX "reserva_bahia_id_inicio_idx" ON "reserva"("bahia_id", "inicio");

-- CreateIndex
CREATE UNIQUE INDEX "orden_reserva_id_key" ON "orden"("reserva_id");

-- CreateIndex
CREATE INDEX "orden_estado_idx" ON "orden"("estado");

-- CreateIndex
CREATE INDEX "orden_moto_id_idx" ON "orden"("moto_id");

-- CreateIndex
CREATE INDEX "linea_orden_orden_id_idx" ON "linea_orden"("orden_id");

-- CreateIndex
CREATE INDEX "propuesta_repuesto_orden_id_idx" ON "propuesta_repuesto"("orden_id");

-- CreateIndex
CREATE UNIQUE INDEX "repuesto_sku_key" ON "repuesto"("sku");

-- CreateIndex
CREATE INDEX "movimiento_inventario_repuesto_id_creado_en_idx" ON "movimiento_inventario"("repuesto_id", "creado_en");

-- CreateIndex
CREATE UNIQUE INDEX "proveedor_nit_key" ON "proveedor"("nit");

-- CreateIndex
CREATE INDEX "repuesto_instalado_moto_id_idx" ON "repuesto_instalado"("moto_id");

-- CreateIndex
CREATE INDEX "notificacion_usuario_id_creada_en_idx" ON "notificacion"("usuario_id", "creada_en");

-- CreateIndex
CREATE UNIQUE INDEX "suscripcion_push_endpoint_key" ON "suscripcion_push"("endpoint");

-- CreateIndex
CREATE INDEX "outbox_procesado_en_fallido_en_ocurrido_en_idx" ON "outbox"("procesado_en", "fallido_en", "ocurrido_en");

-- CreateIndex
CREATE INDEX "auditoria_entidad_entidad_id_idx" ON "auditoria"("entidad", "entidad_id");

-- AddForeignKey
ALTER TABLE "cliente" ADD CONSTRAINT "cliente_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moto" ADD CONSTRAINT "moto_cliente_id_fkey" FOREIGN KEY ("cliente_id") REFERENCES "cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paquete_repuesto" ADD CONSTRAINT "paquete_repuesto_paquete_id_fkey" FOREIGN KEY ("paquete_id") REFERENCES "paquete_servicio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paquete_repuesto" ADD CONSTRAINT "paquete_repuesto_repuesto_id_fkey" FOREIGN KEY ("repuesto_id") REFERENCES "repuesto"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reserva" ADD CONSTRAINT "reserva_moto_id_fkey" FOREIGN KEY ("moto_id") REFERENCES "moto"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reserva" ADD CONSTRAINT "reserva_paquete_id_fkey" FOREIGN KEY ("paquete_id") REFERENCES "paquete_servicio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reserva" ADD CONSTRAINT "reserva_bahia_id_fkey" FOREIGN KEY ("bahia_id") REFERENCES "bahia"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orden" ADD CONSTRAINT "orden_reserva_id_fkey" FOREIGN KEY ("reserva_id") REFERENCES "reserva"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orden" ADD CONSTRAINT "orden_moto_id_fkey" FOREIGN KEY ("moto_id") REFERENCES "moto"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orden" ADD CONSTRAINT "orden_mecanico_id_fkey" FOREIGN KEY ("mecanico_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "checklist_ingreso" ADD CONSTRAINT "checklist_ingreso_orden_id_fkey" FOREIGN KEY ("orden_id") REFERENCES "orden"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "linea_orden" ADD CONSTRAINT "linea_orden_orden_id_fkey" FOREIGN KEY ("orden_id") REFERENCES "orden"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "linea_orden" ADD CONSTRAINT "linea_orden_repuesto_id_fkey" FOREIGN KEY ("repuesto_id") REFERENCES "repuesto"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "propuesta_repuesto" ADD CONSTRAINT "propuesta_repuesto_orden_id_fkey" FOREIGN KEY ("orden_id") REFERENCES "orden"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "propuesta_repuesto" ADD CONSTRAINT "propuesta_repuesto_repuesto_id_fkey" FOREIGN KEY ("repuesto_id") REFERENCES "repuesto"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidencia" ADD CONSTRAINT "evidencia_propuesta_id_fkey" FOREIGN KEY ("propuesta_id") REFERENCES "propuesta_repuesto"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidencia" ADD CONSTRAINT "evidencia_orden_id_fkey" FOREIGN KEY ("orden_id") REFERENCES "orden"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimiento_inventario" ADD CONSTRAINT "movimiento_inventario_repuesto_id_fkey" FOREIGN KEY ("repuesto_id") REFERENCES "repuesto"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimiento_inventario" ADD CONSTRAINT "movimiento_inventario_orden_id_fkey" FOREIGN KEY ("orden_id") REFERENCES "orden"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimiento_inventario" ADD CONSTRAINT "movimiento_inventario_proveedor_id_fkey" FOREIGN KEY ("proveedor_id") REFERENCES "proveedor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimiento_inventario" ADD CONSTRAINT "movimiento_inventario_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "repuesto_instalado" ADD CONSTRAINT "repuesto_instalado_moto_id_fkey" FOREIGN KEY ("moto_id") REFERENCES "moto"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "repuesto_instalado" ADD CONSTRAINT "repuesto_instalado_repuesto_id_fkey" FOREIGN KEY ("repuesto_id") REFERENCES "repuesto"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "repuesto_instalado" ADD CONSTRAINT "repuesto_instalado_orden_id_fkey" FOREIGN KEY ("orden_id") REFERENCES "orden"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pago" ADD CONSTRAINT "pago_orden_id_fkey" FOREIGN KEY ("orden_id") REFERENCES "orden"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pago" ADD CONSTRAINT "pago_registrado_por_fkey" FOREIGN KEY ("registrado_por") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notificacion" ADD CONSTRAINT "notificacion_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "suscripcion_push" ADD CONSTRAINT "suscripcion_push_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auditoria" ADD CONSTRAINT "auditoria_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
