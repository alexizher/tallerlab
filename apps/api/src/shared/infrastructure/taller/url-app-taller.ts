import { Inject, Injectable } from '@nestjs/common';
import { ENV, type Env } from '../config/env.js';
import { PrismaPlataforma } from '../prisma/prisma-plataforma.service.js';
import { ContextoTaller } from './contexto-taller.js';

@Injectable()
export class UrlAppTaller {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaPlataforma,
  ) {}

  /** El dominio sin subdominio, donde vive el panel de plataforma. */
  raiz(): string {
    return this.env.APP_URL.replace(/\/$/, '');
  }

  async base(): Promise<string> {
    if (!this.env.APP_URL_POR_TALLER) return this.raiz();

    const taller = await this.prisma.taller.findUniqueOrThrow({
      where: { id: ContextoTaller.actual() },
      select: { slug: true },
    });
    return this.deSlug(taller.slug);
  }

  deSlug(slug: string): string {
    if (!this.env.APP_URL_POR_TALLER) return this.raiz();
    const url = new URL(this.env.APP_URL);
    url.hostname = `${slug}.${url.hostname}`;
    return url.origin;
  }
}
