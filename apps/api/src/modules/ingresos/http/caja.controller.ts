import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpException,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  aperturaCaja,
  cerrarCaja,
  consultaIngresos,
  registrarEgresoCaja,
  reabrirCaja,
  type AperturaCaja,
  type CerrarCaja,
  type ConsultaIngresos,
  type RegistrarEgresoCaja,
  type ReabrirCaja,
} from '@tallerlab/contracts';
import type { UsuarioAutenticado } from '../../../shared/domain/index.js';
import type { Result } from '../../../shared/domain/result.js';
import { Roles, UsuarioActual } from '../../../shared/infrastructure/auth/decoradores.js';
import { RequiereFuncion } from '../../../shared/infrastructure/http/limites-plan.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import { CAJA_DIARIA, type CajaRepositorio, type ErrorCaja } from '../domain/caja-repositorio.js';

const errores: Record<ErrorCaja, { status: number; mensaje: string }> = {
  NO_EXISTE: { status: 404, mensaje: 'La caja no existe.' },
  YA_ABIERTA: { status: 409, mensaje: 'Ya hay una caja para esta fecha.' },
  CERRADA: { status: 409, mensaje: 'La caja ya está cerrada.' },
  ABIERTA: { status: 409, mensaje: 'La caja ya está abierta.' },
  NOTA_REQUERIDA: { status: 400, mensaje: 'Escribe una nota para explicar la diferencia.' },
  FECHA_FUTURA: { status: 400, mensaje: 'La fecha de apertura no puede ser futura.' },
};

async function responder<T>(operacion: Promise<Result<T, ErrorCaja>>): Promise<T> {
  const resultado = await operacion;
  if (resultado.ok) return resultado.value;
  const { status, mensaje } = errores[resultado.error];
  throw new HttpException(mensaje, status);
}

@Controller('ingresos/caja')
@RequiereFuncion('CAJA_COMPLETA')
@Roles('ADMIN', 'RECEPCION')
export class CajaController {
  constructor(@Inject(CAJA_DIARIA) private readonly caja: CajaRepositorio) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  listar(@Query(new ZodValidationPipe(consultaIngresos)) consulta: ConsultaIngresos) {
    return this.caja.listar(consulta);
  }

  @Post()
  abrir(
    @UsuarioActual() actor: UsuarioAutenticado,
    @Body(new ZodValidationPipe(aperturaCaja)) datos: AperturaCaja,
  ) {
    return responder(this.caja.abrir(actor.id, datos));
  }

  @Post(':id/egresos')
  egreso(
    @Param('id', ParseUUIDPipe) id: string,
    @UsuarioActual() actor: UsuarioAutenticado,
    @Body(new ZodValidationPipe(registrarEgresoCaja)) datos: RegistrarEgresoCaja,
  ) {
    return responder(this.caja.egreso(id, actor.id, datos));
  }

  @Post(':id/cerrar')
  @HttpCode(200)
  cerrar(
    @Param('id', ParseUUIDPipe) id: string,
    @UsuarioActual() actor: UsuarioAutenticado,
    @Body(new ZodValidationPipe(cerrarCaja)) datos: CerrarCaja,
  ) {
    return responder(this.caja.cerrar(id, actor.id, datos));
  }

  @Post(':id/reabrir')
  @Roles('ADMIN')
  @HttpCode(200)
  reabrir(
    @Param('id', ParseUUIDPipe) id: string,
    @UsuarioActual() actor: UsuarioAutenticado,
    @Body(new ZodValidationPipe(reabrirCaja)) datos: ReabrirCaja,
  ) {
    return responder(this.caja.reabrir(id, actor.id, datos));
  }
}
