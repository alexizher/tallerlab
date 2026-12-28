import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { CABECERA_PETICION, CABECERA_VISITA, rutaSinDatos } from '@tallerlab/contracts';
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import type { RequestAutenticado } from '../auth/decoradores.js';
import { CABECERA_TALLER } from '../taller/resolver-taller.middleware.js';

const logger = new Logger('Interaccion');
const SIN_REGISTRO = new Set(['/health', '/registro']);
const SLUG = /^[a-z0-9-]{1,63}$/;

/** Lo que el filtro de errores agrega a la línea de la petición. */
export interface DetalleDelRechazo {
  readonly motivo?: string;
  readonly campos?: readonly string[];
}

export function visitaDe(req: Request): string | undefined {
  return z.uuid().safeParse(req.header(CABECERA_VISITA)).data;
}

/** El subdominio tal como llegó: sirve para buscar, no para dar acceso. */
export function tallerDe(req: Request): string | undefined {
  const slug = req.header(CABECERA_TALLER)?.trim().toLowerCase();
  return slug && SLUG.test(slug) ? slug : undefined;
}

/**
 * Una línea por petición: quién, qué ruta, con qué resultado y cuánto tardó. Guarda el patrón
 * de la ruta y nunca la consulta, el cuerpo ni la IP, que pueden traer datos personales.
 */
export function registrarPeticion(req: Request, res: Response, siguiente: NextFunction): void {
  if (req.method === 'OPTIONS' || SIN_REGISTRO.has(req.path)) return siguiente();
  const inicio = performance.now();
  const peticion = randomUUID();
  const camino = req.path;
  res.locals.peticion = peticion;
  res.setHeader(CABECERA_PETICION, peticion);
  res.once('close', () => {
    const { usuario } = req as RequestAutenticado;
    const linea = {
      evento: 'peticion',
      peticion,
      visita: visitaDe(req),
      taller: tallerDe(req),
      usuario: usuario?.id,
      rol: usuario?.rol,
      metodo: req.method,
      ruta: rutaDe(req, camino),
      recurso: z.uuid().safeParse(req.params?.id).data,
      estado: res.statusCode,
      ms: Math.round(performance.now() - inicio),
      // La persona cerró la página o se le cayó la red antes de recibir la respuesta.
      ...(res.writableFinished ? {} : { cortada: true }),
      ...(res.locals.rechazo as DetalleDelRechazo | undefined),
    };
    if (res.statusCode >= 500) logger.error(linea);
    else if (res.statusCode >= 400 && res.statusCode !== 401) logger.warn(linea);
    else logger.log(linea);
  });
  siguiente();
}

function rutaDe(req: Request, camino: string): string {
  const patron: unknown = req.route?.path;
  return typeof patron === 'string' && !patron.includes('*') ? patron : rutaSinDatos(camino);
}
