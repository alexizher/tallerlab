BEGIN;

CREATE TYPE "ProcedenciaRepuesto" AS ENUM ('INVENTARIO', 'COMPRADO_FUERA', 'TRAIDO_POR_CLIENTE');

ALTER TABLE linea_orden ADD COLUMN procedencia "ProcedenciaRepuesto", ADD COLUMN marca text;
ALTER TABLE propuesta_repuesto
    ADD COLUMN procedencia "ProcedenciaRepuesto", ADD COLUMN marca text,
    ADD COLUMN vida_definida boolean NOT NULL DEFAULT false,
    ADD COLUMN vida_km integer, ADD COLUMN vida_tiempo integer,
    ADD COLUMN vida_unidad text NOT NULL DEFAULT 'DIAS';
ALTER TABLE repuesto_instalado ADD COLUMN procedencia "ProcedenciaRepuesto", ADD COLUMN marca text;

COMMIT;
