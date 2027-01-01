import { procedenciaRepuesto } from './procedencia-repuesto.js';
import { z } from 'zod';
import {
  MENSAJE_PLACA,
  normalizarPlaca,
  tipoDeVehiculo,
  tipoMotor,
  tipoVehiculo,
} from './vehiculos.js';

const placa = z
  .string()
  .transform(normalizarPlaca)
  .refine((valor) => tipoDeVehiculo(valor) !== null, MENSAJE_PLACA);

export const moto = z.object({
  id: z.uuid(),
  placa: z.string(),
  marca: z.string(),
  modelo: z.string(),
  /** Null: se registró sin el año. */
  anio: z.number().int().nullable(),
  /** Null: se registró sin ese dato. */
  motor: tipoMotor.nullable(),
  cilindraje: z.number().int().nullable(),
  kmActual: z.number().int(),
  kmDiario: z.number().nullable(),
  venceSoat: z.string().nullable(),
  venceTecnomecanica: z.string().nullable(),
});
export type Moto = z.infer<typeof moto>;

/** Fecha sin hora, AAAA-MM-DD. */
const dia = z.iso.date();

export const crearMoto = z.object({
  placa,
  marca: z.string().trim().min(2).max(40),
  modelo: z.string().trim().min(1).max(60),
  /** Opcional: quien reserva por primera vez puede no saberlo. */
  anio: z.number().int().nullable().optional(),
  motor: tipoMotor.nullable().optional(),
  /** Null en un eléctrico. */
  cilindraje: z.number().int().nullable(),
  kmActual: z.number().int().min(0),
  /** Km que anda al día, aproximado. Con él se calcula cuándo toca cada mantenimiento. */
  kmDiario: z.number().positive().max(1000).nullable().optional(),
  venceSoat: dia.nullable().optional(),
  venceTecnomecanica: dia.nullable().optional(),
});
export type CrearMoto = z.input<typeof crearMoto>;

export const actualizarMoto = crearMoto.omit({ placa: true }).partial();
export type ActualizarMoto = z.infer<typeof actualizarMoto>;

/** Enlace secreto de la moto: quien lo tiene ve su avance sin cuenta. */
export const enlaceMoto = z.object({ token: z.string() });
export type EnlaceMoto = z.infer<typeof enlaceMoto>;

/** Lo que ve el dueño por el enlace: la moto y sus órdenes, sin datos personales. */
export const vistaPublicaMoto = z.object({
  placa: z.string(),
  marca: z.string(),
  modelo: z.string(),
  /** Null: se registró sin el año. */
  anio: z.number().int().nullable(),
  kmActual: z.number().int(),
  ordenes: z.array(
    z.object({
      numero: z.number().int(),
      estado: z.string(),
      creadaEn: z.string(),
      actualizadaEn: z.string(),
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
      historial: z.array(z.object({ estado: z.string(), en: z.string() })),
    }),
  ),
});
export type VistaPublicaMoto = z.infer<typeof vistaPublicaMoto>;

/** Sugerencia para los campos de marca, modelo y cilindraje al registrar un vehículo. */
export const modeloMoto = z.object({
  tipo: tipoVehiculo,
  marca: z.string(),
  modelo: z.string(),
  motor: tipoMotor.nullable(),
  cilindraje: z.number().int().nullable(),
});
export type ModeloMoto = z.infer<typeof modeloMoto>;

export const modeloSugerido = modeloMoto.extend({
  /** Un mismo modelo se vende con varios motores: `cilindraje` es el más común. */
  otrosCilindrajes: z.array(z.number().int()),
  /** Cuántos hay en los datos abiertos: los más comunes se sugieren primero. */
  frecuencia: z.number().int(),
});
export type ModeloSugerido = z.infer<typeof modeloSugerido>;
