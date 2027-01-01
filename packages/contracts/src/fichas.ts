import { z } from 'zod';
import { tipoMotor, tipoVehiculo } from './vehiculos.js';

/**
 * De dónde sale el dato: página del manual (contada desde 1 en el PDF) o enlace web,
 * con la página si el enlace es un PDF.
 */
export const fuenteFicha = z.union([
  z.object({ archivo: z.string().min(1), pagina: z.number().int().positive() }),
  z.object({ url: z.url(), pagina: z.number().int().positive().optional() }),
]);
export type FuenteFicha = z.infer<typeof fuenteFicha>;

export const datoFicha = z.object({
  grupo: z.string().min(1),
  nombre: z.string().min(1),
  valor: z.string().min(1),
  nota: z.string().optional(),
  fuente: fuenteFicha,
});

export const torqueFicha = z.object({
  pieza: z.string().min(1),
  valor: z.string().min(1),
  nota: z.string().optional(),
  fuente: fuenteFicha,
});

export const tareaMantenimientoFicha = z.object({
  cadaKm: z.number().int().positive(),
  tarea: z.string().min(1),
  nota: z.string().optional(),
  fuente: fuenteFicha,
});

const dientes = (min: number, max: number) => z.number().int().min(min).max(max).nullable();

/** Paso de cadena: 428, 428H, 520, 520H... */
const pasoCadena = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^\d{3}[A-Z]{0,3}$/, 'Escribe el paso como 428, 428H o 520')
  .nullable();

/** Cadena, piñón y corona de fábrica; lo que no se sabe va en null. */
export const kitArrastre = z.object({
  paso: pasoCadena,
  eslabones: dientes(60, 200),
  pinon: dientes(9, 25),
  corona: dientes(25, 70),
  fuente: fuenteFicha.nullable(),
  nota: z.string().optional(),
  /** Referencias concretas de cadena reforzada para el modelo, si alguna fuente las da. */
  referenciasReforzada: z
    .array(z.object({ referencia: z.string().min(1), fuente: fuenteFicha }))
    .default([]),
  /** El taller corrigió o completó algún dato: manda sobre el manual. */
  corregidoPorTaller: z.boolean().default(false),
});
export type KitArrastre = z.infer<typeof kitArrastre>;

/** Lo que el mecánico corrige del kit desde la ficha. */
export const cambiarKitArrastre = z.object({
  paso: pasoCadena,
  eslabones: dientes(60, 200),
  pinon: dientes(9, 25),
  corona: dientes(25, 70),
});
export type CambiarKitArrastre = z.infer<typeof cambiarKitArrastre>;

/**
 * A qué carros sirve la ficha. Un mismo nombre cambia de motor y de generación: sin esto se
 * sugeriría la cantidad de aceite de otro.
 */
export const aplicaFicha = z.object({
  desdeAnio: z.number().int().optional(),
  hastaAnio: z.number().int().optional(),
  desdeCc: z.number().int().optional(),
  hastaCc: z.number().int().optional(),
  motor: tipoMotor.optional(),
});
export type AplicaFicha = z.infer<typeof aplicaFicha>;

/** Datos de taller de un modelo, sacados de sus manuales o de la ficha del fabricante. */
export const fichaTecnica = z.object({
  tipo: tipoVehiculo.default('MOTO'),
  marca: z.string().min(1),
  modelo: z.string().min(1),
  variantes: z.array(z.string()).default([]),
  anios: z.string().optional(),
  aplica: aplicaFicha.optional(),
  datos: z.array(datoFicha),
  torques: z.array(torqueFicha).default([]),
  mantenimiento: z.array(tareaMantenimientoFicha).default([]),
  kitArrastre: kitArrastre.optional(),
});
export type FichaTecnica = z.infer<typeof fichaTecnica>;

/** Para elegir el modelo sin bajar todas las fichas. */
export const fichaResumen = z.object({
  id: z.string(),
  tipo: tipoVehiculo.default('MOTO'),
  marca: z.string(),
  modelo: z.string(),
  variantes: z.array(z.string()),
  /** El manual trae la tabla de revisiones por kilometraje. */
  conPlan: z.boolean(),
});
export type FichaResumen = z.infer<typeof fichaResumen>;

/** "Rodar Centella NS 200 FI" → "rodar-centella-ns-200-fi". */
export function idFicha(ficha: { marca: string; modelo: string }): string {
  return `${ficha.marca} ${ficha.modelo}`
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^0-9a-z]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** Lo que el manual manda hacer en la revisión de un kilometraje. */
export const revisionDeFicha = z.object({
  km: z.number().int().positive(),
  trabajos: z.array(z.string()).min(1),
});
export type RevisionDeFicha = z.infer<typeof revisionDeFicha>;

/** Lo que la ficha de un modelo permite llenar al cotizar. */
export const piezasDeFicha = z.object({
  /** Modelo de la ficha, para que el mecánico vea de dónde sale. */
  modelo: z.string(),
  repuestos: z.array(
    z.object({
      nombre: z.string(),
      /** Marca de fábrica, si la referencia la trae: CHISPAX, Acumax... */
      marca: z.string().nullable(),
      nota: z.string().nullable(),
      /** Cada cuántos km lo cambia el plan de mantenimiento; null si no lo dice. */
      vidaKm: z.number().int().positive().nullable(),
    }),
  ),
  trabajos: z.array(z.string()),
  /** Revisiones de la tabla del manual, de menor a mayor. Vacío si el manual no trae tabla. */
  plan: z.array(revisionDeFicha),
});
export type PiezasDeFicha = z.infer<typeof piezasDeFicha>;

/** Pieza que usan los modelos que atiende el taller, para crearla en inventario. */
export const piezaDeModelos = z.object({
  nombre: z.string(),
  modelos: z.array(z.string()),
  /** null si los modelos no coinciden en cada cuánto se cambia. */
  vidaKm: z.number().int().positive().nullable(),
});
export type PiezaDeModelos = z.infer<typeof piezaDeModelos>;
