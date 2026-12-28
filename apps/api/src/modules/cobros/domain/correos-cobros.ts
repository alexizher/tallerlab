import type { TipoAvisoSuscripcion } from './avisos-suscripcion.js';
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
  },
  interno = false,
): { asunto: string; texto: string } {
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
      : 'Consulta el estado en Suscripción. Si sigue pendiente, escríbenos antes de intentar otro pago para evitar un cobro doble.';
  const texto = `Hola. El cobro ${datos.bill} de ${datos.nombre} ${tipo === 'FALLO' ? 'no fue aprobado' : 'sigue sin resolver'}.\n\n${datos.razon ? `Razón informada por PagoSim: ${datos.razon}\n\n` : ''}${paso}\n\nAbrir Suscripción: ${datos.enlace}\n\n${SOPORTE_COBROS}`;
  return { asunto: interno ? `Aviso de pago: ${datos.nombre} (${tipo})` : asunto, texto };
}

export function correoDeRenovacion(bill: string, enlace: string) {
  return {
    asunto: 'Suscripción renovada',
    texto: `El cobro ${bill} fue aprobado. Puedes gestionar tu suscripción en ${enlace}.\n\n${SOPORTE_COBROS}`,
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
