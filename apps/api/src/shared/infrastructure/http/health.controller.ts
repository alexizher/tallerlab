import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { HealthResponse } from '@tallerlab/contracts';
import { Publico } from '../auth/decoradores.js';
import { ENV, type Env } from '../config/env.js';
import { PrismaPlataforma } from '../prisma/prisma-plataforma.service.js';

@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaPlataforma,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Get()
  @Publico()
  @SkipThrottle()
  async check(): Promise<HealthResponse> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      throw new ServiceUnavailableException({ status: 'error', database: 'unreachable' });
    }
    return {
      status: 'ok',
      database: 'ok',
      version: this.env.APP_VERSION,
      commit: this.env.GIT_COMMIT,
    };
  }
}
