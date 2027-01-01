import { DomainEvent, Result } from '../../../shared/domain/index.js';
import {
  faltaPiezaDelCliente,
  procedenciaDe,
  type ProcedenciaRepuesto,
} from '@tallerlab/contracts';
import type { DatosPiezaOrden, LineaOrden, TipoLinea } from './orden.js';

export type EstadoPropuesta = 'PENDIENTE' | 'ESPERANDO_PAGO' | 'APROBADA' | 'RECHAZADA';

export interface DatosPropuesta extends DatosPiezaOrden {
  readonly id: string;
  readonly ordenId: string;
  readonly tipo: TipoLinea;
  readonly repuestoId: string | null;
  readonly descripcion: string;
  readonly cantidad: number;
  readonly precioUnitario: number;
  readonly motivo: string;
  readonly estado: EstadoPropuesta;
  /** El taller pide pagar el repuesto antes de pedirlo. */
  readonly requierePagoAnticipado: boolean;
  /** El cliente ya subió el comprobante de pago. */
  readonly tieneComprobante: boolean;
  /** Cuándo llegó la pieza que trae el cliente, y quién la recibió. */
  readonly piezaEntregadaEn?: Date | null;
  readonly piezaRecibidaPor?: string | null;
}

export class RepuestoPropuesto extends DomainEvent<{
  propuestaId: string;
  descripcion: string;
  total: number;
  anticipoRecalculado?: boolean;
  procedencia?: ProcedenciaRepuesto | null;
}> {
  readonly type = 'ordenes.repuesto_propuesto';
}

export class RepuestoAprobado extends DomainEvent<{
  propuestaId: string;
  repuestoId: string | null;
  cantidad: number;
}> {
  readonly type = 'ordenes.repuesto_aprobado';
}

export class RepuestoRechazado extends DomainEvent<{ propuestaId: string }> {
  readonly type = 'ordenes.repuesto_rechazado';
}

/** El dueño subió el comprobante del anticipo: mostrador debe revisarlo. */
export class ComprobanteAnticipoSubido extends DomainEvent<{
  propuestaId: string;
  descripcion: string;
}> {
  readonly type = 'ordenes.comprobante_anticipo_subido';
}

/** Mostrador no pudo validar el comprobante: el dueño debe subir otro. */
export class ComprobanteAnticipoRechazado extends DomainEvent<{
  propuestaId: string;
  descripcion: string;
}> {
  readonly type = 'ordenes.comprobante_anticipo_rechazado';
}

/** Mostrador canceló el repuesto porque el cliente no pagó el anticipo. */
export class AnticipoCancelado extends DomainEvent<{
  propuestaId: string;
  descripcion: string;
}> {
  readonly type = 'ordenes.anticipo_cancelado';
}

/** Repuesto adicional que el mecánico propone y el cliente decide. */
export class Propuesta {
  private constructor(readonly datos: DatosPropuesta) {}

  /** La mano de obra no sale del inventario: nunca lleva repuesto asociado. */
  static nueva(datos: Omit<DatosPropuesta, 'estado' | 'tieneComprobante'>): Propuesta {
    const repuestoId = datos.tipo === 'MANO_OBRA' ? null : datos.repuestoId;
    return new Propuesta({ ...datos, repuestoId, estado: 'PENDIENTE', tieneComprobante: false });
  }

  static desde(datos: DatosPropuesta): Propuesta {
    return new Propuesta(datos);
  }

  get total(): number {
    return this.datos.cantidad * this.datos.precioUnitario;
  }

  get esperaPago(): boolean {
    return this.datos.estado === 'ESPERANDO_PAGO';
  }

  /**
   * Devuelve la propuesta resuelta; una propuesta solo se decide una vez.
   * Si exige pago anticipado, aprobar la deja esperando el pago.
   */
  resolver(aprobar: boolean): Result<Propuesta, 'YA_RESUELTA'> {
    if (this.datos.estado !== 'PENDIENTE') return Result.fail('YA_RESUELTA');
    const estado: EstadoPropuesta = !aprobar
      ? 'RECHAZADA'
      : this.datos.requierePagoAnticipado
        ? 'ESPERANDO_PAGO'
        : 'APROBADA';
    return Result.ok(new Propuesta({ ...this.datos, estado }));
  }

  corregir(
    cambios: Pick<DatosPropuesta, 'descripcion' | 'cantidad' | 'precioUnitario' | 'motivo'>,
  ): Result<Propuesta, 'YA_RESUELTA' | 'FALTA_MOTIVO' | 'COMPROBANTE_PENDIENTE'> {
    if (this.datos.estado !== 'PENDIENTE' && !this.esperaPago) return Result.fail('YA_RESUELTA');
    if (this.esperaPago && this.datos.tieneComprobante) return Result.fail('COMPROBANTE_PENDIENTE');
    if (this.datos.tipo === 'REPUESTO' && cambios.motivo.trim().length < 5) {
      return Result.fail('FALTA_MOTIVO');
    }
    return Result.ok(new Propuesta({ ...this.datos, ...cambios }));
  }

