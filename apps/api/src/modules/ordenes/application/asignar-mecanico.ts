import { Inject, Injectable } from '@nestjs/common';
import { Result } from '../../../shared/domain/index.js';
import {
  type MecanicoAsignable,
  ORDEN_REPOSITORIO,
  type OrdenRepositorio,
  VersionDesactualizadaError,
} from '../domain/puertos.js';

export type ErrorAsignacion =
  'NO_EXISTE' | 'MECANICO_NO_VALIDO' | 'ORDEN_CERRADA' | 'VERSION_DESACTUALIZADA';

/** Solo el admin llega aquí (lo exige el controlador). */
@Injectable()
export class AsignarMecanico {
  constructor(@Inject(ORDEN_REPOSITORIO) private readonly ordenes: OrdenRepositorio) {}

  mecanicos(): Promise<readonly MecanicoAsignable[]> {
    return this.ordenes.mecanicos();
  }

  async ejecutar(entrada: {
    ordenId: string;
    mecanicoId: string | null;
    version: number;
  }): Promise<Result<void, ErrorAsignacion>> {
    const orden = await this.ordenes.cargar(entrada.ordenId);
    if (!orden) return Result.fail('NO_EXISTE');
    if (orden.version !== entrada.version) return Result.fail('VERSION_DESACTUALIZADA');
    if (entrada.mecanicoId !== null && !(await this.esMecanico(entrada.mecanicoId))) {
      return Result.fail('MECANICO_NO_VALIDO');
    }

    const asignacion = orden.asignarMecanico(entrada.mecanicoId);
    if (!asignacion.ok) return asignacion;
    try {
      await this.ordenes.guardarCambios(orden);
      return Result.ok(undefined);
    } catch (error) {
      if (error instanceof VersionDesactualizadaError) return Result.fail('VERSION_DESACTUALIZADA');
      throw error;
    }
  }

  private async esMecanico(id: string): Promise<boolean> {
    return (await this.ordenes.mecanicos()).some((m) => m.id === id);
  }
}
