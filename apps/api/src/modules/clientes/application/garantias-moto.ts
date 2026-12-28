import { Inject, Injectable } from '@nestjs/common';
import type { GarantiaMoto } from '@tallerlab/contracts';
import { fechaColombia, RELOJ, type Reloj, Result } from '../../../shared/domain/index.js';
import { garantiasDeLaMoto } from '../domain/garantias.js';
import {
  HISTORIAL_CLIENTE,
  type HistorialClienteRepositorio,
  MOTO_REPOSITORIO,
  type MotoRepositorio,
} from '../domain/puertos.js';

/** Aviso para recepción: qué de esta moto sigue en garantía. */
@Injectable()
export class GarantiasMoto {
  constructor(
    @Inject(MOTO_REPOSITORIO) private readonly motos: MotoRepositorio,
    @Inject(HISTORIAL_CLIENTE) private readonly historial: HistorialClienteRepositorio,
    @Inject(RELOJ) private readonly reloj: Reloj,
  ) {}

  async consultar(motoId: string): Promise<Result<GarantiaMoto[], 'NO_EXISTE'>> {
    if (!(await this.motos.buscarPorId(motoId))) return Result.fail('NO_EXISTE');
    const { repuestos, entregas } = await this.historial.garantiasDeMoto(motoId);
    return Result.ok(garantiasDeLaMoto(repuestos, entregas, fechaColombia(this.reloj.ahora())));
  }
}
