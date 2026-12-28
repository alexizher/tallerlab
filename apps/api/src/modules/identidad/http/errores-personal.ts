import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  type HttpException,
  NotFoundException,
} from '@nestjs/common';
import { limiteDelPlan } from '../../../shared/infrastructure/http/limites-plan.js';
import type { ErrorCambioRol } from '../application/cambiar-rol.js';
import type { ErrorCambiarActivo, ErrorCrearPersonal } from '../application/gestionar-personal.js';

const cupoLleno = () => limiteDelPlan('Tu plan ya tiene el máximo de usuarios activos.');
const noEsPersonal = () => new NotFoundException('Esa persona no es del personal del taller.');

export function errorCrearPersonal(error: ErrorCrearPersonal): HttpException {
  switch (error) {
    case 'LIMITE_DEL_PLAN':
      return cupoLleno();
    case 'EMAIL_EN_USO':
      return new ConflictException('Ya hay un usuario con ese correo.');
    case 'EMAIL_INVALIDO':
      return new BadRequestException('Ese correo no es válido.');
  }
}

export function errorCambiarActivo(error: ErrorCambiarActivo): HttpException {
  switch (error) {
    case 'NO_EXISTE':
      return noEsPersonal();
    case 'ES_USTED':
      return new BadRequestException('No puedes desactivar tu propio usuario.');
    case 'LIMITE_DEL_PLAN':
      return cupoLleno();
    case 'ES_ADMIN':
      return new BadRequestException('Al admin no se le quita el acceso desde aquí.');
    case 'CUENTA_INACTIVA':
      return new BadRequestException(
        'La cuenta está desactivada en la plataforma. Contacta a soporte.',
      );
  }
}

export function errorCambiarRol(error: ErrorCambioRol): HttpException {
  switch (error) {
    case 'USUARIO_NO_EXISTE':
      return new NotFoundException('Ese usuario no existe.');
    case 'NO_PUEDE_CAMBIAR_SU_ROL':
      return new BadRequestException('No puedes cambiar tu propio rol.');
    case 'ES_ADMIN':
      return new ConflictException('A otro administrador no se le cambia el rol.');
    case 'SOLO_ADMIN':
      return new ForbiddenException('No tienes permiso para esta acción');
  }
}

export function errorEnviarEnlace(error: 'NO_EXISTE' | 'INACTIVO'): HttpException {
  return error === 'INACTIVO'
    ? new BadRequestException('Primero activa a esta persona.')
    : noEsPersonal();
}
