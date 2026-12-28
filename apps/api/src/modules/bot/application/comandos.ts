import {
  ACCION,
  type BotonBot,
  type ComandoBot,
  type MensajeBot,
} from '../../notificaciones/index.js';

/** Lo que muestra el botón Menú de Telegram, en ese orden. */
export const COMANDOS: readonly ComandoBot[] = [
  { command: 'reservar', description: 'Pedir una cita, con o sin cuenta' },
  { command: 'estado', description: 'Ver en qué va tu vehículo' },
  { command: 'repuestos', description: 'Aprobar o rechazar repuestos' },
  { command: 'citas', description: 'Ver, cambiar o cancelar tus citas' },
  { command: 'cerca', description: 'Buscar talleres cerca de ti' },
  { command: 'cliente', description: 'Ya soy cliente: vincular mi cuenta' },
  { command: 'menu', description: 'Ver todas las opciones' },
  { command: 'stop', description: 'Dejar de recibir avisos' },
];

export const BOTON_MENU: BotonBot = { texto: 'Ver el menú', accion: ACCION.MENU };
export const BOTON_RESERVAR: BotonBot = { texto: 'Reservar cita', accion: ACCION.RESERVAR };
export const BOTON_CLIENTE: BotonBot = { texto: 'Ya soy cliente', accion: ACCION.CLIENTE };
export const BOTON_CERCA: BotonBot = { texto: 'Buscar talleres cerca', accion: ACCION.CERCA };

export const BOTONES_CON_CUENTA: readonly BotonBot[] = [
  BOTON_RESERVAR,
  { texto: 'Estado de mi vehículo', accion: ACCION.ESTADO },
  { texto: 'Repuestos por aprobar', accion: ACCION.REPUESTOS },
  { texto: 'Mis citas', accion: ACCION.CITAS },
  BOTON_CERCA,
];
/** Cuenta vinculada que no es cliente de ningún taller, como la del personal. */
export const SIN_FICHA: MensajeBot = {
  texto:
    'Este Telegram está vinculado a una cuenta que no es cliente de ningún taller, así que no tiene vehículos, repuestos ni citas.\n\nSi tienes otra cuenta de cliente, envía /stop y después /cliente. Con /stop esta cuenta deja de recibir avisos aquí.',
  botones: [BOTON_RESERVAR, BOTON_CERCA, BOTON_MENU],
};
export const BOTONES_SIN_CUENTA: readonly BotonBot[] = [BOTON_RESERVAR, BOTON_CLIENTE, BOTON_CERCA];
