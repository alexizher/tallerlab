import { procedenciaRepuesto } from './procedencia-repuesto.js';
import { z } from 'zod';
import { fotosInstalacion } from './fotos-instalacion.js';
import { tipoMotor } from './vehiculos.js';

/** Celular colombiano, con o sin +57. */
export const telefono = z
  .string()
  .transform((valor) => valor.replace(/[\s()-]/g, ''))
  .pipe(z.string().regex(/^(\+57)?3\d{9}$/, 'Celular colombiano inválido'));

const documento = z
  .string()
  .trim()
  .regex(/^[0-9A-Za-z]{5,15}$/, 'Documento inválido');

export const avisosCliente = z.strictObject({
  push: z.boolean(),
  correo: z.boolean(),
  whatsapp: z.boolean(),
});
export type AvisosCliente = z.infer<typeof avisosCliente>;

export const perfilCliente = z.object({
  id: z.uuid(),
  email: z.string().nullable(),
  nombre: z.string(),
  telefono: z.string().nullable(),
  documento: z.string().nullable(),
  avisos: avisosCliente,
  borradoSolicitadoEn: z.string().nullable(),
});
export type PerfilCliente = z.infer<typeof perfilCliente>;

export const actualizarPerfil = z.object({
  nombre: z.string().trim().min(2).max(120).optional(),
  telefono: telefono.optional(),
  documento: documento.optional(),
});
export type ActualizarPerfil = z.infer<typeof actualizarPerfil>;

/**
 * Recepción registra al cliente en el mostrador, con su autorización de datos.
 * El celular es obligatorio; el correo no, porque muchos clientes no lo dan.
 */
export const crearClienteMostrador = z.object({
  email: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.email('Correo inválido').max(254).optional(),
  ),
  nombre: z.string().trim().min(2).max(120),
  telefono,
  documento: documento.optional(),
  aceptaTratamientoDatos: z.literal(true),
});
export type CrearClienteMostrador = z.infer<typeof crearClienteMostrador>;

const vacioANull = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? null : v);

/** Recepción corrige datos mal digitados. Correo o cédula vacíos se borran. */
export const editarClienteTaller = z.object({
  nombre: z.string().trim().min(2).max(120).optional(),
  telefono: telefono.optional(),
  email: z.preprocess(vacioANull, z.email('Correo inválido').max(254).nullable().optional()),
  documento: z.preprocess(vacioANull, documento.nullable().optional()),
});
export type EditarClienteTaller = z.infer<typeof editarClienteTaller>;

/** Recepción pasa una moto a su dueño real, por ejemplo si se registró a nombre de otro. */
export const cambiarDuenoMoto = z.object({ clienteId: z.uuid() });
export type CambiarDuenoMoto = z.infer<typeof cambiarDuenoMoto>;

const repuestoInstalado = z.object({
  procedencia: procedenciaRepuesto.optional(),
  id: z.uuid(),
  nombre: z.string(),
  marca: z.string().nullable(),
  placa: z.string(),
  instaladoEn: z.string(),
  kmInstalacion: z.number(),
  proximoCambio: z.string().nullable(),
  garantiaHasta: z.string().nullable(),
  reemplazadoEn: z.string().nullable(),
  /** Fotos de la pieza retirada y de la nueva, si el taller las tomó. */
  instalacion: fotosInstalacion.nullable().optional(),
});

export const ordenDelCliente = z.object({
  id: z.uuid(),
  numero: z.number(),
  placa: z.string(),
  estado: z.string(),
  creadaEn: z.string(),
  entregadaEn: z.string().nullable(),
  /** Entregada y sin encuesta respondida: el cliente puede calificarla si quiere. */
  sinCalificar: z.boolean(),
  total: z.number(),
  lineas: z.array(
    z.object({
      descripcion: z.string(),
      cantidad: z.number(),
      precioUnitario: z.number(),
      procedencia: procedenciaRepuesto.nullable().optional(),
      marca: z.string().nullable().optional(),
    }),
  ),
  pagos: z.array(z.object({ valor: z.number(), metodo: z.string(), registradoEn: z.string() })),
});
export type OrdenDelCliente = z.infer<typeof ordenDelCliente>;

export const historialCliente = z.object({
  ordenes: z.array(ordenDelCliente),
  repuestosInstalados: z.array(repuestoInstalado),
  garantiasVigentes: z.array(
    z.object({
      repuestoInstaladoId: z.uuid(),
      repuesto: z.string(),
      placa: z.string(),
      hasta: z.string(),
      diasRestantes: z.number(),
    }),
  ),
});
export type HistorialCliente = z.infer<typeof historialCliente>;

export const exportacionCliente = z.object({
  exportadoEn: z.string(),
  cliente: perfilCliente.extend({ aceptaTratamientoDatosEn: z.string() }),
  motos: z.array(
    z.object({
      id: z.uuid(),
      placa: z.string(),
      marca: z.string(),
      modelo: z.string(),
      anio: z.number().nullable(),
      motor: tipoMotor.nullable(),
      cilindraje: z.number().nullable(),
      kmActual: z.number(),
      kmDiario: z.number().nullable(),
      venceSoat: z.string().nullable(),
      venceTecnomecanica: z.string().nullable(),
    }),
  ),
  reservas: z.array(
    z.object({
      id: z.uuid(),
      placa: z.string(),
      paquete: z.string(),
      inicio: z.string(),
      estado: z.string(),
    }),
  ),
  ordenes: z.array(ordenDelCliente),
  repuestosInstalados: z.array(repuestoInstalado),
  notificaciones: z.array(
    z.object({ canal: z.string(), tipo: z.string(), enviadaEn: z.string().nullable() }),
  ),
});
export type ExportacionCliente = z.infer<typeof exportacionCliente>;

/** Lo que el taller ve de un cliente. Contacto y documento llegan en null para el mecánico. */
export const clienteEnTaller = z.object({
  id: z.uuid(),
  nombre: z.string(),
  telefono: z.string().nullable(),
  placas: z.array(z.string()),
  ultimaVisita: z.string().nullable(),
  totalGastado: z.number(),
  archivado: z.boolean().default(false),
});
export type ClienteEnTaller = z.infer<typeof clienteEnTaller>;

export const fichaClienteTaller = clienteEnTaller.extend({
  email: z.string().nullable(),
  documento: z.string().nullable(),
  motos: exportacionCliente.shape.motos,
  ordenes: z.array(ordenDelCliente),
  sePuedeEliminar: z.boolean().default(false),
});
export type FichaClienteTaller = z.infer<typeof fichaClienteTaller>;

/** Lo que recepción ve al abrir una orden: repuestos y trabajos aún cubiertos. */
export const garantiaMoto = z.object({
  tipo: z.enum(['REPUESTO', 'TRABAJO']),
  descripcion: z.string(),
  ordenNumero: z.number().nullable(),
  hasta: z.iso.date(),
  diasRestantes: z.number(),
});
export type GarantiaMoto = z.infer<typeof garantiaMoto>;

/** Cliente que pidió borrar sus datos, para la administración del taller. */
export const solicitudBorrado = z.object({
  clienteId: z.uuid(),
  nombre: z.string(),
  telefono: z.string().nullable(),
  email: z.string().nullable(),
  placas: z.array(z.string()),
  solicitadoEn: z.iso.datetime(),
});
export type SolicitudBorrado = z.infer<typeof solicitudBorrado>;
