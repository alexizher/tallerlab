import { createHmac } from 'node:crypto';
import type { Bandeja } from './bandeja.ts';
import type { Configuracion } from './configuracion.ts';
import { firmar, comoRespuesta, type Transaccion } from './pagosim.ts';
import { comoObjeto, comoTexto } from './validar.ts';

export interface Entrega {
  readonly estado: number;
  readonly cuerpo: unknown;
}

const LIMITE_MS = 10_000;

/** Hace el papel de los servicios externos cuando ellos llaman a la API (webhooks). */
export class Simulador {
  private readonly config: Configuracion;
  private readonly bandeja: Bandeja;
  private siguiente = Math.floor(Date.now() / 1_000);

  constructor(config: Configuracion, bandeja: Bandeja) {
    this.config = config;
    this.bandeja = bandeja;
  }

  /** Alguien escribe al bot o toca un botón. Guarda la respuesta del bot en la bandeja. */
  async telegram(chatId: number, datos: { texto: string; boton: string }): Promise<Entrega> {
    const id = this.siguiente++;
    const chat = { id: chatId, type: 'private' };
    const evento = datos.boton
      ? {
          callback_query: {
            id: String(id),
            from: { id: chatId },
            message: { chat, message_id: id },
            data: datos.boton,
          },
        }
      : { message: { chat, text: datos.texto, date: Math.floor(Date.now() / 1_000) } };
    const entrega = await this.post(
      `${this.config.apiUrl}/notificaciones/telegram/webhook`,
      JSON.stringify({ update_id: id, ...evento }),
      { 'x-telegram-bot-api-secret-token': this.config.telegramSecreto },
    );
    const respuesta = comoObjeto(entrega.cuerpo);
    if (respuesta.method) this.guardarTelegram(respuesta);
    return entrega;
  }

  guardarTelegram(cuerpo: Record<string, unknown>): void {
    this.bandeja.guardar({
      canal: 'telegram',
      para: comoTexto(cuerpo.chat_id),
      asunto: 'Mensaje del bot',
      texto: comoTexto(cuerpo.text),
      original: cuerpo,
    });
  }

  /** Un cliente le escribe al WhatsApp del taller: abre la ventana de 24 horas. */
  async whatsapp(telefono: string, texto: string): Promise<Entrega> {
    const cuerpo = JSON.stringify({
      entry: [{ changes: [{ value: { messages: [{ from: telefono, text: { body: texto } }] } }] }],
    });
    const firma = createHmac('sha256', this.config.whatsappSecreto).update(cuerpo).digest('hex');
    return this.post(`${this.config.apiUrl}/notificaciones/whatsapp/webhook`, cuerpo, {
      'x-hub-signature-256': `sha256=${firma}`,
    });
  }

  /** La pasarela avisa el resultado de un cobro, firmado con la llave de prueba. */
  async confirmarPago(t: Transaccion): Promise<Entrega> {
    const { pagosimCliente, pagosimLlave } = this.config;
    return this.post(
      t.urlConfirmacion,
      JSON.stringify({ ...comoRespuesta(t), x_signature: firmar(pagosimCliente, pagosimLlave, t) }),
    );
  }

  private async post(
    url: string,
    body: string,
    cabeceras: Record<string, string> = {},
  ): Promise<Entrega> {
    const respuesta = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...cabeceras },
      body,
      redirect: 'error',
      signal: AbortSignal.timeout(LIMITE_MS),
    });
    return { estado: respuesta.status, cuerpo: await respuesta.json().catch(() => null) };
  }
}
