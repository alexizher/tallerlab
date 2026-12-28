import { z } from 'zod';
import { modeloMoto } from './motos.js';
import { MENSAJE_CILINDRAJE, motorizacionValida, tipoMotor, tipoVehiculo } from './vehiculos.js';

const nombre = z
  .string()
  .transform((valor) => valor.trim().replace(/\s+/g, ' '))
  .pipe(z.string().min(1).max(60));

/** Modelo que ya se sugiere a todos los talleres. */
export const modeloCatalogo = modeloMoto.extend({ id: z.uuid() });
export type ModeloCatalogo = z.infer<typeof modeloCatalogo>;

/** Modelo que algún taller escribió a mano y nadie ha revisado. */
export const modeloPendiente = modeloMoto.extend({
  talleres: z.number().int(),
  vehiculos: z.number().int(),
});
export type ModeloPendiente = z.infer<typeof modeloPendiente>;

export const modelosPanel = z.object({
  pendientes: z.array(modeloPendiente),
  catalogo: z.array(modeloCatalogo),
});
export type ModelosPanel = z.infer<typeof modelosPanel>;

const datosModelo = z.strictObject({
  tipo: tipoVehiculo,
  marca: nombre,
  modelo: nombre,
  motor: tipoMotor.nullable(),
  cilindraje: z.number().int().nullable(),
});
const cilindrajeDelTipo = (m: z.infer<typeof datosModelo>): boolean =>
  motorizacionValida(m.tipo, m);
const error = { path: ['cilindraje'], message: MENSAJE_CILINDRAJE };

export const guardarModelo = datosModelo.refine(cilindrajeDelTipo, error);
export type GuardarModelo = z.infer<typeof guardarModelo>;

/** Un modelo como lo escribió el taller. */
export const modeloEscrito = z.strictObject({
  tipo: tipoVehiculo,
  marca: z.string().min(1).max(200),
  modelo: z.string().min(1).max(200),
});
export type ModeloEscrito = z.infer<typeof modeloEscrito>;

/** Con `origen` aprueba un pendiente, que se puede corregir antes de guardarlo. */
export const agregarModelo = datosModelo
  .extend({ origen: modeloEscrito.optional() })
  .refine(cilindrajeDelTipo, error);
export type AgregarModelo = z.infer<typeof agregarModelo>;
