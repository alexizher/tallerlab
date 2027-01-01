import type { ContactoPagador, TarjetaVisible } from '@tallerlab/contracts';
import type { PlanTaller } from '../../../shared/domain/plan.js';
import type { TarjetaEnPasarela } from './pasarela-pago.js';

export interface EntradaCheckout {
  readonly tallerId: string;
  readonly tokenTarjeta: string;
  /** La que se escribió en el formulario: PagoSim no siempre devuelve marca y últimos dígitos. */
  readonly tarjeta?: TarjetaVisible | undefined;
  readonly nombre: string;
  readonly apellido: string;
  readonly email: string;
  readonly tipoDocumento: string;
  readonly documento: string;
  readonly contacto: ContactoPagador;
  readonly ip: string;
  readonly urlRespuesta: string;
  /** Cobertura que la persona vio al pagar. Si ya es otra, no se cobra. */
  readonly coberturaHasta: Date | null;
}

export interface ConfirmacionPagoSim {
  readonly bill: string;
  readonly refPagoSim: string;
  readonly transaccionId: string;
  readonly monto: string;
  readonly moneda: string;
  readonly firma: string;
  readonly prueba: boolean;
}

export type EstadoPagoSuscripcion = 'PENDIENTE' | 'APROBADO' | 'RECHAZADO' | 'FALLIDO';

export interface CobroHistorial {
  readonly bill: string;
  readonly estado: EstadoPagoSuscripcion;
  readonly plan: PlanTaller;
  readonly planNombre: string;
  readonly valorCop: number;
  readonly creadoEn: Date;
  readonly periodo: { readonly inicio: Date; readonly fin: Date } | null;
}

export type ResultadoCheckout =
  | {
      estado: 'APROBADO';
      bill: string;
      plan: PlanTaller;
      valorCop: number;
      periodoFin: Date;
      tarjeta: TarjetaEnPasarela;
    }
  | {
      estado: 'PENDIENTE';
      bill: string;
      plan: PlanTaller;
      valorCop: number;
      tarjeta: TarjetaEnPasarela;
    };

export interface ServicioCheckoutSuscripcion {
  /** Comprueba que se pueda cobrar antes de que el navegador envíe la tarjeta. */
  preparar(tallerId: string): Promise<void>;
  historial(
    tallerId: string,
    cursor?: string,
  ): Promise<{ cobros: readonly CobroHistorial[]; siguienteCursor: string | null }>;
  configuracion(tallerId: string): Promise<{
    proveedor: 'off' | 'pagosim';
    llavePublica: string | null;
    prueba: boolean;
    /** El taller que se cobra: el del subdominio con el que se inició la sesión. */
    taller: { nombre: string; slug: string };
    /** Tiene un precio o unos límites propios, asignados desde el panel. */
    personalizado: boolean;
    /** Plan e importe del siguiente cobro. */
    plan: PlanTaller;
    planNombre: string;
    /** Plan que rige hoy; difiere del anterior si hay un cambio programado. */
    planActual: PlanTaller;
    planActualNombre: string;
    valorCop: number;
    renovacionAuto: boolean;
    exentoCobro: boolean;
    gratisHasta: Date | null;
    tienePerfil: boolean;
    tarjeta: { marca: string | null; ultimosCuatro: string | null; vence: string | null } | null;
    pruebaHasta: Date | null;
    coberturaHasta: Date | null;
    periodoPagadoDesde: Date | null;
    periodoPagadoHasta: Date | null;
    periodoInicioSiguiente: Date;
    periodoFinSiguiente: Date;
    proximaFechaCobro: Date | null;
    proximoCobroSiPagaHoy: Date;
    /** Pago sin confirmar: mientras exista no se acepta otro. */
    pagoEnCurso: {
      bill: string;
      estado: EstadoPagoSuscripcion;
      plan: PlanTaller;
      valorCop: number;
      periodoFin: Date;
    } | null;
  }>;
  ejecutar(entrada: EntradaCheckout): Promise<ResultadoCheckout>;
  cancelarRenovacion(tallerId: string): Promise<void>;
  activarRenovacion(tallerId: string): Promise<void>;
  confirmarPagoSim(confirmacion: ConfirmacionPagoSim): Promise<void>;
  /** Consulta los pagos sin resolver de todos los talleres, por si el webhook no llegó. */
  conciliarPendientes(): Promise<void>;
  estado(
    tallerId: string,
    bill: string,
  ): Promise<{
    bill: string;
    estado: EstadoPagoSuscripcion;
    plan: PlanTaller;
    valorCop: number;
    periodoFin: Date;
  }>;
}

export const SERVICIO_CHECKOUT_SUSCRIPCION = Symbol('ServicioCheckoutSuscripcion');
