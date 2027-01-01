/** Lo escribe apps/web/scripts/generar-dibujos-3d.py junto con public/dibujos: no se edita a mano. */
export const LIENZO_MOTO = { ancho: 400, alto: 263 } as const;

/** Dónde queda cada punto de apriete en el dibujo. */
export const PUNTOS_MOTO = {
  bujia: { x: 191, y: 102 },
  culata: { x: 200, y: 98 },
  ejeDelantero: { x: 83, y: 200 },
  volante: { x: 212, y: 171 },
  drenaje: { x: 220, y: 200 },
  corona: { x: 355, y: 148 },
  ejeTrasero: { x: 346, y: 173 },
} as const;
