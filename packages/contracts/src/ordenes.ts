import { procedenciaRepuesto } from './procedencia-repuesto.js';
import { vidaRepuesto } from './vida-repuestos.js';
import { z } from 'zod';
import { numeroDePagina, paginaDe } from './paginas.js';
import { type TipoMotor, tipoMotor } from './vehiculos.js';

export const NIVELES_GASOLINA = [0, 25, 50, 75, 100] as const;

/** El tanque se anota por cuartos; la batería de un eléctrico, en cualquier porcentaje. */
export function nivelValido(motor: TipoMotor | null, nivel: number): boolean {
  return motor === 'ELECTRICO' || NIVELES_GASOLINA.some((n) => n === nivel);
}
export const ESTADOS_CHECKLIST = ['BIEN', 'DANO', 'NO_APLICA'] as const;

export const itemChecklist = z.object({
  item: z.string().trim().min(2).max(60),
  estado: z.enum(ESTADOS_CHECKLIST),
  nota: z.string().trim().max(300).optional(),
});

/** Medios que recepción puede anotar al recibir la moto (la tarjeta y otros se cobran al cierre). */
export const MEDIOS_RECEPCION = ['EFECTIVO', 'BREB', 'TRANSFERENCIA'] as const;

/** Anticipo que el dueño deja al entregar la moto: valor positivo, con centavos como máximo. */
export const anticipoRecepcion = z.object({
  valor: z.number().positive().multipleOf(0.01).max(100_000_000),
  metodo: z.enum(MEDIOS_RECEPCION),
});
export type AnticipoRecepcion = z.infer<typeof anticipoRecepcion>;

/**
 * Datos de la recepción. Viajan como JSON en el campo "datos" de un formulario
 * multipart; la firma va en el campo "firma" y la foto del punto i en "foto_i".
 */
export const recepcionMoto = z
  .object({
    cotizacionId: z.uuid().optional(),
    reservaId: z.uuid().optional(),
    motoId: z.uuid(),
    paqueteId: z.uuid().optional(),
    kmIngreso: z.number().int().min(0).max(2_000_000),
    /** Nivel del tanque o, en un eléctrico, porcentaje de batería. */
    gasolina: z.number().int().min(0).max(100),
    checklist: z.array(itemChecklist).min(1).max(20),
    /** Lo que reporta el cliente cuando la moto entra por una falla y no por un paquete. */
    fallaReportada: z.string().trim().min(5).max(500).optional(),
    /** Cómo piensa pagar el cliente. */
    medioPrevisto: z.enum(MEDIOS_RECEPCION).optional(),
    /** Si deja plata en el mostrador, se registra como abono de la recepción. */
    anticipo: anticipoRecepcion.optional(),
  })
  .refine(
    (d) => d.cotizacionId || d.reservaId || d.paqueteId || d.fallaReportada,
    'Indica la cotización, la reserva, el servicio o la falla',
  )
  .refine((d) => !d.cotizacionId || (!d.reservaId && !d.paqueteId && !d.fallaReportada), {
    message: 'Una recepción de cotización usa exclusivamente las líneas aceptadas.',
  });
export type RecepcionMoto = z.infer<typeof recepcionMoto>;

export const ESTADOS_ORDEN = [
  'RESERVADA',
  'RECIBIDA',
  'EN_DIAGNOSTICO',
  'EN_REPARACION',
  'ESPERANDO_APROBACION',
  'ESPERANDO_REPUESTO',
  'CONTROL_CALIDAD',
  'LISTA_PARA_ENTREGA',
  'PAGADA',
  'ENTREGADA',
  'CANCELADA',
] as const;

/** Nombre corto para el taller y frase para el cliente. */
export const ESTADO_ORDEN: Record<
  (typeof ESTADOS_ORDEN)[number],
  { taller: string; cliente: string }
> = {
  RESERVADA: { taller: 'Reservada', cliente: 'Tu turno está reservado' },
  RECIBIDA: { taller: 'Recibida', cliente: 'Recibimos tu vehículo' },
  EN_DIAGNOSTICO: { taller: 'En diagnóstico', cliente: 'Un mecánico lo está revisando' },
  EN_REPARACION: { taller: 'En reparación', cliente: 'Estamos trabajando en tu vehículo' },
  ESPERANDO_APROBACION: {
    taller: 'Esperando aprobación',
    cliente: 'Necesitamos que apruebes un repuesto',
  },
  ESPERANDO_REPUESTO: { taller: 'Esperando repuesto', cliente: 'Esperando un repuesto' },
  CONTROL_CALIDAD: { taller: 'Control de calidad', cliente: 'Revisamos que todo quedó bien' },
  LISTA_PARA_ENTREGA: { taller: 'Lista para entrega', cliente: 'Tu vehículo está listo' },
  PAGADA: { taller: 'Pagada, falta entregar', cliente: 'Recibimos tu pago' },
  ENTREGADA: { taller: 'Entregada', cliente: 'Entregamos tu vehículo' },
  CANCELADA: { taller: 'Cancelada', cliente: 'La orden se canceló' },
};

