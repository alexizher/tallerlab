import { Inject, Injectable, Logger } from '@nestjs/common';
import { esEndpointPushPermitido } from '@tallerlab/contracts';
import { urlEmulador } from '../../../shared/infrastructure/config/emulador.js';
import { ENV, type Env } from '../../../shared/infrastructure/config/env.js';
import type { Mensaje } from '../domain/mensajes.js';
import {
  type CanalNotificacion,
  type Destinatario,
  type ResultadoEnvio,
  SUSCRIPCIONES_PUSH,
  type SuscripcionesPush,
} from '../domain/puertos.js';

/** Las suscripciones que el navegador ya no reconoce responden 404 o 410. */
const VENCIDA = new Set([404, 410]);
const VIGENCIA_S = 24 * 60 * 60;
/** Tiempo máximo de espera al servicio push. */
const LIMITE_PUSH_MS = 8_000;

@Injectable()
export class CanalPush implements CanalNotificacion {
  readonly canal = 'PUSH' as const;
  private readonly logger = new Logger(CanalPush.name);

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(SUSCRIPCIONES_PUSH) private readonly suscripciones: SuscripcionesPush,
  ) {}

  async enviar(destinatario: Destinatario, mensaje: Mensaje): Promise<ResultadoEnvio> {
    if (!this.env.VAPID_PRIVATE_KEY || destinatario.suscripcionesPush.length === 0)
      return 'NO_APLICA';
    const aviso = {
      titulo: mensaje.titulo,
      cuerpo: mensaje.cuerpo,
      url: mensaje.ruta,
    };
    let entregadas = 0;
    for (const s of destinatario.suscripcionesPush) {
      // Segunda barrera contra SSRF: también cubre filas guardadas antes de la validación.
      if (!esEndpointPushPermitido(s.endpoint)) {
        await this.suscripciones.eliminarVencida(s.endpoint);
        this.logger.warn('Suscripción push con servicio no permitido eliminada');
        continue;
      }
      const respuesta = await fetch(urlEmulador(this.env, 'push'), {
        method: 'POST',
        signal: AbortSignal.timeout(LIMITE_PUSH_MS),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint: s.endpoint, ttl: VIGENCIA_S, aviso }),
      });
      if (VENCIDA.has(respuesta.status)) {
        await this.suscripciones.eliminarVencida(s.endpoint);
        this.logger.log('Suscripción push vencida eliminada');
        continue;
      }
      if (!respuesta.ok) throw new Error(`El servicio push respondió ${respuesta.status}`);
      entregadas++;
    }
    return entregadas > 0 ? 'ENVIADO' : 'NO_APLICA';
  }
}
