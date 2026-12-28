import { Inject, Injectable } from '@nestjs/common';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import type { DatosParaRecepcion } from '../domain/puertos.js';

/** Lecturas de motos, reservas y paquetes que necesita la recepción. Solo lectura. */
@Injectable()
export class PrismaDatosRecepcion implements DatosParaRecepcion {
  constructor(@Inject(PrismaTaller) private readonly prisma: PrismaTaller) {}

  moto(id: string) {
    return this.prisma.moto.findUnique({ where: { id }, select: { kmActual: true, motor: true } });
  }

  async reserva(id: string) {
    const fila = await this.prisma.reserva.findUnique({
      where: { id },
      select: { motoId: true, paqueteId: true, estado: true, orden: { select: { id: true } } },
    });
    if (!fila) return null;
    const { orden, ...reserva } = fila;
    return { ...reserva, tieneOrden: orden !== null };
  }

  async paquete(id: string) {
    const fila = await this.prisma.paqueteServicio.findUnique({
      where: { id },
      include: {
        repuestos: { include: { repuesto: { select: { nombre: true, precioVenta: true } } } },
      },
    });
    if (!fila) return null;
    return {
      nombre: fila.nombre,
      activo: fila.activo,
      precioManoObra: Number(fila.precioManoObra),
      repuestos: fila.repuestos.map((r) => ({
        repuestoId: r.repuestoId,
        nombre: r.repuesto.nombre,
        cantidad: Number(r.cantidad),
        precioVenta: Number(r.repuesto.precioVenta),
      })),
    };
  }
}
