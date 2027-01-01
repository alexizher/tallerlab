import { procedenciaDe } from '@tallerlab/contracts';
import { Inject, Injectable } from '@nestjs/common';
import { type ReciboOrden, unidadVida } from '@tallerlab/contracts';
import { cuandoVuelve, proximoCambio } from '../../../shared/domain/vida-instalada.js';
import { nombreInstalado } from '../../../shared/infrastructure/nombre-instalado.js';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import type { ReciboRepositorio } from '../domain/puertos.js';

/** Igual que el nombre inicial de configuración. */
const NOMBRE_INICIAL = 'Mi taller';

const nombreDe = (u: { nombre: string | null; email: string | null }): string =>
  u.nombre ?? u.email ?? 'Sin nombre';

const dia = (fecha: Date | null): string | null => fecha?.toISOString().slice(0, 10) ?? null;

/** Arma el recibo al leer: no guarda nada que no esté ya en la orden. */
@Injectable()
export class PrismaRecibo implements ReciboRepositorio {
  constructor(@Inject(PrismaTaller) private readonly prisma: PrismaTaller) {}

  async armar(ordenId: string): Promise<ReciboOrden | null> {
    const orden = await this.prisma.orden.findUnique({
      where: { id: ordenId },
      select: {
        numero: true,
        kmIngreso: true,
        entregadaEn: true,
        total: true,
        moto: { select: { placa: true, marca: true, modelo: true, kmDiario: true } },
        lineas: { orderBy: [{ tipo: 'asc' }, { id: 'asc' }] },
        pagos: {
          orderBy: { registradoEn: 'asc' },
          include: { usuario: { select: { nombre: true, email: true } } },
        },
        historial: {
          where: { a: 'ENTREGADA' },
          orderBy: { en: 'desc' },
          take: 1,
        },
      },
    });
    if (!orden?.entregadaEn) return null;
    const entrego = orden.historial[0]?.usuarioId;
    const [config, quienEntrego, instalados] = await Promise.all([
      this.prisma.configuracionTaller.findFirst({
        select: { nombre: true, nit: true, razonSocial: true, direccion: true, whatsapp: true },
      }),
      entrego
        ? this.prisma.usuario.findUnique({
            where: { id: entrego },
            select: { nombre: true, email: true },
          })
        : null,
      this.prisma.repuestoInstalado.findMany({
        where: { ordenId },
        orderBy: { id: 'asc' },
        include: { repuesto: { select: { nombre: true } } },
      }),
    ]);
    const kmDiario = orden.moto.kmDiario === null ? null : Number(orden.moto.kmDiario);
    return {
      taller: {
        nombre: config?.nombre ?? NOMBRE_INICIAL,
        nit: config?.nit ?? null,
        razonSocial: config?.razonSocial ?? null,
        direccion: config?.direccion ?? null,
        whatsapp: config?.whatsapp ?? null,
      },
      ordenNumero: orden.numero,
      entregadaEn: orden.entregadaEn.toISOString(),
      placa: orden.moto.placa,
      marca: orden.moto.marca,
      modelo: orden.moto.modelo,
      kmIngreso: orden.kmIngreso,
      lineas: orden.lineas.map((l) => ({
        tipo: l.tipo,
        descripcion: l.descripcion,
        cantidad: Number(l.cantidad),
        precioUnitario: Number(l.precioUnitario),
      })),
      total: Number(orden.total),
      pagos: orden.pagos.map((p) => ({
        tipo: p.tipo,
        metodo: p.metodo,
        valor: Number(p.valor),
        registradoEn: p.registradoEn.toISOString(),
        recibidoPor: nombreDe(p.usuario),
        conComprobante: p.comprobanteKey !== null,
        referencia: p.referencia,
      })),
      entregadoPor: quienEntrego ? nombreDe(quienEntrego) : null,
      repuestos: instalados.map((i) => ({
        descripcion: nombreInstalado(i.descripcion, i.repuesto?.nombre),
        garantiaHasta: dia(i.garantiaHasta),
        procedencia: procedenciaDe(i),
        marca: i.marca,
        proximoCambio: proximoCambio(
          { ...i, vidaUnidad: unidadVida.parse(i.vidaUnidad) },
          kmDiario,
        ),
      })),
      regresos: orden.lineas.flatMap((l) =>
        l.tipo === 'MANO_OBRA'
          ? (cuandoVuelve(
              l.descripcion,
              {
                ...l,
                kmInstalacion: orden.kmIngreso,
                vidaUnidad: unidadVida.parse(l.vidaUnidad),
              },
              l.regresoSinCosto,
            ) ?? [])
          : [],
      ),
    };
  }
}
