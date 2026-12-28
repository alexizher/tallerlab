import { createHash } from 'node:crypto';

/** Desenlaces que puede pedir una tarjeta de prueba, con el código que entiende la API. */
export const DESENLACES = {
  aprobada: { codigo: 1, respuesta: 'Aceptada', razon: 'Transacción aprobada' },
  rechazada: { codigo: 2, respuesta: 'Rechazada', razon: 'Tarjeta rechazada por el banco emisor' },
  pendiente: { codigo: 3, respuesta: 'Pendiente', razon: 'Pendiente de validación' },
  fallida: { codigo: 4, respuesta: 'Fallida', razon: 'Error de comunicación con el banco' },
} as const;
export type Desenlace = keyof typeof DESENLACES;

export const esDesenlace = (valor: unknown): valor is Desenlace =>
  typeof valor === 'string' && Object.hasOwn(DESENLACES, valor);

export interface Transaccion {
  readonly ref: string;
  readonly transaccionId: string;
  readonly bill: string;
  readonly monto: string;
  readonly moneda: string;
  readonly prueba: string;
  readonly urlConfirmacion: string;
  readonly desenlace: Desenlace;
}

/**
 * El token lo crea `apps/web/public/emuladores/pagosim.js` y ya trae el desenlace:
 * tok_prueba_<desenlace>_<últimos cuatro>_<aleatorio>. Otro token se toma como aprobado.
 */
export function leerTokenTarjeta(token: unknown): { desenlace: Desenlace; mask: string } {
  const partes = /^tok_prueba_([a-z]+)_(\d{4})_/.exec(typeof token === 'string' ? token : '');
  const desenlace = partes?.[1];
  return {
    desenlace: esDesenlace(desenlace) ? desenlace : 'aprobada',
    mask: `************${partes?.[2] ?? '4242'}`,
  };
}

/** La misma firma que valida la API en `cobros/infrastructure/pagosim/firma.ts`. */
export function firmar(clienteId: string, llave: string, t: Transaccion): string {
  return createHash('sha256')
    .update([clienteId, llave, t.ref, t.transaccionId, t.monto, t.moneda].join('^'))
    .digest('hex');
}

export function comoRespuesta(t: Transaccion): Record<string, string> {
  const { codigo, respuesta, razon } = DESENLACES[t.desenlace];
  return {
    x_ref_pagosim: t.ref,
    x_transaction_id: t.transaccionId,
    x_id_invoice: t.bill,
    x_amount: t.monto,
    x_currency_code: t.moneda,
    x_cod_transaction_state: String(codigo),
    x_response: respuesta,
    x_response_reason_text: razon,
    x_test_request: t.prueba,
  };
}

const texto = (valor: unknown) =>
  typeof valor === 'string' || typeof valor === 'number' ? String(valor) : '';

/** Clientes, tarjetas y transacciones de la pasarela ficticia. Todo vive en memoria. */
export class PagoSim {
  private readonly tarjetas = new Map<string, unknown>();
  private readonly transacciones = new Map<string, Transaccion>();
  // Parte de la hora: tras reiniciar el emulador no repite referencias ya guardadas en la base.
  private siguiente = Date.now();

  crearCliente(tokenTarjeta: unknown) {
    const customerId = `cus_prueba_${this.siguiente++}`;
    this.tarjetas.set(customerId, tokenTarjeta);
    const { mask } = leerTokenTarjeta(tokenTarjeta);
    return { customerId, cards: [{ franchise: 'visa', mask }] };
  }

  cambiarTarjeta(clienteId: unknown, tokenTarjeta: unknown) {
    this.tarjetas.set(texto(clienteId), tokenTarjeta);
    return [{ franchise: 'visa', mask: leerTokenTarjeta(tokenTarjeta).mask }];
  }

  cobrar(datos: Record<string, unknown>): Transaccion {
    const id = this.siguiente++;
    const guardada = this.tarjetas.get(texto(datos.customer_id));
    const transaccion: Transaccion = {
      ref: String(id),
      transaccionId: `tx_prueba_${id}`,
      bill: texto(datos.bill),
      monto: texto(datos.value),
      moneda: texto(datos.currency),
      prueba: texto(datos.test),
      urlConfirmacion: texto(datos.url_confirmation),
      desenlace: leerTokenTarjeta(guardada ?? datos.token_card).desenlace,
    };
    this.transacciones.set(transaccion.ref, transaccion);
    return transaccion;
  }

  consultar(ref: string): Transaccion | null {
    return this.transacciones.get(ref) ?? null;
  }

  listar(): readonly Transaccion[] {
    return [...this.transacciones.values()].reverse();
  }

  /** Cambia el desenlace, como cuando el banco resuelve un pago pendiente. */
  resolver(ref: string, desenlace: Desenlace): Transaccion | null {
    const actual = this.transacciones.get(ref);
    if (!actual) return null;
    const nueva = { ...actual, desenlace };
    this.transacciones.set(ref, nueva);
    return nueva;
  }
}
