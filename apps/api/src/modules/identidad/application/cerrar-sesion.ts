import { Inject, Injectable } from '@nestjs/common';
import {
  REFRESH_TOKEN_REPOSITORIO,
  type RefreshTokenRepositorio,
  RELOJ,
  type Reloj,
  SECRETOS,
  type Secretos,
} from '../domain/puertos.js';

@Injectable()
export class CerrarSesion {
  constructor(
    @Inject(REFRESH_TOKEN_REPOSITORIO) private readonly refreshTokens: RefreshTokenRepositorio,
    @Inject(SECRETOS) private readonly secretos: Secretos,
    @Inject(RELOJ) private readonly reloj: Reloj,
  ) {}

  async ejecutar(refreshToken: string): Promise<void> {
    const guardado = await this.refreshTokens.buscarPorHash(
      this.secretos.hashRefreshToken(refreshToken),
    );
    if (guardado) await this.refreshTokens.revocarFamilia(guardado.familia, this.reloj.ahora());
  }
}
