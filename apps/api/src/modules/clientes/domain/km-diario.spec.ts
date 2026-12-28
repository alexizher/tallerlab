import { kmDiarioNuevo } from './km-diario.js';

const DIA_MS = 86_400_000;
const hoy = new Date('2027-03-01T12:00:00Z');
const haceDias = (d: number) => new Date(hoy.getTime() - d * DIA_MS);

describe('kmDiarioNuevo', () => {
  it('promedia mitad y mitad con el anterior', () => {
    expect(kmDiarioNuevo(20, { km: 10_000, en: haceDias(10) }, 10_400, hoy)).toBe(30);
  });

  it('sin anterior usa la lectura; con menos de un día no cambia', () => {
    expect(kmDiarioNuevo(null, { km: 10_000, en: haceDias(10) }, 10_400, hoy)).toBe(40);
    expect(kmDiarioNuevo(20, { km: 10_000, en: hoy }, 10_400, hoy)).toBe(20);
  });
});
