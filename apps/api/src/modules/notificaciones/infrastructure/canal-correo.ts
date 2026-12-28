import { Inject, Injectable } from '@nestjs/common';
import { ENVIADOR_CORREO, type EnviadorCorreo } from '../../../shared/domain/index.js';
import { UrlAppTaller } from '../../../shared/infrastructure/taller/url-app-taller.js';
import type { Mensaje } from '../domain/mensajes.js';
import { PlantillasCorreo } from '../application/plantillas-correo.js';
import type { CanalNotificacion, Destinatario, ResultadoEnvio } from '../domain/puertos.js';

@Injectable()
export class CanalCorreo implements CanalNotificacion {
  readonly canal = 'CORREO' as const;

  constructor(
    @Inject(ENVIADOR_CORREO) private readonly correo: EnviadorCorreo,
    @Inject(UrlAppTaller) private readonly urlApp: Pick<UrlAppTaller, 'base'>,
    private readonly plantillas: PlantillasCorreo,
  ) {}

  async enviar(destinatario: Destinatario, mensaje: Mensaje): Promise<ResultadoEnvio> {
    if (!destinatario.email) return 'NO_APLICA';
    const correo = await this.plantillas.paraEnviar(await this.urlApp.base(), mensaje);
    await this.correo.enviar({ para: destinatario.email, ...correo });
    return 'ENVIADO';
  }
}
