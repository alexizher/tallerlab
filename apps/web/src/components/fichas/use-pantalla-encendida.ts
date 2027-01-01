import { useEffect } from 'react';

/**
 * Mientras la ficha está abierta la pantalla no se apaga: con las manos engrasadas no hay cómo
 * desbloquear el celular. Si el navegador no lo permite, la ficha sigue sirviendo igual.
 */
export function usePantallaEncendida(): void {
  useEffect(() => {
    if (!('wakeLock' in navigator)) return;
    let vigente = true;
    let bloqueo: WakeLockSentinel | null = null;
    const pedir = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const nuevo = await navigator.wakeLock.request('screen');
        if (vigente) bloqueo = nuevo;
        else await nuevo.release();
      } catch {
        // Con poca batería el sistema lo niega: la pantalla se apaga como de costumbre.
        bloqueo = null;
      }
    };
    void pedir();
    // El sistema suelta el bloqueo al cambiar de aplicación; al volver se pide otra vez.
    const alVolver = () => void pedir();
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      vigente = false;
      document.removeEventListener('visibilitychange', alVolver);
      void bloqueo?.release();
    };
  }, []);
}
