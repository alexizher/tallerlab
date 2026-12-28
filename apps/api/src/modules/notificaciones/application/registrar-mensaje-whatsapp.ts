import { Inject, Injectable } from '@nestjs/common';
import { CIFRADOR, type Cifrador, RELOJ, type Reloj } from '../../../shared/domain/index.js';
import { VENTANAS_WHATSAPP, type VentanasWhatsApp } from '../domain/puertos.js';

/** Cuando un cliente escribe al WhatsApp del taller se abre su ventana de 24 h. */
@Injectable()
export class RegistrarMensajeWhatsApp {
  constructor(
    @Inject(VENTANAS_WHATSAPP) private readonly ventanas: VentanasWhatsApp,
    @Inject(CIFRADOR) private readonly cifrador: Cifrador,
    @Inject(RELOJ) private readonly reloj: Reloj,
  ) {}

  async ejecutar(remitentes: readonly string[]): Promise<number> {
    let abiertas = 0;
    for (const telefono of new Set(remitentes)) {
      if (await this.ventanas.abrir(this.cifrador.huellaTelefono(telefono), this.reloj.ahora()))
        abiertas++;
    }
    return abiertas;
  }
}
