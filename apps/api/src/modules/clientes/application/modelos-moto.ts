import { Inject, Injectable } from '@nestjs/common';
import type { ModeloMoto } from '@tallerlab/contracts';
import { unirCatalogo } from '../domain/catalogo-modelos.js';
import { CATALOGO_MODELOS, type CatalogoModelos } from '../domain/puertos.js';

/** Sugerencias de marca, modelo y cilindraje para los formularios de vehículo. */
@Injectable()
export class ModelosMoto {
  constructor(@Inject(CATALOGO_MODELOS) private readonly catalogo: CatalogoModelos) {}

  async listar(): Promise<ModeloMoto[]> {
    const [conocidos, registrados] = await Promise.all([
      this.catalogo.conocidos(),
      this.catalogo.registrados(),
    ]);
    return unirCatalogo(conocidos, registrados);
  }
}
