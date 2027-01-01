export const VISTAS_DE_FICHA = ['mano', 'torques', 'revision', 'kit', 'mas'] as const;
export type VistaDeFicha = (typeof VISTAS_DE_FICHA)[number];

export interface UbicacionFicha {
  /** Identificador del modelo, cuando se escoge en el buscador. */
  readonly ficha?: string;
  /** Orden desde la que se abre: de ella salen la moto y su kilometraje. */
  readonly orden?: string;
  readonly vista: VistaDeFicha;
}

export function leerUbicacion(parametros: { get(nombre: string): string | null }): UbicacionFicha {
  const ficha = parametros.get('ficha');
  const orden = parametros.get('orden');
  const vista = VISTAS_DE_FICHA.find((v) => v === parametros.get('vista')) ?? 'mano';
  return { ...(ficha && { ficha }), ...(orden && { orden }), vista };
}

export function direccionDeFicha({ ficha, orden, vista }: Partial<UbicacionFicha>): string {
  const parametros = new URLSearchParams();
  if (orden) parametros.set('orden', orden);
  if (ficha) parametros.set('ficha', ficha);
  if (vista && vista !== 'mano') parametros.set('vista', vista);
  return parametros.size > 0 ? `/taller/fichas?${parametros}` : '/taller/fichas';
}
