import type { Funcion, PlanPublico } from '@tallerlab/contracts';

const FUNCIONES: Record<Funcion, string> = {
  INVENTARIO: 'Inventario y garantías',
  RECORDATORIOS_KM: 'Recordatorios por km',
  CAJA_COMPLETA: 'Caja completa',
  DOMINIO_PROPIO: 'Dominio propio (próximamente)',
};
const numero = new Intl.NumberFormat('es-CO', { useGrouping: 'always' });

function tope(valor: number | null, singular: string, plural: string, ilimitado: string): string {
  if (valor === null) return ilimitado;
  return valor === 1 ? `1 ${singular}` : `${numero.format(valor)} ${plural}`;
}

const incluye = (texto: string) => ({ texto, incluido: true });

/** Tarjetas de precios de la portada, a partir del catálogo. */
export function planesLanding(planes: readonly PlanPublico[]) {
  return planes.map(
    ({ plan, nombre, precioMensualCop, usuarios, bahias, whatsappMes, funciones }) => ({
      plan,
      nombre,
      precio: precioMensualCop,
      href: `/registro?plan=${plan}`,
      detalles: [
        incluye(tope(usuarios, 'usuario', 'usuarios', 'Usuarios ilimitados')),
        incluye(tope(bahias, 'bahía', 'bahías', 'Bahías ilimitadas')),
        whatsappMes > 0
          ? incluye(
              `${numero.format(whatsappMes)} mensajes de WhatsApp al mes, a clientes que te escribieron en las últimas 24 horas`,
            )
          : { texto: 'Sin WhatsApp', incluido: false },
        ...(funciones.includes('CAJA_COMPLETA') ? [] : [incluye('Caja en resumen')]),
        ...funciones.map((funcion) => incluye(FUNCIONES[funcion])),
      ],
    }),
  );
}
