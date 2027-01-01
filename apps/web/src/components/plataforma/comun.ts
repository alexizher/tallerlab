import type { EstadoPanelTaller, Funcion } from '@tallerlab/contracts';
import { fechaYHora } from '@/lib/recibo';

export const RUTA = '/plataforma/admin';

export const ESTADOS: Record<EstadoPanelTaller, string> = {
  PRUEBA: 'En prueba',
  ACTIVO: 'Activo',
  SOLO_LECTURA: 'Solo lectura',
  EN_MORA: 'En mora',
  SUSPENDIDO: 'Suspendido',
};

export const FUNCIONES: Record<Funcion, string> = {
  INVENTARIO: 'Inventario y garantías',
  RECORDATORIOS_KM: 'Recordatorios por km',
  CAJA_COMPLETA: 'Caja completa',
  DOMINIO_PROPIO: 'Dominio propio',
};

export const CLASE_SELECT = 'h-8 rounded-lg border border-input bg-background px-2';

export const FECHA = (fecha: string | null) => (fecha ? fechaYHora(fecha) : 'Sin fecha');

export const tope = (valor: number | null) => (valor === null ? 'Sin tope' : String(valor));

export function textoError(fallo: unknown): string {
  return fallo instanceof Error ? fallo.message : 'No se pudo completar la solicitud.';
}
