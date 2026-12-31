import type { ResultadoPasarela } from './pasarela-pago.js';

export const MOTIVO_MODO_PRUEBAS = 'Pago en modo pruebas';

/**
 * Un pago de prueba no mueve plata: si TallerLab cobra de verdad, no se va a aprobar nunca. Se da
 * por fallido para que no quede pendiente bloqueando los siguientes.
 */
export function sinPagoDePrueba(
  resultado: ResultadoPasarela,
  pruebaEsperada: boolean,
): ResultadoPasarela {
  const abierto = resultado.estado === 'APROBADO' || resultado.estado === 'PENDIENTE';
  return !pruebaEsperada && resultado.prueba === true && abierto
    ? { ...resultado, estado: 'FALLIDO', razon: MOTIVO_MODO_PRUEBAS }
    : resultado;
}

/**
 * Si el modo del pago permite aplicar su resultado. Uno de prueba solo puede cerrar el cobro como
 * no pagado. Uno real con TallerLab en pruebas no se cierra solo, porque sí pudo mover plata.
 */
export function modoCoincide(resultado: ResultadoPasarela, pruebaEsperada: boolean): boolean {
  const sinPago = resultado.estado === 'FALLIDO' || resultado.estado === 'RECHAZADO';
  return resultado.prueba === pruebaEsperada || (resultado.prueba === true && sinPago);
}
