import { Injectable } from '@nestjs/common';
import { hash } from '@node-rs/argon2';
import type { HasherClave } from '../domain/puertos.js';

/** Mismos parámetros que el hasher de identidad: argon2id, 19 MiB y 2 iteraciones. */
const OPCIONES = { memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

@Injectable()
export class Argon2HasherClave implements HasherClave {
  hash(clave: string): Promise<string> {
    return hash(clave, OPCIONES);
  }
}
