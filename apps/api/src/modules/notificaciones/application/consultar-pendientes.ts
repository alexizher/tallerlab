import { Inject, Injectable } from '@nestjs/common';
import type { ResumenPendientes } from '@tallerlab/contracts';
import { Result, RELOJ, type Reloj } from '../../../shared/domain/index.js';
import { PENDIENTES_REPOSITORIO, type PendientesRepositorio } from '../domain/pendientes.js';
@Injectable()
export class ConsultarPendientes {
  constructor(
    @Inject(PENDIENTES_REPOSITORIO) private readonly repo: PendientesRepositorio,
    @Inject(RELOJ) private readonly reloj: Reloj,
  ) {}
  async ejecutar(usuarioId: string): Promise<Result<ResumenPendientes, 'CLIENTE_NO_EXISTE'>> {
    const lista = await this.repo.listar(usuarioId, this.reloj.ahora());
    return lista ? Result.ok(lista) : Result.fail('CLIENTE_NO_EXISTE');
  }
  async leer(usuarioId: string, hasta: Date): Promise<Result<void, 'FECHA_INVALIDA'>> {
    if (hasta > this.reloj.ahora()) return Result.fail('FECHA_INVALIDA');
    await this.repo.leer(usuarioId, hasta);
    return Result.ok(undefined);
  }
}
