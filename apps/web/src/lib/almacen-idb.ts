import type { Almacen, Pendiente } from './cola-sin-conexion';

const BASE = 'taller-inicial-sin-conexion';
const TABLA = 'pendientes';

function abrir(): Promise<IDBDatabase> {
  return new Promise((resolver, rechazar) => {
    const solicitud = indexedDB.open(BASE, 1);
    solicitud.onupgradeneeded = () =>
      solicitud.result.createObjectStore(TABLA, { keyPath: 'id', autoIncrement: true });
    solicitud.onsuccess = () => resolver(solicitud.result);
    solicitud.onerror = () => rechazar(solicitud.error);
  });
}

async function operar<T>(
  modo: IDBTransactionMode,
  accion: (tabla: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const base = await abrir();
  try {
    return await new Promise<T>((resolver, rechazar) => {
      const transaccion = base.transaction(TABLA, modo);
      const solicitud = accion(transaccion.objectStore(TABLA));
      transaccion.oncomplete = () => resolver(solicitud.result);
      transaccion.onerror = () => rechazar(transaccion.error);
      transaccion.onabort = () => rechazar(transaccion.error);
    });
  } finally {
    base.close();
  }
}

/** Guarda la cola en el navegador: sobrevive a recargar la página o cerrar la pestaña. */
export function almacenIndexedDb(): Almacen {
  return {
    async agregar(pendiente) {
      await operar('readwrite', (t) => t.add(pendiente));
    },
    listar: () => operar('readonly', (t) => t.getAll() as IDBRequest<Pendiente[]>),
    async quitar(id) {
      await operar('readwrite', (t) => t.delete(id));
    },
    async marcarError(id, error) {
      const actual = await operar('readonly', (t) => t.get(id) as IDBRequest<Pendiente>);
      if (actual) await operar('readwrite', (t) => t.put({ ...actual, error }));
    },
  };
}
