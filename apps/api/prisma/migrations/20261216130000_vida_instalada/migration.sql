ALTER TABLE linea_orden
  ADD COLUMN vida_definida boolean NOT NULL DEFAULT false,
  ADD COLUMN vida_km integer CHECK (vida_km > 0),
  ADD COLUMN vida_tiempo integer CHECK (vida_tiempo > 0),
  ADD COLUMN vida_unidad text NOT NULL DEFAULT 'DIAS' CHECK (vida_unidad IN ('DIAS', 'MESES', 'ANIOS'));
ALTER TABLE repuesto_instalado
  ADD COLUMN vida_km integer CHECK (vida_km > 0),
  ADD COLUMN vida_dias integer CHECK (vida_dias > 0),
  ADD COLUMN vida_tiempo integer CHECK (vida_tiempo > 0),
  ADD COLUMN vida_unidad text NOT NULL DEFAULT 'DIAS' CHECK (vida_unidad IN ('DIAS', 'MESES', 'ANIOS'));
UPDATE repuesto_instalado i SET vida_km = r.vida_km, vida_dias = r.vida_dias, vida_tiempo = r.vida_dias FROM repuesto r WHERE r.id = i.repuesto_id;
