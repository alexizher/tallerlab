import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  type HttpException,
  NotFoundException,
} from '@nestjs/common';
import { MENSAJE_CILINDRAJE, MENSAJE_PLACA } from '@tallerlab/contracts';

const MENSAJES: Record<string, () => HttpException> = {
  NO_EXISTE: () => new NotFoundException('Ese vehículo no existe'),
  PROHIBIDO: () => new ForbiddenException('Este vehículo no es tuyo'),
  CLIENTE_NO_EXISTE: () => new NotFoundException('Ese cliente no existe'),
  PLACA_INVALIDA: () => new BadRequestException(MENSAJE_PLACA),
  PLACA_DUPLICADA: () => new ConflictException('Ya hay un vehículo registrado con esa placa'),
  TIPO_NO_ATENDIDO: () =>
    new BadRequestException('El taller no atiende ese tipo de vehículo. Revisa la placa.'),
  ANIO_INVALIDO: () => new BadRequestException('El año del modelo no es válido'),
  CILINDRAJE_INVALIDO: () => new BadRequestException(MENSAJE_CILINDRAJE),
  KM_INVALIDO: () => new BadRequestException('El kilometraje no puede ser negativo'),
  KM_MENOR_AL_REGISTRADO: () =>
    new BadRequestException('El kilometraje no puede ser menor al último registrado'),
  MISMO_DUENO: () => new ConflictException('El vehículo ya es de ese cliente'),
  TIENE_HISTORIAL: () =>
    new ConflictException('Este vehículo tiene reservas u órdenes y no se puede borrar'),
  EMAIL_YA_REGISTRADO: () => new ConflictException('Ese correo ya tiene una cuenta'),
  CORREO_DE_LA_CUENTA: () =>
    new ForbiddenException('El correo es de la cuenta del cliente: solo él puede cambiarlo'),
  ENLACE_NO_EXISTE: () => new NotFoundException('Este enlace no existe o el taller lo cambió'),
  TELEFONO_YA_REGISTRADO: () => new ConflictException('Ese celular ya es de otro cliente'),
  CLIENTE_CON_MOTOS: () =>
    new ConflictException('Este cliente tiene vehículos. Puedes quitarlo de la lista.'),
  CLIENTE_CON_COTIZACIONES: () =>
    new ConflictException('El cliente tiene cotizaciones en el taller. Puedes archivar su ficha.'),
  CLIENTE_ES_PERSONAL: () =>
    new ConflictException('La cuenta pertenece al personal. Puedes quitar su ficha de la lista.'),
  SIN_SOLICITUD_PENDIENTE: () =>
    new ConflictException('Ese cliente no tiene una solicitud de borrado pendiente'),
  DEBE_ACEPTAR_TRATAMIENTO: () =>
    new BadRequestException('El cliente debe autorizar el tratamiento de datos'),
};

/** Traduce el error de un caso de uso a la respuesta HTTP. */
export function errorHttp(error: string): HttpException {
  const crear = MENSAJES[error];
  if (!crear) throw new Error(`Error sin traducción HTTP: ${error}`);
  return crear();
}
