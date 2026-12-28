ALTER TABLE "taller" ADD COLUMN "precio_mensual_especial_cop" INTEGER
  CHECK ("precio_mensual_especial_cop" > 0);
