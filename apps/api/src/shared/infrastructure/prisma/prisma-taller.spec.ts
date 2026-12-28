import { SinTallerError } from '../taller/contexto-taller.js';
import { crearClienteTaller } from './prisma-taller.service.js';

describe('PrismaTaller', () => {
  // Puerto cerrado: si la extensión dejara pasar la consulta, fallaría por conexión.
  const prisma = crearClienteTaller('postgresql://nadie:nadie@127.0.0.1:1/ninguna');

  it('sin taller en contexto la consulta lanza SinTallerError', async () => {
    await expect(prisma.cliente.findMany()).rejects.toBeInstanceOf(SinTallerError);
  });

  it('sin taller en contexto $queryRaw y $transaction lanzan SinTallerError', async () => {
    await expect(prisma.$queryRaw`select 1`).rejects.toBeInstanceOf(SinTallerError);
    await expect(prisma.$transaction(async () => 1)).rejects.toBeInstanceOf(SinTallerError);
  });
});
