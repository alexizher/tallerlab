import type { Funcion, PlanPublico } from '@tallerlab/contracts';

interface FuncionLanding {
  readonly texto: string;
  /** Si depende del plan, la función del catálogo que la habilita. */
  readonly requiere?: Funcion;
}

export const GRUPOS: readonly { titulo: string; funciones: readonly FuncionLanding[] }[] = [
  {
    titulo: 'Clientes y citas',
    funciones: [
      { texto: 'Reservas por internet, por día y por bahía' },
      { texto: 'Festivos de Colombia cerrados en la agenda' },
      { texto: 'Historial de cada vehículo por placa' },
      { texto: 'Avisos de SOAT y tecnomecánica por vencer' },
      { texto: 'Avisos de mantenimiento por kilometraje', requiere: 'RECORDATORIOS_KM' },
    ],
  },
  {
    titulo: 'Trabajo del taller',
    funciones: [
      { texto: 'Fichas técnicas con torques, aceite y bujía de las motos más comunes' },
      { texto: 'Catálogo de partes de moto para cotizar la pieza correcta' },
      { texto: 'Fallas conocidas por modelo, visibles al recibir' },
      { texto: 'Recepciones y cambios de estado aunque se caiga el internet' },
    ],
  },
  {
    titulo: 'Dinero',
    funciones: [
      { texto: 'Anticipos y pagos con Bre-B, con comprobante en la orden' },
      { texto: 'Comisiones por porcentaje o valor fijo' },
      { texto: 'Ingresos del mes para descargar en CSV' },
      { texto: 'Caja diaria con base, egresos y cierre', requiere: 'CAJA_COMPLETA' },
    ],
  },
  {
    titulo: 'Repuestos',
    funciones: [
      { texto: 'Carga del inventario desde Excel (CSV)', requiere: 'INVENTARIO' },
      { texto: 'Lector de código de barras con la cámara', requiere: 'INVENTARIO' },
      { texto: 'Facturas de compra y cuentas por pagar', requiere: 'INVENTARIO' },
      { texto: 'Pedido sugerido por proveedor', requiere: 'INVENTARIO' },
    ],
  },
  {
    titulo: 'Equipo',
    funciones: [
      { texto: 'Permisos para administración, recepción y mecánicos' },
      { texto: 'Cada mecánico ve las órdenes que le asignaron' },
      { texto: 'Calificación del cliente por mecánico' },
    ],
  },
  {
    titulo: 'Tu marca',
    funciones: [
      { texto: 'Logo y colores del taller en lo que ve el cliente' },
      { texto: 'Dirección propia terminada en .tallerlab.example' },
      { texto: 'Tu propio dominio (próximamente)', requiere: 'DOMINIO_PROPIO' },
    ],
  },
];

const lista = new Intl.ListFormat('es-CO', { type: 'conjunction' });

/** "Planes Taller y Pro", o null si no hace falta aclararlo. */
export function planesCon(planes: readonly PlanPublico[], funcion: Funcion): string | null {
  const nombres = planes.filter((p) => p.funciones.includes(funcion)).map((p) => p.nombre);
  if (nombres.length === 0 || nombres.length === planes.length) return null;
  return `${nombres.length === 1 ? 'Plan' : 'Planes'} ${lista.format(nombres)}`;
}
