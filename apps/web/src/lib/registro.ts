import { type EventoWeb, rutaSinDatos, sinDigitos, textoSinDatos } from '@tallerlab/contracts';

const CLAVE = 'tallerlab-visita';
const MAX_ERRORES_POR_CARGA = 20;
const LARGO_MENSAJE = 500;
const LARGO_PILA = 4000;

let visita: string | null = null;
const yaEnviados = new Set<string>();

/** Id al azar de esta pestaña: une sus pasos en el registro sin decir quién es. */
export function idVisita(): string {
  if (visita) return visita;
  try {
    visita = sessionStorage.getItem(CLAVE) ?? nuevoId();
    sessionStorage.setItem(CLAVE, visita);
  } catch {
    // Con el almacenamiento bloqueado, la visita dura hasta recargar la página.
    visita ??= nuevoId();
  }
  return visita;
}

export function registrarPagina(ruta: string): void {
  enviar({ tipo: 'pagina', visita: idVisita(), pagina: rutaSinDatos(ruta) });
}

export function registrarError(error: unknown): void {
  const mensaje = textoSinDatos(String(error)).slice(0, LARGO_MENSAJE);
  if (yaEnviados.has(mensaje) || yaEnviados.size >= MAX_ERRORES_POR_CARGA) return;
  yaEnviados.add(mensaje);
  const pila = error instanceof Error ? error.stack : undefined;
  enviar({
    tipo: 'error',
    visita: idVisita(),
    pagina: rutaSinDatos(window.location.pathname),
    mensaje,
    ...(pila && { pila: textoSinDatos(pila).slice(0, LARGO_PILA) }),
  });
}

/** Por qué PagoSim no aceptó la tarjeta. Cada intento cuenta: aquí no se quitan los repetidos. */
export function registrarTarjetaRechazada(motivo: string): void {
  enviar({
    tipo: 'tarjeta-rechazada',
    visita: idVisita(),
    pagina: rutaSinDatos(window.location.pathname),
    motivo: sinDigitos(textoSinDatos(motivo)).slice(0, LARGO_MENSAJE),
  });
}

function enviar(evento: EventoWeb): void {
  // sendBeacon sale aunque la página se esté cerrando y no hace esperar a la persona.
  navigator.sendBeacon(
    '/api/registro',
    new Blob([JSON.stringify(evento)], { type: 'application/json' }),
  );
}

/** randomUUID solo existe en HTTPS y localhost; por IP local se arma con getRandomValues. */
function nuevoId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}
