import { describe, expect, it, vi } from 'vitest';
import { PrismaPropuestaRepositorio } from './prisma-propuesta.repositorio.js';

describe('PrismaPropuestaRepositorio.pendientes', () => {
  it('devuelve primero las propuestas más recientes', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const repositorio = new PrismaPropuestaRepositorio(
      { propuestaRepuesto: { findMany } } as never,
      {} as never,
    );

    await repositorio.pendientes('orden-1');

    expect(findMany).toHaveBeenCalledWith({
      where: { ordenId: 'orden-1', estado: { in: ['PENDIENTE', 'ESPERANDO_PAGO'] } },
      orderBy: { creadaEn: 'desc' },
    });
  });
});
