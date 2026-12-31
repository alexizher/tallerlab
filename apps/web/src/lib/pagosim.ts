const CLAVE_SESION_PAGOSIM = 'pagosim.sesion';

type AlmacenSesion = Pick<Storage, 'getItem' | 'setItem'>;

/**
 * El SDK clásico de PagoSim usa localStorage.pagosim.sesion como sesión del token.
 * En su primer uso, su propia inicialización puede pasar el retorno (undefined)
 * de localStorage.setItem como sesión. La creamos antes de invocar el SDK.
 */
export function asegurarSesionTokenizacionPagoSim(
  almacenamiento: AlmacenSesion,
  crearId: () => string,
): void {
  if (almacenamiento.getItem(CLAVE_SESION_PAGOSIM)) return;
  almacenamiento.setItem(CLAVE_SESION_PAGOSIM, crearId());
}

const SIN_MOTIVO = 'sin motivo de PagoSim';
const NO_REPETIR =
  'No repitas el pago todavía: varios intentos seguidos pueden mantener el bloqueo. ' +
  'Revisa la app de tu banco y espera 10 minutos antes de intentar otra vez, aunque uses otra tarjeta.';

const CLAVE_RECHAZO = 'tallerlab.pago-rechazado';
const ESPERA_TRAS_RECHAZO_MS = 10 * 60_000;

/** Cada envío de la tarjeta le llega al banco. Repetirlo enseguida parece fraude y la bloquea. */
export function anotarRechazo(almacen: AlmacenSesion, ahora: number): void {
  almacen.setItem(CLAVE_RECHAZO, String(ahora));
}

export function minutosDeEspera(almacen: AlmacenSesion, ahora: number): number {
  const transcurrido = ahora - Number(almacen.getItem(CLAVE_RECHAZO) ?? 0);
  // Un valor dañado o de un reloj adelantado no puede impedir el pago.
  if (!(transcurrido >= 0 && transcurrido < ESPERA_TRAS_RECHAZO_MS)) return 0;
  return Math.ceil((ESPERA_TRAS_RECHAZO_MS - transcurrido) / 60_000);
}

/**
 * El SDK avisa de un campo mal escrito con un texto suelto. Si la tarjeta la rechaza PagoSim o el
 * banco, entrega la respuesta de PagoSim, que puede venir vacía.
 */
export function leerRechazoTarjeta(fallo: unknown): { motivo: string; mensaje: string } {
  if (typeof fallo === 'string' && fallo.trim())
    return {
      motivo: fallo.trim(),
      mensaje: 'PagoSim no aceptó los datos. Revisa el número, el vencimiento y el CVC.',
    };
  const { description } =
    (fallo as { data?: { description?: unknown } | null } | null | undefined)?.data ?? {};
  const motivo = typeof description === 'string' ? description.trim() : '';
  if (!motivo)
    return {
      motivo: SIN_MOTIVO,
      mensaje: `PagoSim no pudo validar la tarjeta y no dio un motivo. ${NO_REPETIR}`,
    };
  return {
    motivo,
    mensaje: `PagoSim no pudo validar la tarjeta: "${motivo.replace(/\.$/, '')}". Si los datos están bien, tu banco o billetera pudo bloquear la compra por seguridad. ${NO_REPETIR}`,
  };
}
