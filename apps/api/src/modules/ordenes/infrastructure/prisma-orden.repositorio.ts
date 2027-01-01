import { CotizacionNoConvertibleError } from '../domain/cotizacion.js';
import { procedenciaDe, type Pagina } from '@tallerlab/contracts';
import type { LineaOrden } from '../domain/orden.js';
import { Inject, Injectable } from '@nestjs/common';
import type { OrdenEnTablero, OrdenEntregada, ResumenOrden } from '@tallerlab/contracts';
import { paginaCon, tramo } from '../../../shared/domain/index.js';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import { OutboxWriter } from '../../../shared/outbox/index.js';
import { CalificacionBaja, type Encuesta } from '../domain/encuesta.js';
import { Orden } from '../domain/orden.js';
import { siguienteNumeroOrden } from './numero-orden.js';
import { persistirOrden } from './persistir-orden.js';
import { renovarEnlaceMoto } from './renovar-enlace-moto.js';
import { Prisma } from '../../../generated/prisma/client.js';
import {
  EncuestaYaRespondidaError,
  type MecanicoAsignable,
  type OrdenRepositorio,
  ReservaYaRecibidaError,
} from '../domain/puertos.js';
import { ContextoTaller } from '../../../shared/infrastructure/taller/contexto-taller.js';

/** Nombre del servicio: la mano de obra del paquete, o la falla que reportó el cliente. */
const servicioDe = (o: {
  fallaReportada: string | null;
  lineas: readonly { tipo: string; origen: string; descripcion: string }[];
}): string =>
  o.lineas.find((l) => l.tipo === 'MANO_OBRA' && l.origen === 'PAQUETE')?.descripcion ??
  (o.fallaReportada ? `Falla: ${o.fallaReportada}` : 'Servicio');

@Injectable()
export class PrismaOrdenRepositorio implements OrdenRepositorio {
  constructor(
    @Inject(PrismaTaller) private readonly prisma: PrismaTaller,
    private readonly outbox: OutboxWriter,
  ) {}

