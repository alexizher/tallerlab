import { Inject, Injectable } from '@nestjs/common';
import {
  TALLERES_TELEGRAM,
  type TalleresTelegram,
} from '../../../shared/domain/talleres-telegram.js';
import { type MensajeBot, sinEnlaces } from '../../notificaciones/index.js';
import { BOTON_MENU } from './comandos.js';
import { enKm } from './formato.js';

export const RADIO_KM = 30;
const MAX_TALLERES = 5;

export const PEDIR_UBICACION: MensajeBot = {
  texto:
    'Toca "Compartir mi ubicación" para ver talleres cerca de ti. La usamos para esta búsqueda y no la guardamos.',
  pedirUbicacion: true,
};

/** Solo aparecen los talleres que marcaron su ubicación y reciben reservas. */
@Injectable()
export class TalleresCercanos {
  constructor(@Inject(TALLERES_TELEGRAM) private readonly talleres: TalleresTelegram) {}

  async ejecutar(latitud: number, longitud: number): Promise<MensajeBot> {
    const cercanos = (await this.talleres.cercanos({ latitud, longitud }, RADIO_KM)).slice(
      0,
      MAX_TALLERES,
    );
    if (cercanos.length === 0)
      return {
        texto: `No encontramos talleres de TallerLab a menos de ${RADIO_KM} km. Si sabes cómo se llama el taller, escribe aquí su nombre.`,
        botones: [BOTON_MENU],
      };
    return {
      texto: cercanos
        .map(({ nombre, direccion, km }) =>
          [`${sinEnlaces(nombre)}, a ${enKm(km)}`, direccion && sinEnlaces(direccion)]
            .filter(Boolean)
            .join('\n'),
        )
        .join('\n\n'),
      botones: [
        ...cercanos.map(({ nombre, urlReservas }) => ({
          texto: `Reservar en ${nombre}`,
          url: urlReservas,
          dentro: true,
        })),
        BOTON_MENU,
      ],
    };
  }
}
