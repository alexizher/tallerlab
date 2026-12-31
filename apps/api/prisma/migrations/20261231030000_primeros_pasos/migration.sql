-- El celular del taller se pide al registrarse: sin él, el cliente no tiene a quién escribirle.
ALTER TABLE "registro_pendiente" ADD COLUMN "whatsapp" TEXT;

-- Primeros pasos que la administración descartó.
ALTER TABLE "configuracion_taller" ADD COLUMN "pasos_omitidos" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- Un taller que ya recibió vehículos no es nuevo: no se le muestran los primeros pasos.
UPDATE "configuracion_taller" c
SET "pasos_omitidos" = ARRAY['MOTO', 'ENLACE', 'HORARIO', 'SERVICIOS', 'PAGO', 'EQUIPO']
WHERE EXISTS (SELECT 1 FROM "orden" o WHERE o."taller_id" = c."taller_id");