  async guardarNueva(orden: Orden, cotizacionId?: string): Promise<{ numero: number }> {
    const eventos = orden.pullEvents();
    try {
      return await this.guardarEnTransaccion(orden, eventos, cotizacionId);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ReservaYaRecibidaError();
      }
      throw error;
    }
  }

  private guardarEnTransaccion(
    orden: Orden,
    eventos: ReturnType<Orden['pullEvents']>,
    cotizacionId?: string,
  ) {
    const d = orden.recepcion;
    if (!d) throw new Error('Solo se guarda como nueva una orden recién recibida');
    return this.prisma.$transaction(async (tx) => {
      const tallerId = ContextoTaller.actual();
      const numero = await siguienteNumeroOrden(tx, tallerId);
      const creada = await tx.orden.create({
        data: {
          id: orden.id,
          tallerId,
          numero,
          motoId: d.motoId,
          reservaId: d.reservaId,
          estado: orden.estado,
          kmIngreso: d.kmIngreso,
          gasolinaIngreso: d.gasolina,
          fallaReportada: d.fallaReportada,
          medioPrevisto: d.medioPrevisto ?? null,
          firmaIngresoKey: d.firmaIngresoKey,
          total: d.total,
          lineas: { create: d.lineas.map((l) => ({ ...l, tallerId })) },
          checklist: { create: d.checklist.map((p, posicion) => ({ ...p, posicion, tallerId })) },
          historial: { create: { tallerId, de: null, a: orden.estado } },
        },
        select: { numero: true },
      });
      if (cotizacionId) {
        const cotizacion = await tx.cotizacion.findUnique({
          where: { id: cotizacionId },
          select: { clienteId: true },
        });
        if (!cotizacion) throw new CotizacionNoConvertibleError();
        const { count } = await tx.cotizacion.updateMany({
          where: {
            id: cotizacionId,
            motoId: d.motoId,
            estado: 'ACEPTADA',
            moto: {
              clienteId: cotizacion.clienteId,
              cliente: { archivadoEn: null, borradoAtendidoEn: null },
            },
          },
          data: { estado: 'CONVERTIDA', ordenId: orden.id },
        });
        if (count !== 1) throw new CotizacionNoConvertibleError();
      }
      if (d.anticipo) {
        await tx.pago.create({
          data: {
            tallerId,
            ordenId: orden.id,
            valor: d.anticipo.valor,
            metodo: d.anticipo.metodo,
            tipo: 'ABONO_RECEPCION',
            registradoPor: d.anticipo.registradoPor,
          },
        });
      }
      await renovarEnlaceMoto(tx, d.motoId);
      await this.outbox.append(tx, eventos);
      return creada;
    });
  }

  async resumen(id: string): Promise<
    | (Omit<ResumenOrden, 'acciones' | 'puedeProponer'> & {
        propietarioId: string;
        mecanicoId: string | null;
      })
    | null
  > {
    const fila = await this.prisma.orden.findUnique({
      where: { id },
      include: {
        mecanico: { select: { email: true, nombre: true } },
        historial: { orderBy: { en: 'asc' } },
        pagos: { where: { tipo: 'CIERRE' }, orderBy: { registradoEn: 'desc' }, take: 1 },
        moto: { select: { placa: true, motor: true, cliente: { select: { usuarioId: true } } } },
        lineas: { orderBy: { tipo: 'asc' } },
        checklist: { orderBy: { posicion: 'asc' } },
        encuesta: { select: { estrellas: true, comentario: true } },
      },
    });
    if (!fila) return null;
    return {
      id: fila.id,
      numero: fila.numero,
      estado: fila.estado,
      version: fila.version,
      mecanico: fila.mecanico ? (fila.mecanico.nombre ?? fila.mecanico.email) : null,
      encuesta: fila.encuesta,
      mecanicoId: fila.mecanicoId,
      historial: fila.historial.map((h) => ({ de: h.de, a: h.a, en: h.en.toISOString() })),
      tieneComprobante: fila.comprobantePagoKey !== null,
      pago: fila.pagos[0]
        ? {
            metodo: fila.pagos[0].metodo,
            valor: Number(fila.pagos[0].valor),
            registradoEn: fila.pagos[0].registradoEn.toISOString(),
          }
        : null,
      entregadaEn: fila.entregadaEn?.toISOString() ?? null,
      motoId: fila.motoId,
      placa: fila.moto.placa,
      propietarioId: fila.moto.cliente.usuarioId,
      kmIngreso: fila.kmIngreso,
      gasolina: fila.gasolinaIngreso,
      motor: fila.moto.motor,
      fallaReportada: fila.fallaReportada,
      total: Number(fila.total),
      creadaEn: fila.creadaEn.toISOString(),
      lineas: fila.lineas.map((l) => ({
        tipo: l.tipo,
        procedencia: l.tipo === 'REPUESTO' ? procedenciaDe(l) : null,
        marca: l.marca,
        descripcion: l.descripcion,
        cantidad: Number(l.cantidad),
        precioUnitario: Number(l.precioUnitario),
      })),
      checklist: fila.checklist.map((p) => ({
        item: p.item,
        estado: p.estado as 'BIEN' | 'DANO' | 'NO_APLICA',
        nota: p.nota,
        tieneFoto: p.fotoKey !== null,
      })),
    };
  }

  async cargar(id: string): Promise<Orden | null> {
    const fila = await this.prisma.orden.findUnique({
      where: { id },
      select: { motoId: true, estado: true, version: true, mecanicoId: true },
    });
    return fila && Orden.desde(id, fila);
  }

  async guardarCambios(orden: Orden, lineasNuevas?: readonly LineaOrden[]): Promise<void> {
    const eventos = orden.pullEvents();
    await this.prisma.$transaction((tx) =>
      persistirOrden(tx, this.outbox, orden, eventos, lineasNuevas),
    );
  }

  async guardarEncuesta(ordenId: string, encuesta: Encuesta): Promise<void> {
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.encuestaOrden.create({
          data: {
            tallerId: ContextoTaller.actual(),
            ordenId,
            estrellas: encuesta.estrellas,
            comentario: encuesta.comentario,
          },
        });
        if (encuesta.requiereSeguimiento()) {
          await this.outbox.append(tx, [
            new CalificacionBaja(ordenId, { estrellas: encuesta.estrellas }),
          ]);
        }
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new EncuestaYaRespondidaError();
      }
      throw error;
    }
  }

  async mecanicos(): Promise<MecanicoAsignable[]> {
    const filas = await this.prisma.usuario.findMany({
      // En un taller pequeño el dueño (admin) también hace mecánica. La cuenta de soporte
      // (superadmin) no tiene membresía: las órdenes no quedan a su nombre.
      where: {
        membresias: {
          some: {
            tallerId: ContextoTaller.actual(),
            activo: true,
            rol: { in: ['MECANICO', 'ADMIN'] },
          },
        },
        activo: true,
        superadmin: false,
      },
      select: { id: true, email: true, nombre: true },
      orderBy: [{ nombre: 'asc' }, { email: 'asc' }],
    });
    return filas.flatMap((f) => {
      const nombre = f.nombre ?? f.email;
      return nombre ? [{ id: f.id, nombre }] : [];
    });
  }

  async abiertas(filtro: {
    mecanicoId?: string;
    propietarioId?: string;
  }): Promise<OrdenEnTablero[]> {
    const filas = await this.prisma.orden.findMany({
      where: {
        estado: { notIn: ['ENTREGADA', 'CANCELADA'] },
        ...(filtro.mecanicoId ? { mecanicoId: filtro.mecanicoId } : {}),
        ...(filtro.propietarioId ? { moto: { cliente: { usuarioId: filtro.propietarioId } } } : {}),
      },
      include: {
        moto: { select: { placa: true } },
        mecanico: { select: { email: true, nombre: true } },
        lineas: {
          where: { tipo: 'MANO_OBRA', origen: 'PAQUETE' },
          take: 1,
          select: { tipo: true, origen: true, descripcion: true },
        },
      },
      orderBy: { creadaEn: 'asc' },
    });
    return filas.map((f) => ({
      id: f.id,
      numero: f.numero,
      estado: f.estado,
      placa: f.moto.placa,
      servicio: servicioDe(f),
      mecanico: f.mecanico ? (f.mecanico.nombre ?? f.mecanico.email) : null,
      actualizadaEn: f.actualizadaEn.toISOString(),
    }));
  }

  async entregadas(filtro: {
    desde: Date;
    hasta: Date;
    placa?: string | undefined;
    pagina: number;
  }): Promise<Pagina<OrdenEntregada>> {
    const placa = filtro.placa?.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    const where: Prisma.OrdenWhereInput = {
      estado: 'ENTREGADA',
      entregadaEn: { gte: filtro.desde, lt: filtro.hasta },
      ...(placa ? { moto: { placa: { contains: placa } } } : {}),
    };
    const total = await this.prisma.orden.count({ where });
    const ordenes = await this.prisma.orden.findMany({
      where,
      include: {
        moto: { select: { placa: true } },
        mecanico: { select: { email: true, nombre: true } },
        lineas: {
          select: {
            tipo: true,
            origen: true,
            descripcion: true,
            cantidad: true,
            precioUnitario: true,
          },
        },
      },
      orderBy: [{ entregadaEn: 'desc' }, { id: 'desc' }],
      ...tramo(filtro.pagina),
    });
    const filas = ordenes.map((f) => ({
      id: f.id,
      numero: f.numero,
      estado: f.estado,
      placa: f.moto.placa,
      servicio: servicioDe(f),
      mecanico: f.mecanico ? (f.mecanico.nombre ?? f.mecanico.email) : null,
      actualizadaEn: f.actualizadaEn.toISOString(),
      entregadaEn: (f.entregadaEn ?? f.actualizadaEn).toISOString(),
      total: f.lineas.reduce((suma, l) => suma + Number(l.cantidad) * Number(l.precioUnitario), 0),
    }));
    return paginaCon(filas, filtro.pagina, total);
  }

  async archivo(id: string, cual: 'firma' | number): Promise<string | null> {
    if (cual === 'firma') {
      const fila = await this.prisma.orden.findUnique({
        where: { id },
        select: { firmaIngresoKey: true },
      });
      return fila?.firmaIngresoKey ?? null;
    }
    const punto = await this.prisma.checklistIngreso.findFirst({
      where: { ordenId: id, posicion: cual },
      select: { fotoKey: true },
    });
    return punto?.fotoKey ?? null;
  }
}
