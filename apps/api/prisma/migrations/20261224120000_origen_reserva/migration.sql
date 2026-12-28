CREATE TYPE "OrigenReserva" AS ENUM ('WEB', 'TELEGRAM');

ALTER TABLE "reserva" ADD COLUMN "origen" "OrigenReserva" NOT NULL DEFAULT 'WEB';
