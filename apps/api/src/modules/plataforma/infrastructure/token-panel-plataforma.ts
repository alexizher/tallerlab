import { createHmac, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { SignJWT, jwtVerify } from 'jose';
import { z } from 'zod';
import { ENV, type Env } from '../../../shared/infrastructure/config/env.js';
import { VIGENCIA_ACCESO_SEGUNDOS } from '../../../shared/infrastructure/auth/token-acceso.js';
import {
  type CuentaPlataforma,
  type RecuerdoPlataforma,
  type SesionesPlataforma,
  VIGENCIA_RECUERDO_SEGUNDOS,
} from '../domain/panel-plataforma.js';

const EMISOR = 'tallerlab-api/plataforma';
const AUDIENCIA = 'panel-plataforma';
/** Otra audiencia: la cookie no sirve como acceso ni el acceso como cookie. */
const AUDIENCIA_RECUERDO = 'panel-plataforma/recuerdo';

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

  emitirRecuerdo(cuenta: CuentaPlataforma, sesionId: string) {
    return new SignJWT({ huella: this.huella(cuenta) })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer(EMISOR)
      .setAudience(AUDIENCIA_RECUERDO)
      .setJti(sesionId)
      .setSubject(cuenta.id)
      .setIssuedAt()
      .setExpirationTime(`${VIGENCIA_RECUERDO_SEGUNDOS}s`)
      .sign(this.clave);
  }

  async leerRecuerdo(token: string): Promise<RecuerdoPlataforma | null> {
    try {
      const { payload } = await jwtVerify(token, this.clave, {
        issuer: EMISOR,
        audience: AUDIENCIA_RECUERDO,
        algorithms: ['HS256'],
        requiredClaims: ['sub', 'exp', 'iat'],
      });
      const datos = z
        .object({ sub: z.uuid(), jti: z.uuid(), huella: z.string().min(1) })
        .safeParse(payload);
      if (!datos.success) return null;
      const { sub, jti, huella } = datos.data;
      return { usuarioId: sub, sesionId: jti, huella };
    } catch {
      return null;
    }
  }

  esDeEstaClave(huella: string, cuenta: CuentaPlataforma): boolean {
    if (!cuenta.hashPassword) return false;
    const recibida = Buffer.from(huella);
    const esperada = Buffer.from(this.huella(cuenta));
    return recibida.length === esperada.length && timingSafeEqual(recibida, esperada);
  }

  private huella({ id, hashPassword }: CuentaPlataforma): string {
    return createHmac('sha256', this.clave)
      .update(`${AUDIENCIA_RECUERDO}:${id}:${hashPassword ?? ''}`)
      .digest('base64url');
  }
}
