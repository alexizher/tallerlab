import { z } from 'zod';
import { buscarMunicipio, type Departamento, mensajeMunicipio, MUNICIPIOS } from './municipios.js';

export const DEPARTAMENTOS = Object.keys(MUNICIPIOS) as [Departamento, ...Departamento[]];

const digitos = z.string().transform((texto) => texto.replace(/[\s()-]/g, ''));

/**
 * Dirección y teléfonos de quien paga la suscripción, como los pide la pasarela. También lee los
 * perfiles guardados, donde la ciudad se escribía a mano: por eso aquí no se exige la lista.
 */
export const contactoPagador = z.object({
  direccion: z.string().trim().min(5, 'Escribe la dirección completa').max(120),
  departamento: z.enum(DEPARTAMENTOS),
  ciudad: z.string().trim().min(2, 'Escribe la ciudad').max(60),
  celular: digitos.pipe(
    z.string().regex(/^3\d{9}$/, 'El celular tiene 10 números y empieza por 3'),
  ),
  /** Fijo, opcional. */
  telefono: digitos
    .pipe(z.string().regex(/^\d{7,10}$/, 'El teléfono tiene entre 7 y 10 números'))
    .nullable(),
});
export type ContactoPagador = z.infer<typeof contactoPagador>;

/**
 * El contacto que recibe la API: usa el nombre de la lista si lo reconoce y, si no, deja el texto.
 * Cuando llega, la tarjeta ya se envió a la pasarela; rechazar aquí perdería ese intento.
 */
export const contactoDeCobro = contactoPagador.transform((contacto) => ({
  ...contacto,
  ciudad: buscarMunicipio(contacto.departamento, contacto.ciudad) ?? contacto.ciudad,
}));

/** En el formulario la ciudad sale de la lista y queda con un solo nombre. */
const contactoNuevo = contactoPagador.transform((contacto, ctx) => {
  const ciudad = buscarMunicipio(contacto.departamento, contacto.ciudad);
  if (ciudad) return { ...contacto, ciudad };
  ctx.addIssue({
    code: 'custom',
    message: mensajeMunicipio(contacto.departamento, contacto.ciudad),
    path: ['ciudad'],
  });
  return z.NEVER;
});

export const FRANQUICIAS = ['visa', 'mastercard', 'amex', 'diners', 'maestro'] as const;

/** Lo único de la tarjeta que recibe la API: sirve para que la persona la reconozca. */
export const tarjetaVisible = z.object({
  marca: z.enum(FRANQUICIAS).nullable(),
  ultimosCuatro: z.string().regex(/^\d{4}$/),
  /** Mes de vencimiento, AAAA-MM. */
  vence: z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/),
});
export type TarjetaVisible = z.infer<typeof tarjetaVisible>;

/** PagoSim compara el documento con el de la tarjeta: va sin puntos ni espacios. */
const documentoPagador = z
  .string()
  .transform((texto) => texto.replace(/[\s.]/g, ''))
  .pipe(z.string().regex(/^[A-Za-z\d-]{4,20}$/, 'Revisa el número de documento'));

/** El navegador los revisa antes de enviar la tarjeta a PagoSim; la API, con `contactoDeCobro`. */
export const datosPagador = z
  .object({
    nombre: z.string().trim().min(1, 'Escribe el nombre').max(100),
    apellido: z.string().trim().min(1, 'Escribe el apellido').max(100),
    email: z.email('Revisa el correo').max(254),
    tipoDocumento: z.enum(['CC', 'CE', 'NIT', 'PP', 'TI']),
    documento: documentoPagador,
    contacto: contactoNuevo,
  })
  .refine(
    ({ tipoDocumento, documento }) =>
      !['CC', 'TI', 'NIT'].includes(tipoDocumento) || /^\d+(-\d)?$/.test(documento),
    { message: 'Ese tipo de documento solo lleva números', path: ['documento'] },
  );
export type DatosPagador = z.infer<typeof datosPagador>;
