import type { TipoAvisoSuscripcion } from './avisos-suscripcion.js';
import type { AvisoRenovacion } from './avisos-renovacion.js';
import type { TipoAvisoPago } from './avisos-pago.js';

export const SOPORTE_COBROS =
  '¿Necesitas ayuda? Escríbenos por WhatsApp al 300 000 0000: https://wa.me/573000000000';

const formatoFecha = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'America/Bogota',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

export function correoDePago(
  tipo: TipoAvisoPago,
  datos: {
    nombre: string;
    bill: string;
    enlace: string;
    razon: string | null;
    /** Solo si es una fecha futura de reintento automático. */
    proximoReintento?: Date | null;
    activaHasta?: Date | null;
    /** El primer pago del taller: se le explica cómo empezar. */
    primerPago?: boolean;
  },
  interno = false,
): { asunto: string; texto: string } {
  if (tipo === 'APROBADO') {
    if (datos.primerPago && !interno) return correoDeBienvenida(datos);
    const hasta = datos.activaHasta ? ` hasta el ${formatoFecha.format(datos.activaHasta)}` : '';
    return {
      asunto: interno
        ? `Pago aprobado: ${datos.nombre}`
        : 'Tu suscripción de TallerLab está activa',
      texto: `Hola. El cobro ${datos.bill} de ${datos.nombre} fue aprobado y la suscripción está activa${hasta}.\n\nVer Suscripción: ${datos.enlace}\n\n${SOPORTE_COBROS}`,
    };
  }
  const asunto =
    tipo === 'FALLO'
      ? 'No pudimos completar tu pago de TallerLab'
      : tipo === 'PENDIENTE'
        ? 'Tu pago de TallerLab está pendiente'
        : 'Tu pago de TallerLab sigue sin terminar';
  const reintento = datos.proximoReintento
    ? `Reintentaremos el cobro el ${formatoFecha.format(datos.proximoReintento)}. Si prefieres pagar ya, revisa el medio de pago y vuelve a pagar desde Suscripción.`
    : 'No haremos otro intento automático. Revisa el medio de pago y vuelve a pagar desde Suscripción.';
  const paso =
    tipo === 'FALLO'
      ? reintento
      : tipo === 'PENDIENTE'
        ? 'No tienes que hacer nada más: cuando PagoSim apruebe el pago, la suscripción se activa sola. Te avisaremos por aquí el resultado. No envíes otro pago mientras tanto, para evitar un cobro doble.'
        : 'Consulta el estado en Suscripción. Si sigue pendiente, escríbenos antes de intentar otro pago para evitar un cobro doble.';
  const texto = `Hola. El cobro ${datos.bill} de ${datos.nombre} ${tipo === 'FALLO' ? 'no fue aprobado' : 'sigue sin resolver'}.\n\n${datos.razon ? `Razón informada por PagoSim: ${datos.razon}\n\n` : ''}${paso}\n\nAbrir Suscripción: ${datos.enlace}\n\n${SOPORTE_COBROS}`;
  return { asunto: interno ? `Aviso de pago: ${datos.nombre} (${tipo})` : asunto, texto };
}

function correoDeBienvenida(datos: {
  nombre: string;
  bill: string;
  enlace: string;
  activaHasta?: Date | null;
}): { asunto: string; texto: string } {
  const ruta = (camino: string) => new URL(camino, datos.enlace).href;
  const hasta = datos.activaHasta ? ` hasta el ${formatoFecha.format(datos.activaHasta)}` : '';
  return {
    asunto: `${datos.nombre} ya está activo en TallerLab`,
    texto: [
      `Hola. Recibimos tu pago y la cuenta de ${datos.nombre} está activa${hasta}. Ya puedes usarla.`,
      `Comparte este enlace con tus clientes para que reserven su cita:\n${ruta('/reservar')}`,
      'Antes de compartirlo, deja listo tu taller:',
      [
        `Poner tu logo y tus colores: ${ruta('/taller/configuracion/marca')}`,
        `Revisar tu horario de atención: ${ruta('/taller/configuracion/horario')}`,
        `Agregar tus servicios y precios: ${ruta('/taller/configuracion/paquetes')}`,
        `Invitar a tu equipo: ${ruta('/taller/configuracion/personal')}`,
      ].join('\n'),
      `Pago ${datos.bill}. Ver tu suscripción: ${datos.enlace}`,
      SOPORTE_COBROS,
    ].join('\n\n'),
  };
}

