import { Injectable } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';
import type { HasherContrasena } from '../domain/puertos.js';

/** Parámetros mínimos recomendados por OWASP para argon2id (19 MiB, 2 iteraciones). */
const OPCIONES = { memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

@Injectable()
export class Argon2Hasher implements HasherContrasena {
  hash(contrasena: string): Promise<string> {
    return hash(contrasena, OPCIONES);
  }

  async verificar(hashGuardado: string, contrasena: string): Promise<boolean> {
    try {
      return await verify(hashGuardado, contrasena);
    } catch {
      return false;
    }
  }
}
