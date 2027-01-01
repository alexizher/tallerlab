import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { CorreccionPropuesta } from '@tallerlab/contracts';
import {
  ALMACEN,
  type AlmacenArchivos,
  esAdmin,
  Result,
  type UsuarioAutenticado,
} from '../../../shared/domain/index.js';
import type { Orden } from '../domain/orden.js';
import { type Propuesta, RepuestoRechazado, RepuestoPropuesto } from '../domain/propuesta.js';
import {
  ORDEN_REPOSITORIO,
  type OrdenRepositorio,
  PROPUESTA_REPOSITORIO,
  type PropuestaRepositorio,
  PropuestaCambiadaError,
  PropuestaYaResueltaError,
  VersionDesactualizadaError,
} from '../domain/puertos.js';
import { avanzarSiNoQuedanPendientes } from './avanzar-orden.js';
import { REINTENTAR } from './con-reintento.js';

export type ErrorCorreccion =
  | 'NO_EXISTE'
  | 'PROHIBIDO'
  | 'YA_RESUELTA'
  | 'PRECIO_CAMBIO'
  | 'PIEZA_CLIENTE_SIN_COBRO'
  | 'FALTA_MOTIVO'
  | 'OCUPADO'
  | 'ORDEN_CERRADA'
  | 'COMPROBANTE_PENDIENTE';

export const CERRADAS = new Set(['PAGADA', 'ENTREGADA', 'CANCELADA']);
export const INTENTOS = 3;

@Injectable()
export class CorregirPropuesta {
  private readonly logger = new Logger(CorregirPropuesta.name);

  constructor(
    @Inject(ORDEN_REPOSITORIO) private readonly ordenes: OrdenRepositorio,
    @Inject(PROPUESTA_REPOSITORIO) private readonly propuestas: PropuestaRepositorio,
    @Inject(ALMACEN) private readonly almacen: AlmacenArchivos,
  ) {}

  async editar(
    actor: UsuarioAutenticado,
    propuestaId: string,
    cambios: CorreccionPropuesta,
  ): Promise<Result<void, ErrorCorreccion>> {
    for (let intento = 0; intento < INTENTOS; intento++) {
      const encontrada = await this.propuestas.buscar(propuestaId);
      if (!encontrada) return Result.fail('NO_EXISTE');
      const antes = encontrada.propuesta;
      const orden = await this.ordenes.cargar(antes.datos.ordenId);
      if (!orden) return Result.fail('NO_EXISTE');
      if (!puedeCorregir(actor, orden)) return Result.fail('PROHIBIDO');
      if (CERRADAS.has(orden.estado)) return Result.fail('ORDEN_CERRADA');
      if (antes.datos.procedencia === 'TRAIDO_POR_CLIENTE' && cambios.precioUnitario !== 0) {
        return Result.fail('PIEZA_CLIENTE_SIN_COBRO');
      }
      let despues: Propuesta;
      let reenviar = false;
      if (antes.datos.estado === 'APROBADA') {
        const ajuste = antes.ajustarAprobada(cambios);
        if (!ajuste.ok) return Result.fail(ajuste.error);
        reenviar = ajuste.value.reaprobar;
        despues = reenviar ? ajuste.value.propuesta.reenviar(randomUUID()) : ajuste.value.propuesta;
        if (reenviar) orden.reabrirAprobacion(actor.id);
      } else {
        const correccion = antes.corregir(cambios);
        if (!correccion.ok) return Result.fail(correccion.error);
        despues = correccion.value;
      }
      const anticipoRecalculado = antes.esperaPago && antes.total !== despues.total;
      if (reenviar || anticipoRecalculado) {
        orden.registrar(
          new RepuestoPropuesto(orden.id, {
            propuestaId: despues.datos.id,
            descripcion: despues.datos.descripcion,
            total: despues.total,
            anticipoRecalculado,
            procedencia: despues.datos.procedencia ?? null,
          }),
        );
      }
      try {
        await this.borrarFotos(
          await this.propuestas.guardarEdicion(orden, antes, despues, actor.id),
        );
        return Result.ok(undefined);
      } catch (error) {
        if (error instanceof VersionDesactualizadaError) continue;
        if (error instanceof PropuestaCambiadaError) return Result.fail('PRECIO_CAMBIO');
        if (error instanceof PropuestaYaResueltaError) return Result.fail('YA_RESUELTA');
        throw error;
      }
    }
    return Result.fail('OCUPADO');
  }

  async retirar(
    actor: UsuarioAutenticado,
    propuestaId: string,
  ): Promise<Result<void, ErrorCorreccion>> {
    if (!esAdmin(actor)) return Result.fail('PROHIBIDO');
    for (let intento = 0; intento < INTENTOS; intento++) {
      const resultado = await this.intentarRetiro(actor, propuestaId);
      if (resultado !== REINTENTAR) return resultado;
    }
    return Result.fail('OCUPADO');
  }

  private async intentarRetiro(
    actor: UsuarioAutenticado,
    propuestaId: string,
  ): Promise<Result<void, ErrorCorreccion> | typeof REINTENTAR> {
    const encontrada = await this.propuestas.buscar(propuestaId);
    if (!encontrada) return Result.fail('NO_EXISTE');
    const propuesta = encontrada.propuesta;
    const orden = await this.ordenes.cargar(propuesta.datos.ordenId);
    if (!orden) return Result.fail('NO_EXISTE');
    if (CERRADAS.has(orden.estado)) return Result.fail('ORDEN_CERRADA');

    if (propuesta.datos.estado === 'APROBADA') {
      try {
        const resultado = await this.propuestas.guardarRetiroAprobada(orden, propuesta, actor.id);
        if (resultado.estado === 'SIN_LINEA') return Result.fail('NO_EXISTE');
        if (resultado.estado === 'PAGOS_SUPERAN') return Result.fail('ORDEN_CERRADA');
        await this.borrarFotos(resultado.fotos);
        return Result.ok(undefined);
      } catch (error) {
        if (error instanceof VersionDesactualizadaError) return REINTENTAR;
        throw error;
      }
    }

    if (propuesta.datos.estado !== 'PENDIENTE') return Result.fail('YA_RESUELTA');
    orden.registrar(new RepuestoRechazado(orden.id, { propuestaId }));
    await avanzarSiNoQuedanPendientes(this.propuestas, orden, propuesta, actor.id);
    try {
      const fotos = await this.propuestas.guardarRetiroPendiente(orden, propuesta, actor.id);
      await this.borrarFotos(fotos);
      return Result.ok(undefined);
    } catch (error) {
      if (error instanceof PropuestaYaResueltaError) return Result.fail('YA_RESUELTA');
      if (error instanceof VersionDesactualizadaError) return REINTENTAR;
      throw error;
    }
  }

  private async borrarFotos(claves: readonly string[]): Promise<void> {
    for (const clave of claves) {
      try {
        await this.almacen.borrar(clave);
      } catch (error) {
        this.logger.warn(`No se pudo borrar la foto de propuesta ${clave}: ${String(error)}`);
      }
    }
  }
}

export function puedeCorregir(actor: UsuarioAutenticado, orden: Orden): boolean {
  return esAdmin(actor) || (actor.rol === 'MECANICO' && orden.permiteA(actor));
}
