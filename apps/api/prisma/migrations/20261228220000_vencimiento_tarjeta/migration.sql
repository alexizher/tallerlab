-- Mes en que vence la tarjeta guardada (AAAA-MM). Los perfiles anteriores no lo tienen.
ALTER TABLE "perfil_cobro" ADD COLUMN "tarjeta_vence" VARCHAR(7);
