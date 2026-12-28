import { Inject, Injectable } from '@nestjs/common';
import { quitarTelegram } from '../../../shared/infrastructure/prisma/prisma-telegram.js';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import type { SolicitudBorradoFila, SolicitudesBorradoRepositorio } from '../domain/puertos.js';

/** Nombre que queda en las órdenes y pagos del cliente después del borrado. */
export const NOMBRE_ANONIMO = 'Cliente con datos borrados';

@Injectable()
export class PrismaSolicitudesBorrado implements SolicitudesBorradoRepositorio {
  constructor(@Inject(PrismaTaller) private readonly prisma: PrismaTaller) {}

  async pendientes(): Promise<SolicitudBorradoFila[]> {
    const filas = await this.prisma.cliente.findMany({
      where: { borradoSolicitadoEn: { not: null }, borradoAtendidoEn: null },
      select: {
        id: true,
        nombre: true,
        telefonoCifrado: true,
        borradoSolicitadoEn: true,
        usuario: { select: { email: true } },
        motos: { select: { placa: true }, orderBy: { placa: 'asc' } },
      },
      orderBy: { borradoSolicitadoEn: 'asc' },
    });
    return filas.map((f) => ({
      clienteId: f.id,
      nombre: f.nombre,
      email: f.usuario.email,
      telefonoCifrado: f.telefonoCifrado,
      placas: f.motos.map((m) => m.placa),
      solicitadoEn: f.borradoSolicitadoEn as Date,
    }));
  }

  async anonimizar(clienteId: string, adminId: string, en: Date): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const cliente = await tx.cliente.findFirst({
        where: { id: clienteId, borradoSolicitadoEn: { not: null }, borradoAtendidoEn: null },
        select: { usuarioId: true },
      });
      if (!cliente) return false;
      const { usuarioId } = cliente;
      await tx.cliente.update({
        where: { id: clienteId },
        data: {
          nombre: NOMBRE_ANONIMO,
          documentoCifrado: null,
          telefonoCifrado: null,
          telefonoBusqueda: null,
          ultimoMensajeWhatsappEn: null,
          avisoPush: false,
          avisoCorreo: false,
          avisoWhatsapp: false,
          borradoAtendidoEn: en,
        },
      });
      await tx.usuario.update({
        where: { id: usuarioId },
        data: {
          email: null,
          hashPassword: null,
          activo: false,
          ...quitarTelegram(),
        },
      });
      await tx.moto.updateMany({
        where: { clienteId },
        data: { enlaceHash: null, enlaceVenceEn: null },
      });
      await tx.refreshToken.deleteMany({ where: { usuarioId } });
      await tx.suscripcionPush.deleteMany({ where: { usuarioId } });
      await tx.codigoOtp.deleteMany({ where: { usuarioId } });
      // Los avisos guardados repiten placa, montos y fechas del cliente: se borran.
      await tx.notificacion.deleteMany({ where: { usuarioId } });
      await tx.avisoCliente.deleteMany({ where: { usuarioId } });
      // Igual los eventos ya procesados de sus motos y órdenes. Las órdenes, pagos y
      // repuestos se conservan sin nombre: son soporte contable y de garantía.
      const motos = await tx.moto.findMany({ where: { clienteId }, select: { id: true } });
      const ordenes = await tx.orden.findMany({
        where: { motoId: { in: motos.map((m) => m.id) } },
        select: { id: true },
      });
      await tx.outbox.deleteMany({
        where: {
          procesadoEn: { not: null },
          agregadoId: { in: [...motos, ...ordenes].map((f) => f.id) },
        },
      });
      await tx.auditoria.create({
        data: {
          usuarioId: adminId,
          accion: 'BORRAR_DATOS_CLIENTE',
          entidad: 'cliente',
          entidadId: clienteId,
        },
      });
      return true;
    });
  }
}
