import { Injectable } from '@nestjs/common';
import { Result } from '../../../shared/domain/index.js';
import { PrismaPlataforma } from '../../../shared/infrastructure/prisma/prisma-plataforma.service.js';
import type {
  AltaCreada,
  AltaTalleres,
  EntradaAltaTaller,
  ErrorAltaTaller,
} from '../domain/puertos.js';

/** Deshace la transacción y lleva el motivo hasta el caso de uso. */
class AltaCancelada extends Error {
  constructor(readonly motivo: ErrorAltaTaller) {
    super(motivo);
  }
}

@Injectable()
export class PrismaAltaTalleres implements AltaTalleres {
  constructor(private readonly prisma: PrismaPlataforma) {}

  async existeSlug(slug: string): Promise<boolean> {
    return (await this.prisma.taller.count({ where: { slug } })) > 0;
  }

  async crear(entrada: EntradaAltaTaller): Promise<Result<AltaCreada, ErrorAltaTaller>> {
    try {
      return Result.ok(await this.prisma.$transaction((tx) => this.transaccion(tx, entrada)));
    } catch (error) {
      if (error instanceof AltaCancelada) return Result.fail(error.motivo);
      throw error;
    }
  }

  private async transaccion(
    tx: Parameters<Parameters<PrismaPlataforma['$transaction']>[0]>[0],
    entrada: EntradaAltaTaller,
  ): Promise<AltaCreada> {
    // Gastar el registro primero: dos confirmaciones a la vez se serializan en esta fila
    // y la segunda ya no la encuentra.
    const { count } = await tx.registroPendiente.deleteMany({ where: { id: entrada.registroId } });
    if (count !== 1) throw new AltaCancelada('REGISTRO_USADO');

    const [taller] = await tx.taller.createManyAndReturn({
      data: {
        slug: entrada.slug,
        nombre: entrada.nombreTaller,
        plan: entrada.plan,
        estado: 'PRUEBA',
        pruebaHasta: entrada.pruebaHasta,
      },
      select: { id: true },
      skipDuplicates: true,
    });
    if (!taller) throw new AltaCancelada('SLUG_NO_DISPONIBLE');

    const { count: nueva } = await tx.usuario.createMany({
      data: {
        email: entrada.email,
        hashPassword: entrada.hashPassword,
        nombre: entrada.nombreAdmin,
      },
      skipDuplicates: true,
    });
    const usuario = await tx.usuario.findUniqueOrThrow({
      where: { email: entrada.email },
      select: { id: true, activo: true, superadmin: true },
    });
    if (!usuario.activo || usuario.superadmin) throw new AltaCancelada('CUENTA_NO_APTA');

    await tx.configuracionTaller.create({
      data: {
        tallerId: taller.id,
        nombre: entrada.nombreTaller,
        nit: entrada.nit,
        vehiculos: entrada.vehiculos,
        correoContacto: entrada.email,
        whatsapp: entrada.whatsapp,
      },
    });
    await tx.membresia.create({
      data: { tallerId: taller.id, usuarioId: usuario.id, rol: 'ADMIN' },
    });
    return { tallerId: taller.id, usuarioId: usuario.id, claveExistente: nueva === 0 };
  }
}
