-- Solicitudes de "Ya soy cliente": solo huellas, para limitar cuántas se piden.
CREATE TABLE telegram_intento (
  id uuid PRIMARY KEY,
  chat_huella text NOT NULL,
  correo_huella text NOT NULL,
  creado_en timestamp(3) NOT NULL
);
CREATE INDEX telegram_intento_chat_huella_creado_en_idx ON telegram_intento (chat_huella, creado_en);
CREATE INDEX telegram_intento_correo_huella_creado_en_idx ON telegram_intento (correo_huella, creado_en);
REVOKE ALL ON telegram_intento FROM tallerlab_app;

ALTER TABLE reserva ADD COLUMN confirmada_en timestamp(3);

-- Con ubicación, el taller aparece en la búsqueda de talleres cercanos del bot.
ALTER TABLE configuracion_taller
  ADD COLUMN latitud double precision,
  ADD COLUMN longitud double precision,
  ADD CONSTRAINT configuracion_taller_ubicacion_valida CHECK (
    (latitud IS NULL AND longitud IS NULL)
    OR (latitud IS NOT NULL AND longitud IS NOT NULL
      AND latitud BETWEEN -90 AND 90 AND longitud BETWEEN -180 AND 180)
  );
