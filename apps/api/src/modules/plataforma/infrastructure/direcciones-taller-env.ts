import { Inject, Injectable } from '@nestjs/common';
import { ENV, type Env } from '../../../shared/infrastructure/config/env.js';
import type { DireccionesTaller } from '../domain/puertos.js';

@Injectable()
export class DireccionesTallerEnv implements DireccionesTaller {
  constructor(@Inject(ENV) private readonly env: Env) {}

  /** `<slug>.<dominio de APP_URL>`: cada taller vive en su subdominio. */
  urlDe(slug: string): string {
    const url = new URL(this.env.APP_URL);
    url.hostname = `${slug}.${url.hostname}`;
    return url.origin;
  }
}
