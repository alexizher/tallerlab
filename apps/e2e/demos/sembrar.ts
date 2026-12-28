import { readFileSync } from 'node:fs';
import { ADMIN, API, consultar, llamar, sufijo, tokenAdmin } from '../tests/apoyo.js';

export const FOTO_FRENO = new URL('./fotos/freno.jpg', import.meta.url).pathname;
export const FOTO_MOTO = new URL('./fotos/moto.jpg', import.meta.url).pathname;

const VEHICULOS = {
  scooter: ['Marcela Ortiz', 'KLM42F', 'Lumbre', 'Acceso 125', 2022, 125, 11_800],
  acceso: ['Jorge Medina', 'MTR58G', 'Lumbre', 'Acceso 125', 2021, 125, 18_200],
  centella: ['Andrés Vela', 'WQP77D', 'Rodar', 'Centella NS 200', 2021, 200, 23_400],
  kmax: ['Paola Suárez', 'JVN61C', 'Kuntur', 'KMAX', 2023, 155, 9_700],
  kz: ['Camila Rojas', 'RTB18E', 'Kuntur', 'KZ 25', 2022, 249, 41_000],
  faena: ['Luis Prada', 'BSK29E', 'Rodar', 'Faena DC 100', 2020, 100, 31_500],
} as const;
export type Vehiculo = keyof typeof VEHICULOS;

interface Orden {
  readonly id: string;
  readonly version: number;
}

export interface Taller {
  readonly motos: Readonly<Record<Vehiculo, string>>;
  readonly paquetes: Readonly<Record<string, string>>;
  readonly mecanicos: readonly string[];
  readonly repuestos: Readonly<Record<string, string>>;
}

/** La API limita las peticiones por minuto: se espacian para no chocar con ese tope. */
const ENTRE_PETICIONES_MS = 650;
const esperar = (ms: number) => new Promise((listo) => setTimeout(listo, ms));

/** Deja pasar el minuto del límite, para que la grabación arranque con el cupo completo. */
export const recuperarCupo = () => esperar(60_000);

async function pedir<T>(metodo: string, ruta: string, cuerpo?: unknown): Promise<T> {
  await esperar(ENTRE_PETICIONES_MS);
  return (await llamar(await tokenAdmin(), metodo, ruta, cuerpo)) as T;
}

async function enviar<T>(ruta: string, datos: unknown, fotos: Record<string, string>): Promise<T> {
  const formulario = new FormData();
  formulario.append('datos', JSON.stringify(datos));
  for (const [campo, ruta] of Object.entries(fotos))
    formulario.append(campo, new Blob([readFileSync(ruta)], { type: 'image/jpeg' }), 'foto.jpg');
  const res = await fetch(`${API}${ruta}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${await tokenAdmin()}` },
    body: formulario,
  });
  if (!res.ok) throw new Error(`${ruta}: ${res.status} ${await res.text()}`);
  return (await res.json()) as T;
}

/** Taller ficticio completo: personal, clientes, inventario y órdenes en varias etapas. */
export async function sembrarTaller(): Promise<Taller> {
  // Sin nombre, los recibos y la caja muestran el correo de la cuenta: no puede salir en un video.
  await consultar('UPDATE usuario SET nombre = $1 WHERE email = $2', ['Laura Rincón', ADMIN.email]);
  await pedir('PATCH', '/configuracion', {
    nombre: 'Taller El Piñón',
    llaveBreb: '@tallerelpinon',
    banco: 'Banco de ejemplo',
    horario: Array.from({ length: 7 }, (_, dia) => ({ dia, abre: '00:00', cierra: '23:59' })),
  });
  await pedir('POST', '/bahias', { nombre: 'Bahía 1' });
  const mecanicos: string[] = [];
  for (const [nombre, valor] of [
    ['Diana Mora', 40],
    ['Camilo Peña', 35],
  ] as const) {
    const email = `${nombre.split(' ')[0]!.toLowerCase()}.${sufijo()}@taller.example`;
    const { id } = await pedir<{ id: string }>('POST', '/usuarios/personal', {
      nombre,
      email,
      rol: 'MECANICO',
    });
    await pedir('PUT', `/comisiones/tarifas/${id}`, { tipo: 'PORCENTAJE', valor });
    mecanicos.push(id);
  }
  const paquetes: Record<string, string> = {};
  for (const [nombre, precioManoObra] of [
    ['Cambio de aceite', 35_000],
    ['Revisión general', 90_000],
    ['Mantenimiento de frenos', 75_000],
  ] as const) {
    const { id } = await pedir<{ id: string }>('POST', '/paquetes', {
      nombre,
      precioManoObra,
      minutosEstimados: 60,
    });
    paquetes[nombre] = id;
  }
  const repuestos = await sembrarInventario();
  const motos = {} as Record<Vehiculo, string>;
  let celular = 3_000_000_010;
  for (const [clave, datos] of Object.entries(VEHICULOS)) {
    const [nombre, placa, marca, modelo, anio, cilindraje, kmActual] = datos;
    const { id } = await pedir<{ id: string }>('POST', '/clientes', {
      nombre,
      telefono: String(celular++),
      aceptaTratamientoDatos: true,
    });
    const moto = await pedir<{ id: string }>('POST', `/clientes/${id}/motos`, {
      placa,
      marca,
      modelo,
      anio,
      cilindraje,
      kmActual,
    });
    motos[clave as Vehiculo] = moto.id;
  }
  return { motos, paquetes, mecanicos, repuestos };
}

