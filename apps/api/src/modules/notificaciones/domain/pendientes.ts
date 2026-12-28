import type { Mensaje } from './mensajes.js';
import type { ResumenPendientes } from '@tallerlab/contracts';
export interface PendientesRepositorio {
  registrar(datos: {
    usuarioId: string;
    eventoId: string;
    tipo: string;
    mensaje: Mensaje;
  }): Promise<void>;
  listar(usuarioId: string, ahora: Date): Promise<ResumenPendientes | null>;
  leer(usuarioId: string, hasta: Date): Promise<void>;
}
export const PENDIENTES_REPOSITORIO = Symbol('PendientesRepositorio');
