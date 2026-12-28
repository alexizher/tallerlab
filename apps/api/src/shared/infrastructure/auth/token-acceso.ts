import { Inject, Injectable } from '@nestjs/common';
import { rol } from '@tallerlab/contracts';
import { SignJWT, jwtVerify } from 'jose';
import type { UsuarioAutenticado } from '../../domain/index.js';
import { ENV, type Env } from '../config/env.js';

const EMISOR = 'tallerlab-api';
const EMISORES_VALIDOS = [EMISOR, 'taller-inicial-api'];
export const VIGENCIA_ACCESO_SEGUNDOS = 15 * 60;

/** Firma y verifica el token de acceso (JWT HS256 de 15 minutos, claims sub, rol y tid). */
@Injectable()
export class TokenAcceso {
  private readonly clave: Uint8Array;

  constructor(@Inject(ENV) env: Env) {
    this.clave = new TextEncoder().encode(env.JWT_SECRET);
  }

  firmar(usuario: UsuarioAutenticado): Promise<string> {
    return new SignJWT({ rol: usuario.rol, tid: usuario.tallerId })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(usuario.id)
      .setIssuer(EMISOR)
      .setIssuedAt()
      .setExpirationTime(`${VIGENCIA_ACCESO_SEGUNDOS}s`)
      .sign(this.clave);
  }

  /** Devuelve el usuario o null si el token es inválido o expiró. */
  async verificar(token: string): Promise<UsuarioAutenticado | null> {
    try {
      const { payload } = await jwtVerify(token, this.clave, {
        issuer: EMISORES_VALIDOS,
        algorithms: ['HS256'],
      });
      const rolValido = rol.safeParse(payload['rol']);
      const tallerId = payload['tid'];
      if (!payload.sub || !rolValido.success || typeof tallerId !== 'string' || !tallerId) {
        return null;
      }
      return { id: payload.sub, rol: rolValido.data, tallerId };
    } catch {
      return null;
    }
  }
}
