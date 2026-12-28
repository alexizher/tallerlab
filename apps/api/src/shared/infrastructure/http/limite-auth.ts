const LIMITE_POR_DEFECTO = 5;

/**
 * Intentos por minuto y por IP en login y códigos. En producción no se define y quedan 5;
 * el entorno de pruebas lo sube porque la suite e2e entra varias veces desde la misma IP.
 */
export function limiteAuthPorMinuto(valor = process.env.LIMITE_AUTH_POR_MINUTO): number {
  const numero = Number(valor);
  return Number.isInteger(numero) && numero > 0 ? numero : LIMITE_POR_DEFECTO;
}
