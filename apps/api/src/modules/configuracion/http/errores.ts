import {
  BadRequestException,
  ConflictException,
  type HttpException,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';

import { limiteDelPlan } from '../../../shared/infrastructure/http/limites-plan.js';

const MENSAJES: Record<string, () => HttpException> = {
  NO_EXISTE: () => new NotFoundException('No existe'),
  LIMITE_DEL_PLAN: () => limiteDelPlan('Tu plan ya tiene el máximo de bahías activas.'),
  NOMBRE_REPETIDO: () => new ConflictException('Ya existe uno con ese nombre'),
  REPUESTO_NO_EXISTE: () => new BadRequestException('Uno de los repuestos no existe en inventario'),
  REPUESTO_REPETIDO: () => new BadRequestException('Un repuesto aparece dos veces en el paquete'),
  IMAGEN_MUY_GRANDE: () => new PayloadTooLargeException('La imagen pesa más de 5 MB'),
  NO_ES_IMAGEN: () => new BadRequestException('El archivo no es una imagen JPG, PNG o WebP'),
};

export function errorHttp(error: string): HttpException {
  const crear = MENSAJES[error];
  if (!crear) throw new Error(`Error sin traducción HTTP: ${error}`);
  return crear();
}
