import { Inject, Injectable } from '@nestjs/common';
import { Result, type UsuarioAutenticado } from '../../../shared/domain/index.js';
import { type MotoVista, puedeVerMoto } from '../domain/moto.js';
import { MOTO_REPOSITORIO, type MotoRepositorio } from '../domain/puertos.js';

export type ErrorAccesoMoto = 'NO_EXISTE' | 'PROHIBIDO';

@Injectable()
export class ObtenerMoto {
  constructor(@Inject(MOTO_REPOSITORIO) private readonly motos: MotoRepositorio) {}

  async ejecutar(
    usuario: UsuarioAutenticado,
    motoId: string,
  ): Promise<Result<MotoVista, ErrorAccesoMoto>> {
    const moto = await this.motos.buscarPorId(motoId);
    if (!moto) return Result.fail('NO_EXISTE');
    if (!puedeVerMoto(usuario, moto)) return Result.fail('PROHIBIDO');
    return Result.ok(moto);
  }
}
