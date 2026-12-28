import { cierreFijo, festivosDelAnio } from './dias-cerrados.js';

describe('Festivos de Colombia', () => {
  it('2026 coincide con el calendario oficial', () => {
    expect([...festivosDelAnio(2026)]).toEqual([
      ['2026-01-01', 'Año Nuevo'],
      ['2026-01-12', 'Reyes Magos'],
      ['2026-03-23', 'San José'],
      ['2026-04-02', 'Jueves Santo'],
      ['2026-04-03', 'Viernes Santo'],
      ['2026-05-01', 'Día del Trabajo'],
      ['2026-05-18', 'Ascensión del Señor'],
      ['2026-06-08', 'Corpus Christi'],
      ['2026-06-15', 'Sagrado Corazón'],
      ['2026-06-29', 'San Pedro y San Pablo'],
      ['2026-07-20', 'Día de la Independencia'],
      ['2026-08-07', 'Batalla de Boyacá'],
      ['2026-08-17', 'Asunción de la Virgen'],
      ['2026-10-12', 'Día de la Raza'],
      ['2026-11-02', 'Todos los Santos'],
      ['2026-11-16', 'Independencia de Cartagena'],
      ['2026-12-08', 'Inmaculada Concepción'],
      ['2026-12-25', 'Navidad'],
    ]);
  });

  it('un festivo que cae en lunes se queda ese lunes', () => {
    // 2025-01-06 fue lunes; Pascua 2025 fue el 20 de abril.
    expect(festivosDelAnio(2025).get('2025-01-06')).toBe('Reyes Magos');
    expect(festivosDelAnio(2025).get('2025-04-18')).toBe('Viernes Santo');
  });

  it('cierra domingos y festivos, y deja abierto un día normal', () => {
    expect(cierreFijo('2026-12-06')).toBe('Domingo');
    expect(cierreFijo('2026-03-23')).toBe('San José');
    expect(cierreFijo('2026-03-19')).toBeNull();
  });
});
