import { GARANTIA_INSTALACION, type ClavePlantillaCorreo } from '@tallerlab/contracts';
import { ACCION, accionSobre, marcaDeInstante, marcaDeRepuesto } from './acciones-bot.js';
import { interpolar, PLANTILLAS_CORREO } from './plantillas-correo.js';

export interface DatosAvisoCorreo {
  readonly clave: ClavePlantillaCorreo;
  readonly variables: Readonly<Record<string, string>>;
  readonly nota: string;
}

export interface Mensaje {
  readonly titulo: string;
  readonly cuerpo: string;
  /** Ruta del front a la que lleva el aviso. */
  readonly ruta: string;
  /** Ruta para dejar constancia del envío, cuando `ruta` lleva un token que no se debe guardar. */
  readonly rutaRegistro?: string;
  readonly correo?: DatosAvisoCorreo;
  /** Botones del aviso en Telegram. Los demás canales solo llevan `ruta`. */
  readonly botones?: readonly BotonAviso[];
}

export type BotonAviso = { readonly texto: string } & (
  { readonly ruta: string } | { readonly accion: string }
);

const BOTON_RESERVAR: BotonAviso = {
  texto: 'Reservar cita',
  ruta: '/reservar?origen=telegram',
};

/** Lo que el aviso necesita saber del vehículo, la orden y el taller. */
export interface Contexto {
  readonly placa: string;
  readonly nombreCliente?: string;
  /** Nombre del taller, tal como lo configuró el administrador. */
  readonly taller: string;
  readonly ordenId?: string;
  readonly numeroOrden?: number;
  readonly total?: number;
  readonly repuestosInstalados?: readonly string[];
  readonly garantiaInstalacion?: boolean;
}

const pesos = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
});
const cuando = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'America/Bogota',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  hour: 'numeric',
  minute: '2-digit',
});

const diaEnPalabras = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'long',
});

const texto = (v: unknown): string => (typeof v === 'string' ? v : '');
const fecha = (v: unknown): string => cuando.format(new Date(texto(v)));

function armarAviso(
  clave: ClavePlantillaCorreo,
  c: Contexto,
  datos: Readonly<Record<string, string>> = {},
  nota = '',
): Mensaje {
  const plantilla = PLANTILLAS_CORREO[clave];
  const variables = {
    nombreCliente: c.nombreCliente ?? '',
    taller: c.taller,
    placa: c.placa,
    numeroOrden: c.numeroOrden === undefined ? '' : String(c.numeroOrden),
    total: pesos.format(c.total ?? 0),
    ...datos,
  };
  return {
    titulo: interpolar(plantilla.asunto, variables),
    cuerpo: interpolar(plantilla.cuerpo, variables) + nota,
    ruta: plantilla.orden && !plantilla.vaAlInicio ? `/mi-moto/orden/${c.ordenId}` : '/mi-moto',
    correo: { clave, variables, nota },
  };
}

function avisoMantenimiento(payload: Readonly<Record<string, unknown>>, c: Contexto): Mensaje {
  const detalle = texto(payload['detalle']);
  switch (payload['tipo']) {
    case 'KM':
      return armarAviso('kilometraje', c, {
        kmEstimados: new Intl.NumberFormat('es-CO').format(Number(detalle)),
      });
    case 'SOAT':
    case 'TECNOMECANICA': {
      const soat = payload['tipo'] === 'SOAT';
      const fechaVencimiento = diaEnPalabras.format(new Date(detalle));
      const aviso = armarAviso(soat ? 'soat' : 'tecnomecanica', c, { fechaVencimiento });
      const documento = soat ? 'El SOAT' : 'La revisión técnico-mecánica';
      return {
        ...aviso,
        cuerpo: `${documento} de tu vehículo ${c.placa} vence el ${fechaVencimiento}. ${c.taller}.`,
        botones: [BOTON_RESERVAR],
      };
    }
    case 'REGRESO': {
      const dias = Number(payload['dias']);
      const cuando =
        dias <= 0
          ? 'ya le toca volver al taller'
          : dias === 1
            ? 'le toca volver al taller mañana'
            : `le toca volver al taller en unos ${dias} días`;
      const aviso = armarAviso('mantenimiento', c, { cambio: `${cuando}: ${detalle}` });
      return { ...aviso, botones: [BOTON_RESERVAR] };
    }
    default: {
      const dias = Number(payload['dias']);
      const cambio =
        dias <= 0
          ? `ya le toca cambiar ${detalle}`
          : `le toca cambiar ${detalle} en unos ${dias} días`;
      return { ...armarAviso('mantenimiento', c, { cambio }), botones: [BOTON_RESERVAR] };
    }
  }
}

const POR_ESTADO: Readonly<Partial<Record<string, ClavePlantillaCorreo>>> = {
  EN_DIAGNOSTICO: 'diagnostico',
  ESPERANDO_REPUESTO: 'esperaRepuesto',
  CANCELADA: 'ordenCancelada',
};

