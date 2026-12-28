import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client.js';
import type {
  LimiteIntento,
  ReservaTelegram,
  TelegramCuentas,
} from '../../domain/telegram-cuentas.js';
import { VIGENCIA_ACCESO_SEGUNDOS } from '../auth/token-acceso.js';
import { PrismaPlataforma } from './prisma-plataforma.service.js';

const HORA_MS = 60 * 60_000;
const DIA_MS = 24 * HORA_MS;
const MAX_INTENTOS_CHAT = 5;
const MAX_INTENTOS_CORREO = 3;
const INTERVALO_BOT_MS = 45;
const INTERVALO_CHAT_MS = 1_000;
/** Lo que vive un token de acceso ya emitido, más un minuto de margen. */
const ESPERA_VINCULAR_MS = (VIGENCIA_ACCESO_SEGUNDOS + 60) * 1_000;

const sinVinculo = {
  telegramChatId: null,
  telegramCodigoHash: null,
  telegramCodigoVenceEn: null,
  telegramProximoEnvio: null,
};

/**
 * Quita el Telegram cuando la cuenta cambia de contraseña o de correo, o se borra. Quien
 * tenía acceso antes no puede volver a vincularlo con un token que aún no vence.
 */
export function quitarTelegram() {
  return { ...sinVinculo, telegramBloqueadoHasta: new Date(Date.now() + ESPERA_VINCULAR_MS) };
}

function posterior(en: Date, actualizacion: number): Prisma.UsuarioWhereInput {
  return {
    OR: [
      { telegramCambioEn: null },
      { telegramCambioEn: { lt: en } },
      { telegramCambioEn: en, telegramActualizacion: { lt: actualizacion } },
    ],
  };
}

/** El vínculo pertenece a la cuenta de plataforma; el webhook autenticado no trae taller. */
@Injectable()
export class PrismaTelegram implements TelegramCuentas {
  constructor(private readonly prisma: PrismaPlataforma) {}

  async estaVinculada(usuarioId: string): Promise<boolean> {
    return Boolean(
      await this.prisma.usuario.count({
        where: { id: usuarioId, activo: true, telegramChatId: { not: null } },
      }),
    );
  }

  async guardarCodigo(usuarioId: string, hash: string, venceEn: Date): Promise<boolean> {
    const { count } = await this.prisma.usuario.updateMany({
      where: {
        id: usuarioId,
        activo: true,
        OR: [{ telegramBloqueadoHasta: null }, { telegramBloqueadoHasta: { lte: new Date() } }],
      },
      data: { telegramCodigoHash: hash, telegramCodigoVenceEn: venceEn },
    });
    return count === 1;
  }

  async registrarIntento(
    chatHuella: string,
    correoHuella: string,
    ahora: Date,
  ): Promise<LimiteIntento> {
    const creadoEn = { gt: new Date(ahora.getTime() - HORA_MS) };
    return this.prisma.$transaction(async (tx) => {
      // Dos solicitudes a la vez del mismo chat o para el mismo correo se cuentan en orden.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${chatHuella}, 0))`;
      // Lo que rechaza el límite del chat no se anota: no gasta el cupo de un correo ajeno.
      if (
        (await tx.telegramIntento.count({ where: { chatHuella, creadoEn } })) >= MAX_INTENTOS_CHAT
      )
        return 'CHAT';
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${correoHuella}, 1))`;
      const delCorreo = await tx.telegramIntento.count({ where: { correoHuella, creadoEn } });
      await tx.telegramIntento.deleteMany({
        where: { creadoEn: { lt: new Date(ahora.getTime() - DIA_MS) } },
      });
      await tx.telegramIntento.create({ data: { chatHuella, correoHuella, creadoEn: ahora } });
      return delCorreo >= MAX_INTENTOS_CORREO ? 'CORREO' : null;
    });
  }

  async vincular(
    hash: string,
    chatId: string,
    en: Date,
    actualizacion: number,
    ahora: Date,
  ): Promise<boolean> {
    try {
      const { count } = await this.prisma.usuario.updateMany({
        where: {
          activo: true,
          telegramCodigoHash: hash,
          telegramCodigoVenceEn: { gt: ahora },
          ...posterior(en, actualizacion),
        },
        data: {
          ...sinVinculo,
          telegramChatId: chatId,
          telegramCambioEn: en,
          telegramActualizacion: actualizacion,
        },
      });
      return count === 1;
    } catch (error) {
      // Un chat vinculado a otra cuenta no cambia de dueño por abrir otro enlace.
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002')
        throw error;
      return false;
    }
  }

  async desactivar(usuarioId: string): Promise<void> {
    await this.prisma.usuario.updateMany({ where: { id: usuarioId }, data: sinVinculo });
  }

  async desactivarChat(chatId: string, en: Date, actualizacion: number): Promise<void> {
    await this.prisma.usuario.updateMany({
      where: { telegramChatId: chatId, ...posterior(en, actualizacion) },
      data: { ...sinVinculo, telegramCambioEn: en, telegramActualizacion: actualizacion },
    });
  }

  async bloquear(usuarioId: string, chatId: string, vinculo: number): Promise<void> {
    await this.prisma.usuario.updateMany({
      where: { id: usuarioId, telegramChatId: chatId, telegramActualizacion: vinculo },
      data: sinVinculo,
    });
  }

  reservar(usuarioId: string): Promise<ReservaTelegram> {
    return this.prisma.$transaction(async (tx) => {
      const usuario = await tx.usuario.findFirst({
        where: { id: usuarioId, activo: true, telegramChatId: { not: null } },
        select: { telegramChatId: true, telegramActualizacion: true, telegramProximoEnvio: true },
      });
      if (!usuario?.telegramChatId || usuario.telegramActualizacion === null)
        return { tipo: 'SIN_CHAT' };

      const [limite] = await tx.$queryRaw<{ proximo_envio: Date }[]>`
        SELECT proximo_envio FROM telegram_limite WHERE id = 1 FOR UPDATE`;
      if (!limite) throw new Error('Falta el límite del bot de Telegram.');
      const ahora = Date.now();
      const esperaMs =
        Math.max(limite.proximo_envio.getTime(), usuario.telegramProximoEnvio?.getTime() ?? 0) -
        ahora;
      if (esperaMs > 0) return { tipo: 'ESPERAR', esperaMs };

      const { count } = await tx.usuario.updateMany({
        where: {
          id: usuarioId,
          activo: true,
          telegramChatId: usuario.telegramChatId,
          telegramActualizacion: usuario.telegramActualizacion,
          telegramProximoEnvio: usuario.telegramProximoEnvio,
        },
        data: { telegramProximoEnvio: new Date(ahora + INTERVALO_CHAT_MS) },
      });
      if (count === 0) return { tipo: 'ESPERAR', esperaMs: INTERVALO_CHAT_MS };
      await tx.telegramLimite.update({
        where: { id: 1 },
        data: { proximoEnvio: new Date(ahora + INTERVALO_BOT_MS) },
      });
      return {
        tipo: 'LISTO',
        chatId: usuario.telegramChatId,
        vinculo: usuario.telegramActualizacion,
      };
    });
  }

  async pausar(esperaMs: number): Promise<void> {
    const hasta = new Date(Date.now() + esperaMs);
    await this.prisma.telegramLimite.updateMany({
      where: { id: 1, proximoEnvio: { lt: hasta } },
      data: { proximoEnvio: hasta },
    });
  }
}
