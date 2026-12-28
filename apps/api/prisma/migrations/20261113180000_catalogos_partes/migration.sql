-- Catálogos de partes leídos de los PDF de los fabricantes.
CREATE TABLE "catalogo_partes" (
    "id" UUID NOT NULL,
    "marca" TEXT NOT NULL,
    "modelo" TEXT NOT NULL,
    "archivo" TEXT NOT NULL,
    "importado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "catalogo_partes_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "pieza_catalogo" (
    "id" UUID NOT NULL,
    "orden" INTEGER NOT NULL,
    "catalogo_id" UUID NOT NULL,
    "sistema" TEXT NOT NULL,
    "ref" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "codigo_normal" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL,
    "cantidad" INTEGER NOT NULL,

    CONSTRAINT "pieza_catalogo_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "catalogo_partes_archivo_key" ON "catalogo_partes"("archivo");
CREATE INDEX "catalogo_partes_marca_idx" ON "catalogo_partes"("marca");
CREATE INDEX "pieza_catalogo_catalogo_id_sistema_idx" ON "pieza_catalogo"("catalogo_id", "sistema");
CREATE INDEX "pieza_catalogo_codigo_normal_idx" ON "pieza_catalogo"("codigo_normal");

ALTER TABLE "pieza_catalogo" ADD CONSTRAINT "pieza_catalogo_catalogo_id_fkey" FOREIGN KEY ("catalogo_id") REFERENCES "catalogo_partes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
