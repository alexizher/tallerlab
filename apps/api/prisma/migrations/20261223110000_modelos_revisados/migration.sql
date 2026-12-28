-- Una moto y un carro de la misma marca pueden llamarse igual.
DROP INDEX "modelo_moto_marca_modelo_key";
CREATE UNIQUE INDEX "modelo_moto_tipo_marca_modelo_key" ON "modelo_moto"("tipo", "marca", "modelo");

-- Tabla de plataforma: sin taller_id ni RLS. El rol de la aplicación no la usa.
CREATE TABLE "modelo_revisado" (
    "tipo" "TipoVehiculo" NOT NULL,
    "marca" TEXT NOT NULL,
    "modelo" TEXT NOT NULL,

    CONSTRAINT "modelo_revisado_pkey" PRIMARY KEY ("tipo", "marca", "modelo")
);

REVOKE ALL ON "modelo_revisado" FROM tallerlab_app;
