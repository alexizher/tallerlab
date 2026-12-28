import { Inject, Injectable } from '@nestjs/common';
import { formatoSlugValido, PREFIJO_RESERVAR } from '@tallerlab/contracts';
import {
  TALLERES_TELEGRAM,
  type TalleresTelegram,
  type TallerParaReservar,
} from '../../../shared/domain/talleres-telegram.js';
import { type MensajeBot, sinEnlaces } from '../../notificaciones/index.js';
import { BOTON_CERCA, BOTON_CLIENTE, BOTON_MENU } from './comandos.js';

const NO_RECIBE =
  'Ese taller no existe o no recibe reservas en este momento. Pídele al taller su enlace o su código QR. No se reservó nada.';
const EN_CUAL_TALLER =
  '¿En qué taller quieres reservar? Escribe aquí el nombre del taller. También sirve abrir su enlace o su código QR.';
const NO_ENCONTRADO =
  'No encontré un taller con ese nombre que reciba reservas. Escríbelo como aparece en el taller, o pídele su enlace o su código QR.';
const SIN_REGISTRO = 'No necesitas cuenta para reservar.';
const COMO_INVITADO =
  'No necesitas cuenta: escoge la hora y toca "Reservar como invitado". Te llega un correo para confirmar la cita.';
const MAX_TALLERES = 5;
const SI_NO_ABRE = 'Si la ventana no abre, usa el botón del navegador.';

/**
 * El bot solo dice a qué taller va la cita y abre su página de reservas. No pide datos ni crea
 * nada: eso lo hace la página, con sus mismas reglas de cupo, Turnstile y autorización. Por eso
 * una actualización repetida de Telegram no puede duplicar una reserva.
 */
@Injectable()
export class ReservarPorBot {
  constructor(@Inject(TALLERES_TELEGRAM) private readonly talleres: TalleresTelegram) {}

  /** El cliente abrió el enlace de un taller: `/start reservar-<slug>`. */
  async conEnlace(chatId: string, parametro: string): Promise<MensajeBot> {
    const slug = parametro.slice(PREFIJO_RESERVAR.length).toLowerCase();
    const taller = formatoSlugValido(slug) ? await this.talleres.porSlug(slug) : null;
    return taller ? ofrecer(taller, await this.tieneCuenta(chatId)) : { texto: NO_RECIBE };
  }

  /** `/reservar` sin enlace: talleres donde la cuenta es cliente o trabaja. Escoge la persona. */
  async sinEnlace(chatId: string): Promise<MensajeBot> {
    const talleres = await this.talleres.delChat(chatId);
    const [unico, ...otros] = talleres;
    if (unico) return otros.length === 0 ? ofrecer(unico, true) : escoger(talleres);
    return (await this.tieneCuenta(chatId))
      ? { texto: EN_CUAL_TALLER, botones: [BOTON_CERCA, BOTON_MENU] }
      : {
          texto: `${EN_CUAL_TALLER}\n\n${SIN_REGISTRO}`,
          botones: [BOTON_CERCA, BOTON_CLIENTE],
        };
  }

  /** La persona escribió el nombre de un taller. Null si ninguno coincide. */
  async conNombre(chatId: string, nombre: string): Promise<MensajeBot | null> {
    const talleres = await this.talleres.porNombre(nombre, MAX_TALLERES);
    const [unico, ...otros] = talleres;
    if (!unico) return null;
    const conCuenta = await this.tieneCuenta(chatId);
    return otros.length === 0 ? ofrecer(unico, conCuenta) : escoger(talleres, conCuenta);
  }

  async noEncontrado(chatId: string): Promise<MensajeBot> {
    return {
      texto: NO_ENCONTRADO,
      botones: [BOTON_CERCA, (await this.tieneCuenta(chatId)) ? BOTON_MENU : BOTON_CLIENTE],
    };
  }

  private async tieneCuenta(chatId: string): Promise<boolean> {
    return (await this.talleres.cuentaDelChat(chatId)) !== null;
  }
}

function escoger(talleres: readonly TallerParaReservar[], conCuenta = true): MensajeBot {
  return {
    texto: [
      '¿En cuál de estos talleres quieres reservar?',
      ...talleres.map(({ nombre, direccion }) =>
        [sinEnlaces(nombre), direccion && sinEnlaces(direccion)].filter(Boolean).join('\n'),
      ),
      ...(conCuenta ? [] : [COMO_INVITADO]),
    ].join('\n\n'),
    botones: talleres.map((t) => ({ texto: t.nombre, url: t.urlReservas, dentro: true })),
  };
}

function ofrecer(
  { nombre, direccion, urlReservas }: TallerParaReservar,
  conCuenta: boolean,
): MensajeBot {
  return {
    texto: [
      `Vas a reservar en ${sinEnlaces(nombre)}.`,
      direccion && `Dirección: ${sinEnlaces(direccion)}`,
      !conCuenta && COMO_INVITADO,
      SI_NO_ABRE,
    ]
      .filter(Boolean)
      .join('\n'),
    botones: [
      { texto: `Reservar en ${nombre}`, url: urlReservas, dentro: true },
      { texto: 'Abrir en el navegador', url: urlReservas, dentro: false },
    ],
  };
}
