import { Inject, Injectable } from '@nestjs/common';
import type { PropuestaRepuesto } from '@tallerlab/contracts';
import {
  ALMACEN,
  type AlmacenArchivos,
  type ArchivoGuardado,
  Result,
  type UsuarioAutenticado,
} from '../../../shared/domain/index.js';
import { PROPUESTA_REPOSITORIO, type PropuestaRepositorio } from '../domain/puertos.js';
import { ConsultarOrden } from './consultar-orden.js';

@Injectable()
export class ConsultarPropuestas {
  constructor(
    @Inject(PROPUESTA_REPOSITORIO) private readonly propuestas: PropuestaRepositorio,
    @Inject(ALMACEN) private readonly almacen: AlmacenArchivos,
    private readonly orden: ConsultarOrden,
  ) {}

  async listar(
    actor: UsuarioAutenticado,
    ordenId: string,
  ): Promise<Result<readonly PropuestaRepuesto[], 'NO_EXISTE' | 'PROHIBIDO'>> {
    const acceso = await this.orden.resumen(actor, ordenId);
    if (!acceso.ok) return acceso;
    return Result.ok(await this.propuestas.listar(ordenId));
  }

  async foto(
    actor: UsuarioAutenticado,
    ordenId: string,
    propuestaId: string,
    indice: number,
  ): Promise<Result<ArchivoGuardado, 'NO_EXISTE' | 'PROHIBIDO'>> {
    const acceso = await this.orden.resumen(actor, ordenId);
    if (!acceso.ok) return acceso;
    const encontrada = await this.propuestas.buscar(propuestaId);
    if (encontrada?.propuesta.datos.ordenId !== ordenId) return Result.fail('NO_EXISTE');
    const clave = await this.propuestas.claveFoto(propuestaId, indice);
    const archivo = clave ? await this.almacen.leer(clave) : null;
    return archivo ? Result.ok(archivo) : Result.fail('NO_EXISTE');
  }
}
