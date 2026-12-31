ALTER TABLE "aviso_cobro" DROP CONSTRAINT "aviso_cobro_tipo_check";
ALTER TABLE "aviso_cobro" ADD CONSTRAINT "aviso_cobro_tipo_check"
  CHECK ("tipo" IN ('FALLO', 'PENDIENTE', 'ABANDONADO', 'APROBADO'));
