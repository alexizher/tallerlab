ALTER TABLE "configuracion_taller"
  ADD COLUMN "logo_key" TEXT,
  ADD COLUMN "color_primario" TEXT,
  ADD COLUMN "color_secundario" TEXT;

ALTER TABLE "configuracion_taller"
  ADD CONSTRAINT "configuracion_taller_color_primario_hex"
    CHECK ("color_primario" IS NULL OR "color_primario" ~ '^#[0-9A-Fa-f]{6}$'),
  ADD CONSTRAINT "configuracion_taller_color_secundario_hex"
    CHECK ("color_secundario" IS NULL OR "color_secundario" ~ '^#[0-9A-Fa-f]{6}$');
