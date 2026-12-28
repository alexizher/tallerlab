import { Inject, Injectable, Logger } from '@nestjs/common';
import type { CanalCotizacion } from '@tallerlab/contracts';
import { RELOJ, type Reloj, Result } from '../../../shared/domain/index.js';
import {
  AVISAR_COTIZACION,
  type AvisarCotizacion,
  COTIZACIONES_REPOSITORIO,
  type CotizacionesRepositorio,
  type ErrorCotizacion,
} from '../domain/cotizaciones-repositorio.js';

@Injectable()
export class CompartirCotizacion {
  private readonly logger = new Logger(CompartirCotizacion.name);

  constructor(
    @Inject(COTIZACIONES_REPOSITORIO) private readonly repo: CotizacionesRepositorio,
    @Inject(RELOJ) private readonly reloj: Reloj,
    @Inject(AVISAR_COTIZACION) private readonly aviso: AvisarCotizacion,
  ) {}

  async enviar(id: string, canal: CanalCotizacion): Promise<Result<void, ErrorCotizacion>> {
    const cotizacion = await this.repo.detalle(id, this.reloj.ahora());
    if (!cotizacion) return Result.fail('NO_EXISTE');
    if (cotizacion.estado !== 'ENVIADA') return Result.fail('YA_RESUELTA');
    const destinatario = await this.repo.destinatario(id);
    if (!destinatario) return Result.fail('CANAL_NO_DISPONIBLE');
    try {
      return (await this.aviso.enviar(cotizacion, canal, destinatario))
        ? Result.ok(undefined)
        : Result.fail('CANAL_NO_DISPONIBLE');
    } catch (error) {
      this.logger.warn(`No se pudo enviar la cotización ${id} por ${canal}`, error);
      return Result.fail('ENVIO_FALLIDO');
    }
  }
}
