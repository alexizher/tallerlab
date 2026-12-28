import { Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { ENV, type Env } from '../../../shared/infrastructure/config/env.js';
import { CrearAdminInicial } from '../application/crear-admin-inicial.js';

@Injectable()
export class AdminInicialBootstrap implements OnApplicationBootstrap {
  private readonly logger = new Logger(AdminInicialBootstrap.name);

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly crearAdmin: CrearAdminInicial,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (!this.env.ADMIN_EMAIL || !this.env.ADMIN_PASSWORD) return;
    const resultado = await this.crearAdmin.ejecutar({
      email: this.env.ADMIN_EMAIL,
      password: this.env.ADMIN_PASSWORD,
    });
    if (resultado === 'CREADO') this.logger.log('Administrador inicial creado');
    if (resultado === 'CORREO_ACTUALIZADO') this.logger.log('Correo del administrador actualizado');
    if (resultado === 'MARCADO') this.logger.log('La cuenta de ADMIN_EMAIL pasó a ser superadmin');
  }
}
