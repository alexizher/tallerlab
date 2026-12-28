import { Injectable } from '@nestjs/common';
import { PrismaPlataforma } from '../prisma/prisma-plataforma.service.js';

/**
 * Ids de los talleres que operan (en prueba o activos), para los procesos que no nacen de un subdominio (webhooks
 * de plataforma, tareas programadas) y recorren cada taller dentro de su contexto.
 */
@Injectable()
export class ListarTalleres {
  constructor(private readonly prisma: PrismaPlataforma) {}

  async ids(): Promise<string[]> {
    const filas = await this.prisma.taller.findMany({
      where: { estado: { in: ['PRUEBA', 'ACTIVO'] } },
      select: { id: true },
    });
    return filas.map((f) => f.id);
  }
}
