import type { PlanTaller } from '../../../shared/domain/plan.js';
import type { TarjetaEnPasarela } from './pasarela-pago.js';

export interface EntradaCheckout {
  readonly tallerId: string;
  readonly tokenTarjeta: string;
  readonly nombre: string;
  readonly apellido: string;
  readonly email: string;
  readonly tipoDocumento: string;
  readonly documento: string;
  readonly ip: string;
  readonly urlRespuesta: string;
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
  historial(
    tallerId: string,
    cursor?: string,
  ): Promise<{ cobros: readonly CobroHistorial[]; siguienteCursor: string | null }>;
  configuracion(tallerId: string): Promise<{
    proveedor: 'off' | 'pagosim';
    llavePublica: string | null;
    prueba: boolean;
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
    tarjeta: { marca: string | null; ultimosCuatro: string | null } | null;
    pruebaHasta: Date | null;
    coberturaHasta: Date | null;
    periodoPagadoDesde: Date | null;
    periodoPagadoHasta: Date | null;
    periodoInicioSiguiente: Date;
    periodoFinSiguiente: Date;
    proximaFechaCobro: Date | null;
    proximoCobroSiPagaHoy: Date;
  }>;
  ejecutar(entrada: EntradaCheckout): Promise<ResultadoCheckout>;
  cancelarRenovacion(tallerId: string): Promise<void>;
  activarRenovacion(tallerId: string): Promise<void>;
  confirmarPagoSim(confirmacion: ConfirmacionPagoSim): Promise<void>;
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
