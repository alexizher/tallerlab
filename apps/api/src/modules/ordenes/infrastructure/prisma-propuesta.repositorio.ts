import { Inject, Injectable } from '@nestjs/common';
import { procedenciaDe, type PropuestaRepuesto } from '@tallerlab/contracts';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import type { DomainEvent } from '../../../shared/domain/index.js';
import { OutboxWriter } from '../../../shared/outbox/index.js';
import type { DatosPiezaOrden, MetodoPago, Orden } from '../domain/orden.js';
import { Propuesta } from '../domain/propuesta.js';
import {
  type FotoPropuesta,
  type PropuestaRepositorio,
  ComprobanteCambiadoError,
  PropuestaYaResueltaError,
  PropuestaCambiadaError,
  VersionDesactualizadaError,
} from '../domain/puertos.js';
import { persistirOrden } from './persistir-orden.js';
import { ContextoTaller } from '../../../shared/infrastructure/taller/contexto-taller.js';

type FilaPropuesta = DatosPiezaOrden & {
  id: string;
  ordenId: string;
  tipo: 'MANO_OBRA' | 'REPUESTO';
  repuestoId: string | null;
  descripcion: string;
  cantidad: unknown;
  precioUnitario: unknown;
  motivo: string;
  estado: 'PENDIENTE' | 'ESPERANDO_PAGO' | 'APROBADA' | 'RECHAZADA';
  requierePagoAnticipado: boolean;
  comprobanteKey: string | null;
  piezaEntregadaEn: Date | null;
  piezaRecibidaPor: string | null;
};

function aPropuesta(f: FilaPropuesta): Propuesta {
  return Propuesta.desde({
    id: f.id,
    procedencia: f.tipo === 'REPUESTO' ? procedenciaDe(f) : null,
    marca: f.marca ?? null,
    vidaDefinida: f.vidaDefinida ?? false,
    vidaKm: f.vidaKm ?? null,
    vidaTiempo: f.vidaTiempo ?? null,
    vidaUnidad: f.vidaUnidad ?? 'DIAS',
    ordenId: f.ordenId,
    tipo: f.tipo,
    repuestoId: f.repuestoId,
    descripcion: f.descripcion,
    motivo: f.motivo,
    estado: f.estado,
    requierePagoAnticipado: f.requierePagoAnticipado,
    tieneComprobante: f.comprobanteKey !== null,
    piezaEntregadaEn: f.piezaEntregadaEn,
    piezaRecibidaPor: f.piezaRecibidaPor,
    cantidad: Number(f.cantidad),
    precioUnitario: Number(f.precioUnitario),
  });
}

@Injectable()
export class PrismaPropuestaRepositorio implements PropuestaRepositorio {
  constructor(
    @Inject(PrismaTaller) private readonly prisma: PrismaTaller,
    private readonly outbox: OutboxWriter,
  ) {}

  async guardarNueva(
    orden: Orden,
    propuesta: Propuesta,
    fotos: readonly FotoPropuesta[],
    autorId: string,
  ): Promise<void> {
    const eventos = orden.pullEvents();
    const { estado: _, tieneComprobante: __, ...datos } = propuesta.datos;
    await this.prisma.$transaction(async (tx) => {
      const tallerId = ContextoTaller.actual();
      await tx.propuestaRepuesto.create({
        data: {
          ...datos,
          tallerId,
          evidencias: {
            create: fotos.map((f) => ({
              tallerId,
              ordenId: orden.id,
              keyR2: f.clave,
              mime: f.contentType,
              bytes: f.bytes,
              creadaPor: autorId,
            })),
          },
        },
      });
      await persistirOrden(tx, this.outbox, orden, eventos);
    });
  }

  async buscar(id: string): Promise<{ propuesta: Propuesta; propietarioId: string } | null> {
    const fila = await this.prisma.propuestaRepuesto.findUnique({
      where: { id },
      include: {
        orden: { select: { moto: { select: { cliente: { select: { usuarioId: true } } } } } },
      },
    });
    if (!fila) return null;
    return { propuesta: aPropuesta(fila), propietarioId: fila.orden.moto.cliente.usuarioId };
  }