function textoDeAviso(
  tipo: TipoAvisoSuscripcion,
  datos: { nombre: string; pruebaHasta: Date; enlace: string },
): { asunto: string; texto: string } {
  const fin = formatoFecha.format(datos.pruebaHasta);
  const sinPago =
    'Si no pagas, el taller pasa a solo lectura: sigues viendo tus órdenes, clientes y datos, pero no puedes crear ni cambiar nada. No se pierde información.';
  switch (tipo) {
    case 'PRUEBA_3_DIAS':
      return {
        asunto: `La prueba de ${datos.nombre} termina el ${fin}`,
        texto: `Hola. La prueba gratis de ${datos.nombre} en TallerLab termina el ${fin}.\n\nPara seguir trabajando sin interrupciones, activa la suscripción en ${datos.enlace}\n\n${sinPago}`,
      };
    case 'PRUEBA_1_DIA':
      return {
        asunto: `Mañana termina la prueba de ${datos.nombre}`,
        texto: `Hola. La prueba de ${datos.nombre} termina el ${fin}. Activa la suscripción en ${datos.enlace}\n\nSin pago, el taller queda en solo lectura (no se pierden datos).`,
      };
    case 'SOLO_LECTURA':
      return {
        asunto: `${datos.nombre} quedó en solo lectura`,
        texto: `Hola. La prueba de ${datos.nombre} terminó el ${fin} y el taller quedó en solo lectura: puedes consultar tus datos, pero no crear ni cambiar nada.\n\nActiva la suscripción en ${datos.enlace} y vuelve a trabajar al instante.`,
      };
  }
}

export function correoDeAviso(
  tipo: TipoAvisoSuscripcion,
  datos: { nombre: string; pruebaHasta: Date; enlace: string },
): { asunto: string; texto: string } {
  const correo = textoDeAviso(tipo, datos);
  return { ...correo, texto: `${correo.texto}\n\n${SOPORTE_COBROS}` };
}

const nombreTarjeta = (marca: string | null, ultimosCuatro: string | null): string =>
  ultimosCuatro
    ? `la tarjeta ${marca ? `${marca} ` : ''}terminada en ${ultimosCuatro}`
    : 'la tarjeta guardada';

export function correoDeRecordatorio(
  { tipo, fecha }: AvisoRenovacion,
  datos: {
    nombre: string;
    enlace: string;
    valorCop: number;
    marca: string | null;
    ultimosCuatro: string | null;
    pagadoHasta: Date;
    /** Falso si soporte fijó el modo de acceso: el fin del periodo no lo cambia. */
    pasaASoloLectura: boolean;
  },
): { asunto: string; texto: string } {
  const dia = formatoFecha.format(fecha);
  const fin = formatoFecha.format(datos.pagadoHasta);
  const valor = `$${datos.valorCop.toLocaleString('es-CO')} COP`;
  const tarjeta = nombreTarjeta(datos.marca, datos.ultimosCuatro);
  const cobertura = datos.pagadoHasta > fecha ? `La suscripción está pagada hasta el ${fin}. ` : '';
  const contenido = {
    TARJETA_VENCE: {
      asunto: `Actualiza la tarjeta de ${datos.nombre} antes del ${dia}`,
      texto:
        `Hola. El ${dia} renovaremos la suscripción de ${datos.nombre} por ${valor}, pero ${tarjeta} ya estará vencida ese día.\n\nRegistra una tarjeta vigente en Suscripción: ${datos.enlace}\n\n${cobertura}${datos.pasaASoloLectura ? 'Si no se puede renovar, el taller pasa a solo lectura y no se pierde información.' : ''}`.trimEnd(),
    },
    RENOVACION: {
      asunto: `La suscripción de ${datos.nombre} se renueva el ${dia}`,
      texto: `Hola. El ${dia} cobraremos ${valor} a ${tarjeta} para renovar la suscripción de ${datos.nombre}. No tienes que hacer nada.\n\nPara cambiar la tarjeta o cancelar la renovación automática, entra antes de ese día a ${datos.enlace}`,
    },
    TERMINA: {
      asunto: `La suscripción de ${datos.nombre} termina el ${dia}`,
      texto: `Hola. La suscripción de ${datos.nombre} termina el ${dia} y no tiene renovación automática.\n\nPara seguir trabajando sin interrupciones, paga el siguiente mes (${valor}) en ${datos.enlace}${datos.pasaASoloLectura ? '\n\nSin pago, el taller pasa a solo lectura: puedes consultar tus datos, pero no crear ni cambiar nada.' : ''}`,
    },
  }[tipo];
  return { ...contenido, texto: `${contenido.texto}\n\n${SOPORTE_COBROS}` };
}
