import { Inject, Injectable } from '@nestjs/common';
import type { UsuarioAutenticado } from '../../../shared/domain/index.js';
import {
  EMISOR_TOKEN_ACCESO,
  type EmisorTokenAcceso,
  REFRESH_TOKEN_REPOSITORIO,
  type RefreshTokenRepositorio,
  RELOJ,
  type Reloj,
  SECRETOS,
  type Secretos,
} from '../domain/puertos.js';
import { type DatosRefreshToken, expiracionRefreshDesde } from '../domain/refresh-token.js';

export interface TokensSesion {
  readonly accessToken: string;
  readonly refreshToken: string;
  readonly usuario: UsuarioAutenticado;
}

@Injectable()
export class EmisorSesion {
  constructor(
    @Inject(EMISOR_TOKEN_ACCESO) private readonly acceso: EmisorTokenAcceso,
    @Inject(REFRESH_TOKEN_REPOSITORIO) private readonly refreshTokens: RefreshTokenRepositorio,
    @Inject(SECRETOS) private readonly secretos: Secretos,
    @Inject(RELOJ) private readonly reloj: Reloj,
  ) {}

  /** Abre una sesión nueva para el taller del usuario. */
  async emitir(usuario: UsuarioAutenticado): Promise<TokensSesion> {
    const refreshToken = this.secretos.nuevoRefreshToken();
    await this.guardar(usuario, this.secretos.nuevoId(), refreshToken);
    return this.entregar(usuario, refreshToken);
  }

  /**
   * Sigue la sesión de `anterior`. Repetirlo da el mismo sucesor, así la sesión nunca se
   * parte en dos y una copia robada se nota. Si el sucesor ya se gastó, avanza al vigente.
   */
  async continuar(
    usuario: UsuarioAutenticado,
    familia: string,
    anterior: string,
  ): Promise<TokensSesion> {
    let refreshToken = anterior;
    let guardado: DatosRefreshToken | null;
    do {
      refreshToken = this.secretos.sucesorRefreshToken(refreshToken);
      await this.guardar(usuario, familia, refreshToken);
      guardado = await this.refreshTokens.buscarPorHash(
        this.secretos.hashRefreshToken(refreshToken),
      );
    } while (guardado?.usadoEn && !guardado.revocadoEn);
    return this.entregar(usuario, refreshToken);
  }

  private guardar(usuario: UsuarioAutenticado, familia: string, token: string): Promise<void> {
    return this.refreshTokens.crear({
      usuarioId: usuario.id,
      tallerId: usuario.tallerId,
      familia,
      hash: this.secretos.hashRefreshToken(token),
      expiraEn: expiracionRefreshDesde(this.reloj.ahora()),
    });
  }

  private async entregar(usuario: UsuarioAutenticado, refreshToken: string): Promise<TokensSesion> {
    return { accessToken: await this.acceso.firmar(usuario), refreshToken, usuario };
  }
}
