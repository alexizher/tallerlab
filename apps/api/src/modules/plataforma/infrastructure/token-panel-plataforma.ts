import { Inject, Injectable } from '@nestjs/common';
import { SignJWT, jwtVerify } from 'jose';
import { z } from 'zod';
import { ENV, type Env } from '../../../shared/infrastructure/config/env.js';
import { VIGENCIA_ACCESO_SEGUNDOS } from '../../../shared/infrastructure/auth/token-acceso.js';
import type { SesionesPlataforma } from '../domain/panel-plataforma.js';

const EMISOR = 'tallerlab-api/plataforma';
const AUDIENCIA = 'panel-plataforma';

@Injectable()
export class TokenPanelPlataforma implements SesionesPlataforma {
  private readonly clave: Uint8Array;

  constructor(@Inject(ENV) env: Env) {
    this.clave = new TextEncoder().encode(env.JWT_SECRET);
  }

  emitir(usuarioId: string) {
    return new SignJWT({ rol: 'ADMIN_PLATAFORMA' })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer(EMISOR)
      .setAudience(AUDIENCIA)
      .setSubject(usuarioId)
      .setIssuedAt()
      .setExpirationTime(`${VIGENCIA_ACCESO_SEGUNDOS}s`)
      .sign(this.clave);
  }

  async verificar(token: string) {
    try {
      const { payload } = await jwtVerify(token, this.clave, {
        issuer: EMISOR,
        audience: AUDIENCIA,
        algorithms: ['HS256'],
        requiredClaims: ['sub', 'exp', 'iat'],
      });
      const id = z.uuid().safeParse(payload.sub);
      return id.success && payload['rol'] === 'ADMIN_PLATAFORMA' ? id.data : null;
    } catch {
      return null;
    }
  }
}
