CREATE TABLE plantilla_correo (
    taller_id uuid NOT NULL REFERENCES taller(id) ON DELETE CASCADE,
    clave text NOT NULL,
    asunto text NOT NULL,
    cuerpo text NOT NULL,
    PRIMARY KEY (taller_id, clave)
);

ALTER TABLE plantilla_correo ENABLE ROW LEVEL SECURITY;
ALTER TABLE plantilla_correo FORCE ROW LEVEL SECURITY;
CREATE POLICY taller_aislado ON plantilla_correo FOR ALL
  USING (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid)
  WITH CHECK (taller_id = nullif(current_setting('app.taller_id', true), '')::uuid);
