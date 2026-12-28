import { Inject, Injectable } from '@nestjs/common';
import { origenReserva, tipoMotor } from '@tallerlab/contracts';
import { z } from 'zod';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import { ContextoTaller } from '../../../shared/infrastructure/taller/contexto-taller.js';
import type { DatosSolicitudInvitado, SolicitudesInvitado } from '../domain/puertos.js';

const esquemaDatos = z.object({
  nombre: z.string(),
  email: z.string(),
  telefonoCifrado: z.string().nullable(),
  placa: z.string(),
  marca: z.string(),
  modelo: z.string(),
  anio: z.number().int().nullable(),
  /** Las solicitudes hechas antes de existir este dato no lo traen. */
  motor: tipoMotor.nullable().default(null),
  cilindraje: z.number().int().nullable(),
  kmActual: z.number().int(),
  paqueteId: z.string().nullable(),
  motivo: z.string().nullable(),
  inicio: z.string(),
  /** Igual: las solicitudes anteriores a este dato no lo traen. */
  origen: origenReserva.default('WEB'),
});

@Injectable()
export class PrismaSolicitudesInvitado implements SolicitudesInvitado {
  constructor(@Inject(PrismaTaller) private readonly prisma: PrismaTaller) {}

  contarDesde(email: string, desde: Date): Promise<number> {
    return this.prisma.solicitudInvitado.count({
      where: { tallerId: ContextoTaller.actual(), email, creadaEn: { gte: desde } },
    });
  }

  async crear({
    datos,
    ...solicitud
  }: {
    email: string;
    hashToken: string;
    datos: DatosSolicitudInvitado;
    creadaEn: Date;
    expiraEn: Date;
  }): Promise<void> {
    await this.prisma.solicitudInvitado.create({
      data: { tallerId: ContextoTaller.actual(), ...solicitud, datos: { ...datos } },
    });
  }

  async reclamar(hashToken: string, ahora: Date): Promise<DatosSolicitudInvitado | null> {
    const tallerId = ContextoTaller.actual();
    // Una sola sentencia: dos clics al mismo tiempo no pueden reclamarla los dos.
    const { count } = await this.prisma.solicitudInvitado.updateMany({
      where: { tallerId, hashToken, usadaEn: null, expiraEn: { gt: ahora } },
      data: { usadaEn: ahora },
    });
    if (count === 0) return null;
    const fila = await this.prisma.solicitudInvitado.findUniqueOrThrow({
      where: { hashToken },
      select: { datos: true },
    });
    return esquemaDatos.parse(fila.datos);
  }

  async purgar(antes: Date): Promise<void> {
    await this.prisma.solicitudInvitado.deleteMany({
      where: { tallerId: ContextoTaller.actual(), expiraEn: { lt: antes } },
    });
  }
}
