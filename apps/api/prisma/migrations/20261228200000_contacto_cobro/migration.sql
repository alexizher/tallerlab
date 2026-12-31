-- Dirección y teléfonos de quien paga, en un JSON cifrado. Los perfiles anteriores no lo tienen.
ALTER TABLE "perfil_cobro" ADD COLUMN "contacto_cifrado" TEXT;