export function mensajePara(
  tipo: string,
  payload: Readonly<Record<string, unknown>>,
  c: Contexto,
): Mensaje | null {
  switch (tipo) {
    case 'agenda.reserva_creada':
      return armarAviso('reservaConfirmada', c, { fechaReserva: fecha(payload['inicio']) });
    case 'agenda.reserva_reprogramada':
      return armarAviso('reservaReprogramada', c, { fechaReserva: fecha(payload['inicio']) });
    case 'agenda.reserva_cancelada':
      return armarAviso('reservaCancelada', c);
    case 'ordenes.orden_recibida':
      return armarAviso('vehiculoRecibido', c);
    case 'ordenes.estado_cambiado': {
      const clave = POR_ESTADO[texto(payload['a'])];
      return clave && Object.hasOwn(POR_ESTADO, texto(payload['a'])) ? armarAviso(clave, c) : null;
    }
    case 'ordenes.repuesto_propuesto': {
      const datos = {
        repuesto: texto(payload['descripcion']),
        importe: pesos.format(Number(payload['total'])),
      };
      if (payload['anticipoRecalculado'] === true)
        return armarAviso('anticipoRecalculado', c, datos);
      const delCliente = payload['procedencia'] === 'TRAIDO_POR_CLIENTE';
      const nota = delCliente ? ` La pieza la traes tú. ${GARANTIA_INSTALACION}` : '';
      const marca = marcaDeRepuesto(datos.repuesto, Number(payload['total']));
      const id = texto(payload['propuestaId']);
      return {
        ...armarAviso('repuestoPropuesto', c, datos, nota),
        botones: [
          {
            texto: delCliente ? 'Confirmar' : 'Aprobar',
            accion: accionSobre(ACCION.VER_REPUESTO, id, marca),
          },
          { texto: 'Rechazar', accion: accionSobre(ACCION.PREGUNTAR_RECHAZO, id, marca) },
        ],
      };
    }
    case 'ordenes.comprobante_anticipo_rechazado':
      return armarAviso('comprobanteRechazado', c, { repuesto: texto(payload['descripcion']) });
    case 'ordenes.anticipo_cancelado':
      return armarAviso('anticipoCancelado', c, { repuesto: texto(payload['descripcion']) });
    case 'ordenes.orden_lista':
      return armarAviso('vehiculoListo', c);
    case 'ordenes.pago_registrado':
      return armarAviso('pagoRecibido', c, { importe: pesos.format(Number(payload['valor'])) });
    case 'ordenes.orden_entregada': {
      const repuestos = c.repuestosInstalados?.length
        ? `\n\n${c.repuestosInstalados.join('\n')}`
        : '';
      const garantia = c.garantiaInstalacion
        ? `\n\nPara las piezas que trajiste. ${GARANTIA_INSTALACION}`
        : '';
      const aviso = armarAviso('vehiculoEntregado', c, {}, repuestos + garantia);
      return { ...aviso, ruta: `${aviso.ruta}#recibo` };
    }
    case 'mantenimiento.aviso_programado':
      return avisoMantenimiento(payload, c);
    default:
      return null;
  }
}

/** Eventos que pueden generar un aviso al cliente. */
export const EVENTOS_AVISADOS = [
  'agenda.reserva_creada',
  'agenda.reserva_reprogramada',
  'agenda.reserva_cancelada',
  'ordenes.orden_recibida',
  'ordenes.estado_cambiado',
  'ordenes.repuesto_propuesto',
  'ordenes.comprobante_anticipo_rechazado',
  'ordenes.anticipo_cancelado',
  'ordenes.orden_lista',
  'ordenes.pago_registrado',
  'ordenes.orden_entregada',
  'mantenimiento.aviso_programado',
] as const;

/** Recordatorio del día antes, solo por Telegram. */
export function mensajeCitaManana(
  reservaId: string,
  inicio: Date,
  c: Pick<Contexto, 'placa' | 'taller'>,
): Mensaje {
  const marca = marcaDeInstante(inicio);
  return {
    titulo: 'Mañana tienes cita',
    cuerpo: `Te esperamos en ${c.taller} el ${cuando.format(inicio)} con tu vehículo ${c.placa}. ¿Vas a venir?`,
    ruta: '/mi-moto',
    botones: [
      { texto: 'Voy', accion: accionSobre(ACCION.CONFIRMAR_CITA, reservaId, marca) },
      { texto: 'Cambiar hora', accion: accionSobre(ACCION.CAMBIAR_CITA, reservaId, marca) },
      {
        texto: 'Cancelar cita',
        accion: accionSobre(ACCION.PREGUNTAR_CANCELACION, reservaId, marca),
      },
    ],
  };
}

/** Aviso interno: el dueño subió el comprobante de un anticipo y mostrador debe revisarlo. */
export function mensajeAnticipoSubido(
  payload: Readonly<Record<string, unknown>>,
  c: Contexto,
): Mensaje {
  return {
    titulo: 'Llegó un comprobante de anticipo',
    cuerpo: `El vehículo ${c.placa} pagó el anticipo de ${texto(payload['descripcion'])}. Revisa el comprobante y confirma.`,
    ruta: `/taller/ordenes/${c.ordenId}`,
  };
}

export function mensajeStockBajo(payload: Readonly<Record<string, unknown>>): Mensaje {
  return {
    titulo: 'Stock bajo',
    cuerpo: `${texto(payload['nombre'])} (${texto(payload['sku'])}) quedó en ${String(payload['stock'])}.`,
    ruta: '/taller/inventario',
  };
}

export function mensajeCalificacionBaja(ordenId: string, estrellas: number): Mensaje {
  return {
    titulo: 'Una calificación necesita seguimiento',
    cuerpo: `Un cliente calificó el servicio con ${estrellas} de 5. Revisa la orden para ponerte en contacto.`,
    ruta: `/taller/ordenes/${ordenId}`,
  };
}

export function mensajeEncuesta(token: string, c: Pick<Contexto, 'placa' | 'taller'>): Mensaje {
  return {
    titulo: '¿Cómo te atendimos?',
    cuerpo: `Califica de 1 a 5 el servicio de tu vehículo ${c.placa} en ${c.taller}. El enlace sirve una vez y vence en 30 días.`,
    ruta: `/calificar/${token}`,
    rutaRegistro: '/calificar',
  };
}
