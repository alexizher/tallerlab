-- Recepción puede registrar clientes sin correo; el celular los identifica.
ALTER TABLE "usuario" ALTER COLUMN "email" DROP NOT NULL;
