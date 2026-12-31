import { procedenciaDe } from '@tallerlab/contracts';
import { unidadVida } from '@tallerlab/contracts';
import { diasVida } from '../../../shared/domain/vida-instalada.js';
import { Inject, Injectable } from '@nestjs/common';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import { OutboxWriter } from '../../../shared/outbox/index.js';
import type { MetodoPago, Orden } from '../domain/orden.js';
import type { CierreRepositorio, PagoConsultado } from '../domain/puertos.js';
import {
  CIFRADOR,
  type Cifrador,
  hashDeTokenEnlace,
  nuevoTokenEnlace,
  vencimientoEnlace,
  VIGENCIA_ENLACE_ENCUESTA_DIAS,
} from '../../../shared/domain/index.js';
import { EncuestaSolicitada } from '../domain/encuesta.js';
import { moverStock } from '../../../shared/inventario/mover-stock.js';
import { aceitesQueSalen } from './aceites-que-salen.js';
import { cerrarRegresosHechos } from './cerrar-regresos-hechos.js';
import { persistirOrden } from './persistir-orden.js';
import { renovarEnlaceMoto } from './renovar-enlace-moto.js';
import { ContextoTaller } from '../../../shared/infrastructure/taller/contexto-taller.js';

@Injectable()
export class PrismaCierreRepositorio implements CierreRepositorio {
  constructor(
    @Inject(PrismaTaller) private readonly prisma: PrismaTaller,
    private readonly outbox: OutboxWriter,
    @Inject(CIFRADOR) private readonly cifrador: Cifrador,
  ) {}

  async guardarComprobante(ordenId: string, clave: string): Promise<void> {
    await this.prisma.orden.update({ where: { id: ordenId }, data: { comprobantePagoKey: clave } });
  }

  async claveComprobante(ordenId: string): Promise<string | null> {
    const fila = await this.prisma.orden.findUnique({
      where: { id: ordenId },
      select: { comprobantePagoKey: true },
    });
    return fila?.comprobantePagoKey ?? null;
  }

  async total(ordenId: string): Promise<number | null> {
    const fila = await this.prisma.orden.findUnique({
      where: { id: ordenId },
      select: { total: true, estado: true },
    });
    if (!fila) return null;
    return fila.estado === 'CANCELADA' ? 0 : Number(fila.total);
  }

  async pagos(ordenId: string): Promise<readonly PagoConsultado[]> {
    const filas = await this.prisma.pago.findMany({
      where: { ordenId },
      orderBy: { registradoEn: 'asc' },
      include: { propuesta: { select: { descripcion: true } } },
    });
    return filas.map((fila) => ({
      id: fila.id,
      tipo: fila.tipo,
      metodo: fila.metodo,
      valor: Number(fila.valor),
      registradoEn: fila.registradoEn,
      descripcionPropuesta: fila.propuesta?.descripcion ?? null,
    }));
  }

  async guardarPago(
    orden: Orden,
    pago: {
      valor: number;
      metodo: MetodoPago;
      registradoPor: string;
      referencia: string | null;
    },
  ): Promise<void> {
    const eventos = orden.pullEvents();
    await this.prisma.$transaction(async (tx) => {
      await persistirOrden(tx, this.outbox, orden, eventos);
      // Con saldo cero los anticipos ya cubrieron el total: no hay pago de cierre que crear.
      if (pago.valor > 0) {
        const comprobante = await tx.orden.findUniqueOrThrow({
          where: { id: orden.id },
          select: { comprobantePagoKey: true },
        });
        await tx.pago.create({
          data: {
            tallerId: ContextoTaller.actual(),
            ordenId: orden.id,
            ...pago,
            comprobanteKey: comprobante.comprobantePagoKey,
          },
        });
      }
      await tx.auditoria.create({
        data: {
          usuarioId: pago.registradoPor,
          accion: 'PAGO_REGISTRADO',
          entidad: 'orden',
          entidadId: orden.id,
          datos: { valor: pago.valor, metodo: pago.metodo, referencia: pago.referencia },
        },
      });
    });
  }

