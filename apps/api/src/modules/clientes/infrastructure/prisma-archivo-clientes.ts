import { Inject, Injectable } from '@nestjs/common';
import { PrismaPlataforma } from '../../../shared/infrastructure/prisma/prisma-plataforma.service.js';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import { ContextoTaller } from '../../../shared/infrastructure/taller/contexto-taller.js';
import type { ArchivoClientesRepositorio } from '../domain/puertos.js';

@Injectable()
export class PrismaArchivoClientes implements ArchivoClientesRepositorio {
  constructor(
    @Inject(PrismaTaller) private readonly prisma: PrismaTaller,
    private readonly plataforma: PrismaPlataforma,
  ) {}

  archivar(clienteId: string, archivado: boolean, adminId: string): Promise<boolean> {
    const tallerId = ContextoTaller.actual();
    return this.prisma.$transaction(async (tx) => {
      const where = { id: clienteId, tallerId };
      const { count } = await tx.cliente.updateMany({
        where: { ...where, archivadoEn: archivado ? null : { not: null } },
        data: { archivadoEn: archivado ? new Date() : null },
      });
      if (count === 0) return (await tx.cliente.count({ where })) > 0;
      await tx.auditoria.create({
        data: {
          tallerId,
          usuarioId: adminId,
          accion: archivado ? 'ARCHIVAR_CLIENTE' : 'MOSTRAR_CLIENTE',
          entidad: 'cliente',
          entidadId: clienteId,
        },
      });
      return true;
    });
  }

  eliminar(clienteId: string, adminId: string): ReturnType<ArchivoClientesRepositorio['eliminar']> {
    const tallerId = ContextoTaller.actual();
    // La cuenta es de plataforma. El filtro del taller limita la ficha que puede borrar
    // el actor; las consultas globales solo comprueban si la cuenta aún está en uso.
    return this.plataforma.$transaction(async (tx) => {
      const [fila] = await tx.$queryRaw<{ usuarioId: string }[]>`
        SELECT u.id AS "usuarioId"
        FROM cliente c JOIN usuario u ON u.id = c.usuario_id
        WHERE c.id = ${clienteId}::uuid AND c.taller_id = ${tallerId}::uuid
        FOR UPDATE OF c, u`;
      if (!fila) return 'NO_EXISTE';
      const { usuarioId } = fila;
      const usuario = await tx.usuario.findUniqueOrThrow({
        where: { id: usuarioId },
        select: {
          superadmin: true,
          _count: {
            select: {
              membresias: true,
              clientes: { where: { tallerId: { not: tallerId } } },
              refreshTokens: { where: { tallerId: { not: tallerId } } },
              notificaciones: { where: { tallerId: { not: tallerId } } },
              auditoria: { where: { tallerId: { not: tallerId } } },
              ordenes: true,
              movimientos: true,
              pagos: true,
            },
          },
        },
      });
      const { membresias, ...otrosUsos } = usuario._count;
      if (usuario.superadmin || membresias > 0) return 'ES_PERSONAL';
      if (await tx.moto.count({ where: { clienteId, tallerId } })) return 'TIENE_MOTOS';
      if (await tx.cotizacion.count({ where: { clienteId, tallerId } }))
        return 'TIENE_COTIZACIONES';

      await tx.cliente.delete({ where: { id: clienteId, tallerId } });
      await tx.refreshToken.deleteMany({ where: { usuarioId, tallerId } });
      await tx.notificacion.deleteMany({ where: { usuarioId, tallerId } });
      if (Object.values(otrosUsos).every((cantidad) => cantidad === 0)) {
        await tx.codigoOtp.deleteMany({ where: { usuarioId } });
        await tx.suscripcionPush.deleteMany({ where: { usuarioId } });
        await tx.usuario.delete({ where: { id: usuarioId } });
      }
      await tx.auditoria.create({
        data: {
          tallerId,
          usuarioId: adminId,
          accion: 'ELIMINAR_CLIENTE',
          entidad: 'cliente',
          entidadId: clienteId,
        },
      });
      return 'OK';
    });
  }
}
