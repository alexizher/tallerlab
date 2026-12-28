import { createHash, timingSafeEqual } from 'node:crypto';

interface CamposFirmados {
  readonly x_ref_pagosim: string;
  readonly x_transaction_id: string;
  readonly x_amount: string;
  readonly x_currency_code: string;
}

export function validarFirmaPagoSim(
  clienteId: string,
  llave: string,
  campos: CamposFirmados,
  firma: string,
): boolean {
  if (!/^[a-f0-9]{64}$/i.test(firma)) return false;
  const contenido = [
    clienteId,
    llave,
    campos.x_ref_pagosim,
    campos.x_transaction_id,
    campos.x_amount,
    campos.x_currency_code,
  ].join('^');
  const esperada = createHash('sha256').update(contenido).digest();
  return timingSafeEqual(esperada, Buffer.from(firma, 'hex'));
}
