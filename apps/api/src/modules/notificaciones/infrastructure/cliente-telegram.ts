import { Inject, Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { urlEmulador } from '../../../shared/infrastructure/config/emulador.js';
import { ENV } from '../../../shared/infrastructure/config/env.js';
import {
  type BotonBot,
  type ClienteTelegram,
  type ComandoBot,
  type ConfiguracionTelegram,
  type ResultadoTelegram,
  tecladoTelegram,
} from '../domain/telegram.js';

const respuestaTelegram = z.object({
  ok: z.boolean(),
  error_code: z.number().int().optional(),
  parameters: z.object({ retry_after: z.number().int().positive().optional() }).optional(),
});

/** Con Telegram caído se pausan los envíos: esperar en cada uno frenaría los demás avisos. */
const PAUSA_POR_CAIDA_MS = 60_000;

@Injectable()
export class ClienteBotTelegram implements ClienteTelegram {
  private readonly logger = new Logger(ClienteBotTelegram.name);

  constructor(@Inject(ENV) private readonly env: ConfiguracionTelegram) {}

  async contestarToque(toqueId: string): Promise<void> {
    try {
      await this.llamar('answerCallbackQuery', { callback_query_id: toqueId });
    } catch {
      this.logger.warn('No se pudo contestar el toque de un botón de Telegram.');
    }
  }

  async configurar(datos: {
    webhook: string;
    secreto: string;
    comandos: readonly ComandoBot[];
  }): Promise<void> {
    await this.exigir('setWebhook', {
      url: datos.webhook,
      secret_token: datos.secreto,
      allowed_updates: ['message', 'my_chat_member', 'callback_query'],
    });
    await this.exigir('setMyCommands', { commands: datos.comandos });
    await this.exigir('setChatMenuButton', { menu_button: { type: 'commands' } });
  }

  private async exigir(metodo: string, cuerpo: object): Promise<void> {
    let respuesta: Response;
    try {
      respuesta = await this.llamar(metodo, cuerpo);
    } catch {
      // Sin el error de fetch: su URL contiene el token.
      throw new Error(`Telegram no respondió a ${metodo}.`);
    }
    if (!respuesta.ok) throw new Error(`Telegram respondió ${respuesta.status} a ${metodo}.`);
  }

  private async llamar(metodo: string, cuerpo: object): Promise<Response> {
    if (!this.env.TELEGRAM_BOT_TOKEN) throw new Error('Telegram no está configurado.');
    return fetch(urlEmulador(this.env, `telegram/bot${this.env.TELEGRAM_BOT_TOKEN}/${metodo}`), {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(5_000),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cuerpo),
    });
  }

  async enviar(
    chatId: string,
    texto: string,
    botones: readonly BotonBot[] = [],
  ): Promise<ResultadoTelegram> {
    if (!this.env.TELEGRAM_BOT_TOKEN) throw new Error('Telegram no está configurado.');
    let respuesta: Response;
    try {
      respuesta = await this.llamar('sendMessage', {
        chat_id: chatId,
        text: texto,
        link_preview_options: { is_disabled: true },
        ...(botones.length > 0 && { reply_markup: tecladoTelegram(botones) }),
      });
    } catch {
      // Sin registrar el error de fetch: su URL contiene el token.
      return { tipo: 'REINTENTAR', esperaMs: PAUSA_POR_CAIDA_MS };
    }
    const datos = respuestaTelegram.safeParse(await respuesta.json().catch(() => null));
    const detalle = datos.success ? datos.data : null;
    if (respuesta.ok && detalle?.ok) return { tipo: 'ENVIADO' };
    const estado = detalle?.error_code ?? respuesta.status;
    if (estado === 403) return { tipo: 'BLOQUEADO' };
    if (estado === 429)
      return { tipo: 'REINTENTAR', esperaMs: (detalle?.parameters?.retry_after ?? 30) * 1_000 };
    if (estado >= 500) return { tipo: 'REINTENTAR', esperaMs: PAUSA_POR_CAIDA_MS };
    throw new Error(`Telegram respondió ${estado}.`);
  }
}