const ACCIONES_ORDEN_ADELANTADAS = [
  'DIAGNOSTICAR',
  'INICIAR_REPARACION',
  'ENVIAR_A_CONTROL',
  'DEVOLVER_A_REPARACION',
  'FINALIZAR',
  'CANCELAR',
] as const;

export const COMENTARIO_ENCUESTA_MAX = 500;

/** Encuesta opcional al entregar: estrellas obligatorias si se responde, comentario libre. */
export const respuestaEncuesta = z.object({
  estrellas: z.number().int().min(1).max(5),
  comentario: z.string().max(COMENTARIO_ENCUESTA_MAX).nullable().optional(),
});
export type RespuestaEncuesta = z.infer<typeof respuestaEncuesta>;

/** Lo que ve quien abre el enlace para calificar. */
export const encuestaPorEnlace = z.object({ vehiculo: z.string() });
export type EncuestaPorEnlace = z.infer<typeof encuestaPorEnlace>;

export const encuestaRespondida = z.object({
  /** Página de Google del taller, o null si no la configuró. */
  resenaUrl: z.string().nullable(),
});
export type EncuestaRespondida = z.infer<typeof encuestaRespondida>;

const calificacionAgrupada = z.object({
  /** Con un decimal; null si nadie respondió. */
  promedio: z.number().nullable(),
  encuestas: z.number().int(),
});

/** Calificaciones recibidas en el rango. Los comentarios van del más reciente al más antiguo. */
export const resumenCalificaciones = calificacionAgrupada.extend({
  porMecanico: z.array(calificacionAgrupada.extend({ mecanico: z.string().nullable() })),
  comentarios: z.array(
    z.object({
      ordenId: z.uuid(),
      ordenNumero: z.number().int(),
      placa: z.string(),
      mecanico: z.string().nullable(),
      estrellas: z.number().int(),
      comentario: z.string(),
      creadaEn: z.iso.datetime(),
    }),
  ),
});
export type ResumenCalificaciones = z.infer<typeof resumenCalificaciones>;

export const METODOS_PAGO = ['BREB', 'EFECTIVO', 'TARJETA', 'OTRO', 'TRANSFERENCIA'] as const;

export const metodoPago = z.enum(METODOS_PAGO);

export const resumenOrden = z.object({
  id: z.uuid(),
  numero: z.number().int(),
  estado: z.enum(ESTADOS_ORDEN),
  version: z.number().int(),
  mecanico: z.string().nullable(),
  mecanicoId: z.uuid().nullable(),
  /** Lo que el estado actual permite hacer a mano. */
  acciones: z.array(z.enum(ACCIONES_ORDEN_ADELANTADAS)),
  /** El mecánico puede pedir un repuesto adicional en este estado. */
  puedeProponer: z.boolean(),
  /** El cliente ya subió el comprobante de la transferencia. */
  tieneComprobante: z.boolean(),
  pago: z
    .object({
      metodo: metodoPago,
      valor: z.number(),
      registradoEn: z.iso.datetime(),
    })
    .nullable(),
  entregadaEn: z.iso.datetime().nullable(),
  /** null mientras el cliente no responda; puede no responderla nunca. */
  encuesta: z.object({ estrellas: z.number().int(), comentario: z.string().nullable() }).nullable(),
  historial: z.array(
    z.object({
      de: z.enum(ESTADOS_ORDEN).nullable(),
      a: z.enum(ESTADOS_ORDEN),
      en: z.iso.datetime(),
    }),
  ),
  motoId: z.uuid(),
  placa: z.string(),
  kmIngreso: z.number().int(),
  gasolina: z.number().int(),
  /** Si es eléctrico, `gasolina` es el porcentaje de batería. */
  motor: tipoMotor.nullable(),
  fallaReportada: z.string().nullable(),
  total: z.number(),
  creadaEn: z.iso.datetime(),
  lineas: z.array(
    z.object({
      tipo: z.enum(['MANO_OBRA', 'REPUESTO']),
      procedencia: procedenciaRepuesto.nullable().optional(),
      marca: z.string().nullable().optional(),
      descripcion: z.string(),
      cantidad: z.number(),
      precioUnitario: z.number(),
    }),
  ),
  checklist: z.array(
    z.object({
      item: z.string(),
      estado: z.enum(ESTADOS_CHECKLIST),
      nota: z.string().nullable(),
      tieneFoto: z.boolean(),
    }),
  ),
});
export type ResumenOrden = z.infer<typeof resumenOrden>;

