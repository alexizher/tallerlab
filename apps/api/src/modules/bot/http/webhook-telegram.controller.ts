import { timingSafeEqual } from 'node:crypto';
import {
  Body,
  Controller,
  ForbiddenException,
  Headers,
  HttpCode,
  Inject,
  Post,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { PREFIJO_RESERVAR } from '@tallerlab/contracts';
import { z } from 'zod';
import { RELOJ, type Reloj } from '../../../shared/domain/index.js';
import {
  huellaDeCodigo,
  TELEGRAM_CUENTAS,
  type TelegramCuentas,
} from '../../../shared/domain/telegram-cuentas.js';
import { Publico } from '../../../shared/infrastructure/auth/decoradores.js';
import { ENV } from '../../../shared/infrastructure/config/env.js';
import {
  CLIENTE_TELEGRAM,
  type ClienteTelegram,
  type ConfiguracionTelegram,
  type MensajeBot,
  tecladoTelegram,
  telegramDisponible,
} from '../../notificaciones/index.js';
import { AtenderBot } from '../application/atender-bot.js';
import { BOTONES_CON_CUENTA } from '../application/comandos.js';

const chat = z.object({ id: z.number().int().positive(), type: z.literal('private') });
const webhook = z.object({
  update_id: z.number().int().nonnegative().max(2_147_483_647),
  message: z
    .object({
      chat,
      text: z.string().optional(),
      location: z
        .object({
          latitude: z.number().min(-90).max(90),
          longitude: z.number().min(-180).max(180),
        })
        .optional(),
      date: z.number().int().positive(),
    })
    .optional(),
  callback_query: z
    .object({
      id: z.string().max(64),
      from: z.object({ id: z.number().int().positive() }),
      message: z.object({ chat, message_id: z.number().int() }).optional(),
      data: z.string().max(64).optional(),
    })
    .optional(),
  my_chat_member: z
    .object({
      chat,
      date: z.number().int().positive(),
      new_chat_member: z.object({ status: z.string() }),
    })
    .optional(),
});
type Mensaje = NonNullable<z.infer<typeof webhook>['message']>;
type Toque = NonNullable<z.infer<typeof webhook>['callback_query']>;

const VINCULADO: MensajeBot = {
  texto: 'Listo. Aquí recibirás los avisos de TallerLab. Para dejar de recibirlos, envía /stop.',
  botones: BOTONES_CON_CUENTA,
};
const DESACTIVADO: MensajeBot = { texto: 'Ya no recibirás avisos de TallerLab por Telegram.' };
const ENLACE_INVALIDO: MensajeBot = {
  texto:
    'Este enlace venció o ya se usó. Pide uno nuevo desde tu perfil en TallerLab o con /cliente. Si este Telegram está en otra cuenta, envía /stop primero.',
};
const CODIGO_VINCULACION = /^[A-Za-z0-9_-]{43}$/;
const LARGO_MAXIMO = 4096;

/** Telegram ejecuta el método que venga en la respuesta del webhook, sin otra llamada. */
type RespuestaBot = Readonly<Record<string, unknown>>;

function teclado(mensaje: MensajeBot): object | undefined {
  if (mensaje.pedirUbicacion)
    return {
      keyboard: [[{ text: 'Compartir mi ubicación', request_location: true }]],
      resize_keyboard: true,
      one_time_keyboard: true,
    };
  if (mensaje.pedirRespuesta)
    return { force_reply: true, input_field_placeholder: mensaje.pedirRespuesta };
  return mensaje.botones && tecladoTelegram(mensaje.botones, mensaje.columnas);
}

/** Con `mensajeId` reemplaza el mensaje del botón, para que no queden botones viejos. */
function responder(chatId: string, mensaje: MensajeBot, mensajeId?: number): RespuestaBot {
  const markup = teclado(mensaje);
  // Los teclados que piden datos solo caben en un mensaje nuevo.
  const editar = mensajeId !== undefined && !mensaje.pedirUbicacion && !mensaje.pedirRespuesta;
  return {
    method: editar ? 'editMessageText' : 'sendMessage',
    chat_id: chatId,
    ...(editar && { message_id: mensajeId }),
    text: Array.from(mensaje.texto).slice(0, LARGO_MAXIMO).join(''),
    ...(markup && { reply_markup: markup }),
  };
}

@Controller('notificaciones/telegram/webhook')
export class WebhookTelegramController {
  constructor(
    @Inject(ENV) private readonly env: ConfiguracionTelegram,
    @Inject(RELOJ) private readonly reloj: Reloj,
    @Inject(TELEGRAM_CUENTAS) private readonly cuentas: TelegramCuentas,
    @Inject(CLIENTE_TELEGRAM) private readonly cliente: ClienteTelegram,
    private readonly bot: AtenderBot,
  ) {}

  @Post()
  @Publico()
  @SkipThrottle()
  @HttpCode(200)
  async recibir(
    @Headers('x-telegram-bot-api-secret-token') secreto: unknown,
    @Body() cuerpo: unknown,
  ): Promise<RespuestaBot> {
    this.exigirSecreto(secreto);
    const datos = webhook.safeParse(cuerpo);
    if (!datos.success) return {};
    const { update_id: id, message, callback_query: toque, my_chat_member: membresia } = datos.data;
    if (membresia && ['kicked', 'left'].includes(membresia.new_chat_member.status)) {
      await this.cuentas.desactivarChat(
        String(membresia.chat.id),
        new Date(membresia.date * 1_000),
        id,
      );
    }
    if (toque) return this.tocar(toque);
    return message ? this.escribir(message, id) : {};
  }

  private exigirSecreto(secreto: unknown): void {
    if (
      !telegramDisponible(this.env) ||
      !this.env.TELEGRAM_WEBHOOK_SECRET ||
      typeof secreto !== 'string' ||
      !timingSafeEqual(
        Buffer.from(huellaDeCodigo(secreto), 'hex'),
        Buffer.from(huellaDeCodigo(this.env.TELEGRAM_WEBHOOK_SECRET), 'hex'),
      )
    ) {
      throw new ForbiddenException('Token de Telegram inválido.');
    }
  }

  private async tocar({ id, from, message, data }: Toque): Promise<RespuestaBot> {
    void this.cliente.contestarToque(id);
    // En un chat privado, el chat y la persona tienen el mismo id.
    if (!message || message.chat.id !== from.id) return {};
    const chatId = String(message.chat.id);
    return responder(chatId, await this.bot.toque(chatId, data ?? ''), message.message_id);
  }

  private async escribir(message: Mensaje, id: number): Promise<RespuestaBot> {
    const chatId = String(message.chat.id);
    if (message.location) {
      const { latitude, longitude } = message.location;
      return responder(chatId, await this.bot.ubicacion(latitude, longitude));
    }
    if (!message.text) return {};
    const [comando, codigo] = message.text.trim().split(/\s+/, 2);
    const en = new Date(message.date * 1_000);
    if (comando === '/stop') {
      await this.cuentas.desactivarChat(chatId, en, id);
      return responder(chatId, DESACTIVADO);
    }
    // El enlace de un taller va primero: un subdominio también puede medir 43 caracteres.
    const vinculacion =
      comando === '/start' &&
      codigo &&
      !codigo.startsWith(PREFIJO_RESERVAR) &&
      CODIGO_VINCULACION.test(codigo);
    if (!vinculacion) return responder(chatId, await this.bot.texto(chatId, message.text));
    const listo = await this.cuentas.vincular(
      huellaDeCodigo(codigo),
      chatId,
      en,
      id,
      this.reloj.ahora(),
    );
    return responder(chatId, listo ? VINCULADO : ENLACE_INVALIDO);
  }
}
