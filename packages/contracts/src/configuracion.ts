import { z } from 'zod';
import { vehiculosAtendidos } from './vehiculos.js';

const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora en formato HH:MM');

export const diaHorario = z.union([
  z.object({ dia: z.number().int().min(0).max(6), cerrado: z.literal(true) }),
  z
    .object({
      dia: z.number().int().min(0).max(6),
      abre: hora,
      cierra: hora,
      /** Horas fijas de cita que escoge el taller. Sin turnos se ofrece cada 30 min. */
      turnos: z.array(hora).max(16).optional(),
    })
    .refine((d) => d.abre < d.cierra, 'La hora de cierre debe ser después de la de apertura')
    .refine(
      (d) => (d.turnos ?? []).every((t) => t >= d.abre && t < d.cierra),
      'Cada turno debe estar dentro del horario de ese día',
    ),
]);
export type DiaHorario = z.infer<typeof diaHorario>;

/** Una entrada por día, de domingo (0) a sábado (6). */
export const horario = z
  .array(diaHorario)
  .length(7)
  .refine((dias) => dias.every((d, i) => d.dia === i), 'Los días van en orden de 0 a 6');
export type Horario = z.infer<typeof horario>;

/**
 * Llaves Bre-B: celular, documento, correo o llave alfanumérica que empieza
 * con @. El banco del taller entrega la llave y el QR.
 */
export const llaveBreb = z
  .string()
  .trim()
  .refine(
    (v) =>
      /^3\d{9}$/.test(v) ||
      /^\d{5,15}$/.test(v) ||
      /^@[A-Za-z0-9]{3,20}$/.test(v) ||
      z.email().safeParse(v).success,
    'Llave Bre-B inválida: celular, documento, correo o @alfanumérica',
  );

const SITIOS_RESENAS = ['g.page', 'goo.gl', 'maps.app.goo.gl', 'google.com', 'google.com.co'];

/** Página de Google donde el taller recibe reseñas. Otro sitio se rechaza. */
export const enlaceResenas = z
  .url({ protocol: /^https$/, error: 'Escribe el enlace completo, con https://' })
  .max(500)
  .refine((valor) => {
    const { hostname } = new URL(valor);
    return SITIOS_RESENAS.some((sitio) => hostname === sitio || hostname.endsWith(`.${sitio}`));
  }, 'El enlace debe ser de Google (por ejemplo https://g.page/r/…/review)');

export const ubicacionTaller = z.object({
  latitud: z.number().min(-90).max(90),
  longitud: z.number().min(-180).max(180),
});
export type UbicacionTaller = z.infer<typeof ubicacionTaller>;

/** Celular del taller, sin +57. */
export const whatsappTaller = z
  .string()
  .trim()
  .regex(/^3\d{9}$/, 'Celular de 10 dígitos que empieza por 3');

export const configuracionTaller = z.object({
  nombre: z.string(),
  vehiculos: vehiculosAtendidos,
  nit: z.string().nullable(),
  razonSocial: z.string().nullable(),
  correoContacto: z.string().nullable(),
  llaveBreb: z.string().nullable(),
  banco: z.string().nullable(),
  direccion: z.string().nullable(),
  whatsapp: z.string().nullable(),
  horario: horario.nullable(),
  logoUrl: z.string().nullable(),
  colorPrimario: z.string().nullable(),
  colorSecundario: z.string().nullable(),
  /** Textos propios de la pantalla de ingreso del personal. Sin ellos se usan los de siempre. */
  ingresoTitulo: z.string().nullable().default(null),
  ingresoTexto: z.string().nullable().default(null),
  resenaUrl: z.string().nullable(),
  tieneQr: z.boolean(),
  /** Con ubicación, el taller sale en los talleres cercanos del bot de Telegram. */
  ubicacion: ubicacionTaller.nullable().default(null),
});
export type ConfiguracionTaller = z.infer<typeof configuracionTaller>;

/** Lo que hace falta para pagar, sin sesión: llave y banco no son secretos. */
export const datosPagoTaller = configuracionTaller.pick({
  llaveBreb: true,
  banco: true,
  tieneQr: true,
});
export type DatosPagoTaller = z.infer<typeof datosPagoTaller>;

