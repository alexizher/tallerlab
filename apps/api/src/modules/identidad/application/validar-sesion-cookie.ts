import { Inject, Injectable } from '@nestjs/common';
import { Result } from '../../../shared/domain/index.js';
import {
  REFRESH_TOKEN_REPOSITORIO,
  type RefreshTokenRepositorio,
  SECRETOS,
  type Secretos,
  USUARIO_REPOSITORIO,
  type UsuarioRepositorio,
  RELOJ,
  type Reloj,
} from '../domain/puertos.js';
import { evaluarUso } from '../domain/refresh-token.js';
import { RolEnTaller } from './rol-en-taller.js';

/** Lectura desde un worker: valida la cookie, sin rotar ni emitir tokens de acceso. */
@Injectable()
export class ValidarSesionCookie {
  constructor(
    @Inject(REFRESH_TOKEN_REPOSITORIO) private readonly tokens: RefreshTokenRepositorio,
    @Inject(SECRETOS) private readonly secretos: Secretos,
    @Inject(USUARIO_REPOSITORIO) private readonly usuarios: UsuarioRepositorio,
    @Inject(RELOJ) private readonly reloj: Reloj,
    private readonly roles: RolEnTaller,
  ) {}
  async ejecutar(token: string, tallerId: string): Promise<Result<string, 'SESION_INVALIDA'>> {
    const sesion = await this.tokens.buscarPorHash(this.secretos.hashRefreshToken(token));
    if (
      !sesion ||
      sesion.tallerId !== tallerId ||
      evaluarUso(sesion, this.reloj.ahora()) !== 'VALIDO'
    )
      return Result.fail('SESION_INVALIDA');
    const usuario = await this.usuarios.buscarPorId(sesion.usuarioId);
    if (!usuario?.activo || (await this.roles.rolEnTaller(usuario.id, tallerId)) !== 'CLIENTE')
      return Result.fail('SESION_INVALIDA');
    return Result.ok(usuario.id);
  }
}