  async listar(ordenId: string): Promise<PropuestaRepuesto[]> {
    const filas = await this.prisma.propuestaRepuesto.findMany({
      where: { ordenId },
      include: { evidencias: { select: { keyR2: true }, orderBy: { keyR2: 'asc' } } },
      orderBy: { creadaEn: 'desc' },
    });
    return filas.map((f) => ({
      id: f.id,
      procedencia: f.tipo === 'REPUESTO' ? procedenciaDe(f) : null,
      marca: f.marca ?? null,
      tipo: f.tipo,
      descripcion: f.descripcion,
      cantidad: Number(f.cantidad),
      precioUnitario: Number(f.precioUnitario),
      motivo: f.motivo,
      estado: f.estado,
      requierePagoAnticipado: f.requierePagoAnticipado,
      tieneComprobante: f.comprobanteKey !== null,
      piezaEntregadaEn: f.piezaEntregadaEn?.toISOString() ?? null,
      fotos: f.evidencias.length,
      versionFotos: f.evidencias.map((e) => e.keyR2).join('|'),
      creadaEn: f.creadaEn.toISOString(),
      resueltaEn: f.resueltaEn?.toISOString() ?? null,
      porEnlace: f.resueltaPorEnlace,
    }));
  }

  async pendientes(ordenId: string): Promise<Propuesta[]> {
    const filas = await this.prisma.propuestaRepuesto.findMany({
      where: { ordenId, estado: { in: ['PENDIENTE', 'ESPERANDO_PAGO'] } },
      orderBy: { creadaEn: 'desc' },
    });
    return filas.map(aPropuesta);
  }

  async aprobadasDeLaRonda(ordenId: string): Promise<Propuesta[]> {
    const entrada = await this.prisma.historialEstadoOrden.findFirst({
      where: { ordenId, a: 'ESPERANDO_APROBACION' },
      orderBy: { en: 'desc' },
      select: { en: true },
    });
    const filas = await this.prisma.propuestaRepuesto.findMany({
      where: {
        ordenId,
        estado: 'APROBADA',
        ...(entrada
          ? {
              OR: [
                { creadaEn: { gte: entrada.en } },
                // La pieza del cliente que no ha llegado se sigue esperando en otra ronda.
                { procedencia: 'TRAIDO_POR_CLIENTE', piezaEntregadaEn: null },
              ],
            }
          : {}),
      },
      orderBy: { creadaEn: 'desc' },
    });
    return filas.map(aPropuesta);
  }

  async stock(repuestoIds: readonly string[]): Promise<ReadonlyMap<string, number>> {
    const filas = await this.prisma.repuesto.findMany({
      where: { id: { in: [...repuestoIds] } },
      select: { id: true, stock: true },
    });
    return new Map(filas.map((f) => [f.id, Number(f.stock)]));
  }

