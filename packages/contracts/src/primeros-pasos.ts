import { z } from 'zod';
import type { Horario } from './configuracion.js';

/** Lo que deja listo a un taller nuevo, en el orden en que más le sirve. */
export const PASOS_TALLER = ['MOTO', 'ENLACE', 'HORARIO', 'SERVICIOS', 'PAGO', 'EQUIPO'] as const;
export const pasoTaller = z.enum(PASOS_TALLER);
export type PasoTaller = z.infer<typeof pasoTaller>;

/** Los hechos salen de los datos del taller; los omitidos los descartó la administración. */
export const primerosPasos = z.object({
  hechos: z.array(pasoTaller),
  omitidos: z.array(pasoTaller),
  /** Último vehículo recibido, para mandarle el enlace a su dueño. */
  vehiculo: z.object({ motoId: z.uuid(), placa: z.string(), clienteId: z.uuid() }).nullable(),
});
export type PrimerosPasos = z.infer<typeof primerosPasos>;

export const omitirPasos = z.object({ pasos: z.array(pasoTaller).min(1).max(PASOS_TALLER.length) });
export type OmitirPasos = z.infer<typeof omitirPasos>;

/** Los clientes reservan solo si el taller abre algún día y tiene un puesto activo. */
export function puedeRecibirReservas(horario: Horario | null, bahiasActivas: number): boolean {
  return bahiasActivas > 0 && (horario ?? []).some((d) => !('cerrado' in d));
}
