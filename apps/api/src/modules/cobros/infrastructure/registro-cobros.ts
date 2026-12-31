import { Logger } from '@nestjs/common';
import type { ResultadoPasarela } from '../domain/pasarela-pago.js';

const logger = new Logger('Cobro');
const BILL = /^TLB-[\w-]{1,60}$/;

type PasoCobro =
  | 'sin-conexion'
  | 'tarjeta-no-registrada'
  | 'iniciado'
  | 'respuesta-pasarela'
  | 'confirmacion-recibida'
  | 'confirmacion-rechazada'
  | 'resuelto';

const PASOS_CON_FALLO: ReadonlySet<PasoCobro> = new Set([
  'sin-conexion',
  'tarjeta-no-registrada',
  'confirmacion-rechazada',
]);

interface DatosDelPaso {
  readonly bill: string;
  readonly taller?: string;
  readonly estado?: ResultadoPasarela['estado'];
  readonly valorCop?: number;
  readonly refPagoSim?: string | null;
  readonly prueba?: boolean | null;
  readonly verificado?: boolean;
  readonly motivo?: string;
}

/**
 * Una línea por paso del pago, para seguir una factura con `make logs S=api`.
 * Nunca lleva el token, la tarjeta, el documento, el correo ni la IP.
 */
export function registrarCobro(paso: PasoCobro, { bill, ...datos }: DatosDelPaso): void {
  const linea = {
    evento: 'cobro',
    paso,
    // La factura de una confirmación sin verificar la escribe quien llama.
    bill: BILL.test(bill) ? bill : 'desconocida',
    ...datos,
  };
  if (PASOS_CON_FALLO.has(paso)) logger.warn(linea);
  else logger.log(linea);
}
