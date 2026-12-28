import { createHash, createHmac, hkdfSync, randomBytes, randomInt, randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ENV, type Env } from '../../../shared/infrastructure/config/env.js';
import type { Secretos } from '../domain/puertos.js';

@Injectable()
export class SecretosCrypto implements Secretos {
  /** Clave propia para los sucesores: no se firma nada más con ella. */
  private readonly claveSucesor: Buffer;

  constructor(@Inject(ENV) private readonly env: Env) {
    this.claveSucesor = Buffer.from(
      hkdfSync('sha256', env.JWT_SECRET, '', 'tallerlab:refresh-sucesor', 32),
    );
  }

  nuevoCodigoOtp(): string {
    return randomInt(0, 1_000_000).toString().padStart(6, '0');
  }

  firmarOtp(usuarioId: string, codigo: string): string {
    return createHmac('sha256', this.env.OTP_PEPPER).update(`${usuarioId}:${codigo}`).digest('hex');
  }

  nuevoRefreshToken(): string {
    return randomBytes(32).toString('base64url');
  }

  sucesorRefreshToken(token: string): string {
    return createHmac('sha256', this.claveSucesor).update(token).digest('base64url');
  }

  hashRefreshToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  nuevoId(): string {
    return randomUUID();
  }
}
