import { z } from 'zod';
import { personal } from './identidad.js';
import {
  ajustesPlan,
  catalogoPublico,
  condicionesPrueba,
  datosPlan,
  limitesPlan,
  planTaller as plan,
} from './planes.js';

export const estadoPanelTaller = z.enum([
  'PRUEBA',
  'ACTIVO',
  'SOLO_LECTURA',
  'EN_MORA',
  'SUSPENDIDO',
]);
export type EstadoPanelTaller = z.infer<typeof estadoPanelTaller>;
const fecha = z.iso.datetime();
export const modoAccesoPanel = z.enum(['AUTOMATICO', 'SOLO_LECTURA', 'ACTIVO']);

export const sesionPlataforma = z.object({
  accessToken: z.string().min(1),
  rol: z.literal('ADMIN_PLATAFORMA'),
});

export const consultaTalleresPlataforma = z.strictObject({
  buscar: z.string().trim().max(100).optional(),
  estado: estadoPanelTaller.optional(),
  pagina: z.coerce.number().int().min(1).max(100_000).default(1),
});
export type ConsultaTalleresPlataforma = z.infer<typeof consultaTalleresPlataforma>;

export const tallerPanel = z.object({
  id: z.uuid(),
  slug: z.string(),
  subdominio: z.string(),
  nombre: z.string(),
  plan,
  estado: estadoPanelTaller,
  pruebaHasta: fecha.nullable(),
  ultimoPago: fecha.nullable(),
  proximoCobro: fecha.nullable(),
});
export type TallerPanel = z.infer<typeof tallerPanel>;

export const listadoPanelPlataforma = z.object({
  talleres: z.array(tallerPanel),
  pagina: z.number().int().positive(),
  total: z.number().int().nonnegative(),
  porPagina: z.number().int().positive(),
  resumen: z.object({
    porEstado: z.record(estadoPanelTaller, z.number().int().nonnegative()),
    porPlan: z.record(plan, z.number().int().nonnegative()),
    ingresosMesCop: z.number().int().nonnegative(),
  }),
});
export type ListadoPanelPlataforma = z.infer<typeof listadoPanelPlataforma>;

/** Por qué el taller no puede escribir. */
export const restriccionPanel = z.enum([
  'SUSPENDIDO',
  'FORZADA',
  'EN_MORA',
  'PRUEBA_VENCIDA',
  'SIN_PAGO',
]);
export type RestriccionPanel = z.infer<typeof restriccionPanel>;

export const intervencionPanel = z.object({
  id: z.uuid(),
  accion: z.string(),
  motivo: z.string().nullable(),
  actor: z.string().nullable(),
  fecha,
  /** Lo que cambió, ya en texto; null = sin valor. */
  cambios: z.array(
    z.object({ campo: z.string(), antes: z.string().nullable(), despues: z.string().nullable() }),
  ),
});
export type IntervencionPanel = z.infer<typeof intervencionPanel>;

export const catalogoPanel = catalogoPublico.extend({ cambios: z.array(intervencionPanel) });
export type CatalogoPanel = z.infer<typeof catalogoPanel>;

export const fichaPanelPlataforma = z.object({
  taller: tallerPanel,
  creadoEn: fecha,
  exentoCobro: z.boolean(),
  gratisHasta: fecha.nullable(),
  pruebaVigente: z.boolean(),
  precioMensualEspecialCop: z.number().int().positive().nullable(),
  precioMensualCop: z.number().int().positive(),
  precioPlanCop: z.number().int().positive(),
  alRetirarGratuidad: z
    .object({
      estado: estadoPanelTaller,
      proximoCobro: fecha.nullable(),
    })
    .nullable(),
  modoAcceso: modoAccesoPanel,
  restriccion: restriccionPanel.nullable(),
  /** Plan del taller; hasta que empiece un periodo ya pagado puede diferir del que está en uso. */
  planAsignado: plan,
  planSiguiente: plan.nullable(),
  /** Con qué plan e importe sale el siguiente cobro; `enCurso` si repite un intento fallido. */
  cobroSiguiente: z.object({ plan, valorCop: z.number().int().positive(), enCurso: z.boolean() }),
  limites: z.object({ efectivos: limitesPlan, delPlan: limitesPlan, ajustes: ajustesPlan }),
  personal: z.array(personal),
  intervenciones: z.array(intervencionPanel),
  cobros: z.array(
    z.object({
      bill: z.string(),
      estado: z.enum(['PENDIENTE', 'APROBADO', 'RECHAZADO', 'FALLIDO']),
      plan,
      valorCop: z.number().int(),
      periodoInicio: fecha,
      periodoFin: fecha,
      creadoEn: fecha,
    }),
  ),
  avisos: z.array(
    z.object({
      tipo: z.string(),
      canal: z.string().nullable(),
      enviadoEn: fecha,
    }),
  ),
});
export type FichaPanelPlataforma = z.infer<typeof fichaPanelPlataforma>;

const motivo = z.string().trim().min(3).max(500);
const dias = z.number().int().min(1).max(365);
export const accionPanelTaller = z.discriminatedUnion('tipo', [
  z.strictObject({ tipo: z.literal('AMPLIAR_PRUEBA'), dias, motivo }),
  z.strictObject({ tipo: z.literal('REACTIVAR_PRUEBA'), dias, motivo }),
  z.strictObject({ tipo: z.literal('INICIAR_PRUEBA'), dias, plan, motivo }),
  z.strictObject({ tipo: z.literal('TERMINAR_PRUEBA'), motivo }),
  z.strictObject({ tipo: z.literal('CONCEDER_GRATUIDAD'), hasta: fecha.nullable(), motivo }),
  z.strictObject({ tipo: z.literal('RETIRAR_GRATUIDAD'), motivo }),
  z.strictObject({
    tipo: z.literal('CAMBIAR_PRECIO'),
    valorCop: z.number().int().min(1).max(2_147_483_647).nullable(),
    motivo,
  }),
  z.strictObject({ tipo: z.literal('CAMBIAR_ACCESO'), modo: modoAccesoPanel, motivo }),
  z.strictObject({
    tipo: z.literal('CAMBIAR_PLAN'),
    plan,
    cuando: z.enum(['AHORA', 'PROXIMO_PERIODO']),
    motivo,
  }),
  z.strictObject({ tipo: z.literal('AJUSTAR_LIMITES'), ajustes: ajustesPlan, motivo }),
]);
export type AccionPanelTaller = z.infer<typeof accionPanelTaller>;

export const cambiarPlanCatalogo = datosPlan.extend({ motivo });
export type CambiarPlanCatalogo = z.infer<typeof cambiarPlanCatalogo>;

export const cambiarCondicionesPrueba = condicionesPrueba.extend({ motivo });
export type CambiarCondicionesPrueba = z.infer<typeof cambiarCondicionesPrueba>;

export const reenviarInvitacion = z.strictObject({ usuarioId: z.uuid(), motivo });
export type ReenviarInvitacion = z.infer<typeof reenviarInvitacion>;

/** Va en la consulta de cada cambio de configuración hecho desde el panel. */
export const motivoPanel = z.object({ motivo });
