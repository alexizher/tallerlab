import { Inject, Injectable, Logger } from '@nestjs/common';
import type { EnviadorCorreo, MensajeCorreo as Mensaje } from '../domain/index.js';
import { htmlDeTexto } from '../domain/correo-html.js';
import { urlEmulador } from './config/emulador.js';
import { ENV, type Env } from './config/env.js';

/** Si el servicio no contesta, el envío falla y el outbox lo reintenta más tarde. */
const LIMITE_CORREO_MS = 8000;

/** Envía por el servicio de correo; sin llave (solo desarrollo) escribe el mensaje en el log. */
@Injectable()
export class CorreoHttp implements EnviadorCorreo {
  private readonly logger = new Logger('Correo');

  constructor(@Inject(ENV) private readonly env: Env) {}

  async enviar(mensaje: Mensaje): Promise<void> {
    if (!this.env.CORREO_API_KEY) {
      // El OTP solo queda visible en el log del entorno local para poder probar el alta.
      const otpLocal =
        this.env.NODE_ENV === 'development' && mensaje.asunto === 'Tu código de TallerLab'
          ? `\n${mensaje.texto}`
          : '';
      this.logger.warn(`[sin CORREO_API_KEY] Para ${mensaje.para}: ${mensaje.asunto}${otpLocal}`);
      return;
    }
    const respuesta = await fetch(urlEmulador(this.env, 'correo/emails'), {
      signal: AbortSignal.timeout(LIMITE_CORREO_MS),
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.env.CORREO_API_KEY}`,
        'Content-Type': 'application/json',
        ...(mensaje.claveUnica ? { 'Idempotency-Key': mensaje.claveUnica } : {}),
      },
      body: JSON.stringify({
        from: this.env.CORREO_REMITENTE,
        to: mensaje.para,
        subject: mensaje.asunto.replace(/[\r\n]+/g, ' '),
        text: mensaje.texto,
        html: mensaje.html ?? htmlDeTexto(mensaje.asunto, mensaje.texto, this.env.APP_URL),
        ...(mensaje.responderA ? { reply_to: mensaje.responderA } : {}),
      }),
    });
    if (!respuesta.ok) {
      throw new Error(`El correo respondió ${respuesta.status}`);
    }
  }
}
