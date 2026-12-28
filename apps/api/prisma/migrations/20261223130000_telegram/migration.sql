ALTER TYPE "Canal" ADD VALUE 'TELEGRAM';

ALTER TABLE usuario
  ADD COLUMN telegram_chat_id text,
  ADD COLUMN telegram_codigo_hash text,
  ADD COLUMN telegram_codigo_vence_en timestamp(3),
  ADD COLUMN telegram_bloqueado_hasta timestamp(3),
  ADD COLUMN telegram_actualizacion integer,
  ADD COLUMN telegram_cambio_en timestamp(3),
  ADD COLUMN telegram_proximo_envio timestamp(3);

CREATE UNIQUE INDEX usuario_telegram_chat_id_key ON usuario (telegram_chat_id);
CREATE UNIQUE INDEX usuario_telegram_codigo_hash_key ON usuario (telegram_codigo_hash);

-- Coordinación del único bot de plataforma entre trabajadores del outbox.
CREATE TABLE telegram_limite (
  id integer PRIMARY KEY CHECK (id = 1),
  proximo_envio timestamp(3) NOT NULL
);
INSERT INTO telegram_limite (id, proximo_envio) VALUES (1, '1970-01-01');
REVOKE ALL ON telegram_limite FROM tallerlab_app;

-- Los avisos de cobro llevan su propia marca de Telegram, para no repetirlos ni frenar el correo.
ALTER TABLE aviso_suscripcion DROP CONSTRAINT aviso_suscripcion_tipo_valido;
ALTER TABLE aviso_suscripcion ADD CONSTRAINT aviso_suscripcion_tipo_valido CHECK (tipo IN (
  'PRUEBA_3_DIAS', 'PRUEBA_1_DIA', 'SOLO_LECTURA',
  'TELEGRAM:PRUEBA_3_DIAS', 'TELEGRAM:PRUEBA_1_DIA', 'TELEGRAM:SOLO_LECTURA'
));
ALTER TABLE aviso_cobro DROP CONSTRAINT aviso_cobro_canal_check;
ALTER TABLE aviso_cobro ADD CONSTRAINT aviso_cobro_canal_check
  CHECK (canal IN ('TALLER', 'PLATAFORMA', 'TELEGRAM'));
