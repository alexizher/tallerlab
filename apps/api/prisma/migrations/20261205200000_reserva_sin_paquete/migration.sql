-- Reserva de revisión: el cliente no sabe qué tiene la moto y reserva sin paquete.
ALTER TABLE "reserva" ALTER COLUMN "paquete_id" DROP NOT NULL;
ALTER TABLE "reserva" ADD COLUMN "motivo" VARCHAR(500);
