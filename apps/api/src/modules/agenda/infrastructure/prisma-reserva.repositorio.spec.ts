import { describe, expect, it, vi } from 'vitest';
import { Prisma } from '../../../generated/prisma/client.js';
import { CupoOcupadoError } from '../domain/puertos.js';
import { Reserva } from '../domain/reserva.js';
import { PrismaReservaRepositorio } from './prisma-reserva.repositorio.js';

const conflicto = () =>
  new Prisma.PrismaClientKnownRequestError('Transaction failed due to a write conflict', {
    code: 'P2034',
    clientVersion: 'test',
  });

function reserva() {
  const inicio = new Date('2026-12-14T14:00:00Z');
  return Reserva.programar('r1', {
    motoId: 'm1',
    paqueteId: null,
    motivo: null,
    bahiaId: 'b1',
    inicio,
    fin: new Date(inicio.getTime() + 3_600_000),
    origen: 'WEB',
  });
}

function repositorio(transaction: ReturnType<typeof vi.fn>) {
  const outbox = { append: vi.fn() };
  return new PrismaReservaRepositorio({ $transaction: transaction } as never, outbox as never);
}

describe('PrismaReservaRepositorio.guardar ante P2034', () => {
  it('repite la transacción y guarda si el conflicto fue pasajero', async () => {
    const transaction = vi.fn().mockRejectedValueOnce(conflicto()).mockResolvedValueOnce(undefined);
    await expect(repositorio(transaction).guardar(reserva(), true)).resolves.toBeUndefined();
    expect(transaction).toHaveBeenCalledTimes(2);
  });

  it('responde cupo ocupado si el conflicto no cede', async () => {
    const transaction = vi.fn().mockRejectedValue(conflicto());
    await expect(repositorio(transaction).guardar(reserva(), true)).rejects.toBeInstanceOf(
      CupoOcupadoError,
    );
    expect(transaction).toHaveBeenCalledTimes(3);
  });

  it('no silencia otros errores ni los repite', async () => {
    const transaction = vi.fn().mockRejectedValue(new Error('base caída'));
    await expect(repositorio(transaction).guardar(reserva(), true)).rejects.toThrow('base caída');
    expect(transaction).toHaveBeenCalledTimes(1);
  });
});
