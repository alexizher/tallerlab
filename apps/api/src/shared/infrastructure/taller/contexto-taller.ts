import { AsyncLocalStorage } from 'node:async_hooks';

export class SinTallerError extends Error {
  constructor() {
    super('No hay taller en el contexto de esta operación');
    this.name = 'SinTallerError';
  }
}

const almacen = new AsyncLocalStorage<string>();

/** Taller de la petición o del proceso en curso, propagado por las llamadas asíncronas. */
export const ContextoTaller = {
  ejecutar<T>(tallerId: string, fn: () => Promise<T>): Promise<T> {
    // await dentro del contexto: las consultas de Prisma son perezosas y arrancan en el then.
    return almacen.run(tallerId, async () => await fn());
  },

  actual(): string {
    const tallerId = almacen.getStore();
    if (!tallerId) throw new SinTallerError();
    return tallerId;
  },
};
