ALTER TABLE cliente ADD COLUMN avisos_vistos_en timestamp(3);
CREATE INDEX notificacion_taller_usuario_fecha ON notificacion(taller_id, usuario_id, creada_en);
