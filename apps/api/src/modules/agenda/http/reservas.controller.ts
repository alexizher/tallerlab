import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  consultaDiasDisponibles,
  consultaDisponibilidad,
  consultaReservas,
  crearReserva,
  type Cupo,
  reprogramarReserva,
  type Reserva,
} from '@tallerlab/contracts';
import { Throttle } from '@nestjs/throttler';
import type { z } from 'zod';
import type { UsuarioAutenticado } from '../../../shared/domain/index.js';
import { Publico, Roles, UsuarioActual } from '../../../shared/infrastructure/auth/decoradores.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import { CambiarReserva } from '../application/cambiar-reserva.js';
import { CrearReserva } from '../application/crear-reserva.js';
import { ConsultarDisponibilidad } from '../application/disponibilidad.js';
import { ListarReservas } from '../application/listar-reservas.js';
import type { ReservaVista } from '../domain/puertos.js';
import { errorHttp } from './errores.js';

function aReserva(v: ReservaVista): Reserva {
  return {
    id: v.id,
    motoId: v.motoId,
    placa: v.placa,
    paquete: v.paquete,
    motivo: v.motivo,
    esRevision: v.paqueteId === null,
    bahia: v.bahia,
    inicio: v.inicio.toISOString(),
    fin: v.fin.toISOString(),
    estado: v.estado,
    origen: v.origen,
    confirmada: Boolean(v.confirmadaEn),
  };
}

/** Pública y más pesada que las demás: 30 consultas por minuto por IP alcanzan de sobra. */
const LIMITE_CALENDARIO = { default: { ttl: 60_000, limit: 30 } };

@Controller('reservas')
export class ReservasController {
  constructor(
    private readonly disponibilidad: ConsultarDisponibilidad,
    private readonly crear: CrearReserva,
    private readonly cambiar: CambiarReserva,
    private readonly listar: ListarReservas,
  ) {}

  /** Pública: días con horas libres, para el calendario del mes. */
  @Get('dias-disponibles')
  @Publico()
  @Throttle(LIMITE_CALENDARIO)
  async diasDisponibles(
    @Query(new ZodValidationPipe(consultaDiasDisponibles))
    q: z.infer<typeof consultaDiasDisponibles>,
  ): Promise<string[]> {
    const resultado = await this.disponibilidad.diasConCupo(q.paqueteId, q.desde, q.hasta);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return resultado.value;
  }

  /** Pública: cualquiera ve las horas libres; para reservar sí hay que entrar. */
  @Get('disponibilidad')
  @Publico()
  async cupos(
    @Query(new ZodValidationPipe(consultaDisponibilidad)) q: z.infer<typeof consultaDisponibilidad>,
  ): Promise<Cupo[]> {
    const resultado = await this.disponibilidad.ejecutar(q.paqueteId, q.fecha);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return resultado.value.map((c) => ({
      inicio: c.inicio.toISOString(),
      fin: c.fin.toISOString(),
    }));
  }

  @Get()
  async reservas(
    @Query(new ZodValidationPipe(consultaReservas)) q: z.infer<typeof consultaReservas>,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<Reserva[]> {
    return (await this.listar.ejecutar(actor, q.desde, q.hasta)).map(aReserva);
  }

  @Post()
  @Roles('ADMIN', 'RECEPCION', 'CLIENTE')
  async reservar(
    @Body(new ZodValidationPipe(crearReserva)) dto: z.infer<typeof crearReserva>,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<{ id: string }> {
    const resultado = await this.crear.ejecutar({ ...dto, actor, inicio: new Date(dto.inicio) });
    if (!resultado.ok) throw errorHttp(resultado.error);
    return { id: resultado.value };
  }

  @Post(':id/cancelar')
  @Roles('ADMIN', 'RECEPCION', 'CLIENTE')
  @HttpCode(204)
  async cancelar(
    @Param('id', new ParseUUIDPipe()) id: string,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<void> {
    const resultado = await this.cambiar.cancelar(actor, id);
    if (!resultado.ok) throw errorHttp(resultado.error);
  }

  @Patch(':id')
  @Roles('ADMIN', 'RECEPCION', 'CLIENTE')
  @HttpCode(204)
  async reprogramar(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(reprogramarReserva)) dto: z.infer<typeof reprogramarReserva>,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<void> {
    const resultado = await this.cambiar.reprogramar(actor, id, new Date(dto.inicio));
    if (!resultado.ok) throw errorHttp(resultado.error);
  }
}
