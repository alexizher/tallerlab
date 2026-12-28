import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { Cifrador } from '../domain/index.js';
import { ENV, type Env } from './config/env.js';

const VERSION = 'v1';
const ALGORITMO = 'aes-256-gcm';
const BYTES_IV = 12;

/** AES-256-GCM. Formato guardado: v1:iv:tag:cifrado, cada parte en base64. */
@Injectable()
export class CifradorAesGcm implements Cifrador {
  private readonly llave: Buffer;
  /** Llave derivada solo para huellas: no se reutiliza la del cifrado. */
  private readonly llaveHuellas: Buffer;

  constructor(@Inject(ENV) env: Env) {
    this.llave = Buffer.from(env.ENCRYPTION_KEY, 'base64');
    this.llaveHuellas = createHmac('sha256', this.llave).update('huella-telefono').digest();
  }

  huellaTelefono(telefono: string): string {
    const digitos = telefono.replace(/\D/g, '').slice(-10);
    return createHmac('sha256', this.llaveHuellas).update(digitos).digest('hex');
  }

  cifrar(texto: string): string {
    const iv = randomBytes(BYTES_IV);
    const cipher = createCipheriv(ALGORITMO, this.llave, iv);
    const cifrado = Buffer.concat([cipher.update(texto, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return [VERSION, iv, tag, cifrado]
      .map((p) => (typeof p === 'string' ? p : p.toString('base64')))
      .join(':');
  }

  descifrar(guardado: string): string {
    const [version, iv, tag, cifrado] = guardado.split(':');
    if (version !== VERSION || !iv || !tag || cifrado === undefined) {
      throw new Error('Dato cifrado con formato desconocido');
    }
    const decipher = createDecipheriv(ALGORITMO, this.llave, Buffer.from(iv, 'base64'));
    decipher.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([
      decipher.update(Buffer.from(cifrado, 'base64')),
      decipher.final(),
    ]).toString('utf8');
  }
}
