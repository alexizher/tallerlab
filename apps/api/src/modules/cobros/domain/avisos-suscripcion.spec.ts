import { correoDeAviso } from './correos-cobros.js';
import { avisoQueToca, diasEntre, urlSuscripcionDe } from './avisos-suscripcion.js';

// 3 de marzo de 2027, 6:00 p. m. en Bogotá.
const FIN = new Date('2027-03-03T23:00:00.000Z');

describe('avisoQueToca', () => {
  it('no avisa cuando faltan 4 días o más', () => {
    expect(avisoQueToca(FIN, new Date('2027-02-27T12:00:00.000Z'))).toBeNull();
  });

  it('avisa a los 3 días y también con 2 si una corrida falló', () => {
    expect(avisoQueToca(FIN, new Date('2027-02-28T12:00:00.000Z'))).toBe('PRUEBA_3_DIAS');
    expect(avisoQueToca(FIN, new Date('2027-03-01T12:00:00.000Z'))).toBe('PRUEBA_3_DIAS');
  });

  it('avisa el día antes', () => {
    expect(avisoQueToca(FIN, new Date('2027-03-02T12:00:00.000Z'))).toBe('PRUEBA_1_DIA');
  });

  it('cuenta por día de Bogotá: las 11:59 p. m. del día 28 todavía son el día 28', () => {
    // 2027-03-01T04:59Z es el 28 de febrero a las 23:59 en Bogotá: faltan 3 días.
    expect(avisoQueToca(FIN, new Date('2027-03-01T04:59:00.000Z'))).toBe('PRUEBA_3_DIAS');
    // 2027-02-28T04:59Z es el 27 a las 23:59: faltan 4 días.
    expect(avisoQueToca(FIN, new Date('2027-02-28T04:59:00.000Z'))).toBeNull();
    // 2027-03-02T05:00Z ya es el 2 de marzo en Bogotá: falta 1 día.
    expect(avisoQueToca(FIN, new Date('2027-03-02T05:00:00.000Z'))).toBe('PRUEBA_1_DIA');
  });

  it('el día del fin no avisa hasta que la prueba termina', () => {
    expect(avisoQueToca(FIN, new Date('2027-03-03T12:00:00.000Z'))).toBeNull();
    expect(avisoQueToca(FIN, new Date('2027-03-03T23:00:00.000Z'))).toBe('SOLO_LECTURA');
  });

  it('avisa del solo lectura durante una semana y luego deja de avisar', () => {
    expect(avisoQueToca(FIN, new Date('2027-03-04T12:00:00.000Z'))).toBe('SOLO_LECTURA');
    expect(avisoQueToca(FIN, new Date('2027-03-10T12:00:00.000Z'))).toBe('SOLO_LECTURA');
    expect(avisoQueToca(FIN, new Date('2027-03-11T12:00:00.000Z'))).toBeNull();
  });

  it('sin fecha de fin no hay aviso', () => {
    expect(avisoQueToca(null, new Date('2027-03-01T12:00:00.000Z'))).toBeNull();
  });
});

describe('diasEntre', () => {
  it('compara días de calendario de Bogotá, no horas', () => {
    expect(
      diasEntre(new Date('2027-03-01T04:59:00.000Z'), new Date('2027-03-01T05:00:00.000Z')),
    ).toBe(1);
  });
});

describe('correoDeAviso', () => {
  const datos = {
    nombre: 'Taller Uno',
    pruebaHasta: FIN,
    enlace: 'https://uno.tallerlab.example/taller/suscripcion',
  };

  it.each(['PRUEBA_3_DIAS', 'PRUEBA_1_DIA', 'SOLO_LECTURA'] as const)(
    '%s trae el enlace y la fecha',
    (tipo) => {
      const { asunto, texto } = correoDeAviso(tipo, datos);
      expect(asunto).toContain('Taller Uno');
      expect(texto).toContain(datos.enlace);
    },
  );

  it('el de 3 días da la fecha en hora de Bogotá y dice que no se pierden datos', () => {
    const { asunto, texto } = correoDeAviso('PRUEBA_3_DIAS', datos);
    expect(asunto).toContain('3 de marzo de 2027');
    expect(texto).toContain('solo lectura');
    expect(texto).toContain('No se pierde información');
  });
});

describe('urlSuscripcionDe', () => {
  it('antepone el slug cuando la app es por subdominio', () => {
    expect(urlSuscripcionDe('https://tallerlab.example', true)('uno')).toBe(
      'https://uno.tallerlab.example/taller/suscripcion',
    );
  });

  it('usa el dominio tal cual en modo de un solo dominio', () => {
    expect(urlSuscripcionDe('http://localhost:3001', false)('uno')).toBe(
      'http://localhost:3001/taller/suscripcion',
    );
  });
});
