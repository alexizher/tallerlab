import { Inject, Injectable } from '@nestjs/common';
import type { UsuarioAutenticado } from '../../../shared/domain/index.js';
import {
  type CuentaTelegram,
  type TallerDeCuenta,
  TALLERES_TELEGRAM,
  type TalleresTelegram,
} from '../../../shared/domain/talleres-telegram.js';
import type { MensajeBot } from '../../notificaciones/index.js';
import { EJECUTOR_EN_TALLER, type EjecutorEnTaller } from '../domain/puertos.js';
import { BOTONES_SIN_CUENTA } from './comandos.js';

export const PIDE_VINCULAR: MensajeBot = {
  texto:
    'Primero vincula tu cuenta: escribe aquí tu correo o la placa de tu vehículo, como los tiene tu taller.',
  botones: BOTONES_SIN_CUENTA,
};

export interface EnTaller {
  readonly taller: TallerDeCuenta;
  readonly actor: UsuarioAutenticado;
}

/**
 * Quién escribe: la cuenta vinculada a ese chat, siempre con rol de cliente. Cada consulta corre
 * dentro del contexto de uno de sus talleres, así que las reglas de dueño y el aislamiento entre
 * talleres son los mismos de la página.
 */
@Injectable()
export class SesionBot {
  constructor(
    @Inject(TALLERES_TELEGRAM) private readonly talleres: TalleresTelegram,
    @Inject(EJECUTOR_EN_TALLER) private readonly contexto: EjecutorEnTaller,
  ) {}

  cuenta(chatId: string): Promise<CuentaTelegram | null> {
    return this.talleres.cuentaDelChat(chatId);
  }

  async porTaller<T>(
    cuenta: Omit<CuentaTelegram, 'esCliente'>,
    fn: (en: EnTaller) => Promise<T>,
  ): Promise<T[]> {
    const resultados: T[] = [];
    for (const taller of cuenta.talleres) {
      const actor = { id: cuenta.usuarioId, rol: 'CLIENTE', tallerId: taller.tallerId } as const;
      resultados.push(await this.contexto.ejecutar(taller.tallerId, () => fn({ taller, actor })));
    }
    return resultados;
  }
}