  async guardarPiezaRecibida(orden: Orden, propuesta: Propuesta): Promise<void> {
    const eventos = orden.pullEvents();
    const { id, descripcion, piezaEntregadaEn = null, piezaRecibidaPor = null } = propuesta.datos;
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.propuestaRepuesto.updateMany({
        where: { id, estado: propuesta.datos.estado, piezaEntregadaEn: null },
        data: { piezaEntregadaEn, piezaRecibidaPor },
      });
      // Otro la cambió entretanto: el reintento lee cómo quedó.
      if (count === 0) throw new VersionDesactualizadaError();
      await persistirOrden(tx, this.outbox, orden, eventos);
      await tx.auditoria.create({
        data: {
          usuarioId: piezaRecibidaPor,
          accion: 'RECIBIR_PIEZA_CLIENTE',
          entidad: 'propuesta_repuesto',
          entidadId: id,
          datos: { tallerId: ContextoTaller.actual(), ordenId: orden.id, descripcion },
        },
      });
    });
  }

  async guardarResolucion(
    orden: Orden,
    propuesta: Propuesta,
    resueltaPor: string,
    porEnlace = false,
  ): Promise<void> {
    const eventos = orden.pullEvents();
    const aprobada = propuesta.datos.estado === 'APROBADA';
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.propuestaRepuesto.updateMany({
        where: {
          id: propuesta.datos.id,
          estado: 'PENDIENTE',
          // Si mostrador recibió la pieza entretanto, el reintento la lee ya recibida.
          piezaEntregadaEn: propuesta.datos.piezaEntregadaEn ?? null,
          descripcion: propuesta.datos.descripcion,
          cantidad: propuesta.datos.cantidad,
          precioUnitario: propuesta.datos.precioUnitario,
        },
        data: {
          estado: propuesta.datos.estado,
          resueltaEn: new Date(),
          resueltaPor,
          resueltaPorEnlace: porEnlace,
        },
      });
      if (count === 0) {
        const actual = await tx.propuestaRepuesto.findUnique({
          where: { id: propuesta.datos.id },
          select: { estado: true },
        });
        throw actual?.estado === 'PENDIENTE'
          ? new VersionDesactualizadaError()
          : new PropuestaYaResueltaError();
      }
      await persistirOrden(
        tx,
        this.outbox,
        orden,
        eventos,
        aprobada ? [propuesta.comoLinea()] : [],
      );
    });
  }

  async guardarEdicion(
    orden: Orden,
    antes: Propuesta,
    despues: Propuesta,
    autorId: string,
  ): Promise<readonly string[]> {
    const eventos = orden.pullEvents();
    return this.prisma.$transaction(async (tx) => {
      let sinLinea: readonly string[] = [];
      const { id, estado, descripcion, cantidad, precioUnitario, motivo } = antes.datos;
      const { count } = await tx.propuestaRepuesto.updateMany({
        where: {
          id,
          estado,
          descripcion,
          cantidad,
          precioUnitario,
          motivo,
          ...(antes.esperaPago ? { comprobanteKey: null } : {}),
        },
        data: {
          descripcion: despues.datos.descripcion,
          cantidad: despues.datos.cantidad,
          precioUnitario: despues.datos.precioUnitario,
          motivo: despues.datos.motivo,
        },
      });
      if (count === 0) throw new PropuestaCambiadaError();
      // Mismo orden de bloqueos que la decisión del cliente: propuesta, luego orden.
      await persistirOrden(tx, this.outbox, orden, eventos);
      const reenvio = id !== despues.datos.id;
      if (estado === 'APROBADA') {
        const linea = await tx.lineaOrden.findUnique({
          where: { propuestaId: id },
          include: { fotosInstalacion: { select: { keyR2: true } } },
        });
        if (!linea || linea.ordenId !== orden.id) throw new PropuestaCambiadaError();
        await tx.orden.update({
          where: { id: orden.id },
          data: { total: { decrement: antes.total - (reenvio ? 0 : despues.total) } },
        });
        if (reenvio) {
          sinLinea = linea.fotosInstalacion.map((f) => f.keyR2);
          await tx.lineaOrden.delete({ where: { id: linea.id } });
        } else
          await tx.lineaOrden.update({
            where: { id: linea.id },
            data: {
              descripcion: despues.datos.descripcion,
              cantidad: despues.datos.cantidad,
              precioUnitario: despues.datos.precioUnitario,
            },
          });
      }
      if (reenvio) {
        const { estado: _, tieneComprobante: __, ...datos } = despues.datos;
        await tx.propuestaRepuesto.create({
          data: { ...datos, tallerId: ContextoTaller.actual() },
        });
        await tx.evidencia.updateMany({
          where: { propuestaId: id },
          data: { propuestaId: datos.id },
        });
        // El dinero ya recibido sigue siendo crédito de la orden.
        await tx.pago.updateMany({ where: { propuestaId: id }, data: { propuestaId: null } });
        await tx.propuestaRepuesto.delete({ where: { id } });
      }
      await tx.auditoria.create({
        data: {
          usuarioId: autorId,
          accion: 'CORREGIR_PROPUESTA',
          entidad: 'propuesta_repuesto',
          entidadId: despues.datos.id,
          datos: {
            tallerId: ContextoTaller.actual(),
            ordenId: orden.id,
            antes: { id, estado, descripcion, cantidad, precioUnitario, motivo },
            despues: {
              descripcion: despues.datos.descripcion,
              cantidad: despues.datos.cantidad,
              precioUnitario: despues.datos.precioUnitario,
              motivo: despues.datos.motivo,
            },
            reenvio,
          },
        },
      });
      return sinLinea;
    });
  }

  async reemplazarFotos(
    orden: Orden,
    propuesta: Propuesta,
    fotos: readonly FotoPropuesta[],
    autorId: string,
  ): Promise<readonly string[]> {
    return this.prisma.$transaction(async (tx) => {
      const id = propuesta.datos.id;
      const { count } = await tx.propuestaRepuesto.updateMany({
        where: {
          id,
          estado: propuesta.datos.estado,
          ...(propuesta.esperaPago ? { comprobanteKey: null } : {}),
        },
        data: { motivo: propuesta.datos.motivo },
      });
      if (count === 0) throw new PropuestaCambiadaError();
      await persistirOrden(tx, this.outbox, orden, []);
      const anteriores = await tx.evidencia.findMany({
        where: { propuestaId: id },
        select: { keyR2: true },
      });
      await tx.evidencia.deleteMany({ where: { propuestaId: id } });
      await tx.evidencia.createMany({
        data: fotos.map((f) => ({
          tallerId: ContextoTaller.actual(),
          ordenId: orden.id,
          propuestaId: id,
          keyR2: f.clave,
          mime: f.contentType,
          bytes: f.bytes,
          creadaPor: autorId,
        })),
      });
      await tx.auditoria.create({
        data: {
          usuarioId: autorId,
          accion: 'CAMBIAR_FOTOS_PROPUESTA',
          entidad: 'propuesta_repuesto',
          entidadId: id,
          datos: {
            tallerId: ContextoTaller.actual(),
            ordenId: orden.id,
            anteriores: anteriores.map((f) => f.keyR2),
            nuevas: fotos.map((f) => f.clave),
          },
        },
      });
      return anteriores.map((f) => f.keyR2);
    });
  }

  async guardarRetiroPendiente(
    orden: Orden,
    propuesta: Propuesta,
    adminId: string,
  ): Promise<readonly string[]> {
    const eventos = orden.pullEvents();
    const { id, descripcion } = propuesta.datos;
    return this.prisma.$transaction(async (tx) => {
      const fotos = await tx.evidencia.findMany({
        where: { propuestaId: id },
        select: { keyR2: true },
      });
      await tx.evidencia.deleteMany({ where: { propuestaId: id } });
      const { count } = await tx.propuestaRepuesto.deleteMany({
        where: { id, estado: 'PENDIENTE' },
      });
      if (count === 0) throw new PropuestaYaResueltaError();
      await persistirOrden(tx, this.outbox, orden, eventos);
      await tx.auditoria.create({
        data: {
          usuarioId: adminId,
          accion: 'RETIRAR_PROPUESTA',
          entidad: 'propuesta_repuesto',
          entidadId: id,
          datos: { ordenId: orden.id, descripcion },
        },
      });
      return fotos.map((foto) => foto.keyR2);
    });
  }

  async guardarRetiroAprobada(
    orden: Orden,
    propuesta: Propuesta,
    adminId: string,
  ): Promise<{
    readonly estado: 'OK' | 'SIN_LINEA' | 'PAGOS_SUPERAN';
    readonly fotos: readonly string[];
  }> {
    const { id, descripcion, cantidad, precioUnitario } = propuesta.datos;
    return this.prisma.$transaction(async (tx) => {
      const linea = await tx.lineaOrden.findUnique({
        where: { propuestaId: id },
        select: { id: true },
      });
      if (!linea) return { estado: 'SIN_LINEA', fotos: [] };
      const [porTipo, actual, fotos] = await Promise.all([
        tx.pago.groupBy({ by: ['tipo'], where: { ordenId: orden.id }, _sum: { valor: true } }),
        tx.orden.findUniqueOrThrow({ where: { id: orden.id }, select: { total: true } }),
        tx.evidencia.findMany({ where: { propuestaId: id }, select: { keyR2: true } }),
      ]);
      const valor = cantidad * precioUnitario;
      const nuevoTotal = Number(actual.total) - valor;
      // Lo devuelto al cliente ya no cuenta como pagado.
      const pagado = porTipo.reduce(
        (suma, g) => suma + Number(g._sum.valor ?? 0) * (g.tipo === 'DEVOLUCION' ? -1 : 1),
        0,
      );
      if (Math.round(pagado * 100) > Math.round(nuevoTotal * 100)) {
        return { estado: 'PAGOS_SUPERAN', fotos: [] };
      }

      const { count } = await tx.orden.updateMany({
        where: {
          id: orden.id,
          version: orden.version,
          estado: { notIn: ['PAGADA', 'ENTREGADA', 'CANCELADA'] },
        },
        data: { total: { decrement: valor }, version: { increment: 1 } },
      });
      if (count === 0) throw new VersionDesactualizadaError();
      // Se leen con la orden ya bloqueada: una foto que se sube a la vez no queda sin borrar.
      const deInstalacion = await tx.fotoInstalacion.findMany({
        where: { lineaOrdenId: linea.id },
        select: { keyR2: true },
      });
      await tx.lineaOrden.delete({ where: { id: linea.id } });
      await tx.pago.updateMany({ where: { propuestaId: id }, data: { propuestaId: null } });
      await tx.evidencia.deleteMany({ where: { propuestaId: id } });
      await tx.propuestaRepuesto.delete({ where: { id } });
      await tx.auditoria.create({
        data: {
          usuarioId: adminId,
          accion: 'QUITAR_PROPUESTA_APROBADA',
          entidad: 'propuesta_repuesto',
          entidadId: id,
          datos: { ordenId: orden.id, descripcion, cantidad, precioUnitario },
        },
      });
      return {
        estado: 'OK',
        fotos: [...fotos, ...deInstalacion].map((foto) => foto.keyR2),
      };
    });
  }

  async claveFoto(propuestaId: string, indice: number): Promise<string | null> {
    const fotos = await this.prisma.evidencia.findMany({
      where: { propuestaId },
      orderBy: { keyR2: 'asc' },
      select: { keyR2: true },
    });
    return fotos[indice]?.keyR2 ?? null;
  }

  async claveComprobante(propuestaId: string): Promise<string | null> {
    const fila = await this.prisma.propuestaRepuesto.findUnique({
      where: { id: propuestaId },
      select: { comprobanteKey: true },
    });
    return fila?.comprobanteKey ?? null;
  }

  async respaldaUnPago(clave: string): Promise<boolean> {
    return (await this.prisma.pago.count({ where: { comprobanteKey: clave } })) > 0;
  }

  async guardarComprobante(
    propuestaId: string,
    clave: string | null,
    evento: DomainEvent,
    esperada?: string,
  ): Promise<{ readonly anterior: string | null } | null> {
    return this.prisma.$transaction(async (tx) => {
      // Se bloquea la fila: la clave anterior que se devuelve es la que este cambio reemplaza.
      const filas = await tx.$queryRaw<{ comprobante_key: string | null }[]>`
        SELECT comprobante_key FROM propuesta_repuesto
        WHERE id = ${propuestaId}::uuid AND estado = 'ESPERANDO_PAGO'
        FOR UPDATE`;
      const fila = filas[0];
      if (!fila) return null;
      if (esperada !== undefined && fila.comprobante_key !== esperada)
        throw new ComprobanteCambiadoError();
      await tx.propuestaRepuesto.update({
        where: { id: propuestaId },
        data: { comprobanteKey: clave },
      });
      await this.outbox.append(tx, [evento]);
      return { anterior: fila.comprobante_key };
    });
  }

  async guardarAnticipo(
    orden: Orden,
    propuesta: Propuesta,
    pago: {
      metodo: MetodoPago;
      registradoPor: string;
      comprobanteKey: string;
      referencia: string | null;
    },
  ): Promise<void> {
    const eventos = orden.pullEvents();
    const id = propuesta.datos.id;
    await this.prisma.$transaction(async (tx) => {
      // La condición sobre el estado es la barrera: solo una confirmación llega a crear el pago.
      const { count } = await tx.propuestaRepuesto.updateMany({
        where: { id, estado: 'ESPERANDO_PAGO', comprobanteKey: pago.comprobanteKey },
        data: { estado: 'APROBADA' },
      });
      if (count === 0) {
        const actual = await tx.propuestaRepuesto.findUnique({
          where: { id },
          select: { estado: true },
        });
        throw actual?.estado === 'ESPERANDO_PAGO'
          ? new ComprobanteCambiadoError()
          : new PropuestaYaResueltaError();
      }
      await tx.pago.create({
        data: {
          tallerId: ContextoTaller.actual(),
          ordenId: orden.id,
          tipo: 'ANTICIPO_PROPUESTA',
          propuestaId: id,
          valor: propuesta.total,
          metodo: pago.metodo,
          comprobanteKey: pago.comprobanteKey,
          referencia: pago.referencia,
          registradoPor: pago.registradoPor,
        },
      });
      await tx.auditoria.create({
        data: {
          usuarioId: pago.registradoPor,
          accion: 'ANTICIPO_REGISTRADO',
          entidad: 'propuesta_repuesto',
          entidadId: id,
          datos: { valor: propuesta.total, metodo: pago.metodo, referencia: pago.referencia },
        },
      });
      await persistirOrden(tx, this.outbox, orden, eventos, [propuesta.comoLinea()]);
    });
  }

  async guardarCancelacion(orden: Orden, propuesta: Propuesta, resueltaPor: string): Promise<void> {
    const eventos = orden.pullEvents();
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.propuestaRepuesto.updateMany({
        where: { id: propuesta.datos.id, estado: 'ESPERANDO_PAGO' },
        data: { estado: 'RECHAZADA', resueltaEn: new Date(), resueltaPor },
      });
      if (count === 0) throw new PropuestaYaResueltaError();
      await persistirOrden(tx, this.outbox, orden, eventos);
    });
  }
}