  async guardarDevolucion(
    orden: Orden,
    devolucion: {
      valor: number;
      metodo: MetodoPago;
      nota: string | null;
      registradoPor: string;
    },
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await persistirOrden(tx, this.outbox, orden, []);
      await tx.pago.create({
        data: {
          tallerId: ContextoTaller.actual(),
          ordenId: orden.id,
          tipo: 'DEVOLUCION',
          ...devolucion,
        },
      });
      await tx.auditoria.create({
        data: {
          usuarioId: devolucion.registradoPor,
          accion: 'DEVOLUCION_REGISTRADA',
          entidad: 'orden',
          entidadId: orden.id,
          datos: {
            valor: devolucion.valor,
            metodo: devolucion.metodo,
            ...(devolucion.nota ? { nota: devolucion.nota } : {}),
          },
        },
      });
    });
  }

  async guardarEntrega(
    orden: Orden,
    firmaKey: string,
    garantiaHasta: Date,
    usuarioId: string,
  ): Promise<void> {
    const eventos = orden.pullEvents();
    await this.prisma.$transaction(async (tx) => {
      await persistirOrden(tx, this.outbox, orden, eventos);
      const ahora = new Date();
      await renovarEnlaceMoto(tx, orden.motoId, ahora);
      const datos = await tx.orden.update({
        where: { id: orden.id },
        data: { firmaEntregaKey: firmaKey, entregadaEn: ahora },
        select: {
          kmIngreso: true,
          lineas: {
            where: { tipo: 'REPUESTO' },
            include: {
              repuesto: { select: { nombre: true, vidaKm: true, vidaDias: true, marca: true } },
            },
          },
        },
      });
      await cerrarRegresosHechos(tx, orden, ahora);
      const aceites = await aceitesQueSalen(tx, orden.motoId, datos.lineas);
      // Lo instalado antes con el mismo repuesto sale de la cuenta del mantenimiento.
      await tx.repuestoInstalado.updateMany({
        where: {
          motoId: orden.motoId,
          reemplazadoEn: null,
          OR: [
            { id: { in: aceites } },
            {
              repuestoId: { in: datos.lineas.flatMap((l) => (l.repuestoId ? [l.repuestoId] : [])) },
            },
            {
              repuestoId: null,
              descripcion: {
                in: datos.lineas.filter((l) => l.repuestoId === null).map((l) => l.descripcion),
              },
            },
          ],
        },
        data: { reemplazadoEn: ahora },
      });
      const tallerId = ContextoTaller.actual();
      const token = nuevoTokenEnlace();
      await tx.enlaceEncuesta.create({
        data: {
          tallerId,
          ordenId: orden.id,
          hash: hashDeTokenEnlace(token),
          tokenCifrado: this.cifrador.cifrar(token),
          venceEn: vencimientoEnlace(ahora, VIGENCIA_ENLACE_ENCUESTA_DIAS),
        },
      });
      await this.outbox.append(tx, [new EncuestaSolicitada(orden.id, {})]);
      await tx.repuestoInstalado.createMany({
        data: datos.lineas.map((l) => ({
          tallerId,
          motoId: orden.motoId,
          repuestoId: l.repuestoId,
          descripcion: l.descripcion,
          procedencia: procedenciaDe(l),
          marca: l.marca ?? l.repuesto?.marca ?? null,
          ordenId: orden.id,
          lineaOrdenId: l.id,
          kmInstalacion: datos.kmIngreso,
          instaladoEn: ahora,
          garantiaHasta: l.procedencia === 'TRAIDO_POR_CLIENTE' ? null : garantiaHasta,
          vidaKm: l.vidaDefinida ? l.vidaKm : (l.repuesto?.vidaKm ?? null),
          vidaTiempo: l.vidaDefinida ? l.vidaTiempo : (l.repuesto?.vidaDias ?? null),
          vidaUnidad: l.vidaDefinida ? l.vidaUnidad : 'DIAS',
          vidaDias: l.vidaDefinida
            ? diasVida(ahora, l.vidaTiempo, unidadVida.parse(l.vidaUnidad))
            : (l.repuesto?.vidaDias ?? null),
        })),
      });
      const usados = new Map<string, number>();
      for (const l of datos.lineas) {
        if (l.repuestoId && procedenciaDe(l) === 'INVENTARIO')
          usados.set(l.repuestoId, (usados.get(l.repuestoId) ?? 0) + Number(l.cantidad));
      }
      // En orden fijo: dos entregas simultáneas no se bloquean entre sí.
      for (const [repuestoId, cantidad] of [...usados].sort(([a], [b]) => a.localeCompare(b))) {
        await moverStock(tx, this.outbox, {
          repuestoId,
          tipo: 'SALIDA',
          cambio: -cantidad,
          usuarioId,
          motivo: `Orden ${orden.id}`,
          ordenId: orden.id,
        });
      }
    });
  }
}
