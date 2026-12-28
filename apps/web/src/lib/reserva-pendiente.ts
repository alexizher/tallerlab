import { type OrigenReserva, origenReserva } from '@tallerlab/contracts';
import { z } from 'zod';

/**
 * La hora que el cliente escogió antes de entrar. Se guarda en sessionStorage para
 * retomarla al volver de ingresar o registrarse, sin que tenga que buscarla otra vez.
 */
const reservaPendiente = z.object({
  /** null: revisión, sin paquete. */
  paqueteId: z.uuid().nullable(),
  motivo: z.string().max(500).optional(),
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  inicio: z.iso.datetime(),
  origen: origenReserva.optional(),
});
export type ReservaPendiente = z.infer<typeof reservaPendiente>;

/** El bot de Telegram abre la página con `?origen=telegram`. */
export const origenDeEnlace = (valor: string | null): OrigenReserva =>
  valor === 'telegram' ? 'TELEGRAM' : 'WEB';

const CLAVE = 'taller-inicial.reserva-pendiente';

export function leerPendiente(texto: string | null): ReservaPendiente | null {
  if (!texto) return null;
  try {
    const resultado = reservaPendiente.safeParse(JSON.parse(texto));
    return resultado.success ? resultado.data : null;
  } catch {
    return null;
  }
}

export const pendienteGuardada = (): ReservaPendiente | null =>
  leerPendiente(sessionStorage.getItem(CLAVE));

export const guardarPendiente = (pendiente: ReservaPendiente): void =>
  sessionStorage.setItem(CLAVE, JSON.stringify(pendiente));

export const olvidarPendiente = (): void => sessionStorage.removeItem(CLAVE);

/** A dónde va el cliente al entrar: a terminar su reserva si dejó una a medias. */
export const destinoTrasEntrar = (): string => (pendienteGuardada() ? '/reservar' : '/mi-moto');
