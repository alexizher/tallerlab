import type { AccionOrden, ResumenOrden } from '@tallerlab/contracts';

type Estado = ResumenOrden['estado'];

export { ESTADO_ORDEN as ESTADO } from '@tallerlab/contracts';

/** Columnas del tablero, en el orden en que avanza el trabajo. */
export const COLUMNAS_TABLERO: readonly Estado[] = [
  'RECIBIDA',
  'EN_DIAGNOSTICO',
  'ESPERANDO_APROBACION',
  'ESPERANDO_REPUESTO',
  'EN_REPARACION',
  'CONTROL_CALIDAD',
  'LISTA_PARA_ENTREGA',
  'PAGADA',
];

export const ACCION: Record<AccionOrden, string> = {
  DIAGNOSTICAR: 'Empezar diagnóstico',
  INICIAR_REPARACION: 'Empezar reparación',
  ENVIAR_A_CONTROL: 'Pasar a control de calidad',
  DEVOLVER_A_REPARACION: 'Devolver a reparación',
  FINALIZAR: 'Marcar lista para entrega',
  CANCELAR: 'Cancelar orden',
};
