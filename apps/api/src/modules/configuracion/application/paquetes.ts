import { Inject, Injectable } from '@nestjs/common';
import { Result } from '../../../shared/domain/index.js';
import {
  type DatosPaquete,
  PAQUETE_REPOSITORIO,
  type PaqueteRepositorio,
  type PaqueteVista,
  type RepuestoIncluido,
} from '../domain/puertos.js';

export type ErrorPaquete =
  'NOMBRE_REPETIDO' | 'REPUESTO_NO_EXISTE' | 'REPUESTO_REPETIDO' | 'NO_EXISTE';

@Injectable()
export class Paquetes {
  constructor(@Inject(PAQUETE_REPOSITORIO) private readonly paquetes: PaqueteRepositorio) {}

  /** Los clientes solo ven los paquetes activos. */
  listar(soloActivos: boolean): Promise<readonly PaqueteVista[]> {
    return this.paquetes.listar(soloActivos);
  }

  async crear(datos: {
    nombre: string;
    descripcion?: string | undefined;
    precioManoObra: number;
    minutosEstimados: number;
    kilometraje?: number | null | undefined;
    revisiones?: readonly string[] | undefined;
    repuestos: readonly RepuestoIncluido[];
  }): Promise<Result<PaqueteVista, ErrorPaquete>> {
    if (await this.paquetes.existeNombre(datos.nombre)) return Result.fail('NOMBRE_REPETIDO');
    const repuestos = await this.validarRepuestos(datos.repuestos);
    if (!repuestos.ok) return repuestos;
    return Result.ok(await this.paquetes.crear(datos));
  }

  async actualizar(id: string, cambios: DatosPaquete): Promise<Result<PaqueteVista, ErrorPaquete>> {
    if (cambios.nombre && (await this.paquetes.existeNombre(cambios.nombre, id))) {
      return Result.fail('NOMBRE_REPETIDO');
    }
    if (cambios.repuestos) {
      const repuestos = await this.validarRepuestos(cambios.repuestos);
      if (!repuestos.ok) return repuestos;
    }
    const paquete = await this.paquetes.actualizar(id, cambios);
    return paquete ? Result.ok(paquete) : Result.fail('NO_EXISTE');
  }

  private async validarRepuestos(
    repuestos: readonly RepuestoIncluido[],
  ): Promise<Result<void, 'REPUESTO_NO_EXISTE' | 'REPUESTO_REPETIDO'>> {
    const ids = repuestos.map((r) => r.repuestoId);
    if (new Set(ids).size !== ids.length) return Result.fail('REPUESTO_REPETIDO');
    if (ids.length > 0 && !(await this.paquetes.repuestosExisten(ids))) {
      return Result.fail('REPUESTO_NO_EXISTE');
    }
    return Result.ok(undefined);
  }
}
