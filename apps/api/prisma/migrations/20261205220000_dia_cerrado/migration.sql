-- Días que el taller no atiende: festivos móviles, vacaciones. Domingos y festivos fijos no se guardan.
CREATE TABLE "dia_cerrado" (
    "fecha" DATE NOT NULL,
    "motivo" VARCHAR(100) NOT NULL,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "dia_cerrado_pkey" PRIMARY KEY ("fecha")
);
