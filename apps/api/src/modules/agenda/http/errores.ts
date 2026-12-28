import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  type HttpException,
  NotFoundException,
} from '@nestjs/common';
import { MENSAJE_CILINDRAJE, MENSAJE_PLACA } from '@tallerlab/contracts';

const MENSAJES: Record<string, () => HttpException> = {
  NO_EXISTE: () => new NotFoundException('Esa reserva no existe'),
  PROHIBIDO: () => new ForbiddenException('Esta reserva no es tuya'),
  MOTO_NO_EXISTE: () => new NotFoundException('Ese vehículo no existe'),
  PAQUETE_NO_DISPONIBLE: () => new BadRequestException('Ese servicio no está disponible'),
  SIN_HORARIO: () => new ConflictException('El taller todavía no tiene horario configurado'),
  SIN_BAHIAS: () => new ConflictException('El taller todavía no tiene bahías activas'),
  FUERA_DE_HORARIO: () => new BadRequestException('Esa hora no es un cupo del horario del taller'),
  DIA_CERRADO: () => new BadRequestException('El taller no atiende ese día. Escoge otro.'),
  MUY_PRONTO: () => new BadRequestException('Reserva con al menos una hora de anticipación'),
  SIN_CUPO: () => new ConflictException('Ese cupo ya se ocupó. Escoge otra hora.'),
  MOTO_CON_RESERVA: () => new ConflictException('Este vehículo ya tiene una reserva activa'),
  PLACA_INVALIDA: () => new BadRequestException(MENSAJE_PLACA),
  PLACA_DUPLICADA: () =>
    new ConflictException('Esa placa ya está registrada en el taller. Entra con tu cuenta.'),
  TIPO_NO_ATENDIDO: () =>
    new BadRequestException('El taller no atiende ese tipo de vehículo. Revisa la placa.'),
  ANIO_INVALIDO: () => new BadRequestException('El año del modelo no es válido'),
  CILINDRAJE_INVALIDO: () => new BadRequestException(MENSAJE_CILINDRAJE),
  KM_INVALIDO: () => new BadRequestException('El kilometraje no puede ser negativo'),
  CORREO_NO_DISPONIBLE: () =>
    new ConflictException('Con ese correo no se puede reservar sin entrar. Usa Entrar.'),
  CLIENTE_NO_EXISTE: () => new NotFoundException('Ese cliente no existe'),
  ENLACE_INVALIDO: () =>
    new BadRequestException('Este enlace ya se usó o venció. Pide la confirmación de nuevo.'),
  NO_ESTA_ACTIVA: () => new ConflictException('La reserva ya no está activa'),
  FUERA_DE_PLAZO: () =>
    new ConflictException('Solo puedes cambiar la reserva hasta 2 horas antes. Llama al taller.'),
};

export function errorHttp(error: string): HttpException {
  const crear = MENSAJES[error];
  if (!crear) throw new Error(`Error sin traducción HTTP: ${error}`);
  return crear();
}
