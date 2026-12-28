import { randomUUID } from 'node:crypto';
import type { Prisma } from '../../../generated/prisma/client.js';

export function encolarTelegramCobros(
  tx: Prisma.TransactionClient,
  tallerId: string,
  agregadoId: string,
  aviso: { asunto: string; texto: string },
) {
  return tx.outbox.create({
    data: {
      id: randomUUID(),
      tallerId,
      tipo: 'cobros.aviso_telegram',
      agregadoId,
      payload: { titulo: aviso.asunto, cuerpo: aviso.texto },
      ocurridoEn: new Date(),
    },
  });
}
