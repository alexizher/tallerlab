-- Más carros para sugerir al registrar un vehículo. Marcas, modelos y conteos son inventados.
ALTER TABLE "modelo_moto" ADD COLUMN "otros_cilindrajes" INTEGER[] NOT NULL DEFAULT '{}';
ALTER TABLE "modelo_moto" ADD COLUMN "frecuencia" INTEGER NOT NULL DEFAULT 0;

-- Un modelo que ya estaba conserva su motor y su cilindraje: pudo corregirlo plataforma.
INSERT INTO "modelo_moto"
  ("id", "tipo", "marca", "modelo", "motor", "cilindraje", "otros_cilindrajes", "frecuencia")
SELECT gen_random_uuid(), 'CARRO', d.marca, d.modelo, d.motor::"TipoMotor", d.cilindraje::int,
  d.otros::int[], d.frecuencia
FROM (VALUES
  ('Cordillera', 'Chispa', 'GASOLINA', 995, '{1206}', 900),
  ('Kora', 'Pica', 'GASOLINA', 1248, '{998}', 860),
  ('Ribera', 'Lagos', 'GASOLINA', 1598, '{}', 820),
  ('Cordillera', 'Avena', 'GASOLINA', 1598, '{1400,1498}', 780),
  ('Ribera', 'Senda', 'GASOLINA', 1598, '{}', 740),
  ('Tayrona', 'Halcon', NULL, 2393, '{2755}', 700),
  ('Ribera', 'Paso', 'GASOLINA', 1598, '{}', 660),
  ('Nevada', 'Marcha', 'GASOLINA', 1598, '{}', 620),
  ('Mareva', '2', 'GASOLINA', 1496, '{}', 580),
  ('Cordillera', 'Vela', 'GASOLINA', 1399, '{}', 540),
  ('Ribera', 'Duna', 'GASOLINA', 1598, '{1998}', 500),
  ('Mareva', '3', 'GASOLINA', 1598, '{1998}', 470),
  ('Hidalga', 'Acento', 'GASOLINA', 1400, '{1591}', 440),
  ('Valderrama', 'Gola', 'GASOLINA', 1598, '{}', 410),
  ('Tayrona', 'Corcel', 'GASOLINA', 1798, '{1598}', 380),
  ('Nevada', 'Verso', 'GASOLINA', 1598, '{}', 350),
  ('Cordillera', 'Onice', 'GASOLINA', 999, '{1389}', 330),
  ('Kora', 'Rivera', 'GASOLINA', 1368, '{1248}', 310),
  ('Fragata', 'Festival', 'GASOLINA', 1596, '{}', 290),
  ('Hidalga', 'Tunal', 'GASOLINA', 1999, '{}', 270),
  ('Ribera', 'Kuid', 'GASOLINA', 999, '{}', 250),
  ('Kora', 'Soporte', 'GASOLINA', 1999, '{}', 230),
  ('Tayrona', 'Fortin', NULL, 2694, '{2755}', 210),
  ('Lumbre', 'Suave', 'GASOLINA', 1197, '{}', 190),
  ('Nevada', 'Frontera', 'DIESEL', 2488, '{}', 170),
  ('Valderrama', 'Viaje', 'GASOLINA', 1598, '{}', 150),
  ('Ribera', 'Tango', 'GASOLINA', 1149, '{}', 135),
  ('Cordillera', 'Rastreo', 'GASOLINA', 1199, '{1796}', 120),
  ('Lumbre', 'Vital', 'GASOLINA', 1586, '{}', 105),
  ('Mareva', 'ME-30', 'GASOLINA', 1998, '{}', 90),
  ('Mareva', 'ME-5', 'GASOLINA', 1998, '{2488}', 80),
  ('Ribera', 'Clavel', 'GASOLINA', 1598, '{1390}', 70),
  ('Valderrama', 'Jade', 'GASOLINA', 1395, '{1984}', 60),
  ('Fragata', 'EcoDemo', 'GASOLINA', 1999, '{1498}', 50),
  ('Kora', 'Pica Vibrant', 'GASOLINA', 1248, '{}', 36),
  ('Nevada', 'Kiko', 'GASOLINA', 1598, '{}', 30),
  ('BXD', 'Delfin', 'ELECTRICO', NULL, '{}', 20),
  ('Tayrona', 'Corcel Híbrido', 'HIBRIDO', 1798, '{}', 15)
) AS d(marca, modelo, motor, cilindraje, otros, frecuencia)
ON CONFLICT ("tipo", "marca", "modelo") DO UPDATE SET
  "frecuencia" = EXCLUDED."frecuencia",
  "otros_cilindrajes" = array_remove(
    EXCLUDED."otros_cilindrajes" || EXCLUDED."cilindraje", "modelo_moto"."cilindraje");
