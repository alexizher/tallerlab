CREATE TYPE "TipoMotor" AS ENUM ('GASOLINA', 'DIESEL', 'HIBRIDO', 'ELECTRICO');

-- Los vehículos ya registrados quedan sin motor: nadie lo ha preguntado.
ALTER TABLE "moto" ADD COLUMN "motor" "TipoMotor";
ALTER TABLE "moto" ALTER COLUMN "cilindraje" DROP NOT NULL;
ALTER TABLE "moto" ADD CONSTRAINT "moto_motor_cilindraje_check"
  CHECK (("motor" IS NOT DISTINCT FROM 'ELECTRICO') = ("cilindraje" IS NULL));

ALTER TABLE "modelo_moto" ADD COLUMN "motor" "TipoMotor";
ALTER TABLE "modelo_moto" ALTER COLUMN "cilindraje" DROP NOT NULL;
ALTER TABLE "modelo_moto" ADD CONSTRAINT "modelo_moto_motor_cilindraje_check"
  CHECK (("motor" IS NOT DISTINCT FROM 'ELECTRICO') = ("cilindraje" IS NULL));

-- Motor de los modelos de fábrica. La Frontera 2.5 se vende a gasolina y diésel: queda sin dato.
UPDATE "modelo_moto" SET "motor" = 'GASOLINA' WHERE "tipo" = 'MOTO';
UPDATE "modelo_moto" SET "motor" = 'DIESEL'
WHERE "tipo" = 'CARRO' AND "marca" = 'Tayrona' AND "modelo" IN ('Halcon 2.4', 'Halcon 2.8');
UPDATE "modelo_moto" SET "motor" = 'GASOLINA'
WHERE "tipo" = 'CARRO' AND ("marca", "modelo") IN (
  ('Cordillera', 'Chispa GT'),
  ('Cordillera', 'Chispa Base'),
  ('Cordillera', 'Avena Plus'),
  ('Cordillera', 'Vela'),
  ('Cordillera', 'Onice Turbo'),
  ('Cordillera', 'Rastreo Turbo'),
  ('Ribera', 'Lagos'),
  ('Ribera', 'Senda'),
  ('Ribera', 'Paso'),
  ('Ribera', 'Duna 1.6'),
  ('Ribera', 'Duna 2.0'),
  ('Ribera', 'Kuid'),
  ('Ribera', 'Tango 16V'),
  ('Ribera', 'Clavel 1.6'),
  ('Mareva', '2'),
  ('Mareva', '3 2.0'),
  ('Mareva', 'ME-30'),
  ('Mareva', 'ME-5D 2.0'),
  ('Mareva', 'ME-5D 2.5'),
  ('Kora', 'Pica 1.0'),
  ('Kora', 'Pica 1.25'),
  ('Kora', 'Rivera 1.4'),
  ('Kora', 'Soporte 2.0'),
  ('Hidalga', 'Gran H10'),
  ('Hidalga', 'Acento 1.6'),
  ('Hidalga', 'Tunal 2.0'),
  ('Nevada', 'Marcha'),
  ('Nevada', 'Verso'),
  ('Nevada', 'Kiko'),
  ('Nevada', 'Tilde 1.8'),
  ('Tayrona', 'Corcel 1.8'),
  ('Tayrona', 'Fortin 2.7'),
  ('Valderrama', 'Gola 1.6'),
  ('Valderrama', 'Viaje 1.6'),
  ('Valderrama', 'Jade 1.4'),
  ('Fragata', 'Festival 1.6'),
  ('Fragata', 'EcoDemo 2.0'),
  ('Lumbre', 'Suave 1.2'),
  ('Lumbre', 'Vital 1.6')
);

INSERT INTO "modelo_moto" ("id", "tipo", "marca", "modelo", "motor", "cilindraje") VALUES
  (gen_random_uuid(), 'CARRO', 'BXD', 'Delfin Mini', 'ELECTRICO', NULL),
  (gen_random_uuid(), 'CARRO', 'BXD', 'Delfin', 'ELECTRICO', NULL),
  (gen_random_uuid(), 'CARRO', 'BXD', 'Yuca Plus', 'ELECTRICO', NULL),
  (gen_random_uuid(), 'CARRO', 'BXD', 'Sello', 'ELECTRICO', NULL),
  (gen_random_uuid(), 'CARRO', 'Ribera', 'Kuid Eléctrico', 'ELECTRICO', NULL),
  (gen_random_uuid(), 'CARRO', 'Ribera', 'Meseta Eléctrico', 'ELECTRICO', NULL),
  (gen_random_uuid(), 'CARRO', 'Volcan', 'VX30', 'ELECTRICO', NULL),
  (gen_random_uuid(), 'CARRO', 'Kora', 'KV6', 'ELECTRICO', NULL),
  (gen_random_uuid(), 'CARRO', 'Nevada', 'Hoja', 'ELECTRICO', NULL),
  (gen_random_uuid(), 'CARRO', 'Tensor', 'Modelo T3', 'ELECTRICO', NULL),
  (gen_random_uuid(), 'CARRO', 'Tensor', 'Modelo TY', 'ELECTRICO', NULL),
  (gen_random_uuid(), 'CARRO', 'BXD', 'Canto Plus Mixto', 'HIBRIDO', 1498),
  (gen_random_uuid(), 'CARRO', 'Tayrona', 'Corcel Híbrido', 'HIBRIDO', 1798),
  (gen_random_uuid(), 'CARRO', 'Tayrona', 'Corcel Cruce Híbrido', 'HIBRIDO', 1798),
  (gen_random_uuid(), 'CARRO', 'Tayrona', 'RVT4 Híbrido', 'HIBRIDO', 2487),
  (gen_random_uuid(), 'CARRO', 'Kora', 'Nira', 'HIBRIDO', 1580),
  (gen_random_uuid(), 'CARRO', 'Kora', 'Soporte Híbrido', 'HIBRIDO', 1598),
  (gen_random_uuid(), 'CARRO', 'Hidalga', 'Tunal Híbrido', 'HIBRIDO', 1598),
  (gen_random_uuid(), 'CARRO', 'Fragata', 'Escapada Híbrido', 'HIBRIDO', 2488),
  (gen_random_uuid(), 'CARRO', 'Fragata', 'Mavera Híbrido', 'HIBRIDO', 2488),
  (gen_random_uuid(), 'CARRO', 'Lumbre', 'Suave Híbrido', 'HIBRIDO', 1197),
  (gen_random_uuid(), 'MOTO', 'Soco Demo', 'SD Max', 'ELECTRICO', NULL),
  (gen_random_uuid(), 'MOTO', 'NIO-T', 'NTi GT', 'ELECTRICO', NULL)
ON CONFLICT ("tipo", "marca", "modelo") DO NOTHING;
