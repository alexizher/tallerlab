import { createHash, createHmac, randomBytes, randomInt, randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ENV, type Env } from '../../../shared/infrastructure/config/env.js';
import type { SecretosRegistro } from '../domain/puertos.js';

@Injectable()
export class SecretosRegistroCrypto implements SecretosRegistro {
  constructor(@Inject(ENV) private readonly env: Env) {}

  nuevoId(): string {
    return randomUUID();
  }

  nuevoToken(): string {
    return randomBytes(32).toString('base64url');
  }

  hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  nuevoCodigo(): string {
    return randomInt(0, 1_000_000).toString().padStart(6, '0');
  }

  firmarCodigo(registroId: string, codigo: string): string {
    return createHmac('sha256', this.env.OTP_PEPPER)
      .update(`${registroId}:${codigo}`)
      .digest('hex');
  }
}
