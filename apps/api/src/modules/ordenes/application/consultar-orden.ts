import { Inject, Injectable } from '@nestjs/common';
import type { ResumenOrden } from '@tallerlab/contracts';
import {
  ALMACEN,
  type AlmacenArchivos,
  type ArchivoGuardado,
  esPersonal,
  Result,
  type UsuarioAutenticado,
} from '../../../shared/domain/index.js';
import { estadoDesde } from '../domain/estados-orden.js';
import { ORDEN_REPOSITORIO, type OrdenRepositorio } from '../domain/puertos.js';

type ErrorConsulta = 'NO_EXISTE' | 'PROHIBIDO';

@Injectable()
export class ConsultarOrden {
  constructor(
    @Inject(ORDEN_REPOSITORIO) private readonly ordenes: OrdenRepositorio,
    @Inject(ALMACEN) private readonly almacen: AlmacenArchivos,
  ) {}

  async resumen(
    actor: UsuarioAutenticado,
    id: string,
  ): Promise<Result<ResumenOrden, ErrorConsulta>> {
    const orden = await this.ordenes.resumen(id);
    if (!orden) return Result.fail('NO_EXISTE');
    if (!esPersonal(actor) && orden.propietarioId !== actor.id) return Result.fail('PROHIBIDO');
    if (actor.rol === 'MECANICO' && orden.mecanicoId !== actor.id) return Result.fail('PROHIBIDO');
    const { propietarioId: _, ...resumen } = orden;
    const estado = estadoDesde(orden.estado);
    const personal = esPersonal(actor);
    return Result.ok({
      ...resumen,
      // El id del mecánico solo le sirve al taller para asignar.
      mecanicoId: personal ? orden.mecanicoId : null,
      acciones: personal ? estado.acciones() : [],
      puedeProponer: personal && actor.rol !== 'RECEPCION' && estado.puedeProponer(),
    });
  }

  /** Firma o foto del checklist, con el mismo control de acceso que la orden. */
  async archivo(
    actor: UsuarioAutenticado,
    id: string,
    cual: 'firma' | number,
  ): Promise<Result<ArchivoGuardado, ErrorConsulta>> {
    const acceso = await this.resumen(actor, id);
    if (!acceso.ok) return acceso;
    const clave = await this.ordenes.archivo(id, cual);
    const archivo = clave ? await this.almacen.leer(clave) : null;
    return archivo ? Result.ok(archivo) : Result.fail('NO_EXISTE');
  }
}
