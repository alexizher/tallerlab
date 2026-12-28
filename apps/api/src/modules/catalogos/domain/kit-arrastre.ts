import type { CambiarKitArrastre, FichaTecnica, KitArrastre } from '@tallerlab/contracts';

export type KitDelTaller = CambiarKitArrastre;

const CAMPOS = ['paso', 'eslabones', 'pinon', 'corona'] as const;

/**
 * La ficha con el kit que corrigió el taller. Cada dato que el taller escribió reemplaza el del
 * manual; lo que dejó vacío conserva el del manual. Así completar los eslabones no borra la
 * relación que sí traía el manual.
 */
export function conKitDelTaller(ficha: FichaTecnica, delTaller: KitDelTaller | null): FichaTecnica {
  if (!delTaller || CAMPOS.every((c) => delTaller[c] === null)) return ficha;
  const base: KitArrastre = ficha.kitArrastre ?? {
    paso: null,
    eslabones: null,
    pinon: null,
    corona: null,
    fuente: null,
    referenciasReforzada: [],
    corregidoPorTaller: false,
  };
  return {
    ...ficha,
    kitArrastre: {
      ...base,
      paso: delTaller.paso ?? base.paso,
      eslabones: delTaller.eslabones ?? base.eslabones,
      pinon: delTaller.pinon ?? base.pinon,
      corona: delTaller.corona ?? base.corona,
      corregidoPorTaller: true,
    },
  };
}
