import type {
  FallaConocida,
  OrdenEnTablero,
  OrdenEntregada,
  PropuestaRepuesto,
  ReciboOrden,
  ResumenCalificaciones,
  ResumenOrden,
  Pagina,
} from '@tallerlab/contracts';
import type { TipoMotor } from '@tallerlab/contracts';
import type { ModeloMoto } from './falla-conocida.js';
import type { DomainEvent } from '../../../shared/domain/index.js';
import type { Propuesta } from './propuesta.js';
import type { Encuesta } from './encuesta.js';
import type { NombreEstado } from './estados-orden.js';
import type { PagoHecho } from './saldo.js';
import type { LineaOrden, MetodoPago, Orden } from './orden.js';
import type { PaqueteParaOrden } from './orden-factory.js';

export interface DatosParaRecepcion {
  moto(id: string): Promise<{ kmActual: number; motor: TipoMotor | null } | null>;
  reserva(id: string): Promise<{
    motoId: string;
    /** null: reserva de revisión, sin paquete. */
    paqueteId: string | null;
    estado: string;
    tieneOrden: boolean;
  } | null>;
  paquete(id: string): Promise<(PaqueteParaOrden & { activo: boolean }) | null>;
}

export interface OrdenRepositorio {
  /**
   * Guarda la orden, sus líneas, su checklist y sus eventos en una transacción.
   * Lanza ReservaYaRecibidaError si otra orden ya usó la reserva.
   */
  guardarNueva(orden: Orden, cotizacionId?: string): Promise<{ numero: number }>;
  resumen(id: string): Promise<
    | (Omit<ResumenOrden, 'acciones' | 'puedeProponer'> & {
        propietarioId: string;
        mecanicoId: string | null;
      })
    | null
  >;
  cargar(id: string): Promise<Orden | null>;
  /**
   * Guarda el nuevo estado, el historial y los eventos. Lanza VersionDesactualizadaError
   * si otra persona cambió la orden después de que se leyó.
   */
  guardarCambios(orden: Orden, lineasNuevas?: readonly LineaOrden[]): Promise<void>;
  /** Órdenes abiertas para el tablero; con mecánico, solo las suyas. Con dueño, las de sus motos. */
  abiertas(filtro: {
    mecanicoId?: string;
    propietarioId?: string;
  }): Promise<readonly OrdenEnTablero[]>;
  /** Entregadas en [desde, hasta), la más reciente primero. La placa filtra por coincidencia parcial. */
  entregadas(filtro: {
    desde: Date;
    hasta: Date;
    placa?: string | undefined;
    pagina: number;
  }): Promise<Pagina<OrdenEntregada>>;
  archivo(id: string, cual: 'firma' | number): Promise<string | null>;
  /** Lanza EncuestaYaRespondidaError si la orden ya tiene encuesta. */
  guardarEncuesta(ordenId: string, encuesta: Encuesta): Promise<void>;
  /** Mecánicos activos que el admin puede asignar, por correo. */
  mecanicos(): Promise<readonly MecanicoAsignable[]>;
}

export interface MecanicoAsignable {
  readonly id: string;
  /** El correo cuando la persona todavía no tiene nombre. */
  readonly nombre: string;
}

export const DATOS_PARA_RECEPCION = Symbol('DatosParaRecepcion');
export const ORDEN_REPOSITORIO = Symbol('OrdenRepositorio');

export class ReservaYaRecibidaError extends Error {
  constructor() {
    super('La reserva ya tiene una orden');
    this.name = 'ReservaYaRecibidaError';
  }
}

export class EncuestaYaRespondidaError extends Error {
  constructor() {
    super('La encuesta de esta orden ya se respondió');
    this.name = 'EncuestaYaRespondidaError';
  }
}

export class VersionDesactualizadaError extends Error {
  constructor() {
    super('La orden cambió mientras la veías');
    this.name = 'VersionDesactualizadaError';
  }
}

export interface FotoPropuesta {
  readonly clave: string;
  readonly bytes: number;
  readonly contentType: string;
}

