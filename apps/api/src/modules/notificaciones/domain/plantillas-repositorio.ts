import type { ClavePlantillaCorreo, TextoPlantillaCorreo } from '@tallerlab/contracts';

export const PLANTILLAS_REPOSITORIO = Symbol('PlantillasCorreoRepositorio');

export interface PlantillasRepositorio {
  listar(): Promise<ReadonlyMap<string, TextoPlantillaCorreo>>;
  buscar(clave: ClavePlantillaCorreo): Promise<TextoPlantillaCorreo | null>;
  guardar(clave: ClavePlantillaCorreo, contenido: TextoPlantillaCorreo): Promise<void>;
  borrar(clave: ClavePlantillaCorreo): Promise<void>;
}
