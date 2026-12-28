-- El acceso de un empleado se controla en su membresía. Conserva el estado global
-- de cuentas que ya estaban desactivadas antes de este cambio.
ALTER TABLE "membresia" ADD COLUMN "activo" BOOLEAN NOT NULL DEFAULT true;