  ajustarAprobada(
    cambios: Pick<DatosPropuesta, 'descripcion' | 'cantidad' | 'precioUnitario' | 'motivo'>,
  ): Result<{ propuesta: Propuesta; reaprobar: boolean }, 'YA_RESUELTA' | 'FALTA_MOTIVO'> {
    if (this.datos.estado !== 'APROBADA') return Result.fail('YA_RESUELTA');
    if (this.datos.tipo === 'REPUESTO' && cambios.motivo.trim().length < 5)
      return Result.fail('FALTA_MOTIVO');
    const propuesta = new Propuesta({ ...this.datos, ...cambios });
    return Result.ok({
      propuesta,
      reaprobar:
        cambios.descripcion.trim() !== this.datos.descripcion.trim() ||
        propuesta.total > this.total,
    });
  }

  reenviar(id: string): Propuesta {
    // El anticipo ya recibido sigue como crédito de la orden, no se vuelve a pedir.
    return new Propuesta({
      ...this.datos,
      id,
      estado: 'PENDIENTE',
      tieneComprobante: false,
      requierePagoAnticipado: false,
    });
  }

  /** El taller confirma el pago: pasa a aprobada, siempre que haya comprobante. */
  confirmarPago(): Result<Propuesta, 'NO_ESPERA_PAGO' | 'FALTA_COMPROBANTE'> {
    if (!this.esperaPago) return Result.fail('NO_ESPERA_PAGO');
    if (!this.datos.tieneComprobante) return Result.fail('FALTA_COMPROBANTE');
    return Result.ok(new Propuesta({ ...this.datos, estado: 'APROBADA' }));
  }

  /** Se vence el plazo sin pago: la propuesta queda rechazada. */
  cancelarPorFaltaDePago(): Result<Propuesta, 'NO_ESPERA_PAGO'> {
    if (!this.esperaPago) return Result.fail('NO_ESPERA_PAGO');
    return Result.ok(new Propuesta({ ...this.datos, estado: 'RECHAZADA' }));
  }

  /** Mostrador recibe la pieza que trae el cliente. Puede llegar antes de que confirme. */
  recibirPieza(
    recibidaPor: string,
    ahora: Date,
  ): Result<Propuesta, 'NO_LA_TRAE_EL_CLIENTE' | 'YA_RESUELTA' | 'PIEZA_YA_RECIBIDA'> {
    if (this.datos.procedencia !== 'TRAIDO_POR_CLIENTE')
      return Result.fail('NO_LA_TRAE_EL_CLIENTE');
    if (this.datos.estado === 'RECHAZADA') return Result.fail('YA_RESUELTA');
    if (!faltaPiezaDelCliente(this.datos)) return Result.fail('PIEZA_YA_RECIBIDA');
    return Result.ok(
      new Propuesta({ ...this.datos, piezaEntregadaEn: ahora, piezaRecibidaPor: recibidaPor }),
    );
  }

  /** Línea que entra a la orden cuando el cliente aprueba. */
  comoLinea(): LineaOrden {
    return {
      propuestaId: this.datos.id,
      tipo: this.datos.tipo,
      repuestoId: this.datos.repuestoId,
      descripcion: this.datos.descripcion,
      cantidad: this.datos.cantidad,
      precioUnitario: this.datos.precioUnitario,
      origen: 'ADICIONAL',
      procedencia: this.datos.tipo === 'REPUESTO' ? procedenciaDe(this.datos) : null,
      marca: this.datos.marca ?? null,
      vidaDefinida: this.datos.vidaDefinida ?? false,
      vidaKm: this.datos.vidaKm ?? null,
      vidaTiempo: this.datos.vidaTiempo ?? null,
      vidaUnidad: this.datos.vidaUnidad ?? 'DIAS',
    };
  }
}

/**
 * Hay stock si cada repuesto aprobado está en inventario con la cantidad pedida.
 * Un ítem que no viene del inventario hay que conseguirlo, y el que trae el cliente hay que
 * esperarlo hasta que lo entregue. La mano de obra no pide stock.
 */
export function hayStockPara(
  aprobadas: readonly Propuesta[],
  stock: ReadonlyMap<string, number>,
): boolean {
  return aprobadas.every((p) => {
    const { tipo, repuestoId, cantidad } = p.datos;
    if (tipo === 'MANO_OBRA') return true;
    if (p.datos.procedencia === 'TRAIDO_POR_CLIENTE') return !faltaPiezaDelCliente(p.datos);
    return repuestoId !== null && (stock.get(repuestoId) ?? 0) >= cantidad;
  });
}
