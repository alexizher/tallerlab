import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client.js';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import type {
  DatosPaquete,
  PaqueteRepositorio,
  PaqueteVista,
  RepuestoIncluido,
} from '../domain/puertos.js';
import { ContextoTaller } from '../../../shared/infrastructure/taller/contexto-taller.js';

const INCLUIR = {
  repuestos: { include: { repuesto: { select: { nombre: true } } } },
} as const;

type Fila = Prisma.PaqueteServicioGetPayload<{ include: typeof INCLUIR }>;

function aVista(fila: Fila): PaqueteVista {
  return {
    id: fila.id,
    nombre: fila.nombre,
    descripcion: fila.descripcion,
    precioManoObra: Number(fila.precioManoObra),
    minutosEstimados: fila.minutosEstimados,
    kilometraje: fila.kilometraje,
    revisiones: fila.revisiones,
    activo: fila.activo,
    repuestos: fila.repuestos.map((r) => ({
      repuestoId: r.repuestoId,
      cantidad: Number(r.cantidad),
      nombre: r.repuesto.nombre,
    })),
  };
}

function lineas(repuestos: readonly RepuestoIncluido[]) {
  return repuestos.map((r) => ({ repuestoId: r.repuestoId, cantidad: r.cantidad }));
}

@Injectable()
export class PrismaPaqueteRepositorio implements PaqueteRepositorio {
  constructor(@Inject(PrismaTaller) private readonly prisma: PrismaTaller) {}

  async listar(soloActivos: boolean): Promise<PaqueteVista[]> {
    const filas = await this.prisma.paqueteServicio.findMany({
      where: soloActivos ? { activo: true } : {},
      include: INCLUIR,
      orderBy: { nombre: 'asc' },
    });
    return filas.map(aVista);
  }

  async existeNombre(nombre: string, exceptoId?: string): Promise<boolean> {
    const filtroId = exceptoId ? { id: { not: exceptoId } } : {};
    const total = await this.prisma.paqueteServicio.count({
      where: { nombre: { equals: nombre, mode: 'insensitive' }, ...filtroId },
    });
    return total > 0;
  }

  async repuestosExisten(ids: readonly string[]): Promise<boolean> {
    return (await this.prisma.repuesto.count({ where: { id: { in: [...ids] } } })) === ids.length;
  }

  async crear(datos: {
    nombre: string;
    descripcion?: string | undefined;
    precioManoObra: number;
    minutosEstimados: number;
    kilometraje?: number | null | undefined;
    revisiones?: readonly string[] | undefined;
    repuestos: readonly RepuestoIncluido[];
  }): Promise<PaqueteVista> {
    const tallerId = ContextoTaller.actual();
    const fila = await this.prisma.paqueteServicio.create({
      data: {
        tallerId,
        nombre: datos.nombre,
        descripcion: datos.descripcion ?? null,
        precioManoObra: datos.precioManoObra,
        minutosEstimados: datos.minutosEstimados,
        kilometraje: datos.kilometraje ?? null,
        revisiones: [...(datos.revisiones ?? [])],
        repuestos: { create: lineas(datos.repuestos).map((l) => ({ ...l, tallerId })) },
      },
      include: INCLUIR,
    });
    return aVista(fila);
  }

  async actualizar(id: string, cambios: DatosPaquete): Promise<PaqueteVista | null> {
    if (!(await this.prisma.paqueteServicio.findUnique({ where: { id }, select: { id: true } }))) {
      return null;
    }
    const { repuestos, revisiones, ...campos } = cambios;
    const data = {
      ...Object.fromEntries(Object.entries(campos).filter(([, v]) => v !== undefined)),
      ...(revisiones ? { revisiones: [...revisiones] } : {}),
    } as Prisma.PaqueteServicioUpdateInput;
    const fila = await this.prisma.$transaction(async (tx) => {
      if (repuestos) {
        await tx.paqueteRepuesto.deleteMany({ where: { paqueteId: id } });
        const tallerId = ContextoTaller.actual();
        await tx.paqueteRepuesto.createMany({
          data: lineas(repuestos).map((l) => ({ ...l, paqueteId: id, tallerId })),
        });
      }
      return tx.paqueteServicio.update({ where: { id }, data, include: INCLUIR });
    });
    return aVista(fila);
  }
}
