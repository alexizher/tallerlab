import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import type { RegistroAuditoria } from '../domain/auditoria.js';
import { PrismaPlataforma } from './prisma/prisma-plataforma.service.js';
import { ContextoTaller, SinTallerError } from './taller/contexto-taller.js';

/** Taller en curso; null en procesos de plataforma sin taller. */
function tallerEnCurso(): string | null {
  try {
    return ContextoTaller.actual();
  } catch (error) {
    if (error instanceof SinTallerError) return null;
    throw error;
  }
}

@Injectable()
export class PrismaRegistroAuditoria implements RegistroAuditoria {
  constructor(private readonly prisma: PrismaPlataforma) {}

  async registrar(entrada: Parameters<RegistroAuditoria['registrar']>[0]): Promise<void> {
    await this.prisma.auditoria.create({
      data: {
        tallerId: tallerEnCurso(),
        usuarioId: entrada.usuarioId,
        accion: entrada.accion,
        entidad: entrada.entidad,
        entidadId: entrada.entidadId ?? null,
        ...(entrada.datos ? { datos: entrada.datos as Prisma.InputJsonObject } : {}),
        ip: entrada.ip ?? null,
      },
    });
  }
}
