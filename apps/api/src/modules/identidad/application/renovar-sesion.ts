import { Inject, Injectable } from '@nestjs/common';
import { Result } from '../../../shared/domain/index.js';
import {
  REFRESH_TOKEN_REPOSITORIO,
  type RefreshTokenRepositorio,
  REGISTRO_AUDITORIA,
  type RegistroAuditoria,
  RELOJ,
  type Reloj,
  SECRETOS,
  type Secretos,
  USUARIO_REPOSITORIO,
  type UsuarioRepositorio,
} from '../domain/puertos.js';
import { type DatosRefreshToken, evaluarUso, type UsoRefresh } from '../domain/refresh-token.js';
import { EmisorSesion, type TokensSesion } from './emisor-sesion.js';
import { RolEnTaller } from './rol-en-taller.js';

@Injectable()
export class RenovarSesion {
  constructor(
    @Inject(REFRESH_TOKEN_REPOSITORIO) private readonly refreshTokens: RefreshTokenRepositorio,
    @Inject(USUARIO_REPOSITORIO) private readonly usuarios: UsuarioRepositorio,
    @Inject(SECRETOS) private readonly secretos: Secretos,
    @Inject(REGISTRO_AUDITORIA) private readonly auditoria: RegistroAuditoria,
    @Inject(RELOJ) private readonly reloj: Reloj,
    private readonly sesiones: EmisorSesion,
    private readonly roles: RolEnTaller,
  ) {}

  /** La sesión solo se renueva en el subdominio del taller donde se abrió. */
  async ejecutar(
    refreshToken: string,
    tallerId: string,
  ): Promise<Result<TokensSesion, 'SESION_INVALIDA'>> {
    const ahora = this.reloj.ahora();
    const hash = this.secretos.hashRefreshToken(refreshToken);
    const guardado = await this.refreshTokens.buscarPorHash(hash);
    if (!guardado || guardado.tallerId !== tallerId) return Result.fail('SESION_INVALIDA');

    const uso = await this.usar(guardado, hash, ahora);
    if (uso === 'REUTILIZADO') {
      await this.refreshTokens.revocarFamilia(guardado.familia, ahora);
      await this.auditoria.registrar({
        usuarioId: guardado.usuarioId,
        accion: 'SESION_REUTILIZADA',
        entidad: 'usuario',
        entidadId: guardado.usuarioId,
        datos: { familia: guardado.familia },
      });
      return Result.fail('SESION_INVALIDA');
    }
    if (uso === 'EXPIRADO') return Result.fail('SESION_INVALIDA');

    const usuario = await this.usuarios.buscarPorId(guardado.usuarioId);
    const rol = usuario?.activo ? await this.roles.rolEnTaller(usuario.id, tallerId) : null;
    if (!usuario || !rol) {
      await this.refreshTokens.revocarFamilia(guardado.familia, ahora);
      return Result.fail('SESION_INVALIDA');
    }
    const tokens = await this.sesiones.continuar(
      { id: usuario.id, rol, tallerId },
      guardado.familia,
      refreshToken,
    );
    // Si cerraron la sesión entre la lectura y la emisión, el token nuevo nació sin revocar.
    const alEmitir = await this.refreshTokens.buscarPorHash(hash);
    if (!alEmitir || alEmitir.revocadoEn) {
      await this.refreshTokens.revocarFamilia(guardado.familia, ahora);
      return Result.fail('SESION_INVALIDA');
    }
    return Result.ok(tokens);
  }

  /** Gasta el token. Si otra petición se adelantó, decide con lo que esa dejó guardado. */
  private async usar(token: DatosRefreshToken, hash: string, ahora: Date): Promise<UsoRefresh> {
    const uso = evaluarUso(token, ahora);
    if (uso !== 'VALIDO' || (await this.refreshTokens.marcarUsado(token.id, ahora))) return uso;
    const actual = await this.refreshTokens.buscarPorHash(hash);
    return actual ? evaluarUso(actual, ahora) : 'REUTILIZADO';
  }
}
