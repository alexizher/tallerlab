import { parseArgs } from 'node:util';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ENV, type Env } from '../shared/infrastructure/config/env.js';
import { CrearTallerPrueba, TallerPruebaModule } from './taller-prueba.module.js';

const logger = new Logger('CrearTallerPrueba');

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      slug: { type: 'string' },
      nombre: { type: 'string' },
      'admin-email': { type: 'string' },
      dias: { type: 'string', default: '15' },
    },
  });
  const { slug, nombre, 'admin-email': email, dias } = values;
  if (!slug || !nombre || !email)
    throw new Error(
      'Uso: crear-taller-prueba.cli.js --slug <slug> --nombre <nombre> --admin-email <correo> [--dias 15]',
    );

  const app = await NestFactory.createApplicationContext(TallerPruebaModule, {
    abortOnError: false,
  });
  try {
    const env = app.get<Env>(ENV);
    if (!env.CORREO_API_KEY || !env.APP_URL_POR_TALLER)
      throw new Error(
        'Configura el envío de correo y APP_URL_POR_TALLER antes de crear el taller.',
      );
    const resultado = await app
      .get(CrearTallerPrueba)
      .ejecutar({ slug, nombre, email, dias: Number(dias) });
    logger.log(
      `Taller "${slug}" creado. La prueba vence el ${resultado.pruebaHasta.toISOString()}.`,
    );
    logger.log(
      resultado.correoEnviado
        ? 'Invitación enviada.'
        : 'El administrador puede entrar con la contraseña de su cuenta existente.',
    );
  } finally {
    await app.close();
  }
}

void main().catch((error: unknown) => {
  logger.error(error instanceof Error ? error.message : 'No se pudo crear el taller.');
  process.exitCode = 1;
});
