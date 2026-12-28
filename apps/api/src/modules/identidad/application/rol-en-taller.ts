import { Inject, Injectable } from '@nestjs/common';
import type { Rol } from '@tallerlab/contracts';
import {
  USUARIO_REPOSITORIO,
  type UsuarioRepositorio,
  type VinculoTaller,
} from '../domain/puertos.js';

/** SUPERADMIN si da soporte; si no, la membresía; si no, CLIENTE si tiene ficha; si no, null. */
export function rolDesdeVinculo(vinculo: VinculoTaller | null): Rol | null {
  if (!vinculo) return null;
  if (vinculo.superadmin) return 'SUPERADMIN';
  if (vinculo.membresiaActiva) return vinculo.rolMembresia;
  return vinculo.esCliente ? 'CLIENTE' : null;
}

/** Con qué rol entra una cuenta a un taller; null si no tiene nada que hacer ahí. */
@Injectable()
export class RolEnTaller {
  constructor(@Inject(USUARIO_REPOSITORIO) private readonly usuarios: UsuarioRepositorio) {}

  async rolEnTaller(usuarioId: string, tallerId: string): Promise<Rol | null> {
    return rolDesdeVinculo(await this.usuarios.vinculoEnTaller(usuarioId, tallerId));
  }
}