export const motoEncontrada = z.object({
  id: z.uuid(),
  placa: z.string(),
  marca: z.string(),
  modelo: z.string(),
  kmActual: z.number().int(),
  motor: tipoMotor.nullable(),
  cliente: z.string(),
});
export type MotoEncontrada = z.infer<typeof motoEncontrada>;

/** Acciones que el personal dispara a mano. Aprobación y pago tienen su propio flujo. */
export const ACCIONES_ORDEN = ACCIONES_ORDEN_ADELANTADAS;
export type AccionOrden = (typeof ACCIONES_ORDEN)[number];

export const transicionOrden = z.object({
  accion: z.enum(ACCIONES_ORDEN),
  /** Versión que el usuario estaba viendo: si otro la cambió antes, se rechaza. */
  version: z.number().int().min(0),
});

export const asignarMecanico = z.object({
  /** null deja la orden sin mecánico. */
  mecanicoId: z.uuid().nullable(),
  version: z.number().int().min(0),
});

/** `nombre` es el correo cuando la persona todavía no tiene nombre. */
export const mecanicoAsignable = z.object({ id: z.uuid(), nombre: z.string() });
export type MecanicoAsignable = z.infer<typeof mecanicoAsignable>;

export const ordenEnTablero = z.object({
  id: z.uuid(),
  numero: z.number().int(),
  estado: z.enum(ESTADOS_ORDEN),
  placa: z.string(),
  servicio: z.string(),
  mecanico: z.string().nullable(),
  actualizadaEn: z.iso.datetime(),
});
export type OrdenEnTablero = z.infer<typeof ordenEnTablero>;

const fechaDia = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha AAAA-MM-DD');

export const consultaCalificaciones = z
  .strictObject({ desde: fechaDia, hasta: fechaDia })
  .refine((c) => c.desde <= c.hasta, { message: 'El inicio debe ser antes del fin' });
export type ConsultaCalificaciones = z.infer<typeof consultaCalificaciones>;

/** Filtro del historial de entregadas: rango por día de Colombia y parte de la placa. */
export const consultaEntregadas = z
  .strictObject({
    desde: fechaDia,
    hasta: fechaDia,
    placa: z.string().trim().max(10).optional(),
    pagina: numeroDePagina,
  })
  .refine((c) => c.desde <= c.hasta, { message: 'El inicio debe ser antes del fin' });
export type ConsultaEntregadas = z.infer<typeof consultaEntregadas>;

export const ordenEntregada = ordenEnTablero.extend({
  entregadaEn: z.iso.datetime(),
  total: z.number(),
});
export type OrdenEntregada = z.infer<typeof ordenEntregada>;
export const entregadasPaginadas = paginaDe(ordenEntregada);

export const pasoHistorial = z.object({
  de: z.enum(ESTADOS_ORDEN).nullable(),
  a: z.enum(ESTADOS_ORDEN),
  en: z.iso.datetime(),
});
export type PasoHistorial = z.infer<typeof pasoHistorial>;

export const MAX_FOTOS_PROPUESTA = 6;

export const TIPOS_PROPUESTA = ['REPUESTO', 'MANO_OBRA'] as const;

const datosLinea = z.object({
  repuestoId: z.uuid().optional(),
  procedencia: procedenciaRepuesto.optional(),
  marca: z.string().trim().min(1).max(80).optional(),
  vida: vidaRepuesto.optional(),
  descripcion: z.string().trim().min(3).max(120),
  cantidad: z.number().positive().max(100).multipleOf(0.01),
  precioUnitario: z.number().int().min(0).max(50_000_000),
});

function procedenciaValida(datos: z.infer<typeof datosLinea>): boolean {
  // Las cotizaciones encoladas por versiones anteriores todavía pueden llegar sin procedencia.
  if (!datos.procedencia) return true;
  if (datos.procedencia === 'INVENTARIO') return Boolean(datos.repuestoId) && !datos.marca;
  // La pieza que trae el cliente puede llegar sin marca visible.
  return !datos.repuestoId && (Boolean(datos.marca) || datos.procedencia === 'TRAIDO_POR_CLIENTE');
}

