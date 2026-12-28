import { Inject, Injectable } from '@nestjs/common';
import { Result, type UsuarioAutenticado } from '../../../shared/domain/index.js';
import { MOTO_REPOSITORIO, type MotoRepositorio } from '../domain/puertos.js';
import { type ErrorAccesoMoto, ObtenerMoto } from './obtener-moto.js';

@Injectable()
export class EliminarMoto {
  constructor(
    @Inject(MOTO_REPOSITORIO) private readonly motos: MotoRepositorio,
    private readonly obtener: ObtenerMoto,
  ) {}

  /** Solo se borra una moto sin reservas ni órdenes, para no perder historial. */
  async ejecutar(
    actor: UsuarioAutenticado,
    motoId: string,
  ): Promise<Result<void, ErrorAccesoMoto | 'TIENE_HISTORIAL'>> {
    const moto = await this.obtener.ejecutar(actor, motoId);
    if (!moto.ok) return moto;
    if (await this.motos.tieneHistorial(motoId)) return Result.fail('TIENE_HISTORIAL');
    await this.motos.eliminar(motoId);
    return Result.ok(undefined);
  }
}
