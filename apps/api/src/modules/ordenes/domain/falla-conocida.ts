/** Marca o modelo en minúscula y con espacios simples, para que "KMAX" y "kmax " sean el mismo. */
export function normalizarModelo(texto: string): string {
  return texto.trim().replace(/\s+/g, ' ').toLowerCase();
}

export interface ModeloMoto {
  readonly marca: string;
  readonly modelo: string;
}

export function modeloNormalizado(moto: ModeloMoto): ModeloMoto {
  return { marca: normalizarModelo(moto.marca), modelo: normalizarModelo(moto.modelo) };
}
