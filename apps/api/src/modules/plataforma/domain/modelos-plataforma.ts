import type {
  AgregarModelo,
  GuardarModelo,
  ModeloEscrito,
  ModelosPanel,
} from '@tallerlab/contracts';

export type ResultadoModelo = 'OK' | 'NO_EXISTE' | 'REPETIDO';

/** Modelos que se sugieren a todos los talleres y los que ellos escribieron a mano. */
export interface ModelosPlataforma {
  panel(): Promise<ModelosPanel>;
  /** Con `origen` aprueba un pendiente; si el modelo ya estaba, solo retira el pendiente. */
  agregar(modelo: AgregarModelo, usuarioId: string): Promise<ResultadoModelo>;
  corregir(id: string, modelo: GuardarModelo, usuarioId: string): Promise<ResultadoModelo>;
  quitar(id: string, usuarioId: string): Promise<ResultadoModelo>;
  descartar(escrito: ModeloEscrito, usuarioId: string): Promise<void>;
}

export const MODELOS_PLATAFORMA = Symbol('ModelosPlataforma');
