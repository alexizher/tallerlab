import { Inject, Injectable } from '@nestjs/common';
import type { ConsultaHistorialCobros, HistorialCobros } from '@tallerlab/contracts';
import { Result } from '../../../shared/domain/index.js';
import {
  HISTORIAL_COBROS,
  type HistorialCobrosRepositorio,
  resumirCobros,
} from '../domain/historial-cobros.js';

/** Precio y marcas de la última vez, para no volver a escribirlos al cotizar. */
@Injectable()
export class ConsultarHistorialCobros {
  constructor(@Inject(HISTORIAL_COBROS) private readonly historial: HistorialCobrosRepositorio) {}

  async ejecutar({
    motoId,
    tipo,
    descripcion,
  }: ConsultaHistorialCobros): Promise<Result<HistorialCobros, 'MOTO_NO_EXISTE'>> {
    const moto = await this.historial.modeloDeMoto(motoId);
    if (!moto) return Result.fail('MOTO_NO_EXISTE');
    const lineas = await this.historial.lineasCobradas({ tipo, descripcion });
    return Result.ok(resumirCobros(lineas, descripcion, moto));
  }
}
