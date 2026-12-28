-- RLS forzado en cada tabla de negocio: el rol de la aplicación (tallerlab_app) solo ve y
-- escribe filas del taller fijado en app.taller_id. Sin taller fijado no ve nada.
-- FORCE alcanza también al dueño de las tablas si no es superusuario.

ALTER TABLE "aviso_mantenimiento" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "aviso_mantenimiento" FORCE ROW LEVEL SECURITY;
CREATE POLICY taller_aislado ON "aviso_mantenimiento" FOR ALL
  USING (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid)
  WITH CHECK (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid);

ALTER TABLE "bahia" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "bahia" FORCE ROW LEVEL SECURITY;
CREATE POLICY taller_aislado ON "bahia" FOR ALL
  USING (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid)
  WITH CHECK (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid);

ALTER TABLE "checklist_ingreso" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "checklist_ingreso" FORCE ROW LEVEL SECURITY;
CREATE POLICY taller_aislado ON "checklist_ingreso" FOR ALL
  USING (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid)
  WITH CHECK (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid);

ALTER TABLE "cliente" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "cliente" FORCE ROW LEVEL SECURITY;
CREATE POLICY taller_aislado ON "cliente" FOR ALL
  USING (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid)
  WITH CHECK (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid);

ALTER TABLE "configuracion_taller" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "configuracion_taller" FORCE ROW LEVEL SECURITY;
CREATE POLICY taller_aislado ON "configuracion_taller" FOR ALL
  USING (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid)
  WITH CHECK (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid);

ALTER TABLE "dia_cerrado" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "dia_cerrado" FORCE ROW LEVEL SECURITY;
CREATE POLICY taller_aislado ON "dia_cerrado" FOR ALL
  USING (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid)
  WITH CHECK (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid);

ALTER TABLE "encuesta_orden" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "encuesta_orden" FORCE ROW LEVEL SECURITY;
CREATE POLICY taller_aislado ON "encuesta_orden" FOR ALL
  USING (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid)
  WITH CHECK (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid);

ALTER TABLE "evidencia" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "evidencia" FORCE ROW LEVEL SECURITY;
CREATE POLICY taller_aislado ON "evidencia" FOR ALL
  USING (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid)
  WITH CHECK (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid);

ALTER TABLE "falla_conocida" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "falla_conocida" FORCE ROW LEVEL SECURITY;
CREATE POLICY taller_aislado ON "falla_conocida" FOR ALL
  USING (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid)
  WITH CHECK (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid);

ALTER TABLE "historial_estado_orden" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "historial_estado_orden" FORCE ROW LEVEL SECURITY;
CREATE POLICY taller_aislado ON "historial_estado_orden" FOR ALL
  USING (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid)
  WITH CHECK (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid);

ALTER TABLE "kit_arrastre_taller" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "kit_arrastre_taller" FORCE ROW LEVEL SECURITY;
CREATE POLICY taller_aislado ON "kit_arrastre_taller" FOR ALL
  USING (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid)
  WITH CHECK (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid);

ALTER TABLE "linea_orden" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "linea_orden" FORCE ROW LEVEL SECURITY;
CREATE POLICY taller_aislado ON "linea_orden" FOR ALL
  USING (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid)
  WITH CHECK (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid);

ALTER TABLE "moto" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "moto" FORCE ROW LEVEL SECURITY;
CREATE POLICY taller_aislado ON "moto" FOR ALL
  USING (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid)
  WITH CHECK (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid);

ALTER TABLE "movimiento_inventario" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "movimiento_inventario" FORCE ROW LEVEL SECURITY;
CREATE POLICY taller_aislado ON "movimiento_inventario" FOR ALL
  USING (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid)
  WITH CHECK (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid);

ALTER TABLE "orden" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "orden" FORCE ROW LEVEL SECURITY;
CREATE POLICY taller_aislado ON "orden" FOR ALL
  USING (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid)
  WITH CHECK (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid);

ALTER TABLE "pago" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "pago" FORCE ROW LEVEL SECURITY;
CREATE POLICY taller_aislado ON "pago" FOR ALL
  USING (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid)
  WITH CHECK (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid);

ALTER TABLE "paquete_repuesto" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "paquete_repuesto" FORCE ROW LEVEL SECURITY;
CREATE POLICY taller_aislado ON "paquete_repuesto" FOR ALL
  USING (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid)
  WITH CHECK (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid);

ALTER TABLE "paquete_servicio" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "paquete_servicio" FORCE ROW LEVEL SECURITY;
CREATE POLICY taller_aislado ON "paquete_servicio" FOR ALL
  USING (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid)
  WITH CHECK (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid);

ALTER TABLE "propuesta_repuesto" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "propuesta_repuesto" FORCE ROW LEVEL SECURITY;
CREATE POLICY taller_aislado ON "propuesta_repuesto" FOR ALL
  USING (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid)
  WITH CHECK (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid);

ALTER TABLE "proveedor" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "proveedor" FORCE ROW LEVEL SECURITY;
CREATE POLICY taller_aislado ON "proveedor" FOR ALL
  USING (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid)
  WITH CHECK (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid);

ALTER TABLE "repuesto" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "repuesto" FORCE ROW LEVEL SECURITY;
CREATE POLICY taller_aislado ON "repuesto" FOR ALL
  USING (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid)
  WITH CHECK (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid);

ALTER TABLE "repuesto_instalado" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "repuesto_instalado" FORCE ROW LEVEL SECURITY;
CREATE POLICY taller_aislado ON "repuesto_instalado" FOR ALL
  USING (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid)
  WITH CHECK (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid);

ALTER TABLE "reserva" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "reserva" FORCE ROW LEVEL SECURITY;
CREATE POLICY taller_aislado ON "reserva" FOR ALL
  USING (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid)
  WITH CHECK (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid);

-- Enlace público de la moto: antes de saber el taller no hay app.taller_id, así que esta
-- función (con los permisos de su dueño) devuelve solo el taller_id de la moto del token.
CREATE FUNCTION taller_de_enlace(token text) RETURNS uuid
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = public, pg_temp
AS $$
  SELECT taller_id FROM moto WHERE enlace_token = token
$$;

REVOKE ALL ON FUNCTION taller_de_enlace(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION taller_de_enlace(text) TO tallerlab_app;
