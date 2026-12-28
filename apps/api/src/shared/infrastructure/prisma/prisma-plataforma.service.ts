import { Inject, Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../../generated/prisma/client.js';
import { ENV, type Env } from '../config/env.js';

/**
 * Cliente del rol dueño, sin RLS. Solo para las tablas de plataforma (taller, usuario,
 * membresia, outbox...). eslint limita quién puede importarlo.
 */
@Injectable()
export class PrismaPlataforma extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor(@Inject(ENV) env: Env) {
    super({ adapter: new PrismaPg({ connectionString: env.DATABASE_URL }) });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
