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
  canalCotizacion,
  decisionCotizacion,
  estadosCotizacion,
  nuevaCotizacion,
  type CanalCotizacion,
  type DecisionCotizacion,
  type EstadoCotizacion,
  type NuevaCotizacion,
} from '@tallerlab/contracts';
import { z } from 'zod';
import { RELOJ, type Reloj, type Result } from '../../../shared/domain/index.js';
import { Publico, Roles } from '../../../shared/infrastructure/auth/decoradores.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import { CompartirCotizacion } from '../application/compartir-cotizacion.js';
import {
  COTIZACIONES_REPOSITORIO,
  type CotizacionesRepositorio,
  type ErrorCotizacion,
} from '../domain/cotizaciones-repositorio.js';

const errores: Record<ErrorCotizacion, [number, string]> = {
  MOTO_NO_EXISTE: [404, 'No se encontró un vehículo activo con esos datos.'],
  REPUESTO_NO_EXISTE: [400, 'Un repuesto no pertenece al inventario del taller.'],
  TOTAL_INVALIDO: [400, 'El valor total excede el límite de la cotización.'],
  NO_EXISTE: [404, 'La cotización no existe.'],
  YA_RESUELTA: [409, 'La cotización venció o ya fue respondida.'],
  CANAL_NO_DISPONIBLE: [
    409,
    'El cliente no tiene este canal habilitado o disponible. Para WhatsApp debe haber escrito al taller en las últimas 24 horas.',
  ],
  ENVIO_FALLIDO: [502, 'El proveedor no pudo entregar el mensaje. Reintenta en unos minutos.'],
};

function comprobar<T>(resultado: Result<T, ErrorCotizacion>): T {
  if (resultado.ok) return resultado.value;
  const [status, mensaje] = errores[resultado.error];
  throw new HttpException(mensaje, status);
}
const consulta = z.strictObject({ estado: estadosCotizacion.optional() });

@Controller('cotizaciones')
@Roles('ADMIN', 'RECEPCION')
export class CotizacionesController {
  constructor(
    @Inject(COTIZACIONES_REPOSITORIO) private readonly repo: CotizacionesRepositorio,
    @Inject(RELOJ) private readonly reloj: Reloj,
    private readonly compartir: CompartirCotizacion,
  ) {}

  @Post()
  async crear(@Body(new ZodValidationPipe(nuevaCotizacion)) datos: NuevaCotizacion) {
    return comprobar(await this.repo.crear(datos, this.reloj.ahora()));
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  listar(@Query(new ZodValidationPipe(consulta)) filtro: { estado?: EstadoCotizacion }) {
    return this.repo.listar(filtro.estado, this.reloj.ahora());
  }

  @Get('enlace/:token')
  @Header('Cache-Control', 'no-store')
  @Publico()
  async publica(@Param('token') token: string) {
    const cotizacion = await this.repo.porEnlace(token, this.reloj.ahora());
    return comprobar(
      cotizacion ? { ok: true, value: cotizacion } : { ok: false, error: 'NO_EXISTE' },
    );
  }

  @Post('enlace/:token')
  @Publico()
  @HttpCode(200)
  async decidir(
    @Param('token') token: string,
    @Body(new ZodValidationPipe(decisionCotizacion)) datos: { decision: DecisionCotizacion },
  ) {
    return comprobar(await this.repo.decidir(token, datos.decision, this.reloj.ahora()));
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  async detalle(@Param('id', ParseUUIDPipe) id: string) {
    const cotizacion = await this.repo.detalle(id, this.reloj.ahora());
    return comprobar(
      cotizacion ? { ok: true, value: cotizacion } : { ok: false, error: 'NO_EXISTE' },
    );
  }

  @Post(':id/enviar')
  @HttpCode(204)
  async enviar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(z.strictObject({ canal: canalCotizacion })))
    datos: { canal: CanalCotizacion },
  ) {
    comprobar(await this.compartir.enviar(id, datos.canal));
  }
}
