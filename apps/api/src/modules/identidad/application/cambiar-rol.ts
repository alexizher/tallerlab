import { Inject, Injectable } from '@nestjs/common';
import type { RolMembresia } from '@tallerlab/contracts';
import { esAdmin, Result, type UsuarioAutenticado } from '../../../shared/domain/index.js';
import {
  REFRESH_TOKEN_REPOSITORIO,
  type RefreshTokenRepositorio,
  REGISTRO_AUDITORIA,
  type RegistroAuditoria,
  RELOJ,
  type Reloj,
  USUARIO_REPOSITORIO,
  type UsuarioRepositorio,
} from '../domain/puertos.js';

export type ErrorCambioRol =
  'SOLO_ADMIN' | 'USUARIO_NO_EXISTE' | 'NO_PUEDE_CAMBIAR_SU_ROL' | 'ES_ADMIN';

@Injectable()
export class CambiarRol {
  constructor(
    @Inject(USUARIO_REPOSITORIO) private readonly usuarios: UsuarioRepositorio,
    @Inject(REGISTRO_AUDITORIA) private readonly auditoria: RegistroAuditoria,
    @Inject(REFRESH_TOKEN_REPOSITORIO) private readonly sesiones: RefreshTokenRepositorio,
    @Inject(RELOJ) private readonly reloj: Reloj,
  ) {}

  async ejecutar(entrada: {
    actor: UsuarioAutenticado;
    usuarioId: string;
    rol: RolMembresia;
    ip?: string;
  }): Promise<Result<void, ErrorCambioRol>> {
    const { actor } = entrada;
    if (!esAdmin(actor)) return Result.fail('SOLO_ADMIN');
    if (actor.id === entrada.usuarioId) return Result.fail('NO_PUEDE_CAMBIAR_SU_ROL');
    const vinculo = await this.usuarios.vinculoEnTaller(entrada.usuarioId, actor.tallerId);
    const anterior = vinculo?.rolMembresia;
    if (!anterior) return Result.fail('USUARIO_NO_EXISTE');
    // Igual que al desactivar: a un admin no se le quita el acceso, el taller podría quedar sin admin.
    if (anterior === 'ADMIN') return Result.fail('ES_ADMIN');

    await this.usuarios.cambiarRol(entrada.usuarioId, actor.tallerId, entrada.rol);
    // Sus sesiones abiertas llevan el rol anterior: se cierran para que entre con el nuevo.
    await this.sesiones.revocarDelUsuario(entrada.usuarioId, this.reloj.ahora(), actor.tallerId);
    await this.auditoria.registrar({
      usuarioId: entrada.actor.id,
      accion: 'CAMBIO_ROL',
      entidad: 'usuario',
      entidadId: entrada.usuarioId,
      datos: { anterior, nuevo: entrada.rol },
      ...(entrada.ip ? { ip: entrada.ip } : {}),
    });
    return Result.ok(undefined);
  }
}
