-- Las órdenes creadas antes del historial arrancan su línea de tiempo con su
-- estado actual en la fecha de creación.
INSERT INTO "historial_estado_orden" ("id", "orden_id", "de", "a", "en")
SELECT gen_random_uuid(), o."id", NULL, o."estado", o."creada_en"
FROM "orden" o
WHERE NOT EXISTS (SELECT 1 FROM "historial_estado_orden" h WHERE h."orden_id" = o."id");
