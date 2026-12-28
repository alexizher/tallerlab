import type { Mensaje, Contexto } from './mensajes.js';

export type Canal = 'PUSH' | 'CORREO' | 'WHATSAPP' | 'TELEGRAM';

export interface SuscripcionPush {
  readonly endpoint: string;
  readonly p256dh: string;
  readonly auth: string;
}

export interface Destinatario {
  readonly usuarioId: string;
  readonly email: string | null;
  /** Celular descifrado, o null si el cliente no lo dio. */
  readonly telefono: string | null;
  readonly ultimoMensajeWhatsappEn: Date | null;
  readonly suscripcionesPush: readonly SuscripcionPush[];
  /**
   * Canales por los que puede salir este aviso. TELEGRAM en true solo llega a quien lo vinculó;
   * en false, no sale aunque esté vinculado.
   */
  readonly avisos: Readonly<Record<Canal, boolean>>;
}

/** Resultado de un canal: enviado, o no aplica (sin teléfono, sin suscripción, canal apagado). */
export type ResultadoEnvio = 'ENVIADO' | 'NO_APLICA';

/** Patrón Strategy: cada canal sabe cómo entregar un mensaje. */
export interface CanalNotificacion {
  readonly canal: Canal;
  enviar(destinatario: Destinatario, mensaje: Mensaje): Promise<ResultadoEnvio>;
}

export interface DirectorioNotificaciones {
  /** Dueño de la moto o de la orden indicada en el evento, con el contexto para el texto. */
  destinatarioDeEvento(
    tipo: string,
    agregadoId: string,
    payload: Readonly<Record<string, unknown>>,
  ): Promise<{ destinatario: Destinatario; contexto: Contexto } | null>;
  /** Token para calificar la orden, o null si venció o la encuesta ya se respondió. */
  tokenEncuesta(ordenId: string, ahora: Date): Promise<string | null>;
  /** Personal asignado a una orden y todavía activo en el taller. */
  mecanicoDeOrden(ordenId: string): Promise<{ numero: number; destinatario: Destinatario } | null>;
  /** Administradores activos, para avisos internos del taller. */
  administradores(): Promise<Destinatario[]>;
  /** Administradores y recepción activos: quienes confirman pagos en mostrador. */
  personalDeMostrador(): Promise<Destinatario[]>;
}

export interface RegistroNotificaciones {
  yaEnviada(eventoId: string, canal: Canal, usuarioId: string): Promise<boolean>;
  registrar(entrada: {
    eventoId: string;
    usuarioId: string;
    canal: Canal;
    tipo: string;
    mensaje: Mensaje;
    error: string | null;
  }): Promise<void>;
  /** Mensajes de WhatsApp que el taller envió desde `desde`, para el cupo del plan. */
  whatsappEnviadosDesde(desde: Date): Promise<number>;
}

export interface VentanasWhatsApp {
  /** Marca que el cliente con esa huella de celular escribió ahora. Devuelve si existía. */
  abrir(huellaTelefono: string, en: Date): Promise<boolean>;
}

export interface SuscripcionesPush {
  guardar(usuarioId: string, suscripcion: SuscripcionPush): Promise<void>;
  eliminar(usuarioId: string, endpoint: string): Promise<void>;
  /** El servicio de push dijo que la suscripción ya no existe. */
  eliminarVencida(endpoint: string): Promise<void>;
}

/** Datos del taller para que el cliente sepa cómo contactarlo. */
export interface MarcaCorreoTaller {
  readonly nombre: string;
  readonly correo: string | null;
  readonly whatsapp: string | null;
  readonly tieneLogo: boolean;
  readonly colorPrimario: string | null;
  readonly colorSecundario: string | null;
}

export interface ContactoTaller {
  contactoTaller(): Promise<MarcaCorreoTaller>;
}

export const CONTACTO_TALLER = Symbol('ContactoTaller');
export const VENTANAS_WHATSAPP = Symbol('VentanasWhatsApp');
export const SUSCRIPCIONES_PUSH = Symbol('SuscripcionesPush');
export const CANALES = Symbol('CanalesNotificacion');
export const DIRECTORIO_NOTIFICACIONES = Symbol('DirectorioNotificaciones');
export const REGISTRO_NOTIFICACIONES = Symbol('RegistroNotificaciones');
