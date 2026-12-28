import { Inject, Injectable } from '@nestjs/common';
import { urlEmulador } from '../../../shared/infrastructure/config/emulador.js';
import { ENV, type Env } from '../../../shared/infrastructure/config/env.js';
import { UrlAppTaller } from '../../../shared/infrastructure/taller/url-app-taller.js';
import type { Mensaje } from '../domain/mensajes.js';
import type { CanalNotificacion, Destinatario, ResultadoEnvio } from '../domain/puertos.js';

/** Tiempo máximo de espera a un proveedor externo de avisos. */
export const LIMITE_PROVEEDOR_MS = 8000;

/** Mensaje de texto libre de la Cloud API: solo se usa dentro de la ventana de 24 h. */
@Injectable()
export class CanalWhatsApp implements CanalNotificacion {
  readonly canal = 'WHATSAPP' as const;

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(UrlAppTaller) private readonly urlApp: Pick<UrlAppTaller, 'base'>,
  ) {}

  async enviar(destinatario: Destinatario, mensaje: Mensaje): Promise<ResultadoEnvio> {
    if (!this.env.WHATSAPP_TOKEN || !this.env.WHATSAPP_PHONE_ID || !destinatario.telefono)
      return 'NO_APLICA';
    const digitos = destinatario.telefono.replace(/\D/g, '');
    const para = digitos.length === 10 ? `57${digitos}` : digitos;
    const respuesta = await fetch(
      urlEmulador(this.env, `whatsapp/${this.env.WHATSAPP_PHONE_ID}/messages`),
      {
        method: 'POST',
        // Si Meta no contesta, el lote del outbox no se queda colgado esperándolo.
        signal: AbortSignal.timeout(LIMITE_PROVEEDOR_MS),
        headers: {
          Authorization: `Bearer ${this.env.WHATSAPP_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: para,
          type: 'text',
          text: {
            body: `*${mensaje.titulo}*\n${mensaje.cuerpo}\n${await this.urlApp.base()}${mensaje.ruta}`,
          },
        }),
      },
    );
    if (!respuesta.ok) throw new Error(`WhatsApp respondió ${respuesta.status}`);
    return 'ENVIADO';
  }
}
