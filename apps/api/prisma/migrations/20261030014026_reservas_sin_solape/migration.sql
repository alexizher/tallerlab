-- Dos reservas activas no pueden ocupar la misma bahía en horas que se cruzan.
-- Lo garantiza la base de datos, también cuando dos personas reservan a la vez.
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE "reserva"
  ADD CONSTRAINT "reserva_bahia_sin_solape"
  EXCLUDE USING gist ("bahia_id" WITH =, tsrange("inicio", "fin") WITH &&)
  WHERE ("estado" = 'ACTIVA');

-- Una moto tiene como máximo una reserva activa.
CREATE UNIQUE INDEX "reserva_moto_activa_unica" ON "reserva" ("moto_id") WHERE ("estado" = 'ACTIVA');

ALTER TABLE "reserva" ADD CONSTRAINT "reserva_fin_despues_de_inicio" CHECK ("fin" > "inicio");
