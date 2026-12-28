import { Inject, Injectable } from '@nestjs/common';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import type { AvisosVista, ClienteVista } from '../domain/cliente.js';
import type { ClienteRepositorio } from '../domain/puertos.js';
import { quitarTelegram } from '../../../shared/infrastructure/prisma/prisma-telegram.js';
import { ContextoTaller } from '../../../shared/infrastructure/taller/contexto-taller.js';

const CAMPOS = {
  id: true,
  usuarioId: true,
  nombre: true,
  telefonoCifrado: true,
  documentoCifrado: true,
  aceptaTratamientoDatosEn: true,
  avisoPush: true,
  avisoCorreo: true,
  avisoWhatsapp: true,
  borradoSolicitadoEn: true,
  usuario: { select: { email: true } },
} as const;

interface FilaCliente {
  id: string;
  usuarioId: string;
  nombre: string;
  telefonoCifrado: string | null;
  documentoCifrado: string | null;
  aceptaTratamientoDatosEn: Date;
  avisoPush: boolean;
  avisoCorreo: boolean;
  avisoWhatsapp: boolean;
  borradoSolicitadoEn: Date | null;
  usuario: { email: string | null };
}

function aVista(f: FilaCliente): ClienteVista {
  return {
    id: f.id,
    usuarioId: f.usuarioId,
    email: f.usuario.email,
    nombre: f.nombre,
    telefonoCifrado: f.telefonoCifrado,
    documentoCifrado: f.documentoCifrado,
    aceptaTratamientoEn: f.aceptaTratamientoDatosEn,
    avisos: { push: f.avisoPush, correo: f.avisoCorreo, whatsapp: f.avisoWhatsapp },
    borradoSolicitadoEn: f.borradoSolicitadoEn,
  };
}

@Injectable()
export class PrismaClienteRepositorio implements ClienteRepositorio {
  constructor(@Inject(PrismaTaller) private readonly prisma: PrismaTaller) {}

  async buscarPorUsuario(usuarioId: string): Promise<ClienteVista | null> {
    const tallerId = ContextoTaller.actual();
    const fila = await this.prisma.cliente.findUnique({
      where: { tallerId_usuarioId: { tallerId, usuarioId } },
      select: CAMPOS,
    });
    return fila && aVista(fila);
  }

  async buscarPorId(id: string): Promise<ClienteVista | null> {
    const tallerId = ContextoTaller.actual();
    const fila = await this.prisma.cliente.findFirst({ where: { id, tallerId }, select: CAMPOS });
    return fila && aVista(fila);
  }

  async existeEmail(email: string): Promise<boolean> {
    const tallerId = ContextoTaller.actual();
    // La cuenta de soporte no se enlaza como cliente: cuenta como correo ya registrado.
    const vinculado = {
      OR: [
        { superadmin: true },
        { clientes: { some: { tallerId } } },
        { membresias: { some: { tallerId } } },
      ],
    };
    return (await this.prisma.usuario.count({ where: { email, ...vinculado } })) > 0;
  }

  async existeTelefono(huella: string): Promise<boolean> {
    const tallerId = ContextoTaller.actual();
    return (await this.prisma.cliente.count({ where: { tallerId, telefonoBusqueda: huella } })) > 0;
  }

  async crearConUsuario(datos: {
    email: string | null;
    nombre: string;
    telefonoCifrado: string | null;
    telefonoBusqueda: string | null;
    documentoCifrado: string | null;
    aceptaTratamientoEn: Date;
  }): Promise<ClienteVista> {
    const tallerId = ContextoTaller.actual();
    const ficha = {
      tallerId,
      nombre: datos.nombre,
      telefonoCifrado: datos.telefonoCifrado,
      telefonoBusqueda: datos.telefonoBusqueda,
      documentoCifrado: datos.documentoCifrado,
      aceptaTratamientoDatosEn: datos.aceptaTratamientoEn,
    };
    // Una persona tiene una sola cuenta: si el correo ya existe, solo se suma la ficha del taller.
    const existente = datos.email
      ? await this.prisma.usuario.findUnique({
          where: { email: datos.email },
          select: { id: true },
        })
      : null;
    if (existente) {
      return aVista(
        await this.prisma.cliente.create({
          data: { ...ficha, usuarioId: existente.id },
          select: CAMPOS,
        }),
      );
    }
    const usuario = await this.prisma.usuario.create({
      data: { email: datos.email, clientes: { create: ficha } },
      select: { clientes: { where: { tallerId }, select: CAMPOS } },
    });
    const [cliente] = usuario.clientes;
    if (!cliente) throw new Error('El cliente no quedó creado');
    return aVista(cliente);
  }

  async actualizar(
    id: string,
    cambios: {
      nombre?: string;
      telefonoCifrado?: string;
      telefonoBusqueda?: string;
      documentoCifrado?: string | null;
      email?: string | null;
    },
  ): Promise<ClienteVista> {
    const { email, ...datos } = cambios;
    const usuario = email === undefined ? null : await this.cambioDeCorreo(id, email);
    return aVista(
      await this.prisma.cliente.update({
        where: { id },
        data: { ...datos, ...(usuario ? { usuario: { update: usuario } } : {}) },
        select: CAMPOS,
      }),
    );
  }

  /** Con otro correo, quien entraba con el anterior pierde sesiones, enlaces y avisos. */
  private async cambioDeCorreo(id: string, email: string | null) {
    const actual = await this.prisma.cliente.findUnique({
      where: { id },
      select: { usuario: { select: { email: true } } },
    });
    if (actual?.usuario.email === email) return { email };
    return {
      email,
      ...quitarTelegram(),
      refreshTokens: { deleteMany: {} },
      codigosOtp: { deleteMany: {} },
      enlacesClave: { deleteMany: { usadoEn: null } },
      suscripciones: { deleteMany: {} },
    };
  }

  async idConTelefono(huella: string): Promise<string | null> {
    const tallerId = ContextoTaller.actual();
    const fila = await this.prisma.cliente.findUnique({
      where: { tallerId_telefonoBusqueda: { tallerId, telefonoBusqueda: huella } },
      select: { id: true },
    });
    return fila?.id ?? null;
  }

  async idConEmail(email: string): Promise<string | null> {
    const tallerId = ContextoTaller.actual();
    const fila = await this.prisma.usuario.findUnique({
      where: { email },
      select: { clientes: { where: { tallerId }, select: { id: true } } },
    });
    return fila ? (fila.clientes[0]?.id ?? 'OTRO_USUARIO') : null;
  }

  async cambiarAvisos(id: string, avisos: AvisosVista): Promise<ClienteVista> {
    return aVista(
      await this.prisma.cliente.update({
        where: { id },
        data: {
          avisoPush: avisos.push,
          avisoCorreo: avisos.correo,
          avisoWhatsapp: avisos.whatsapp,
        },
        select: CAMPOS,
      }),
    );
  }

  async solicitarBorrado(id: string, en: Date): Promise<ClienteVista> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.cliente.updateMany({
        where: { id, borradoSolicitadoEn: null },
        data: { borradoSolicitadoEn: en },
      });
      const fila = await tx.cliente.findUniqueOrThrow({ where: { id }, select: CAMPOS });
      if (count > 0) {
        await tx.auditoria.create({
          data: {
            usuarioId: fila.usuarioId,
            accion: 'SOLICITAR_BORRADO_DATOS',
            entidad: 'cliente',
            entidadId: id,
          },
        });
      }
      return aVista(fila);
    });
  }
}