/** Lo que muestra la página de inicio sin sesión. */
export const vitrinaTaller = configuracionTaller
  .pick({
    nombre: true,
    vehiculos: true,
    razonSocial: true,
    nit: true,
    correoContacto: true,
    direccion: true,
    whatsapp: true,
    horario: true,
    logoUrl: true,
    colorPrimario: true,
    colorSecundario: true,
    ingresoTitulo: true,
    ingresoTexto: true,
  })
  .extend({
    /** Sin horario o sin puestos, la web invita a escribirle al taller en vez de reservar. */
    recibeReservas: z.boolean().default(true),
    /** Hay QR o llave para pagar desde el enlace. */
    recibeBreb: z.boolean().default(true),
  });
export type VitrinaTaller = z.infer<typeof vitrinaTaller>;

export const actualizarConfiguracion = z.object({
  nombre: z.string().trim().min(2).max(120).optional(),
  vehiculos: vehiculosAtendidos.optional(),
  nit: z
    .string()
    .trim()
    .regex(/^\d{6,12}(-\d)?$/, 'NIT inválido')
    .optional(),
  razonSocial: z.string().trim().min(3).max(160).optional(),
  correoContacto: z.email('Correo inválido').trim().toLowerCase().optional(),
  llaveBreb: llaveBreb.optional(),
  banco: z.string().trim().min(2).max(60).optional(),
  direccion: z.string().trim().min(5).max(160).optional(),
  whatsapp: whatsappTaller.optional(),
  horario: horario.optional(),
  resenaUrl: enlaceResenas.nullable().optional(),
  ubicacion: ubicacionTaller.nullable().optional(),
  colorPrimario: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .nullable()
    .optional(),
  colorSecundario: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .nullable()
    .optional(),
  ingresoTitulo: z.string().trim().min(3).max(50).nullable().optional(),
  ingresoTexto: z.string().trim().min(3).max(140).nullable().optional(),
});
export type ActualizarConfiguracion = z.infer<typeof actualizarConfiguracion>;

export const cambiarHorario = z.object({ horario });

export const bahia = z.object({ id: z.uuid(), nombre: z.string(), activa: z.boolean() });
export type Bahia = z.infer<typeof bahia>;

export const crearBahia = z.object({ nombre: z.string().trim().min(1).max(40) });
export const actualizarBahia = z.object({
  nombre: z.string().trim().min(1).max(40).optional(),
  activa: z.boolean().optional(),
});

const repuestoIncluido = z.object({
  repuestoId: z.uuid(),
  cantidad: z.number().positive().max(100),
});

export const paqueteServicio = z.object({
  id: z.uuid(),
  nombre: z.string(),
  descripcion: z.string().nullable(),
  precioManoObra: z.number(),
  minutosEstimados: z.number().int(),
  kilometraje: z.number().int().nullable(),
  revisiones: z.array(z.string()),
  activo: z.boolean(),
  repuestos: z.array(repuestoIncluido.extend({ nombre: z.string() })),
});
export type PaqueteServicio = z.infer<typeof paqueteServicio>;

export const crearPaquete = z.object({
  nombre: z.string().trim().min(2).max(80),
  descripcion: z.string().trim().max(500).optional(),
  /** Pesos colombianos, sin decimales. */
  precioManoObra: z.number().int().min(0).max(50_000_000),
  minutosEstimados: z
    .number()
    .int()
    .min(15)
    .max(24 * 60),
  /** Kilometraje de la revisión del fabricante (MXT), si aplica. */
  kilometraje: z.number().int().min(0).max(200_000).nullable().optional(),
  /** Lo que se revisa, un punto por elemento. */
  revisiones: z.array(z.string().trim().min(2).max(200)).max(60).optional(),
  repuestos: z.array(repuestoIncluido).max(30).default([]),
});
export type CrearPaquete = z.input<typeof crearPaquete>;

export const actualizarPaquete = crearPaquete.partial().extend({ activo: z.boolean().optional() });
export type ActualizarPaquete = z.input<typeof actualizarPaquete>;
