import { Inject, Injectable } from '@nestjs/common';
import {
  puedeCrearBahia,
  Result,
  type ConsultaPlan,
  PLAN_DEL_TALLER,
} from '../../../shared/domain/index.js';
import { BAHIA_REPOSITORIO, type BahiaRepositorio, type BahiaVista } from '../domain/puertos.js';

@Injectable()
export class Bahias {
  constructor(
    @Inject(BAHIA_REPOSITORIO) private readonly bahias: BahiaRepositorio,
    @Inject(PLAN_DEL_TALLER) private readonly plan: ConsultaPlan,
  ) {}

  listar(): Promise<readonly BahiaVista[]> {
    return this.bahias.listar();
  }

  async crear(nombre: string): Promise<Result<BahiaVista, 'NOMBRE_REPETIDO' | 'LIMITE_DEL_PLAN'>> {
    if (await this.bahias.existeNombre(nombre)) return Result.fail('NOMBRE_REPETIDO');
    if (!(await this.hayCupo())) return Result.fail('LIMITE_DEL_PLAN');
    return Result.ok(await this.bahias.crear(nombre));
  }

  async actualizar(
    id: string,
    cambios: { nombre?: string | undefined; activa?: boolean | undefined },
  ): Promise<Result<BahiaVista, 'NOMBRE_REPETIDO' | 'NO_EXISTE' | 'LIMITE_DEL_PLAN'>> {
    if (cambios.nombre && (await this.bahias.existeNombre(cambios.nombre, id))) {
      return Result.fail('NOMBRE_REPETIDO');
    }
    // Reactivar una bahía gasta cupo igual que crearla.
    if (cambios.activa === true) {
      const actual = (await this.bahias.listar()).find((b) => b.id === id);
      if (actual && !actual.activa && !(await this.hayCupo()))
        return Result.fail('LIMITE_DEL_PLAN');
    }
    const bahia = await this.bahias.actualizar(id, cambios);
    return bahia ? Result.ok(bahia) : Result.fail('NO_EXISTE');
  }

  private async hayCupo(): Promise<boolean> {
    return puedeCrearBahia(await this.plan.actual(), await this.bahias.contarActivas());
  }
}
