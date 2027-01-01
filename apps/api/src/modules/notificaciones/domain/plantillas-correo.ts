import type { ClavePlantillaCorreo, TextoPlantillaCorreo } from '@tallerlab/contracts';

interface Definicion extends TextoPlantillaCorreo {
  readonly nombre: string;
  readonly orden?: true;
  readonly vaAlInicio?: true;
}

export const PLANTILLAS_CORREO: Record<ClavePlantillaCorreo, Definicion> = {
  reservaConfirmada: {
    nombre: 'Reserva confirmada',
    asunto: 'Reserva confirmada',
    cuerpo: 'Te esperamos el {{fechaReserva}} con tu vehículo {{placa}}.',
  },
  reservaReprogramada: {
    nombre: 'Reserva reprogramada',
    asunto: 'Cambiamos la hora de tu reserva',
    cuerpo: 'Ahora te esperamos el {{fechaReserva}} con tu vehículo {{placa}}.',
  },
  reservaCancelada: {
    nombre: 'Reserva cancelada',
    asunto: 'Reserva cancelada',
    cuerpo: 'Se canceló la reserva de tu vehículo {{placa}}.',
  },
  vehiculoRecibido: {
    nombre: 'Vehículo recibido',
    orden: true,
    asunto: 'Recibimos tu vehículo',
    cuerpo: 'Tu vehículo {{placa}} ya está en el taller. Te avisamos cada avance.',
  },
  diagnostico: {
    nombre: 'Diagnóstico iniciado',
    orden: true,
    asunto: 'Un mecánico está revisando tu vehículo',
    cuerpo: 'Empezamos el diagnóstico de tu vehículo {{placa}}.',
  },
  esperaRepuesto: {
    nombre: 'En espera de repuesto',
    orden: true,
    asunto: 'Tu vehículo espera un repuesto',
    cuerpo:
      'Tu vehículo {{placa}} espera un repuesto que aprobaste. Si lo traes tú, entrégalo en el taller.',
  },
  ordenCancelada: {
    nombre: 'Orden cancelada',
    orden: true,
    vaAlInicio: true,
    asunto: 'La orden se canceló',
    cuerpo:
      'La orden {{numeroOrden}} de tu vehículo {{placa}} se canceló. Si no lo esperabas, llama al taller.',
  },
  repuestoPropuesto: {
    nombre: 'Repuesto propuesto',
    orden: true,
    asunto: 'Necesitamos tu aprobación',
    cuerpo: 'Tu vehículo {{placa}} necesita {{repuesto}} ({{importe}}). Mira las fotos y decide.',
  },
  anticipoRecalculado: {
    nombre: 'Anticipo recalculado',
    orden: true,
    asunto: 'El anticipo cambió',
    cuerpo:
      'El taller corrigió {{repuesto}} para tu vehículo {{placa}}. El anticipo ahora es {{importe}}. Revisa el valor antes de pagar.',
  },
  comprobanteRechazado: {
    nombre: 'Comprobante rechazado',
    orden: true,
    asunto: 'No pudimos validar tu comprobante',
    cuerpo:
      'El comprobante del anticipo de {{repuesto}} para tu vehículo {{placa}} no es legible o no coincide. Sube otro desde la app.',
  },
  anticipoCancelado: {
    nombre: 'Anticipo cancelado',
    orden: true,
    asunto: 'El taller canceló un repuesto',
    cuerpo: 'El taller canceló el repuesto {{repuesto}} porque no se recibió el pago.',
  },
  vehiculoListo: {
    nombre: 'Vehículo listo',
    orden: true,
    asunto: 'Tu vehículo está listo',
    cuerpo:
      'Tu vehículo {{placa}} está listo. Total: {{total}}. Puedes pagar con Bre-B desde la app.',
  },
  pagoRecibido: {
    nombre: 'Pago recibido',
    orden: true,
    asunto: 'Recibimos tu pago',
    cuerpo: 'Confirmamos el pago de {{importe}} por tu vehículo {{placa}}. Ya lo puedes recoger.',
  },
  vehiculoEntregado: {
    nombre: 'Vehículo entregado',
    orden: true,
    asunto: 'Gracias por confiar en {{taller}}',
    cuerpo:
      'Entregamos tu vehículo {{placa}}. Abre el enlace para ver tu recibo de la orden {{numeroOrden}} por {{total}}, con el detalle de la garantía. No es factura electrónica.',
  },
  mantenimiento: {
    nombre: 'Cambio de repuesto',
    asunto: 'Se acerca un mantenimiento',
    cuerpo: 'A tu vehículo {{placa}} {{cambio}}. Agenda tu cita desde la app. {{taller}}.',
  },
  kilometraje: {
    nombre: 'Actualización de kilometraje',
    asunto: '¿Cuántos km tiene tu vehículo {{placa}}?',
    cuerpo:
      'Calculamos unos {{kmEstimados}} km. Anota el número del tablero y te avisamos a tiempo del próximo mantenimiento. {{taller}}.',
  },
  soat: {
    nombre: 'Vencimiento del SOAT',
    asunto: 'Tu SOAT vence pronto',
    cuerpo:
      'El SOAT de tu {{placa}} vence el {{fechaVencimiento}}. Renuévalo antes de esa fecha con la aseguradora que prefieras para seguir rodando sin problema.',
  },
  tecnomecanica: {
    nombre: 'Vencimiento de la técnico-mecánica',
    asunto: 'Tu revisión técnico-mecánica vence pronto',
    cuerpo:
      'La revisión técnico-mecánica de tu {{placa}} vence el {{fechaVencimiento}}. En el CDA revisan frenos, llantas, luces y gases. Llévala en buen estado para pasar a la primera; si quieres, la revisamos antes en el taller.',
  },
};

const MARCADOR = /(?<!\{)\{\{\s*([A-Za-z][A-Za-z0-9]*)\s*\}\}(?!\})/g;

export function variablesDe(clave: ClavePlantillaCorreo): string[] {
  const { asunto, cuerpo, orden } = PLANTILLAS_CORREO[clave];
  return Array.from(
    new Set([
      'nombreCliente',
      'placa',
      'taller',
      'enlace',
      ...(orden ? ['numeroOrden', 'total'] : []),
      ...Array.from(`${asunto}\n${cuerpo}`.matchAll(MARCADOR), (m) => m[1] ?? ''),
    ]),
  );
}

export function validarVariables(
  clave: ClavePlantillaCorreo,
  contenido: TextoPlantillaCorreo,
): boolean {
  const permitidas = new Set(variablesDe(clave));
  return [contenido.asunto, contenido.cuerpo].every(
    (texto) =>
      Array.from(texto.matchAll(MARCADOR)).every((m) => permitidas.has(m[1] ?? '')) &&
      !/\{\{|\}\}/.test(texto.replace(MARCADOR, '')),
  );
}

export function interpolar(texto: string, variables: Readonly<Record<string, string>>): string {
  return texto.replace(MARCADOR, (_, nombre: string) =>
    Object.hasOwn(variables, nombre) ? (variables[nombre] ?? '') : '',
  );
}
