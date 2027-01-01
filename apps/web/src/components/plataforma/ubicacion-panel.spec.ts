import { describe, expect, it } from 'vitest';
import { direccionDe, leerUbicacion } from './ubicacion-panel';

const TALLER = '5864b0b9-5282-4f5f-93c7-b3116d531404';
const leer = (texto: string) => leerUbicacion(new URLSearchParams(texto));

describe('ubicación en el panel', () => {
  it('conserva el taller y la vista al ir y volver de la dirección', () => {
    const ubicacion = { seccion: 'talleres', taller: TALLER, vista: 'historial' } as const;
    expect(leer(direccionDe(ubicacion))).toEqual(ubicacion);
  });

  it('abre la lista de talleres sin dirección o con una que no reconoce', () => {
    const inicio = { seccion: 'talleres', taller: null, vista: 'suscripcion' };
    expect(leer('')).toEqual(inicio);
    expect(leer('seccion=otra&taller=../../x&vista=nada')).toEqual(inicio);
    expect(direccionDe({ seccion: 'talleres' })).toBe('');
  });

  it('ignora el taller fuera de su sección', () => {
    expect(leer(`seccion=modelos&taller=${TALLER}`).taller).toBeNull();
  });
});
