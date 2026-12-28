import { createHmac, randomBytes } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { normalizarPlaca, tipoDeVehiculo } from '@tallerlab/contracts';
import { z } from 'zod';
import {
  ENVIADOR_CORREO,
  type EnviadorCorreo,
  RELOJ,
  type Reloj,
} from '../../../shared/domain/index.js';
import {
  type ClienteConCorreo,
  type DatoCliente,
  TALLERES_TELEGRAM,
  type TalleresTelegram,
} from '../../../shared/domain/talleres-telegram.js';
import {
  huellaDeCodigo,
  TELEGRAM_CUENTAS,
  type TelegramCuentas,
  VIGENCIA_CODIGO_MS,
} from '../../../shared/domain/telegram-cuentas.js';
import type { MensajeBot } from '../../notificaciones/index.js';
import {
  AJUSTES_BOT,
  type AjustesBot,
  EJECUTOR_EN_TALLER,
  type EjecutorEnTaller,
} from '../domain/puertos.js';
import { BOTON_MENU, BOTON_RESERVAR, SIN_FICHA } from './comandos.js';

export const PEDIR_DATO: MensajeBot = {
  texto:
    'Escribe aquí tu correo o la placa de tu vehículo, como los tiene tu taller. Por ejemplo: ABC12D.\n\nTe enviaremos al correo un enlace para vincular tu cuenta.\n\nSi es tu primera vez, no necesitas cuenta: envía /reservar.',
  pedirRespuesta: 'Tu correo o tu placa',
};
export const NO_LO_RECONOZCO: MensajeBot = {
  ...PEDIR_DATO,
  texto:
    'Eso no parece un correo ni una placa. Escribe solo el dato, por ejemplo ABC12D, ABC123 o tu correo completo.',
};
/** Igual exista o no la cuenta: el bot no revela quién está registrado. */
const REVISA_TU_CORREO: MensajeBot = {
  texto:
    'Si ese dato está registrado en un taller, en unos minutos llega un enlace al correo que tiene el taller. Ábrelo en este celular y toca Iniciar. Vence en 10 minutos.\n\nSi no llega, revisa la carpeta de spam o confirma con tu taller qué correo y qué placa tienen.\n\nSi es tu primera vez, puedes reservar sin cuenta.',
  botones: [BOTON_RESERVAR],
};
const DEMASIADOS: MensajeBot = {
  texto: 'Ya pediste varios enlaces. Espera una hora e inténtalo otra vez.',
};
const YA_VINCULADO: MensajeBot = {
  texto: 'Este Telegram ya está vinculado a tu cuenta. Para usar otra, envía /stop primero.',
  botones: [BOTON_MENU],
};

const correoValido = z.string().trim().toLowerCase().max(254).pipe(z.email());

/** El correo o la placa que escribió la persona, o null si no es ninguno de los dos. */
export function leerDato(texto: string): DatoCliente | null {
  const correo = correoValido.safeParse(texto);
  if (correo.success) return { tipo: 'correo', valor: correo.data };
  return tipoDeVehiculo(texto) ? { tipo: 'placa', valor: normalizarPlaca(texto) } : null;
}

/**
 * "Ya soy cliente": manda al correo registrado el enlace que vincula el chat. El enlace vincula
 * el Telegram donde se abre, así que quien escribe un correo o una placa ajena no consigue nada.
 */
@Injectable()
export class VincularPorCorreo {
  private readonly logger = new Logger(VincularPorCorreo.name);

  constructor(
    @Inject(AJUSTES_BOT) private readonly ajustes: AjustesBot,
    @Inject(EJECUTOR_EN_TALLER) private readonly contexto: EjecutorEnTaller,
    @Inject(RELOJ) private readonly reloj: Reloj,
    @Inject(TELEGRAM_CUENTAS) private readonly cuentas: TelegramCuentas,
    @Inject(TALLERES_TELEGRAM) private readonly talleres: TalleresTelegram,
    @Inject(ENVIADOR_CORREO) private readonly correo: EnviadorCorreo,
  ) {}

  async pedir(chatId: string): Promise<MensajeBot> {
    return (await this.yaVinculado(chatId)) ?? PEDIR_DATO;
  }

  async solicitar(chatId: string, dato: DatoCliente): Promise<MensajeBot> {
    const vinculado = await this.yaVinculado(chatId);
    if (vinculado) return vinculado;
    const limite = await this.cuentas.registrarIntento(
      this.huella('chat', chatId),
      this.huella(dato.tipo, dato.valor),
      this.reloj.ahora(),
    );
    if (limite === 'CHAT') return DEMASIADOS;
    // Sin esperar el envío: la demora diría si el correo existe.
    if (limite === null)
      this.enviarEnlaces(dato).catch(() =>
        this.logger.error('No se pudo enviar el enlace para vincular Telegram.'),
      );
    return REVISA_TU_CORREO;
  }

  private async yaVinculado(chatId: string): Promise<MensajeBot | null> {
    const cuenta = await this.talleres.cuentaDelChat(chatId);
    if (!cuenta) return null;
    return cuenta.esCliente ? YA_VINCULADO : SIN_FICHA;
  }

  private async enviarEnlaces(dato: DatoCliente): Promise<void> {
    const cuentas = await this.talleres.clientesPor(dato);
    await Promise.all(cuentas.map((cuenta) => this.enviarEnlace(cuenta)));
  }

  private async enviarEnlace(cuenta: ClienteConCorreo): Promise<void> {
    // El mismo tope por persona: su correo y cada una de sus placas llegan al mismo buzón.
    const destino = this.huella('cuenta', cuenta.usuarioId);
    if (await this.cuentas.registrarIntento(destino, destino, this.reloj.ahora())) return;
    const codigo = randomBytes(32).toString('base64url');
    const vence = new Date(this.reloj.ahora().getTime() + VIGENCIA_CODIGO_MS);
    if (!(await this.cuentas.guardarCodigo(cuenta.usuarioId, huellaDeCodigo(codigo), vence)))
      return;
    const enlace = this.ajustes.enlaceChat(codigo);
    await this.contexto.ejecutar(cuenta.tallerId, () =>
      this.correo.enviar({
        para: cuenta.correo,
        asunto: 'Vincula tu Telegram con TallerLab',
        texto: [
          'Alguien pidió vincular tu cuenta con el bot de TallerLab en Telegram.',
          `Si fuiste tú, abre este enlace en el celular donde tienes Telegram y toca Iniciar:\n${enlace}`,
          'El enlace vence en 10 minutos y sirve una sola vez. No lo compartas.',
          'Si no lo pediste, ignora este correo: sin abrir el enlace no cambia nada.',
        ].join('\n\n'),
      }),
    );
  }

  private huella(tipo: 'chat' | 'cuenta' | DatoCliente['tipo'], valor: string): string {
    return createHmac('sha256', this.ajustes.pimienta)
      .update(`telegram:${tipo}:${valor}`)
      .digest('hex');
  }
}
