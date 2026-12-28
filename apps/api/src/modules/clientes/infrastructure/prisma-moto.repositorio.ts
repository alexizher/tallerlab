import { promedioDeVisitas } from '../../../shared/infrastructure/promedio-visitas.js';
import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client.js';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import type { DatosMoto } from '../domain/datos-moto.js';
import type { MotoVista } from '../domain/moto.js';
import { PlacaDuplicadaError, type MotoRepositorio } from '../domain/puertos.js';
import { ContextoTaller } from '../../../shared/infrastructure/taller/contexto-taller.js';

const CAMPOS = {
  id: true,
  placa: true,
  marca: true,
  modelo: true,
  anio: true,
  motor: true,
  cilindraje: true,
  kmActual: true,
  kmDiario: true,
  venceSoat: true,
  venceTecnomecanica: true,
  clienteId: true,
  cliente: { select: { usuarioId: true } },
} as const;

type Fila = Prisma.MotoGetPayload<{ select: typeof CAMPOS }>;

const aDia = (fecha: Date | null): string | null => fecha?.toISOString().slice(0, 10) ?? null;

function aVista({ cliente, kmDiario, venceSoat, venceTecnomecanica, ...moto }: Fila): MotoVista {
  return {
    ...moto,
    kmDiario: kmDiario === null ? null : Number(kmDiario),
    venceSoat: aDia(venceSoat),
    venceTecnomecanica: aDia(venceTecnomecanica),
    propietarioId: cliente.usuarioId,
  };
}

/** Las fechas llegan como AAAA-MM-DD; la base guarda Date. Un campo ausente no se toca. */
const aFecha = (dia: string | null): Date | null => (dia === null ? null : new Date(dia));

function camposMantenimiento(datos: Partial<DatosMoto>) {
  return {
    ...(datos.kmDiario !== undefined ? { kmDiario: datos.kmDiario } : {}),
    ...(datos.venceSoat !== undefined ? { venceSoat: aFecha(datos.venceSoat) } : {}),
    ...(datos.venceTecnomecanica !== undefined
      ? { venceTecnomecanica: aFecha(datos.venceTecnomecanica) }
      : {}),
  };
}

@Injectable()
export class PrismaMotoRepositorio implements MotoRepositorio {
  constructor(@Inject(PrismaTaller) private readonly prisma: PrismaTaller) {}

  async buscarPorId(id: string): Promise<MotoVista | null> {
    const fila = await this.prisma.moto.findUnique({ where: { id }, select: CAMPOS });
    return fila && aVista(fila);
  }

  async listarPorCliente(clienteId: string): Promise<readonly MotoVista[]> {
    const filas = await this.prisma.moto.findMany({
      where: { clienteId },
      select: CAMPOS,
      orderBy: { placa: 'asc' },
    });
    return filas.map(aVista);
  }

  async buscarPorPlaca(placa: string): Promise<(MotoVista & { cliente: string }) | null> {
    const tallerId = ContextoTaller.actual();
    const fila = await this.prisma.moto.findUnique({
      where: { tallerId_placa: { tallerId, placa } },
      select: { ...CAMPOS, cliente: { select: { usuarioId: true, nombre: true } } },
    });
    return fila && { ...aVista(fila), cliente: fila.cliente.nombre };
  }

  async existePlaca(placa: string): Promise<boolean> {
    const tallerId = ContextoTaller.actual();
    return (await this.prisma.moto.count({ where: { tallerId, placa } })) > 0;
  }

  async crear(
    datos: DatosMoto & { clienteId: string; placa: string; kmActualEn: Date },
  ): Promise<MotoVista> {
    try {
      return aVista(
        await this.prisma.moto.create({
          data: {
            tallerId: ContextoTaller.actual(),
            clienteId: datos.clienteId,
            placa: datos.placa,
            marca: datos.marca,
            modelo: datos.modelo,
            anio: datos.anio,
            motor: datos.motor ?? null,
            cilindraje: datos.cilindraje,
            kmActual: datos.kmActual,
            kmActualEn: datos.kmActualEn,
            ...camposMantenimiento(datos),
          },
          select: CAMPOS,
        }),
      );
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new PlacaDuplicadaError();
      }
      throw error;
    }
  }

  async actualizar(
    id: string,
    cambios: Partial<DatosMoto> & { kmActualEn?: Date },
  ): Promise<MotoVista> {
    const medido = await promedioDeVisitas(this.prisma, id);
    const { kmDiario: _k, venceSoat: _s, venceTecnomecanica: _t, motor, ...basicos } = cambios;
    return aVista(
      await this.prisma.moto.update({
        where: { id },
        data: {
          ...basicos,
          ...(motor !== undefined ? { motor } : {}),
          ...camposMantenimiento(cambios),
          ...(medido !== null ? { kmDiario: medido } : {}),
        },
        select: CAMPOS,
      }),
    );
  }

  async tieneHistorial(id: string): Promise<boolean> {
    const [ordenes, reservas, cotizaciones] = await Promise.all([
      this.prisma.orden.count({ where: { motoId: id } }),
      this.prisma.reserva.count({ where: { motoId: id } }),
      this.prisma.cotizacion.count({ where: { motoId: id } }),
    ]);
    return ordenes + reservas + cotizaciones > 0;
  }

  async cambiarDueno(id: string, clienteId: string): Promise<MotoVista> {
    return aVista(
      await this.prisma.moto.update({
        where: { id },
        data: { clienteId, enlaceHash: null, enlaceVenceEn: null },
        select: CAMPOS,
      }),
    );
  }

  async eliminar(id: string): Promise<void> {
    await this.prisma.moto.delete({ where: { id } });
  }
}