export interface PropuestaRepositorio {
  /** Propuesta nueva, sus fotos, el posible cambio de estado de la orden y los eventos. */
  guardarNueva(
    orden: Orden,
    propuesta: Propuesta,
    fotos: readonly FotoPropuesta[],
    autorId: string,
  ): Promise<void>;
  buscar(id: string): Promise<{ propuesta: Propuesta; propietarioId: string } | null>;
  listar(ordenId: string): Promise<readonly PropuestaRepuesto[]>;
  /** Propuestas que aún bloquean la orden: sin decidir o esperando el pago anticipado. */
  pendientes(ordenId: string): Promise<readonly Propuesta[]>;
  /**
   * Aprobadas desde que la orden entró a esperar aprobación por última vez, más las piezas del
   * cliente que faltan de rondas anteriores.
   */
  aprobadasDeLaRonda(ordenId: string): Promise<readonly Propuesta[]>;
  stock(repuestoIds: readonly string[]): Promise<ReadonlyMap<string, number>>;
  /** Guarda la entrega de la pieza del cliente y el posible avance de la orden. */
  guardarPiezaRecibida(orden: Orden, propuesta: Propuesta): Promise<void>;
  /**
   * Guarda la decisión: propuesta, línea nueva si se aprobó, total, estado e
   * historial de la orden y eventos. Lanza PropuestaYaResueltaError o
   * VersionDesactualizadaError si alguien se adelantó.
   */
  /** porEnlace: la decidió quien tenía el enlace de la moto, no el dueño con su cuenta. */
  guardarResolucion(
    orden: Orden,
    propuesta: Propuesta,
    resueltaPor: string,
    porEnlace?: boolean,
  ): Promise<void>;
  /** Devuelve las fotos de instalación que quedaron sin línea, para borrar los archivos. */
  guardarEdicion(
    orden: Orden,
    antes: Propuesta,
    despues: Propuesta,
    autorId: string,
  ): Promise<readonly string[]>;
  reemplazarFotos(
    orden: Orden,
    propuesta: Propuesta,
    fotos: readonly FotoPropuesta[],
    autorId: string,
  ): Promise<readonly string[]>;
  guardarRetiroPendiente(
    orden: Orden,
    propuesta: Propuesta,
    adminId: string,
  ): Promise<readonly string[]>;
  guardarRetiroAprobada(
    orden: Orden,
    propuesta: Propuesta,
    adminId: string,
  ): Promise<{
    readonly estado: 'OK' | 'SIN_LINEA' | 'PAGOS_SUPERAN';
    readonly fotos: readonly string[];
  }>;
  claveFoto(propuestaId: string, indice: number): Promise<string | null>;
  claveComprobante(propuestaId: string): Promise<string | null>;
  /** Algún pago ya usa este comprobante: ese archivo no se puede borrar. */
  respaldaUnPago(clave: string): Promise<boolean>;
  /**
   * Guarda (o con null, quita) el comprobante del anticipo y deja el evento en el outbox.
   * Devuelve la clave anterior, leída en la misma transacción, o null si la propuesta ya no
   * espera el pago. Con `esperada`, lanza ComprobanteCambiadoError si el comprobante actual
   * no es ese.
   */
  guardarComprobante(
    propuestaId: string,
    clave: string | null,
    evento: DomainEvent,
    esperada?: string,
  ): Promise<{ readonly anterior: string | null } | null>;
  /**
   * Confirma el anticipo en una transacción: propuesta aprobada, pago, línea, total, estado
   * de la orden y eventos. Lanza ComprobanteCambiadoError si el comprobante ya no es el revisado, PropuestaYaResueltaError si dejó de esperar el pago (otra
   * confirmación ganó) o VersionDesactualizadaError si la orden cambió.
   */
  guardarAnticipo(
    orden: Orden,
    propuesta: Propuesta,
    pago: {
      metodo: MetodoPago;
      registradoPor: string;
      comprobanteKey: string;
      referencia: string | null;
    },
  ): Promise<void>;
  /** Propuesta rechazada por falta de pago, con el movimiento de la orden. Mismos errores. */
  guardarCancelacion(orden: Orden, propuesta: Propuesta, resueltaPor: string): Promise<void>;
}

export class ComprobanteCambiadoError extends Error {
  constructor() {
    super('El comprobante cambió');
    this.name = 'ComprobanteCambiadoError';
  }
}

export class PropuestaYaResueltaError extends Error {
  constructor() {
    super('La propuesta ya fue decidida');
    this.name = 'PropuestaYaResueltaError';
  }
}

export class PropuestaCambiadaError extends Error {
  constructor() {
    super('La propuesta cambió mientras se editaba');
    this.name = 'PropuestaCambiadaError';
  }
}

export const PROPUESTA_REPOSITORIO = Symbol('PropuestaRepositorio');

/** Garantía por defecto de los repuestos instalados. */
export const DIAS_GARANTIA_REPUESTOS = 90;

