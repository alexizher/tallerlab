import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, type Prisma } from '../../../generated/prisma/client.js';
import { ENV, type Env } from '../config/env.js';
import { ContextoTaller } from '../taller/contexto-taller.js';

type Interactiva<T> = (tx: Prisma.TransactionClient) => Promise<T>;
type OpcionesTransaccion = Parameters<PrismaClient['$transaction']>[1];

const fijarTaller = (cliente: PrismaClient | Prisma.TransactionClient, tallerId: string) =>
  cliente.$executeRaw`select set_config('app.taller_id', ${tallerId}, true)`;

/**
 * Cliente del rol de aplicación (sin BYPASSRLS). Cada consulta suelta corre en una
 * transacción que fija `app.taller_id` con el taller del contexto; cada transacción
 * interactiva lo fija como primera sentencia. Sin taller en contexto lanza SinTallerError.
 */
export function crearClienteTaller(url: string) {
  const base = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });

  return base.$extends({
    query: {
      async $allOperations({ args, query }) {
        const tallerId = ContextoTaller.actual();
        const [, resultado] = await base.$transaction([fijarTaller(base, tallerId), query(args)]);
        return resultado;
      },
    },
    client: {
      // Nest lo llama al cerrar la aplicación.
      async onModuleDestroy(): Promise<void> {
        await base.$disconnect();
      },
      // Las consultas dentro de `tx` van por el cliente base: el taller ya quedó fijado.
      async $transaction<T>(fn: Interactiva<T>, opciones?: OpcionesTransaccion): Promise<T> {
        const tallerId = ContextoTaller.actual();
        return base.$transaction(async (tx) => {
          await fijarTaller(tx, tallerId);
          return fn(tx);
        }, opciones);
      },
    },
  });
}

export type ClienteTaller = ReturnType<typeof crearClienteTaller>;

/** Token de Nest del cliente del rol de aplicación: `@Inject(PrismaTaller) prisma: PrismaTaller`. */
export const PrismaTaller = Symbol('PrismaTaller');
export type PrismaTaller = ClienteTaller;

export const proveedorPrismaTaller = {
  provide: PrismaTaller,
  inject: [ENV],
  useFactory: (env: Env): PrismaTaller => crearClienteTaller(env.DATABASE_URL_APP),
};
