import type { Horario } from '@tallerlab/contracts';
import { proximoDiaAbierto } from './proximo-dia-abierto.js';

const horario: Horario = [0, 1, 2, 3, 4, 5, 6].map((dia) =>
  dia === 0 || dia === 6 ? { dia, cerrado: true } : { dia, abre: '08:00', cierra: '18:00' },
);
const sinBloqueos = new Map<string, string>();
const en = (texto: string) => new Date(`${texto}:00-05:00`);

describe('primer día en que el taller atiende', () => {
  it('es el mismo día si todavía está abierto', () => {
    // 2027-02-03 es miércoles.
    expect(proximoDiaAbierto(en('2027-02-03T15:00'), horario, sinBloqueos)).toBe('2027-02-03');
  });

  it('pasa al siguiente si ya cerró', () => {
    expect(proximoDiaAbierto(en('2027-02-03T18:00'), horario, sinBloqueos)).toBe('2027-02-04');
  });

  it('salta el fin de semana cerrado y los días que bloqueó el taller', () => {
    const bloqueados = new Map([['2027-02-08', 'Inventario']]);
    expect(proximoDiaAbierto(en('2027-02-06T10:00'), horario, bloqueados)).toBe('2027-02-09');
  });

  it('salta domingos y festivos aunque no haya horario', () => {
    // 2027-01-01 es festivo.
    expect(proximoDiaAbierto(en('2027-01-01T10:00'), null, sinBloqueos)).toBe('2027-01-02');
  });

  it('no ofrece fecha si el taller cierra más de un mes', () => {
    const cerrado: Horario = horario.map(({ dia }) => ({ dia, cerrado: true }));
    expect(proximoDiaAbierto(en('2027-02-03T10:00'), cerrado, sinBloqueos)).toBeNull();
  });
});
