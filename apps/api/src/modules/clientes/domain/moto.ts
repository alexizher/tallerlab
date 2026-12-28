import { esPersonal, type UsuarioAutenticado } from '../../../shared/domain/index.js';
import type { DatosMoto } from './datos-moto.js';

export interface MotoVista extends DatosMoto {
  readonly id: string;
  readonly placa: string;
  readonly clienteId: string;
  /** Usuario dueño de la moto (a través del cliente). */
  readonly propietarioId: string;
}

/** El personal ve y gestiona todas las motos; un cliente solo las suyas. */
export function puedeVerMoto(usuario: UsuarioAutenticado, moto: MotoVista): boolean {
  return esPersonal(usuario) || moto.propietarioId === usuario.id;
}
