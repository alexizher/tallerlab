import { z } from 'zod';
import { MENSAJE_CILINDRAJE, motorizacionValida, tipoDeVehiculo, tipoMotor } from './vehiculos.js';
import { telefono } from './clientes.js';
import { crearMoto } from './motos.js';

const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha en formato AAAA-MM-DD');

/** Sin paquete se consulta una revisión: el cliente no sabe qué tiene la moto. */
export const consultaDisponibilidad = z.object({ paqueteId: z.uuid().optional(), fecha });

/** Lo que el cliente cuenta que le pasa a la moto. */
const motivo = z.string().trim().max(500);

/** Por dónde llegó el cliente a la página de reservas. Es informativo: no da permisos. */
export const origenReserva = z.enum(['WEB', 'TELEGRAM']);
export type OrigenReserva = z.infer<typeof origenReserva>;

/** Hasta dos meses por consulta: el calendario muestra un mes. */
const MAX_DIAS_CONSULTA = 62;
const DIA_MS = 86_400_000;

export const consultaDiasDisponibles = z
  .object({ paqueteId: z.uuid().optional(), desde: fecha, hasta: fecha })
  .refine(
    (q) =>
      q.desde <= q.hasta && Date.parse(q.hasta) - Date.parse(q.desde) <= MAX_DIAS_CONSULTA * DIA_MS,
    'Rango de fechas inválido',
  );

export const cupo = z.object({ inicio: z.iso.datetime(), fin: z.iso.datetime() });
export type Cupo = z.infer<typeof cupo>;

export const crearReserva = z.object({
  motoId: z.uuid(),
  paqueteId: z.uuid().optional(),
  inicio: z.iso.datetime({ offset: true }),
  motivo: motivo.optional(),
  origen: origenReserva.optional(),
});
export type CrearReserva = z.infer<typeof crearReserva>;

export const reprogramarReserva = z.object({ inicio: z.iso.datetime({ offset: true }) });

export const consultaReservas = z.object({ desde: fecha, hasta: fecha });

export const cerrarDia = z.object({ fecha, motivo: z.string().trim().min(2).max(100) });
export type CerrarDia = z.infer<typeof cerrarDia>;

/** Día sin atención. fijo: domingo o festivo que no se mueve; no se puede abrir. */
export const diaCerrado = z.object({ fecha, motivo: z.string(), fijo: z.boolean() });
export type DiaCerrado = z.infer<typeof diaCerrado>;

export const reserva = z.object({
  id: z.uuid(),
  motoId: z.uuid(),
  placa: z.string(),
  /** Nombre del paquete, o "Revisión" si se reservó sin paquete. */
  paquete: z.string(),
  motivo: z.string().nullable(),
  /** Sin paquete: recepción la recibe como una falla y se cotiza tras el diagnóstico. */
  esRevision: z.boolean(),
  bahia: z.string(),
  inicio: z.iso.datetime(),
  fin: z.iso.datetime(),
  estado: z.enum(['ACTIVA', 'CUMPLIDA', 'CANCELADA', 'NO_LLEGO']),
  origen: origenReserva.default('WEB'),
  /** El cliente respondió que va. */
  confirmada: z.boolean().default(false),
});
export type Reserva = z.infer<typeof reserva>;

/** Letras, espacios y signos básicos: sin direcciones, números ni saltos de línea. */
const NOMBRE_PERSONA = /^[\p{L}][\p{L}\p{M} '-]*$/u;

/**
 * Solicitud de reserva sin cuenta. Solo lo que hace falta para la cita: quién es y cómo
 * avisarle (nombre y correo), qué vehículo es (placa, marca, modelo, cilindraje y kilometraje,
 * que la ficha de la moto exige) y la hora. El celular es opcional, para WhatsApp. No crea
 * nada: manda un correo para confirmar.
 */
export const reservaInvitado = crearMoto
  .pick({ placa: true, marca: true, modelo: true, anio: true, kmActual: true })
  .extend({
    nombre: z
      .string()
      .trim()
      .min(2)
      .max(80)
      .regex(NOMBRE_PERSONA, 'Escribe solo letras y espacios en el nombre'),
    email: z.string().trim().toLowerCase().pipe(z.email('Correo inválido').max(254)),
    telefono: telefono.optional(),
    motor: tipoMotor.nullable().optional(),
    cilindraje: z.number().int().nullable(),
    paqueteId: z.uuid().optional(),
    inicio: z.iso.datetime({ offset: true }),
    motivo: motivo.optional(),
    origen: origenReserva.optional(),
    aceptaTratamientoDatos: z.literal(true),
  })
  .refine(
    ({ placa, motor = null, cilindraje }) => {
      const tipo = tipoDeVehiculo(placa);
      return tipo !== null && motorizacionValida(tipo, { motor, cilindraje });
    },
    { path: ['cilindraje'], message: MENSAJE_CILINDRAJE },
  );
export type ReservaInvitado = z.input<typeof reservaInvitado>;

/** Misma respuesta para cualquier correo y placa: no dice si existen. */
export const solicitudInvitadaRecibida = z.object({ mensaje: z.string() });
export type SolicitudInvitadaRecibida = z.infer<typeof solicitudInvitadaRecibida>;
export const MENSAJE_SOLICITUD_INVITADA = 'Te enviamos un correo para confirmar la cita';

/** El token llega en el enlace del correo: 24 bytes en base64url. */
export const confirmarReservaInvitado = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{32}$/, 'Enlace inválido'),
});
export type ConfirmarReservaInvitado = z.infer<typeof confirmarReservaInvitado>;

/** El token es el del enlace de la moto (`/m/<token>`). */
export const reservaInvitadoCreada = z.object({
  id: z.uuid(),
  inicio: z.iso.datetime(),
  token: z.string(),
});
export type ReservaInvitadoCreada = z.infer<typeof reservaInvitadoCreada>;
