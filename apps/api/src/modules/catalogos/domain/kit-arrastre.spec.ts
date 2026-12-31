import type { FichaTecnica } from '@tallerlab/contracts';
import { describe, expect, it } from 'vitest';
import { conKitDelTaller } from './kit-arrastre.js';

const ficha: FichaTecnica = {
  tipo: 'MOTO',
  marca: 'MXT',
  modelo: 'QTR 125',
  variantes: [],
  datos: [],
  torques: [],
  mantenimiento: [],
  kitArrastre: {
    paso: '520',
    eslabones: null,
    pinon: 13,
    corona: 42,
    fuente: { archivo: 'qtr.pdf', pagina: 24 },
    referenciasReforzada: [],
    corregidoPorTaller: false,
  },
};
const vacio = { paso: null, eslabones: null, pinon: null, corona: null };

describe('conKitDelTaller', () => {
  it('completar un dato no borra los que traía el manual', () => {
    const kit = conKitDelTaller(ficha, { ...vacio, eslabones: 112 }).kitArrastre;
    expect(kit).toMatchObject({ paso: '520', eslabones: 112, pinon: 13, corona: 42 });
    expect(kit?.corregidoPorTaller).toBe(true);
  });
  it('lo que escribe el taller manda sobre el manual', () => {
    const kit = conKitDelTaller(ficha, { ...vacio, paso: '428H', corona: 45 }).kitArrastre;
    expect(kit).toMatchObject({ paso: '428H', corona: 45, pinon: 13 });
  });
  it('sin corrección queda la ficha del manual', () => {
    expect(conKitDelTaller(ficha, null)).toBe(ficha);
    expect(conKitDelTaller(ficha, vacio)).toBe(ficha);
  });
  it('crea el kit en una ficha que no traía', () => {
    const sinKit = { ...ficha, kitArrastre: undefined };
    const kit = conKitDelTaller(sinKit, {
      paso: '428',
      eslabones: 118,
      pinon: 14,
      corona: 42,
    }).kitArrastre;
    expect(kit).toMatchObject({
      paso: '428',
      eslabones: 118,
      fuente: null,
      corregidoPorTaller: true,
    });
  });
});
