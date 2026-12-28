ALTER TABLE repuesto_instalado ADD COLUMN descripcion text;
UPDATE repuesto_instalado i SET descripcion = r.nombre FROM repuesto r WHERE r.id = i.repuesto_id;
ALTER TABLE repuesto_instalado ALTER COLUMN repuesto_id DROP NOT NULL;
ALTER TABLE repuesto_instalado ADD CONSTRAINT instalado_identificable CHECK (repuesto_id IS NOT NULL OR nullif(trim(descripcion), '') IS NOT NULL);
