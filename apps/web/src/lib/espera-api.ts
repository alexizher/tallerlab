/** Después de este tiempo sin respuesta se avisa que la aplicación está iniciando. */
export const AVISO_TRAS_MS = 3000;

type Oyente = () => void;

let lentas = 0;
const oyentes = new Set<Oyente>();

function avisar(): void {
  for (const oyente of oyentes) oyente();
}

/** Cuenta la petición como lenta si pasa de AVISO_TRAS_MS; devuelve con qué cerrarla. */
export function vigilarPeticion(): () => void {
  let marcada = false;
  const temporizador = setTimeout(() => {
    marcada = true;
    lentas += 1;
    avisar();
  }, AVISO_TRAS_MS);
  return () => {
    clearTimeout(temporizador);
    if (!marcada) return;
    lentas -= 1;
    avisar();
  };
}

export function hayPeticionesLentas(): boolean {
  return lentas > 0;
}

export function suscribirEspera(oyente: Oyente): () => void {
  oyentes.add(oyente);
  return () => oyentes.delete(oyente);
}
