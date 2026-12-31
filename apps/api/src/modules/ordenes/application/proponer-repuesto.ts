import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  MAX_FOTOS_PROPUESTA,
  procedenciaDe,
  type NuevaPropuesta,
  type NuevoRepuestoOrden,
} from '@tallerlab/contracts';
import {
  type ErrorImagen,
  RELOJ,
  type Reloj,
  Result,
  type UsuarioAutenticado,
} from '../../../shared/domain/index.js';
import type { TransicionInvalida } from '../domain/estados-orden.js';
import { Propuesta, RepuestoPropuesto } from '../domain/propuesta.js';
import {
  ORDEN_REPOSITORIO,
  type OrdenRepositorio,
  PROPUESTA_REPOSITORIO,
  type PropuestaRepositorio,
  VersionDesactualizadaError,
} from '../domain/puertos.js';

import { GuardarFotosPropuesta } from './fotos-propuesta.js';

export type ErrorPropuesta =
  | 'NO_EXISTE'
  | 'PROHIBIDO'
  | 'REPUESTO_NO_EXISTE'
  | 'SIN_FOTOS'
  | 'DEMASIADAS_FOTOS'
  | 'VERSION_DESACTUALIZADA'
  | TransicionInvalida
  | ErrorImagen;

@Injectable()
export class ProponerRepuesto {
  constructor(
    @Inject(ORDEN_REPOSITORIO) private readonly ordenes: OrdenRepositorio,
    @Inject(PROPUESTA_REPOSITORIO) private readonly propuestas: PropuestaRepositorio,
    private readonly guardarFotos: GuardarFotosPropuesta,
    @Inject(RELOJ) private readonly reloj: Reloj,
  ) {}

  /** El mecánico pide un repuesto con su evidencia; la orden queda esperando al cliente. */
  async ejecutar(
    actor: UsuarioAutenticado,
    ordenId: string,
    datos: NuevaPropuesta,
    fotos: readonly Buffer[],
  ): Promise<Result<string, ErrorPropuesta>> {
    if (fotos.length === 0 && datos.tipo === 'REPUESTO') return Result.fail('SIN_FOTOS');
    if (fotos.length > MAX_FOTOS_PROPUESTA) return Result.fail('DEMASIADAS_FOTOS');

    const orden = await this.ordenes.cargar(ordenId);
    if (!orden) return Result.fail('NO_EXISTE');
    if (!orden.permiteA(actor)) return Result.fail('PROHIBIDO');
    if (datos.tipo === 'REPUESTO' && !(await this.repuestoDisponible(datos.repuestoId))) {
      return Result.fail('REPUESTO_NO_EXISTE');
    }
    const cambio = orden.proponerRepuesto(actor.id);
    if (!cambio.ok) return cambio;

    const id = randomUUID();
    const propuesta = Propuesta.nueva({
      id,
      ordenId,
      tipo: datos.tipo,
      repuestoId: datos.repuestoId ?? null,
      procedencia: datos.tipo === 'REPUESTO' ? procedenciaDe(datos) : null,
      marca: datos.marca ?? null,
      vidaDefinida: datos.vida !== undefined,
      ...datos.vida,
      descripcion: datos.descripcion,
      cantidad: datos.cantidad,
      precioUnitario: datos.precioUnitario,
      motivo: datos.motivo,
      requierePagoAnticipado: datos.requierePagoAnticipado,
      ...(datos.piezaEnTaller
        ? { piezaEntregadaEn: this.reloj.ahora(), piezaRecibidaPor: actor.id }
        : {}),
    });
    const guardadas = await this.guardarFotos.ejecutar(ordenId, id, fotos);
    if (!guardadas.ok) return guardadas;
    orden.registrar(
      new RepuestoPropuesto(ordenId, {
        propuestaId: id,
        descripcion: datos.descripcion,
        total: propuesta.total,
        procedencia: propuesta.datos.procedencia ?? null,
      }),
    );

    try {
      await this.propuestas.guardarNueva(orden, propuesta, guardadas.value, actor.id);
      return Result.ok(id);
    } catch (error) {
      if (error instanceof VersionDesactualizadaError) return Result.fail('VERSION_DESACTUALIZADA');
      throw error;
    }
  }

  async agregarAOrden(
    actor: UsuarioAutenticado,
    ordenId: string,
    datos: NuevoRepuestoOrden,
  ): Promise<Result<void, ErrorPropuesta>> {
    const orden = await this.ordenes.cargar(ordenId);
    if (!orden) return Result.fail('NO_EXISTE');
    if (!orden.permiteA(actor)) return Result.fail('PROHIBIDO');
    if (orden.version !== datos.version) return Result.fail('VERSION_DESACTUALIZADA');
    if (!['EN_DIAGNOSTICO', 'EN_REPARACION', 'ESPERANDO_APROBACION'].includes(orden.estado)) {
      return Result.fail('TRANSICION_INVALIDA');
    }
    if (!(await this.repuestoDisponible(datos.repuestoId))) {
      return Result.fail('REPUESTO_NO_EXISTE');
    }

    const { version: _, vida, ...pieza } = datos;
    try {
      await this.ordenes.guardarCambios(orden, [
        {
          ...pieza,
          marca: datos.marca ?? null,
          ...vida,
          vidaDefinida: true,
          repuestoId: datos.repuestoId ?? null,
          tipo: 'REPUESTO',
          origen: 'ADICIONAL',
        },
      ]);
      return Result.ok(undefined);
    } catch (error) {
      if (error instanceof VersionDesactualizadaError) return Result.fail('VERSION_DESACTUALIZADA');
      throw error;
    }
  }

  private async repuestoDisponible(id?: string): Promise<boolean> {
    return !id || (await this.propuestas.stock([id])).has(id);
  }
}
