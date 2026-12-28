import type {
  AccionOrden,
  PagoRegistrado as PagoDTO,
  ProcedenciaRepuesto,
} from '@tallerlab/contracts';
import {
  AggregateRoot,
  DomainEvent,
  Result,
  type UsuarioAutenticado,
} from '../../../shared/domain/index.js';
import {
  type EstadoOrden,
  estadoDesde,
  type NombreEstado,
  type TransicionInvalida,
} from './estados-orden.js';

export type TipoLinea = 'MANO_OBRA' | 'REPUESTO';

export interface DatosPiezaOrden {
  readonly procedencia?: ProcedenciaRepuesto | null;
  readonly marca?: string | null;
  readonly vidaDefinida?: boolean;
  readonly vidaKm?: number | null;
  readonly vidaTiempo?: number | null;
  readonly vidaUnidad?: string;
}

export interface LineaOrden extends DatosPiezaOrden {
  /** La propuesta que originó una línea adicional; null en líneas iniciales. */
  readonly propuestaId?: string | null;
  readonly tipo: TipoLinea;
  readonly repuestoId: string | null;
  readonly descripcion: string;
  readonly cantidad: number;
  readonly precioUnitario: number;
  readonly origen: 'PAQUETE' | 'ADICIONAL';
}

export interface PuntoChecklist {
  readonly item: string;
  readonly estado: 'BIEN' | 'DANO' | 'NO_APLICA';
  readonly nota: string | null;
  readonly fotoKey: string | null;
}

export interface DatosRecepcion {
  readonly motoId: string;
  readonly reservaId: string | null;
  readonly kmIngreso: number;
  readonly gasolina: number;
  /** Lo que reporta el cliente si entra por una falla; null si viene por un paquete. */
  readonly fallaReportada: string | null;
  readonly firmaIngresoKey: string;
  readonly lineas: readonly LineaOrden[];
  readonly checklist: readonly PuntoChecklist[];
  /** Cómo piensa pagar el cliente, si lo dijo. */
  readonly medioPrevisto?: MetodoPago | null;
  /** Abono entregado en la recepción; se guarda con la orden. */
  readonly anticipo?: AnticipoRecepcion | null;
}

export interface AnticipoRecepcion {
  readonly valor: number;
  readonly metodo: MetodoPago;
  /** Quien recibió la moto y el dinero. */
  readonly registradoPor: string;
}

export class OrdenRecibida extends DomainEvent<{
  motoId: string;
  reservaId: string | null;
  kmIngreso: number;
}> {
  readonly type = 'ordenes.orden_recibida';
}

export function totalDe(lineas: readonly LineaOrden[]): number {
  return lineas.reduce((suma, l) => suma + l.cantidad * l.precioUnitario, 0);
}

export class EstadoOrdenCambiado extends DomainEvent<{
  de: NombreEstado;
  a: NombreEstado;
  actorId: string | null;
}> {
  readonly type = 'ordenes.estado_cambiado';
}

/** Le tocó una orden a un mecánico. */
export class MecanicoAsignado extends DomainEvent<{ mecanicoId: string }> {
  readonly type = 'ordenes.mecanico_asignado';
}

/** La moto quedó lista: dispara el aviso al cliente y el cobro. */
export class OrdenLista extends DomainEvent<{ motoId: string }> {
  readonly type = 'ordenes.orden_lista';
}

export type MetodoPago = PagoDTO['metodo'];

export class PagoRegistrado extends DomainEvent<{
  motoId: string;
  valor: number;
  metodo: MetodoPago;
}> {
  readonly type = 'ordenes.pago_registrado';
}

/** La moto salió del taller: arranca la garantía de lo instalado. */
export class OrdenEntregada extends DomainEvent<{ motoId: string }> {
  readonly type = 'ordenes.orden_entregada';
}

const ESTADOS_CERRADOS: readonly NombreEstado[] = ['ENTREGADA', 'CANCELADA'];

export interface DatosEstado {
  readonly motoId: string;
  readonly estado: NombreEstado;
  readonly version: number;
  readonly mecanicoId: string | null;
}

/** Orden de trabajo: nace en la recepción y avanza por los estados. */
export class Orden extends AggregateRoot {
  private estadoActual: EstadoOrden;
  private mecanico: string | null;

  private constructor(
    id: string,
    readonly motoId: string,
    estado: NombreEstado,
    /** Versión leída: el repositorio solo guarda si nadie la cambió mientras tanto. */
    readonly version: number,
    mecanicoId: string | null,
    readonly recepcion: (DatosRecepcion & { readonly total: number }) | null,
  ) {
    super(id);
    this.estadoActual = estadoDesde(estado);
    this.mecanico = mecanicoId;
  }

  static recibir(id: string, datos: DatosRecepcion): Orden {
    const orden = new Orden(id, datos.motoId, 'RECIBIDA', 0, null, {
      ...datos,
      total: totalDe(datos.lineas),
    });
    orden.record(
      new OrdenRecibida(id, {
        motoId: datos.motoId,
        reservaId: datos.reservaId,
        kmIngreso: datos.kmIngreso,
      }),
    );
    return orden;
  }

