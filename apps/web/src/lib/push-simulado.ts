const CLAVE = 'tallerlab.push-simulado';

type Almacen = Pick<Storage, 'getItem' | 'setItem'>;

export const pushSimuladoActivo = (almacen: Almacen): boolean => almacen.getItem(CLAVE) !== null;

/**
 * Una suscripción push con destino ficticio. PushManager no se usa: suscribirse de verdad
 * registra el navegador ante su fabricante. Los avisos quedan en la bandeja de los emuladores.
 */
export function crearSuscripcionSimulada(crearId: () => string) {
  return {
    endpoint: `https://push.tallerlab.example/${crearId()}`,
    keys: { p256dh: 'clave-publica-simulada', auth: 'autenticacion-simulada' },
  };
}

export function recordarPushSimulado(almacen: Almacen, endpoint: string): void {
  almacen.setItem(CLAVE, endpoint);
}
