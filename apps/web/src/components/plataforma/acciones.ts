import type { AccionPanelTaller } from '@tallerlab/contracts';

export const ACCIONES_TALLER = {
  CAMBIAR_ACCESO: 'Cambiar modo de acceso',
  INICIAR_PRUEBA: 'Iniciar prueba',
  AMPLIAR_PRUEBA: 'Ampliar prueba vigente',
  REACTIVAR_PRUEBA: 'Reactivar prueba vencida',
  TERMINAR_PRUEBA: 'Terminar prueba',
  CONCEDER_GRATUIDAD: 'Conceder gratuidad',
  RETIRAR_GRATUIDAD: 'Retirar gratuidad',
  CAMBIAR_PRECIO: 'Cambiar precio mensual',
  CAMBIAR_PLAN: 'Cambiar plan',
  AJUSTAR_LIMITES: 'Ajustar límites y funciones',
  PERSONALIZAR_PLAN: 'Plan personalizado',
  QUITAR_PERSONALIZADO: 'Quitar plan personalizado',
} satisfies Record<AccionPanelTaller['tipo'], string>;

/** Todo lo que puede aparecer en el historial. */
export const ACCIONES: Readonly<Record<string, string>> = {
  ...ACCIONES_TALLER,
  CAMBIAR_CATALOGO: 'Cambiar plan del catálogo',
  CAMBIAR_PRUEBA: 'Cambiar condiciones de prueba',
  CAMBIAR_CONFIGURACION: 'Cambiar configuración del taller',
  CAMBIAR_PLANTILLA: 'Cambiar plantilla de correo',
  CAMBIAR_BAHIA: 'Cambiar bahías',
  CAMBIAR_PAQUETE: 'Cambiar paquete de servicio',
  CAMBIAR_PERSONAL: 'Cambiar personal',
  REENVIAR_INVITACION: 'Reenviar invitación',
};