  static desde(id: string, datos: DatosEstado): Orden {
    return new Orden(id, datos.motoId, datos.estado, datos.version, datos.mecanicoId, null);
  }

  get estado(): NombreEstado {
    return this.estadoActual.nombre;
  }

  get mecanicoId(): string | null {
    return this.mecanico;
  }

  /** El admin elige quién trabaja la orden; null la deja sin mecánico. */
  asignarMecanico(mecanicoId: string | null): Result<void, 'ORDEN_CERRADA'> {
    if (ESTADOS_CERRADOS.includes(this.estado)) return Result.fail('ORDEN_CERRADA');
    if (mecanicoId && mecanicoId !== this.mecanico)
      this.record(new MecanicoAsignado(this.id, { mecanicoId }));
    this.mecanico = mecanicoId;
    return Result.ok(undefined);
  }

  /** El mecánico solo ve y trabaja las órdenes que le asignaron. */
  permiteA(actor: Pick<UsuarioAutenticado, 'id' | 'rol'>): boolean {
    return actor.rol !== 'MECANICO' || this.mecanico === actor.id;
  }

  acciones(): AccionOrden[] {
    return this.estadoActual.acciones();
  }

  /** Una corrección que exige otra decisión reabre cualquier orden aún sin cerrar. */
  reabrirAprobacion(actorId: string): Result<void, TransicionInvalida> {
    if (['PAGADA', 'ENTREGADA', 'CANCELADA'].includes(this.estado))
      return Result.fail('TRANSICION_INVALIDA');
    if (this.estado !== 'ESPERANDO_APROBACION')
      this.cambiarA(estadoDesde('ESPERANDO_APROBACION'), actorId);
    return Result.ok(undefined);
  }

  /**
   * Pasa a esperar la aprobación del cliente. Si ya estaba esperando (otra
   * propuesta pendiente), sigue igual.
   */
  proponerRepuesto(actorId: string): Result<void, TransicionInvalida> {
    if (this.estado === 'ESPERANDO_APROBACION') return Result.ok(undefined);
    const siguiente = this.estadoActual.proponerRepuesto();
    if (!siguiente.ok) return siguiente;
    this.cambiarA(siguiente.value, actorId);
    return Result.ok(undefined);
  }

  /** Cuando el cliente decidió todo lo pendiente: a reparar, o a esperar el repuesto. */
  resolverAprobacion(hayStock: boolean, actorId: string): Result<void, TransicionInvalida> {
    const siguiente = this.estadoActual.resolverAprobacion(hayStock);
    if (!siguiente.ok) return siguiente;
    this.cambiarA(siguiente.value, actorId);
    return Result.ok(undefined);
  }

  /** Recepción confirma que el dinero llegó (Bre-B, efectivo u otro medio). */
  registrarPago(
    actorId: string,
    valor: number,
    metodo: MetodoPago,
  ): Result<void, TransicionInvalida> {
    const siguiente = this.estadoActual.registrarPago();
    if (!siguiente.ok) return siguiente;
    this.cambiarA(siguiente.value, actorId);
    this.record(new PagoRegistrado(this.id, { motoId: this.motoId, valor, metodo }));
    return Result.ok(undefined);
  }

  entregar(actorId: string): Result<void, TransicionInvalida> {
    const siguiente = this.estadoActual.entregar();
    if (!siguiente.ok) return siguiente;
    this.cambiarA(siguiente.value, actorId);
    this.record(new OrdenEntregada(this.id, { motoId: this.motoId }));
    return Result.ok(undefined);
  }

  /** Para registrar eventos de las propuestas junto con los de la orden. */
  registrar(evento: DomainEvent): void {
    this.record(evento);
  }

  /** Aplica una acción manual del personal. */
  ejecutar(accion: AccionOrden, actor: UsuarioAutenticado): Result<void, TransicionInvalida> {
    const transiciones: Record<AccionOrden, () => ReturnType<EstadoOrden['cancelar']>> = {
      DIAGNOSTICAR: () => this.estadoActual.diagnosticar(),
      INICIAR_REPARACION: () => this.estadoActual.iniciarReparacion(),
      ENVIAR_A_CONTROL: () => this.estadoActual.enviarAControl(),
      DEVOLVER_A_REPARACION: () => this.estadoActual.devolverAReparacion(),
      FINALIZAR: () => this.estadoActual.finalizar(),
      CANCELAR: () => this.estadoActual.cancelar(),
    };
    const siguiente = transiciones[accion]();
    if (!siguiente.ok) return siguiente;
    this.cambiarA(siguiente.value, actor.id);
    if (siguiente.value.nombre === 'LISTA_PARA_ENTREGA') {
      this.record(new OrdenLista(this.id, { motoId: this.motoId }));
    }
    return Result.ok(undefined);
  }

  private cambiarA(nuevo: EstadoOrden, actorId: string | null): void {
    const de = this.estadoActual.nombre;
    this.estadoActual = nuevo;
    this.record(new EstadoOrdenCambiado(this.id, { de, a: nuevo.nombre, actorId }));
  }
}
