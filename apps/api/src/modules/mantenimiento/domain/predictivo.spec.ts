import {
  avisoDeDocumento,
  avisoDeRegreso,
  estadoRepuesto,
  puedeRepetir,
  tocaPedirKm,
} from './predictivo.js';

const DIA_MS = 86_400_000;
const hoy = new Date('2027-03-01T12:00:00Z');
const haceDias = (d: number) => new Date(hoy.getTime() - d * DIA_MS);

const moto = { kmActual: 10_000, kmActualEn: haceDias(10), kmDiario: 20 };

describe('estadoRepuesto (PLAN 2.7)', () => {
  it('por km: estima el km de hoy con el km diario y avisa al 10 % de la vida', () => {
    // Hoy la moto lleva unos 10.200 km. Aceite instalado a 7.500 con vida de 3.000: quedan 300.
    const e = estadoRepuesto(
      moto,
      { kmInstalacion: 7_500, instaladoEn: haceDias(40) },
      { vidaKm: 3_000, vidaDias: null },
      hoy,
    );
    expect(e.kmRestantes).toBe(300);
    expect(e.diasRestantes).toBe(15);
    expect(e.avisar).toBe(true);
  });

  it('por tiempo: aunque falten km, avisa si se cumple el plazo', () => {
    const e = estadoRepuesto(
      { ...moto, kmDiario: 1 },
      { kmInstalacion: 9_900, instaladoEn: haceDias(80) },
      { vidaKm: 3_000, vidaDias: 90 },
      hoy,
    );
    expect(e.diasRestantes).toBe(10);
    expect(e.avisar).toBe(true);
  });

  it('mixto: gana lo que llegue primero y no avisa si falta para ambos', () => {
    const e = estadoRepuesto(
      moto,
      { kmInstalacion: 10_000, instaladoEn: haceDias(5) },
      { vidaKm: 6_000, vidaDias: 365 },
      hoy,
    );
    expect(e.kmRestantes).toBe(5_800);
    expect(e.diasRestantes).toBe(290);
    expect(e.avisar).toBe(false);
  });

  it('sin km diario solo cuenta el tiempo; sin vida no hay nada que calcular', () => {
    const sinKmDiario = estadoRepuesto(
      { ...moto, kmDiario: null },
      { kmInstalacion: 0, instaladoEn: haceDias(700) },
      { vidaKm: 15_000, vidaDias: 730 },
      hoy,
    );
    expect(sinKmDiario.diasRestantes).toBe(30);
    expect(sinKmDiario.avisar).toBe(false);
    expect(
      estadoRepuesto(
        moto,
        { kmInstalacion: 0, instaladoEn: hoy },
        { vidaKm: null, vidaDias: null },
        hoy,
      ).avisar,
    ).toBe(false);
  });
});

describe('puedeRepetir', () => {
  it('no repite el mismo aviso antes de 7 días', () => {
    expect(puedeRepetir(null, hoy)).toBe(true);
    expect(puedeRepetir(haceDias(6), hoy)).toBe(false);
    expect(puedeRepetir(haceDias(7), hoy)).toBe(true);
  });
});

describe('avisoDeRegreso', () => {
  const faltan = (diasRestantes: number | null, kmRestantes: number | null = null) =>
    avisoDeRegreso({ diasRestantes, kmRestantes, avisar: false });

  it('avisa una semana antes y el día que toca', () => {
    expect(faltan(8)).toBeNull();
    expect(faltan(7)).toBe(7);
    expect(faltan(1)).toBe(7);
    expect(faltan(0)).toBe(0);
    expect(faltan(-40)).toBe(0);
  });

  it('por km avisa al llegar, aunque no se sepa cuánto anda al día', () => {
    expect(faltan(null, 300)).toBeNull();
    expect(faltan(null, 0)).toBe(0);
  });
});

describe('avisoDeDocumento', () => {
  it('avisa a 30, 15 y 3 días; un día perdido no se salta el aviso', () => {
    expect(avisoDeDocumento('2027-04-15', hoy)).toBeNull();
    expect(avisoDeDocumento('2027-03-31', hoy)).toBe(30);
    expect(avisoDeDocumento('2027-03-14', hoy)).toBe(15);
    expect(avisoDeDocumento('2027-03-04', hoy)).toBe(3);
    expect(avisoDeDocumento('2027-03-01', hoy)).toBe(3);
    expect(avisoDeDocumento('2027-02-28', hoy)).toBeNull();
  });
});

describe('tocaPedirKm', () => {
  it('pide el km cuando el anotado tiene 30 días o más', () => {
    expect(tocaPedirKm(haceDias(29), null, hoy)).toBe(false);
    expect(tocaPedirKm(haceDias(30), null, hoy)).toBe(true);
  });

  it('no lo vuelve a pedir antes de 30 días', () => {
    expect(tocaPedirKm(haceDias(90), haceDias(10), hoy)).toBe(false);
    expect(tocaPedirKm(haceDias(90), haceDias(30), hoy)).toBe(true);
  });
});
