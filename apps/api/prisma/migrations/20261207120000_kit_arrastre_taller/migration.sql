-- Kit de arrastre que el taller corrige o completa por modelo.
CREATE TABLE "kit_arrastre_taller" (
    "ficha_id" TEXT NOT NULL,
    "paso" VARCHAR(8),
    "eslabones" INTEGER,
    "pinon" INTEGER,
    "corona" INTEGER,
    "actualizado_en" TIMESTAMP(3) NOT NULL,
    "actualizado_por_id" UUID NOT NULL,

    CONSTRAINT "kit_arrastre_taller_pkey" PRIMARY KEY ("ficha_id")
);
