import { describe, expect, it } from 'vitest';
import { esCambio, porGrupo, porKilometraje, porMarca, textoFuente } from './agrupar';

const fuente = { archivo: 'NS 160.pdf', pagina: 12 };

describe('ficha técnica en pantalla', () => {
  it('ordena los grupos como los busca el mecánico y deja los raros al final', () => {
    const datos = ['Motor', 'Rareza', 'Aceite de motor', 'Bujía'].map((grupo) => ({
      grupo,
      nombre: 'x',
      valor: '1',
      fuente,
    }));
    expect(porGrupo(datos).map(([g]) => g)).toEqual([
      'Aceite de motor',
      'Bujía',
      'Motor',
      'Rareza',
    ]);
  });
  it('junta las tareas por kilometraje de menor a mayor', () => {
    const t = (cadaKm: number, tarea: string) => ({ cadaKm, tarea, fuente });
    const grupos = porKilometraje([t(6000, 'b'), t(1000, 'a'), t(6000, 'c')]);
    expect(grupos.map(([km, ts]) => [km, ts.map((x) => x.tarea)])).toEqual([
      [1000, ['a']],
      [6000, ['b', 'c']],
    ]);
  });
  it('ordena marcas y modelos, con los números por valor', () => {
    const f = (marca: string, modelo: string) => ({
      tipo: 'MOTO' as const,
      id: modelo,
      marca,
      modelo,
      variantes: [],
      conPlan: true,
    });
    const grupos = porMarca([f('Lumbre', 'GN 125'), f('Rodar', 'V15'), f('Rodar', 'Faena DC 100')]);
    expect(grupos.map(([m, xs]) => [m, xs.map((x) => x.modelo)])).toEqual([
      ['Lumbre', ['GN 125']],
      ['Rodar', ['Faena DC 100', 'V15']],
    ]);
  });
  it('cita la página del manual o el sitio web', () => {
    expect(textoFuente(fuente)).toBe('NS 160, pág. 12');
    expect(textoFuente({ url: 'https://www.vento.example/300-rally' })).toBe('vento.example');
  });
  it('distingue lo que se cambia de lo que se revisa', () => {
    expect(esCambio('Filtro de aire: cambiar')).toBe(true);
    expect(esCambio('Reemplazar bujía')).toBe(true);
    expect(esCambio('Cadena: limpiar y ajustar')).toBe(false);
  });
});
