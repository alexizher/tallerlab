import type { DatosPlan, PlanTaller } from '@tallerlab/contracts';

const COMPLETO = ['INVENTARIO', 'RECORDATORIOS_KM', 'CAJA_COMPLETA'] as const;

/** Los valores con los que la migración llena `catalogo_plan`. */
export const PLANES_INICIALES: Readonly<Record<PlanTaller, DatosPlan>> = {
  BASICO: {
    nombre: 'Básico',
    precioMensualCop: 69_000,
    usuarios: 2,
    bahias: 2,
    whatsappMes: 0,
    funciones: [],
  },
  TALLER: {
    nombre: 'Taller',
    precioMensualCop: 119_000,
    usuarios: 6,
    bahias: 5,
    whatsappMes: 300,
    funciones: [...COMPLETO],
  },
  PRO: {
    nombre: 'Pro',
    precioMensualCop: 199_000,
    usuarios: null,
    bahias: null,
    whatsappMes: 1000,
    funciones: [...COMPLETO, 'DOMINIO_PROPIO'],
  },
};