export const nuevoRepuestoOrden = datosLinea
  .extend({
    procedencia: procedenciaRepuesto,
    vida: vidaRepuesto,
    version: z.number().int().nonnegative(),
  })
  .refine(procedenciaValida, {
    path: ['procedencia'],
    message: 'Selecciona la pieza de inventario o escribe su marca',
  })
  .refine((p) => p.procedencia !== 'TRAIDO_POR_CLIENTE' || p.precioUnitario === 0, {
    path: ['precioUnitario'],
    message: 'La pieza del cliente tiene precio cero',
  });
export type NuevoRepuestoOrden = z.infer<typeof nuevoRepuestoOrden>;

/** Viaja como JSON en el campo "datos"; las fotos en "foto_0" a "foto_5". */
export const nuevaPropuesta = datosLinea
  .extend({
    /** Mano de obra: trabajo cotizado tras el diagnóstico. No usa inventario ni exige foto. */
    tipo: z.enum(TIPOS_PROPUESTA).default('REPUESTO'),
    /** Lo que lee el cliente. Opcional en mano de obra; un repuesto lo exige. */
    motivo: z.string().trim().max(500).default(''),
    /** El repuesto se compra con plata del cliente: no se aprueba hasta que pague. */
    requierePagoAnticipado: z.boolean().default(false),
    /** La pieza que trae el cliente ya está en el taller: no hay que esperarla. */
    piezaEnTaller: z.boolean().default(false),
  })
  .refine((p) => !p.piezaEnTaller || p.procedencia === 'TRAIDO_POR_CLIENTE', {
    path: ['piezaEnTaller'],
    message: 'Solo la pieza que trae el cliente se marca como entregada',
  })
  .refine((p) => p.tipo === 'MANO_OBRA' || p.motivo.length >= 5, {
    path: ['motivo'],
    message: 'Explica por qué hace falta el repuesto',
  })
  .refine(
    (p) => (p.tipo === 'MANO_OBRA' ? !p.procedencia && !p.marca && !p.vida : procedenciaValida(p)),
    {
      path: ['procedencia'],
      message: 'Selecciona la pieza de inventario o escribe su marca',
    },
  )
  .refine(
    (p) =>
      p.procedencia !== 'TRAIDO_POR_CLIENTE' ||
      (p.precioUnitario === 0 && !p.requierePagoAnticipado),
    {
      path: ['precioUnitario'],
      message: 'La pieza del cliente tiene precio cero y no lleva anticipo',
    },
  );
export type NuevaPropuesta = z.infer<typeof nuevaPropuesta>;

export const propuestaRepuesto = z.object({
  id: z.uuid(),
  tipo: z.enum(TIPOS_PROPUESTA),
  procedencia: procedenciaRepuesto.nullable().optional(),
  marca: z.string().nullable().optional(),
  descripcion: z.string(),
  cantidad: z.number(),
  precioUnitario: z.number(),
  motivo: z.string(),
  estado: z.enum(['PENDIENTE', 'ESPERANDO_PAGO', 'APROBADA', 'RECHAZADA']),
  requierePagoAnticipado: z.boolean(),
  /** El cliente ya subió el comprobante del anticipo. */
  tieneComprobante: z.boolean(),
  /** Cuándo entregó el cliente la pieza que trae él. */
  piezaEntregadaEn: z.iso.datetime().nullable().optional(),
  fotos: z.number().int(),
  versionFotos: z.string().optional(),
  creadaEn: z.iso.datetime(),
  resueltaEn: z.iso.datetime().nullable(),
  /** Se decidió desde el enlace de la moto y no desde la cuenta del dueño. */
  porEnlace: z.boolean(),
});
export type PropuestaRepuesto = z.infer<typeof propuestaRepuesto>;

/** Lo que ve y decide el dueño por el enlace de la moto, sin cuenta. */
export const propuestaEnEnlace = propuestaRepuesto.extend({ ordenNumero: z.number().int() });
export type PropuestaEnEnlace = z.infer<typeof propuestaEnEnlace>;

/** La orden lista para pagar que ve el dueño por el enlace, si hay una. */

export const decisionPropuesta = z
  .object({
    aprobar: z.boolean(),
    /** Total que vio el cliente antes de aprobar; evita aceptar una corrección a ciegas. */
    totalVisto: z.number().min(0).optional(),
  })
  .refine((decision) => !decision.aprobar || decision.totalVisto !== undefined, {
    path: ['totalVisto'],
    message: 'Confirma el valor que viste antes de aprobar',
  });

