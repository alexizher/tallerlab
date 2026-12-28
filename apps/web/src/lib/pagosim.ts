const CLAVE_SESION_PAGOSIM = 'keyUserIndex';

type AlmacenSesion = Pick<Storage, 'getItem' | 'setItem'>;

/**
 * El SDK clásico de PagoSim usa localStorage.keyUserIndex como sesión del token.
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
