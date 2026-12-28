import { Injectable } from '@nestjs/common';
import { PREFIJO_RESERVAR } from '@tallerlab/contracts';
import {
  ACCION,
  type AccionLeida,
  leerAccion,
  type MensajeBot,
} from '../../notificaciones/index.js';
import { CitasPorBot } from './citas-por-bot.js';
import { BOTONES_CON_CUENTA, BOTONES_SIN_CUENTA, SIN_FICHA } from './comandos.js';
import { EstadoPorBot } from './estado-por-bot.js';
import { RepuestosPorBot } from './repuestos-por-bot.js';
import { ReservarPorBot } from './reservar-por-bot.js';
import { SesionBot } from './sesion-bot.js';
import { PEDIR_UBICACION, TalleresCercanos } from './talleres-cercanos.js';
import { leerDato, NO_LO_RECONOZCO, VincularPorCorreo } from './vincular-por-correo.js';

const DE_REPUESTOS: ReadonlySet<string> = new Set([
  ACCION.VER_REPUESTO,
  ACCION.APROBAR,
  ACCION.PREGUNTAR_RECHAZO,
  ACCION.RECHAZAR,
]);

const DE_CLIENTE: ReadonlySet<string> = new Set([ACCION.ESTADO, ACCION.REPUESTOS, ACCION.CITAS]);

const SALUDO = /^\W*(hola|buen[oa]s|hey|ayuda|gracias|info|men[uú]|inicio)(?![\p{L}\d])/iu;

/** Lleva arroba, o números sin ninguna palabra de verdad, como "AB12". */
const pareceDato = (texto: string): boolean =>
  texto.includes('@') || (/\d/.test(texto) && !/\p{L}{4,}/u.test(texto));

/** Decide qué parte del bot responde a un texto, a un botón o a una ubicación. */
@Injectable()
export class AtenderBot {
  constructor(
    private readonly sesion: SesionBot,
    private readonly reservar: ReservarPorBot,
    private readonly vincular: VincularPorCorreo,
    private readonly estado: EstadoPorBot,
    private readonly repuestos: RepuestosPorBot,
    private readonly citas: CitasPorBot,
    private readonly cercanos: TalleresCercanos,
  ) {}

  texto(chatId: string, texto: string): Promise<MensajeBot> {
    const [comando = '', parametro] = texto.trim().split(/\s+/, 2);
    if (comando === '/start' && parametro?.startsWith(PREFIJO_RESERVAR))
      return this.reservar.conEnlace(chatId, parametro);
    if (comando.startsWith('/')) return this.opcion(chatId, comando.slice(1));
    const dato = leerDato(texto);
    if (dato) return this.vincular.solicitar(chatId, dato);
    return this.sinReconocer(chatId, texto);
  }

  /**
   * Un texto suelto puede ser el nombre de un taller. Si no lo es y parece un correo o una placa
   * mal escritos, se dice qué corregir.
   */
  private async sinReconocer(chatId: string, texto: string): Promise<MensajeBot> {
    if (/\bcliente\b/i.test(texto) && !texto.includes('@')) return this.vincular.pedir(chatId);
    if (SALUDO.test(texto)) return this.menu(chatId);
    const taller = await this.reservar.conNombre(chatId, texto);
    if (taller) return taller;
    if (pareceDato(texto) && !(await this.sesion.cuenta(chatId))) return NO_LO_RECONOZCO;
    return this.reservar.noEncontrado(chatId);
  }

  toque(chatId: string, datos: string): Promise<MensajeBot> {
    const accion = leerAccion(datos);
    if (!accion) return this.menu(chatId);
    return accion.id ? this.sobre(chatId, accion) : this.opcion(chatId, accion.codigo);
  }

  ubicacion(latitud: number, longitud: number): Promise<MensajeBot> {
    return this.cercanos.ejecutar(latitud, longitud);
  }

  async menu(chatId: string): Promise<MensajeBot> {
    return (await this.sesion.cuenta(chatId))
      ? { texto: '¿Qué quieres hacer?', botones: BOTONES_CON_CUENTA }
      : {
          texto:
            'Hola, soy el bot de TallerLab.\n\nPara reservar no necesitas cuenta: escribe aquí el nombre del taller.\n\nSi ya eres cliente, escribe tu correo o la placa de tu vehículo para ver en qué va, aprobar repuestos y cambiar tus citas desde aquí.',
          botones: BOTONES_SIN_CUENTA,
        };
  }

  private sobre(chatId: string, accion: AccionLeida): Promise<MensajeBot> {
    return DE_REPUESTOS.has(accion.codigo)
      ? this.repuestos.atender(chatId, accion)
      : this.citas.atender(chatId, accion);
  }

  private async opcion(chatId: string, opcion: string): Promise<MensajeBot> {
    if (DE_CLIENTE.has(opcion) && (await this.sesion.cuenta(chatId))?.esCliente === false)
      return SIN_FICHA;
    switch (opcion) {
      case ACCION.CLIENTE:
        return this.vincular.pedir(chatId);
      case ACCION.RESERVAR:
        return this.reservar.sinEnlace(chatId);
      case ACCION.ESTADO:
        return this.estado.ejecutar(chatId);
      case ACCION.REPUESTOS:
        return this.repuestos.listar(chatId);
      case ACCION.CITAS:
        return this.citas.listar(chatId);
      case ACCION.CERCA:
        return PEDIR_UBICACION;
      default:
        return this.menu(chatId);
    }
  }
}
