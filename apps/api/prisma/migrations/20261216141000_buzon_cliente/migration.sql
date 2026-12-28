CREATE TABLE aviso_cliente (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 taller_id uuid NOT NULL REFERENCES taller(id) ON DELETE CASCADE,
 usuario_id uuid NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
 evento_id uuid NOT NULL,
 tipo text NOT NULL,
 titulo text NOT NULL,
 ruta text NOT NULL,
 creada_en timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT aviso_cliente_taller_id_evento_id_usuario_id_key UNIQUE(taller_id, evento_id, usuario_id)
);
CREATE INDEX aviso_cliente_taller_id_usuario_id_creada_en_idx ON aviso_cliente(taller_id, usuario_id, creada_en);
ALTER TABLE aviso_cliente ENABLE ROW LEVEL SECURITY;
CREATE POLICY taller_aislado ON aviso_cliente FOR ALL
 USING (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid)
 WITH CHECK (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid);
INSERT INTO aviso_cliente(taller_id, usuario_id, evento_id, tipo, titulo, ruta, creada_en)
 SELECT DISTINCT ON(taller_id, COALESCE(evento_id,id), usuario_id)
 taller_id, usuario_id, COALESCE(evento_id,id), tipo, payload->>'titulo', payload->>'ruta', creada_en
 FROM notificacion WHERE enviada_en IS NOT NULL
 AND jsonb_typeof(payload->'titulo') = 'string' AND jsonb_typeof(payload->'ruta') = 'string'
 ORDER BY taller_id, COALESCE(evento_id,id), usuario_id, creada_en DESC;
ALTER TABLE aviso_cliente FORCE ROW LEVEL SECURITY;
