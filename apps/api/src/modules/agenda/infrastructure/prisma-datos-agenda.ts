import { Inject, Injectable } from '@nestjs/common';
import { horario, type Horario } from '@tallerlab/contracts';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import type { DatosAgenda } from '../domain/puertos.js';

/** Lecturas que la agenda necesita de configuración y clientes. Solo lectura. */
@Injectable()
export class PrismaDatosAgenda implements DatosAgenda {
  constructor(@Inject(PrismaTaller) private readonly prisma: PrismaTaller) {}

  async horario(): Promise<Horario | null> {
    const fila = await this.prisma.configuracionTaller.findFirst({ select: { horario: true } });
    const leido = horario.safeParse(fila?.horario);
    return leido.success ? leido.data : null;
  }

  paquete(id: string) {
    return this.prisma.paqueteServicio.findUnique({
      where: { id },
      select: { minutosEstimados: true, activo: true },
    });
  }

  async bahiasActivas(): Promise<string[]> {
    const filas = await this.prisma.bahia.findMany({
      where: { activa: true },
      select: { id: true },
      orderBy: { nombre: 'asc' },
    });
    return filas.map((b) => b.id);
  }

  async diasBloqueados(desde: string, hasta: string): Promise<ReadonlyMap<string, string>> {
    const filas = await this.prisma.diaCerrado.findMany({
      where: { fecha: { gte: new Date(desde), lte: new Date(hasta) } },
    });
    return new Map(filas.map((f) => [f.fecha.toISOString().slice(0, 10), f.motivo]));
  }

  async moto(id: string): Promise<{ propietarioId: string } | null> {
    const fila = await this.prisma.moto.findUnique({
      where: { id },
      select: { cliente: { select: { usuarioId: true } } },
    });
    return fila && { propietarioId: fila.cliente.usuarioId };
  }
}
