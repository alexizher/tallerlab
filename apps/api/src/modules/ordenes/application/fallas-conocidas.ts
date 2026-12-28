import { Inject, Injectable } from '@nestjs/common';
import type { FallaConocida, NuevaFallaConocida } from '@tallerlab/contracts';
import { Result } from '../../../shared/domain/index.js';
import { modeloNormalizado } from '../domain/falla-conocida.js';
import { FALLAS_CONOCIDAS, type FallasConocidasRepositorio } from '../domain/puertos.js';

/** Fallas que el taller ya vio en un modelo, para avisar al recibir otra moto igual. */
@Injectable()
export class FallasConocidas {
  constructor(@Inject(FALLAS_CONOCIDAS) private readonly fallas: FallasConocidasRepositorio) {}

  async registrar(entrada: NuevaFallaConocida): Promise<Result<void, 'NO_EXISTE'>> {
    const modelo = await this.fallas.modeloDeOrden(entrada.ordenId);
    if (!modelo) return Result.fail('NO_EXISTE');
    await this.fallas.registrar(modeloNormalizado(modelo), {
      descripcion: entrada.descripcion,
      solucion: entrada.solucion ?? null,
      ordenId: entrada.ordenId,
    });
    return Result.ok(undefined);
  }

  async deMoto(motoId: string): Promise<Result<readonly FallaConocida[], 'MOTO_NO_EXISTE'>> {
    const modelo = await this.fallas.modeloDeMoto(motoId);
    if (!modelo) return Result.fail('MOTO_NO_EXISTE');
    return Result.ok(await this.fallas.delModelo(modeloNormalizado(modelo)));
  }
}
