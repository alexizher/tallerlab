CREATE TABLE solicitud_invitado (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 taller_id uuid NOT NULL REFERENCES taller(id) ON DELETE CASCADE,
 email text NOT NULL,
 hash_token text NOT NULL,
 datos jsonb NOT NULL,
 creada_en timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 expira_en timestamp(3) NOT NULL,
 usada_en timestamp(3),
 CONSTRAINT solicitud_invitado_hash_token_key UNIQUE(hash_token)
);
CREATE INDEX solicitud_invitado_taller_id_email_creada_en_idx ON solicitud_invitado(taller_id, email, creada_en);
ALTER TABLE solicitud_invitado ENABLE ROW LEVEL SECURITY;
CREATE POLICY taller_aislado ON solicitud_invitado FOR ALL
 USING (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid)
 WITH CHECK (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid);
ALTER TABLE solicitud_invitado FORCE ROW LEVEL SECURITY;
