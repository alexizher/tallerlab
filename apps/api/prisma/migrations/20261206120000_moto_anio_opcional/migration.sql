-- La moto se puede registrar al reservar sin el año; recepción lo completa.
ALTER TABLE "moto" ALTER COLUMN "anio" DROP NOT NULL;