async function sembrarInventario(): Promise<Record<string, string>> {
  const repuestos: Record<string, string> = {};
  const { id: proveedorId } = await pedir<{ id: string }>('POST', '/inventario/proveedores', {
    nombre: 'Repuestos de ejemplo',
  });
  for (const [sku, nombre, precioVenta, costoUnitario, cantidad, stockMinimo] of [
    ['ACE-20W50', 'Aceite 20W50 x 1 L', 38_000, 26_000, 24, 8],
    ['FIL-ACE', 'Filtro de aceite', 18_000, 9_500, 3, 6],
    ['BUJ-CR7', 'Bujía CR7', 22_000, 12_000, 15, 5],
    ['PAS-DEL', 'Pastillas de freno delanteras', 85_000, 52_000, 2, 4],
    ['KIT-ARR', 'Kit de arrastre', 180_000, 124_000, 5, 2],
  ] as const) {
    const { id } = await pedir<{ id: string }>('POST', '/inventario/repuestos', {
      sku,
      nombre,
      precioVenta,
      stockMinimo,
    });
    await pedir('POST', `/inventario/repuestos/${id}/entradas`, {
      cantidad,
      costoUnitario,
      proveedorId,
    });
    repuestos[sku] = id;
  }
  return repuestos;
}

export async function recibir(taller: Taller, vehiculo: Vehiculo, paquete: string, km: number) {
  const { id } = await enviar<{ id: string }>(
    '/ordenes/recepcion',
    {
      motoId: taller.motos[vehiculo],
      paqueteId: taller.paquetes[paquete],
      kmIngreso: km,
      gasolina: 50,
      checklist: [{ item: 'Llantas', estado: 'BIEN' }],
    },
    { firma: FOTO_MOTO },
  );
  return id;
}

const leer = (id: string) => pedir<Orden>('GET', `/ordenes/${id}`);

export async function avanzar(id: string, ...acciones: readonly string[]): Promise<void> {
  for (const accion of acciones)
    await pedir('POST', `/ordenes/${id}/transiciones`, {
      accion,
      version: (await leer(id)).version,
    });
}

export async function asignar(id: string, mecanicoId: string): Promise<void> {
  await pedir('PATCH', `/ordenes/${id}/mecanico`, {
    mecanicoId,
    version: (await leer(id)).version,
  });
}

export function proponerFrenos(id: string) {
  return enviar(
    `/ordenes/${id}/propuestas`,
    {
      descripcion: 'Disco y pastillas de freno',
      marca: 'Genérica',
      procedencia: 'COMPRADO_FUERA',
      cantidad: 1,
      precioUnitario: 180_000,
      motivo: 'Las pastillas se acabaron y el disco quedó rayado.',
    },
    { foto_0: FOTO_FRENO },
  );
}

export async function enlaceDe(taller: Taller, vehiculo: Vehiculo): Promise<string> {
  const { token } = await pedir<{ token: string }>(
    'POST',
    `/motos/${taller.motos[vehiculo]}/enlace`,
  );
  return `/m/${token}`;
}

/** Orden cobrada y entregada, con su comisión asignada: alimenta los informes. */
export async function entregar(
  id: string,
  metodo: string,
  mecanicoId: string,
  repuesto: { repuestoId: string; descripcion: string; precioUnitario: number },
): Promise<void> {
  await avanzar(id, 'DIAGNOSTICAR');
  await pedir('POST', `/ordenes/${id}/repuestos`, {
    ...repuesto,
    cantidad: 1,
    procedencia: 'INVENTARIO',
    vida: { vidaKm: null, vidaTiempo: null, vidaUnidad: 'DIAS' },
    version: (await leer(id)).version,
  });
  await avanzar(id, 'INICIAR_REPARACION', 'ENVIAR_A_CONTROL', 'FINALIZAR');
  const { lineas } = await pedir<{ lineas: { id: string }[] }>('GET', `/comisiones/ordenes/${id}`);
  for (const linea of lineas)
    await pedir('PUT', `/comisiones/ordenes/${id}/lineas/${linea.id}`, { mecanicoId });
  await pedir('POST', `/ordenes/${id}/pago`, { metodo, version: (await leer(id)).version });
  const formulario = new FormData();
  formulario.append('version', String((await leer(id)).version));
  formulario.append('firma', new Blob([readFileSync(FOTO_MOTO)], { type: 'image/jpeg' }), 'f.jpg');
  const res = await fetch(`${API}/ordenes/${id}/entrega`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${await tokenAdmin()}` },
    body: formulario,
  });
  if (!res.ok) throw new Error(`entrega: ${res.status} ${await res.text()}`);
}