/** Un pago de la orden con lo necesario para mostrarlo. */
export interface PagoConsultado extends PagoHecho {
  readonly id: string;
  readonly metodo: MetodoPago;
  readonly registradoEn: Date;
  /** Descripción de la propuesta, solo en los anticipos de repuesto. */
  readonly descripcionPropuesta: string | null;
}

export interface CierreRepositorio {
  /** Pagos de la orden, del más antiguo al más reciente. */
  pagos(ordenId: string): Promise<readonly PagoConsultado[]>;
  /** Guarda la clave del comprobante que subió el cliente. */
  guardarComprobante(ordenId: string, clave: string): Promise<void>;
  claveComprobante(ordenId: string): Promise<string | null>;
  /** Lo que se cobra por la orden: su total, o cero si se canceló. */
  total(ordenId: string): Promise<number | null>;
  /** Estado PAGADA, fila de pago (si valor > 0) y auditoría, en una transacción con control de versión. */
  guardarPago(
    orden: Orden,
    pago: {
      valor: number;
      metodo: MetodoPago;
      registradoPor: string;
      referencia: string | null;
    },
  ): Promise<void>;
  /**
   * Fila de devolución (valor positivo) y auditoría, en una transacción con control de versión:
   * sube la versión de la orden, así dos devoluciones simultáneas no se pisan. Lanza
   * VersionDesactualizadaError si la orden cambió desde que se leyó.
   */
  guardarDevolucion(
    orden: Orden,
    devolucion: {
      valor: number;
      metodo: MetodoPago;
      nota: string | null;
      registradoPor: string;
    },
  ): Promise<void>;
  /** Estado ENTREGADA, firma de salida y repuestos instalados con su garantía. */
  /** Descuenta del inventario los repuestos usados. Lanza StockInsuficienteError sin guardar nada. */
  guardarEntrega(
    orden: Orden,
    firmaKey: string,
    garantiaHasta: Date,
    usuarioId: string,
  ): Promise<void>;
}

export const CIERRE_REPOSITORIO = Symbol('CierreRepositorio');

export interface FallasConocidasRepositorio {
  modeloDeOrden(ordenId: string): Promise<ModeloMoto | null>;
  modeloDeMoto(motoId: string): Promise<ModeloMoto | null>;
  /** Si la misma falla ya existe en el modelo, suma una vez y actualiza la solución. */
  registrar(
    modelo: ModeloMoto,
    falla: { descripcion: string; solucion: string | null; ordenId: string },
  ): Promise<void>;
  delModelo(modelo: ModeloMoto): Promise<readonly FallaConocida[]>;
}

export const FALLAS_CONOCIDAS = Symbol('FallasConocidas');

/** Dueño y órdenes abiertas de la moto a la que apunta un enlace público. */
export interface MotoDelEnlace {
  readonly propietarioId: string;
  readonly tallerId: string;
  readonly ordenesAbiertas: readonly { readonly id: string; readonly numero: number }[];
}

/** Una orden de la moto del enlace, en cualquier estado, con el dueño que la ve. */
export interface OrdenDelEnlace {
  readonly propietarioId: string;
  readonly tallerId: string;
  readonly ordenId: string;
}

export interface EnlacesDeOrdenes {
  motoPorToken(token: string): Promise<MotoDelEnlace | null>;
  /** null si el token no existe o la moto no tiene una orden con ese número. */
  ordenPorNumero(token: string, numero: number): Promise<OrdenDelEnlace | null>;
}
export const ENLACES_DE_ORDENES = Symbol('EnlacesDeOrdenes');

export interface ReciboRepositorio {
  /** Arma el recibo con lo guardado de la orden; null si la orden no existe. */
  armar(ordenId: string): Promise<ReciboOrden | null>;
}
export const RECIBO_REPOSITORIO = Symbol('ReciboRepositorio');

/** Orden a la que apunta un enlace para calificar que todavía sirve. */
export interface OrdenPorCalificar {
  readonly ordenId: string;
  readonly estado: NombreEstado;
  readonly vehiculo: string;
}

export interface CalificacionesRepositorio {
  /** null si el token no existe, venció, es de otro taller o la orden ya se calificó. */
  porCalificar(token: string, ahora: Date): Promise<OrdenPorCalificar | null>;
  /** Página de reseñas que configuró el taller. */
  resenaUrl(): Promise<string | null>;
  /** Calificaciones recibidas en [desde, hasta). */
  resumen(desde: Date, hasta: Date): Promise<ResumenCalificaciones>;
}
export const CALIFICACIONES_REPOSITORIO = Symbol('CalificacionesRepositorio');
