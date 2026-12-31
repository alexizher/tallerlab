import { procedenciaDe, PROCEDENCIA_REPUESTO, unidadVida } from '@tallerlab/contracts';
import { diasVida } from '../../../shared/domain/vida-instalada.js';
import { REGRESO_ABIERTO } from '../../../shared/infrastructure/regreso-abierto.js';
import { nombreInstalado } from '../../../shared/infrastructure/nombre-instalado.js';
import { Inject, Injectable } from '@nestjs/common';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import { OutboxWriter } from '../../../shared/outbox/index.js';
import { AvisoProgramado } from '../domain/eventos.js';
import type { AvisoNuevo, MantenimientoRepositorio, MotoARevisar } from '../domain/puertos.js';
import { ContextoTaller } from '../../../shared/infrastructure/taller/contexto-taller.js';

const dia = (fecha: Date | null): string | null => fecha?.toISOString().slice(0, 10) ?? null;

@Injectable()
export class PrismaMantenimiento implements MantenimientoRepositorio {
  constructor(
    @Inject(PrismaTaller) private readonly prisma: PrismaTaller,
    private readonly outbox: OutboxWriter,
  ) {}

  async motosARevisar(kmAntesDe: Date): Promise<MotoARevisar[]> {
    const vigente = {
      reemplazadoEn: null,
      OR: [{ vidaKm: { not: null } }, { vidaDias: { not: null } }],
    };
    const filas = await this.prisma.moto.findMany({
      where: {
        cliente: { borradoAtendidoEn: null },
        OR: [
          { instalados: { some: vigente } },
          { ordenes: { some: { estado: 'ENTREGADA', lineas: { some: REGRESO_ABIERTO } } } },
          { venceSoat: { not: null } },
          { venceTecnomecanica: { not: null } },
          { kmActualEn: { lte: kmAntesDe } },
        ],
      },
      select: {
        id: true,
        kmActual: true,
        kmActualEn: true,
        kmDiario: true,
        venceSoat: true,
        venceTecnomecanica: true,
        instalados: {
          where: vigente,
          select: {
            id: true,
            vidaKm: true,
            vidaDias: true,
            kmInstalacion: true,
            descripcion: true,
            procedencia: true,
            repuestoId: true,
            instaladoEn: true,
            repuesto: { select: { nombre: true } },
          },
        },
        ordenes: {
          where: { estado: 'ENTREGADA', lineas: { some: REGRESO_ABIERTO } },
          select: { kmIngreso: true, entregadaEn: true, lineas: { where: REGRESO_ABIERTO } },
        },
      },
    });
    return filas.map((m) => ({
      id: m.id,
      kmActual: m.kmActual,
      kmActualEn: m.kmActualEn,
      kmDiario: m.kmDiario === null ? null : Number(m.kmDiario),
      venceSoat: dia(m.venceSoat),
      venceTecnomecanica: dia(m.venceTecnomecanica),
      instalados: m.instalados.map((i) => ({
        id: i.id,
        kmInstalacion: i.kmInstalacion,
        instaladoEn: i.instaladoEn,
        repuesto: `${nombreInstalado(i.descripcion, i.repuesto?.nombre)} (${PROCEDENCIA_REPUESTO[procedenciaDe(i)]})`,
        vidaKm: i.vidaKm,
        vidaDias: i.vidaDias,
      })),
      regresos: m.ordenes.flatMap(({ kmIngreso, entregadaEn, lineas }) =>
        entregadaEn === null
          ? []
          : lineas.map((l) => ({
              id: l.id,
              servicio: l.descripcion,
              sinCosto: l.regresoSinCosto,
              kmInstalacion: kmIngreso,
              instaladoEn: entregadaEn,
              vidaKm: l.vidaKm,
              vidaDias: diasVida(entregadaEn, l.vidaTiempo, unidadVida.parse(l.vidaUnidad)),
            })),
      ),
    }));
  }

  async ultimosAvisos(motoIds: readonly string[]): Promise<Map<string, Date>> {
    const filas = await this.prisma.avisoMantenimiento.groupBy({
      by: ['clave'],
      where: { motoId: { in: [...motoIds] } },
      _max: { enviadoEn: true },
    });
    return new Map(
      filas.flatMap((f) => (f._max.enviadoEn ? [[f.clave, f._max.enviadoEn] as const] : [])),
    );
  }

  async registrar(avisos: readonly AvisoNuevo[], en: Date): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const tallerId = ContextoTaller.actual();
      await tx.avisoMantenimiento.createMany({
        data: avisos.map((a) => ({ tallerId, motoId: a.motoId, clave: a.clave, enviadoEn: en })),
      });
      await this.outbox.append(
        tx,
        avisos.map(
          (a) =>
            new AvisoProgramado(
              a.motoId,
              { motoId: a.motoId, tipo: a.tipo, detalle: a.detalle, dias: a.dias },
              en,
            ),
        ),
      );
    });
  }
}
