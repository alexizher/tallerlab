import { Inject, Injectable } from '@nestjs/common';
import type { PendienteCliente, ResumenPendientes } from '@tallerlab/contracts';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import { ContextoTaller } from '../../../shared/infrastructure/taller/contexto-taller.js';
import type { PendientesRepositorio } from '../domain/pendientes.js';

const cerradas = ['ENTREGADA', 'CANCELADA'] as const;
@Injectable()
export class PrismaPendientes implements PendientesRepositorio {
  constructor(@Inject(PrismaTaller) private readonly prisma: PrismaTaller) {}
  async listar(usuarioId: string, ahora: Date): Promise<ResumenPendientes | null> {
    const tallerId = ContextoTaller.actual();
    const cliente = await this.prisma.cliente.findUnique({
      where: { tallerId_usuarioId: { tallerId, usuarioId } },
      select: { id: true, avisosVistosEn: true },
    });
    if (!cliente) return null;
    const [propuestas, ordenes, avisos] = await Promise.all([
      this.prisma.propuestaRepuesto.findMany({
        where: {
          orden: { moto: { clienteId: cliente.id }, estado: { notIn: [...cerradas] } },
          OR: [{ estado: 'PENDIENTE' }, { estado: 'ESPERANDO_PAGO', comprobanteKey: null }],
        },
        select: { id: true, ordenId: true, descripcion: true, estado: true },
        orderBy: { creadaEn: 'desc' },
      }),
      this.prisma.orden.findMany({
        where: {
          moto: { clienteId: cliente.id },
          estado: 'LISTA_PARA_ENTREGA',
          comprobantePagoKey: null,
        },
        select: {
          id: true,
          numero: true,
          total: true,
          pagos: { select: { valor: true, tipo: true } },
        },
      }),
      this.prisma.avisoCliente.findMany({
        where: {
          tallerId,
          usuarioId,
          creadaEn: {
            ...(cliente.avisosVistosEn ? { gt: cliente.avisosVistosEn } : {}),
            lte: ahora,
          },
          tipo: { notIn: ['ordenes.repuesto_propuesto', 'ordenes.orden_lista'] },
        },
        select: { id: true, eventoId: true, titulo: true, ruta: true },
        orderBy: { creadaEn: 'desc' },
      }),
    ]);
    const elementos: PendienteCliente[] = propuestas.map((p) => ({
      id: p.id,
      tipo: p.estado === 'PENDIENTE' ? 'PROPUESTA' : 'PAGO',
      titulo: `${p.estado === 'PENDIENTE' ? 'Decidir' : 'Pagar anticipo'}: ${p.descripcion}`,
      ruta: `/mi-moto/orden/${p.ordenId}`,
    }));
    for (const orden of ordenes) {
      const pagado = orden.pagos.reduce(
        (s, p) => s + Number(p.valor) * (p.tipo === 'DEVOLUCION' ? -1 : 1),
        0,
      );
      if (Math.round(pagado * 100) < Math.round(Number(orden.total) * 100))
        elementos.push({
          id: orden.id,
          tipo: 'PAGO',
          titulo: `Pago pendiente de la orden ${orden.numero}`,
          ruta: `/mi-moto/orden/${orden.id}`,
        });
    }
    for (const aviso of avisos) {
      elementos.push({
        id: aviso.id,
        tipo: 'AVISO',
        titulo: aviso.titulo,
        ruta: aviso.ruta.startsWith('/mi-moto') ? aviso.ruta : '/mi-moto',
      });
    }
    return { total: elementos.length, hasta: ahora.toISOString(), elementos };
  }
  async registrar(datos: Parameters<PendientesRepositorio['registrar']>[0]): Promise<void> {
    const tallerId = ContextoTaller.actual();
    const { usuarioId, eventoId, tipo, mensaje } = datos;
    await this.prisma.avisoCliente.upsert({
      where: { tallerId_eventoId_usuarioId: { tallerId, eventoId, usuarioId } },
      create: { tallerId, usuarioId, eventoId, tipo, titulo: mensaje.titulo, ruta: mensaje.ruta },
      update: {},
    });
  }
  async leer(usuarioId: string, hasta: Date): Promise<void> {
    await this.prisma.cliente.updateMany({
      where: {
        tallerId: ContextoTaller.actual(),
        usuarioId,
        OR: [{ avisosVistosEn: null }, { avisosVistosEn: { lt: hasta } }],
      },
      data: { avisosVistosEn: hasta },
    });
  }
}