export const correccionPropuesta = z.object({
  descripcion: z.string().trim().min(3).max(120),
  cantidad: z.number().positive().max(100),
  precioUnitario: z.number().int().min(0).max(50_000_000),
  motivo: z.string().trim().max(500),
});
export type CorreccionPropuesta = z.infer<typeof correccionPropuesta>;

/** Número de la transferencia que mostrador ve en su banco. Vacío es como no ponerlo. */
export const referenciaPago = z.preprocess(
  (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
  z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9-]{4,40}$/, 'La referencia lleva entre 4 y 40 letras, números o guiones')
    .optional(),
);

/** Mostrador confirma que el anticipo llegó por Bre-B. */
export const confirmacionAnticipo = z.object({
  /** El anticipo de repuesto entra solo por Bre-B, con comprobante. */
  metodo: z.literal('BREB'),
  /** La clave del comprobante que mostrador revisó: si el dueño subió otro, no se confirma. */
  comprobanteKey: z.string().min(1),
  referencia: referenciaPago,
});

/** Mostrador rechaza el comprobante que revisó: si el dueño subió otro, no se borra. */
export const rechazoComprobante = z.object({
  comprobanteKey: z.string().min(1),
});

export const TIPOS_PAGO = [
  'ABONO_RECEPCION',
  'ANTICIPO_PROPUESTA',
  'CIERRE',
  'DEVOLUCION',
] as const;

/** Cómo se nombra un pago en el resumen de la orden y en la caja. */
export function conceptoDePago(
  tipo: (typeof TIPOS_PAGO)[number],
  descripcionPropuesta: string | null,
): string {
  if (tipo === 'ABONO_RECEPCION') return 'Anticipo en recepción';
  if (tipo === 'ANTICIPO_PROPUESTA')
    return `Anticipo de repuesto: ${descripcionPropuesta ?? 'propuesta'}`;
  if (tipo === 'DEVOLUCION') return 'Devolución al cliente';
  return 'Pago final';
}

export const pagoRegistrado = z.object({
  id: z.uuid(),
  tipo: z.enum(TIPOS_PAGO),
  metodo: metodoPago,
  valor: z.number(),
  registradoEn: z.iso.datetime(),
  concepto: z.string(),
});
export type PagoRegistrado = z.infer<typeof pagoRegistrado>;

/** Cuánto lleva pagado una orden y cuánto falta. */
export const resumenPagos = z.object({
  total: z.number(),
  pagado: z.number(),
  saldo: z.number(),
  aFavor: z.number(),
  pagos: z.array(pagoRegistrado),
});
export type ResumenPagos = z.infer<typeof resumenPagos>;

/** Lo que ve el dueño en el enlace de su moto: el resumen de pagos de la orden lista. */
export const pagoEnEnlace = resumenPagos.extend({
  ordenNumero: z.number().int(),
  tieneComprobante: z.boolean(),
});
export type PagoEnEnlace = z.infer<typeof pagoEnEnlace>;

/** Medios con los que mostrador entrega el saldo a favor. Sin pasarela: es plata que sale de caja. */
export const METODOS_DEVOLUCION = ['EFECTIVO', 'BREB', 'OTRO', 'TRANSFERENCIA'] as const;

export const NOTA_DEVOLUCION_MAX = 200;

/** Mostrador registra el saldo a favor que devolvió al cliente. */
export const registrarDevolucion = z.object({
  valor: z.number().positive().max(999_999_999),
  metodo: z.enum(METODOS_DEVOLUCION),
  nota: z.string().trim().max(NOTA_DEVOLUCION_MAX).optional(),
});
export type RegistrarDevolucion = z.infer<typeof registrarDevolucion>;

export const registrarPago = z
  .object({
    metodo: metodoPago,
    /** Versión de la orden que veía quien registra el pago. */
    version: z.number().int().min(0),
    referencia: referenciaPago,
  })
  .refine((p) => !p.referencia || p.metodo === 'BREB', {
    path: ['referencia'],
    message: 'La referencia es solo para pagos por Bre-B',
  });

export const nuevaFallaConocida = z.object({
  ordenId: z.uuid(),
  descripcion: z.string().trim().min(5).max(200),
  solucion: z.string().trim().min(3).max(500).optional(),
});
export type NuevaFallaConocida = z.infer<typeof nuevaFallaConocida>;

/** Falla ya diagnosticada en el mismo modelo de moto. */
export const fallaConocida = z.object({
  id: z.uuid(),
  descripcion: z.string(),
  solucion: z.string().nullable(),
  veces: z.number().int(),
  vistaEn: z.iso.datetime(),
});
export type FallaConocida = z.infer<typeof fallaConocida>;
