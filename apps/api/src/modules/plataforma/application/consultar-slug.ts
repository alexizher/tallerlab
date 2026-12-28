import { Inject, Injectable } from '@nestjs/common';
import { esSlugReservado, formatoSlugValido, type SlugDisponible } from '@tallerlab/contracts';
import { ALTA_TALLERES, type AltaTalleres } from '../domain/puertos.js';

@Injectable()
export class ConsultarSlug {
  constructor(@Inject(ALTA_TALLERES) private readonly talleres: AltaTalleres) {}

  async ejecutar(slug: string): Promise<SlugDisponible> {
    if (!formatoSlugValido(slug)) return { disponible: false, motivo: 'INVALIDO' };
    if (esSlugReservado(slug)) return { disponible: false, motivo: 'RESERVADO' };
    if (await this.talleres.existeSlug(slug)) return { disponible: false, motivo: 'EN_USO' };
    return { disponible: true };
  }
}
