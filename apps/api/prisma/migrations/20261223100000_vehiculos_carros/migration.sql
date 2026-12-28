-- El taller elige qué vehículos recibe. Los que ya existen siguen recibiendo solo motos.
CREATE TYPE "VehiculosAtendidos" AS ENUM ('MOTOS', 'CARROS', 'AMBOS');
CREATE TYPE "TipoVehiculo" AS ENUM ('MOTO', 'CARRO');

ALTER TABLE "configuracion_taller" ADD COLUMN "vehiculos" "VehiculosAtendidos" NOT NULL DEFAULT 'MOTOS';
ALTER TABLE "registro_pendiente" ADD COLUMN "vehiculos" "VehiculosAtendidos" NOT NULL DEFAULT 'MOTOS';
ALTER TABLE "modelo_moto" ADD COLUMN "tipo" "TipoVehiculo" NOT NULL DEFAULT 'MOTO';

-- Carros para sugerir al registrar. El cilindraje es el nominal: se puede corregir a mano.
INSERT INTO "modelo_moto" ("id", "tipo", "marca", "modelo", "cilindraje") VALUES
  (gen_random_uuid(), 'CARRO', 'Cordillera', 'Chispa GT', 1206),
  (gen_random_uuid(), 'CARRO', 'Cordillera', 'Chispa Base', 995),
  (gen_random_uuid(), 'CARRO', 'Cordillera', 'Avena Plus', 1598),
  (gen_random_uuid(), 'CARRO', 'Cordillera', 'Vela', 1399),
  (gen_random_uuid(), 'CARRO', 'Cordillera', 'Onice Turbo', 999),
  (gen_random_uuid(), 'CARRO', 'Cordillera', 'Rastreo Turbo', 1199),
  (gen_random_uuid(), 'CARRO', 'Ribera', 'Lagos', 1598),
  (gen_random_uuid(), 'CARRO', 'Ribera', 'Senda', 1598),
  (gen_random_uuid(), 'CARRO', 'Ribera', 'Paso', 1598),
  (gen_random_uuid(), 'CARRO', 'Ribera', 'Duna 1.6', 1598),
  (gen_random_uuid(), 'CARRO', 'Ribera', 'Duna 2.0', 1998),
  (gen_random_uuid(), 'CARRO', 'Ribera', 'Kuid', 999),
  (gen_random_uuid(), 'CARRO', 'Ribera', 'Tango 16V', 1149),
  (gen_random_uuid(), 'CARRO', 'Ribera', 'Clavel 1.6', 1598),
  (gen_random_uuid(), 'CARRO', 'Mareva', '2', 1496),
  (gen_random_uuid(), 'CARRO', 'Mareva', '3 2.0', 1998),
  (gen_random_uuid(), 'CARRO', 'Mareva', 'ME-30', 1998),
  (gen_random_uuid(), 'CARRO', 'Mareva', 'ME-5D 2.0', 1998),
  (gen_random_uuid(), 'CARRO', 'Mareva', 'ME-5D 2.5', 2488),
  (gen_random_uuid(), 'CARRO', 'Kora', 'Pica 1.0', 998),
  (gen_random_uuid(), 'CARRO', 'Kora', 'Pica 1.25', 1248),
  (gen_random_uuid(), 'CARRO', 'Kora', 'Rivera 1.4', 1368),
  (gen_random_uuid(), 'CARRO', 'Kora', 'Soporte 2.0', 1999),
  (gen_random_uuid(), 'CARRO', 'Hidalga', 'Gran H10', 1197),
  (gen_random_uuid(), 'CARRO', 'Hidalga', 'Acento 1.6', 1591),
  (gen_random_uuid(), 'CARRO', 'Hidalga', 'Tunal 2.0', 1999),
  (gen_random_uuid(), 'CARRO', 'Nevada', 'Marcha', 1598),
  (gen_random_uuid(), 'CARRO', 'Nevada', 'Verso', 1598),
  (gen_random_uuid(), 'CARRO', 'Nevada', 'Kiko', 1598),
  (gen_random_uuid(), 'CARRO', 'Nevada', 'Tilde 1.8', 1798),
  (gen_random_uuid(), 'CARRO', 'Nevada', 'Frontera 2.5', 2488),
  (gen_random_uuid(), 'CARRO', 'Tayrona', 'Corcel 1.8', 1798),
  (gen_random_uuid(), 'CARRO', 'Tayrona', 'Halcon 2.4', 2393),
  (gen_random_uuid(), 'CARRO', 'Tayrona', 'Halcon 2.8', 2755),
  (gen_random_uuid(), 'CARRO', 'Tayrona', 'Fortin 2.7', 2694),
  (gen_random_uuid(), 'CARRO', 'Valderrama', 'Gola 1.6', 1598),
  (gen_random_uuid(), 'CARRO', 'Valderrama', 'Viaje 1.6', 1598),
  (gen_random_uuid(), 'CARRO', 'Valderrama', 'Jade 1.4', 1395),
  (gen_random_uuid(), 'CARRO', 'Fragata', 'Festival 1.6', 1596),
  (gen_random_uuid(), 'CARRO', 'Fragata', 'EcoDemo 2.0', 1999),
  (gen_random_uuid(), 'CARRO', 'Lumbre', 'Suave 1.2', 1197),
  (gen_random_uuid(), 'CARRO', 'Lumbre', 'Vital 1.6', 1586)
ON CONFLICT ("marca", "modelo") DO NOTHING;
