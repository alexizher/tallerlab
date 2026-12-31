import { recordatorioQueToca, type SituacionRenovacion } from './avisos-renovacion.js';
import { correoDeRecordatorio } from './correos-cobros.js';

// Pagado hasta el 31 de marzo de 2027 a las 6 a. m. en Bogotá: lo cobra la corrida del 28 a las 7.
const FIN = new Date('2027-03-31T11:00:00.000Z');
const COBRO = new Date('2027-03-28T12:00:00.000Z');
const el = (dia: string) => new Date(`2027-${dia}T12:00:00.000Z`);
const situacion = (cambios: Partial<SituacionRenovacion> = {}): SituacionRenovacion => ({
  pagadoHasta: FIN,
  pruebaHasta: null,
  gratisHasta: null,
  renovacionAutomatica: true,
  tarjetaVence: '2031-05',
  ...cambios,
});

describe('recordatorioQueToca', () => {
  it('avisa de la renovación desde 3 días antes del cobro y no el mismo día', () => {
    expect(recordatorioQueToca(situacion(), el('03-24'))).toBeNull();
    const aviso = { tipo: 'RENOVACION', fecha: COBRO };
    expect(recordatorioQueToca(situacion(), el('03-25'))).toEqual(aviso);
    expect(recordatorioQueToca(situacion(), el('03-27'))).toEqual(aviso);
    expect(recordatorioQueToca(situacion(), el('03-28'))).toBeNull();
  });

  it('avisa de la tarjeta vencida desde 7 días antes, en lugar de la renovación', () => {
    const vencida = situacion({ tarjetaVence: '2027-02' });
    expect(recordatorioQueToca(vencida, el('03-20'))).toBeNull();
    const aviso = { tipo: 'TARJETA_VENCE', fecha: COBRO };
    expect(recordatorioQueToca(vencida, el('03-21'))).toEqual(aviso);
    expect(recordatorioQueToca(vencida, el('03-26'))).toEqual(aviso);
  });

  it('anuncia el día en que de verdad corre el cobro si el periodo termina después de las 7', () => {
    const tarde = situacion({ pagadoHasta: new Date('2027-03-31T15:00:00.000Z') });
    const fecha = new Date('2027-03-29T12:00:00.000Z');
    expect(recordatorioQueToca(tarde, el('03-25'))).toBeNull();
    expect(recordatorioQueToca(tarde, el('03-26'))).toEqual({ tipo: 'RENOVACION', fecha });
    expect(recordatorioQueToca(tarde, el('03-28'))).toEqual({ tipo: 'RENOVACION', fecha });
  });

  it('da por vencida la tarjeta si el cobro pasa al mes siguiente por la hora', () => {
    // Se renueva el 31 de marzo a las 10 a. m.: lo cobra la corrida del 1 de abril.
    const finDeMes = situacion({
      pagadoHasta: new Date('2027-04-03T15:00:00.000Z'),
      tarjetaVence: '2027-03',
    });
    expect(recordatorioQueToca(finDeMes, el('03-29'))).toEqual({
      tipo: 'TARJETA_VENCE',
      fecha: new Date('2027-04-01T12:00:00.000Z'),
    });
  });

  it('acepta una tarjeta que vence el mismo mes del cobro y una sin fecha guardada', () => {
    for (const tarjetaVence of ['2027-03', null]) {
      expect(recordatorioQueToca(situacion({ tarjetaVence }), el('03-22'))).toBeNull();
      expect(recordatorioQueToca(situacion({ tarjetaVence }), el('03-26'))?.tipo).toBe(
        'RENOVACION',
      );
    }
  });

  it('sin renovación automática avisa 3 días antes de terminar, aunque la tarjeta esté vencida', () => {
    const manual = situacion({ renovacionAutomatica: false, tarjetaVence: '2027-02' });
    expect(recordatorioQueToca(manual, el('03-27'))).toBeNull();
    expect(recordatorioQueToca(manual, el('03-28'))).toEqual({ tipo: 'TERMINA', fecha: FIN });
    expect(recordatorioQueToca(manual, el('03-31'))).toBeNull();
    expect(recordatorioQueToca(manual, el('04-01'))).toBeNull();
  });

  it('una cortesía más larga aplaza el cobro y evita el aviso de que termina', () => {
    const gratisHasta = new Date('2027-04-20T15:00:00.000Z');
    expect(recordatorioQueToca(situacion({ gratisHasta }), el('03-26'))).toBeNull();
    expect(recordatorioQueToca(situacion({ gratisHasta }), el('04-18'))).toEqual({
      tipo: 'RENOVACION',
      fecha: new Date('2027-04-21T12:00:00.000Z'),
    });
    const manual = situacion({ gratisHasta, renovacionAutomatica: false });
    expect(recordatorioQueToca(manual, el('03-29'))).toBeNull();
  });
});

describe('correoDeRecordatorio', () => {
  const datos = {
    nombre: 'Taller Uno',
    enlace: 'https://uno.tallerlab.example/taller/suscripcion',
    valorCop: 5000,
    marca: 'VISA',
    ultimosCuatro: '7265',
    pagadoHasta: FIN,
    pasaASoloLectura: true,
  };

  it('el de renovación dice cuánto, cuándo y a qué tarjeta', () => {
    const { asunto, texto } = correoDeRecordatorio({ tipo: 'RENOVACION', fecha: COBRO }, datos);
    expect(asunto).toBe('La suscripción de Taller Uno se renueva el 28 de marzo de 2027');
    expect(texto).toContain('$5.000 COP a la tarjeta VISA terminada en 7265');
    expect(texto).toContain(datos.enlace);
  });

  it('el de tarjeta vencida pide otra y dice hasta cuándo está pagado', () => {
    const { texto } = correoDeRecordatorio({ tipo: 'TARJETA_VENCE', fecha: COBRO }, datos);
    expect(texto).toContain('ya estará vencida');
    expect(texto).toContain('pagada hasta el 31 de marzo de 2027');
  });

  it('el de fin explica que no hay renovación y sirve sin datos de tarjeta', () => {
    const { texto } = correoDeRecordatorio(
      { tipo: 'TERMINA', fecha: FIN },
      { ...datos, marca: null, ultimosCuatro: null },
    );
    expect(texto).toContain('termina el 31 de marzo de 2027 y no tiene renovación automática');
    expect(texto).not.toContain('null');
    expect(texto).toContain('solo lectura');
  });

  it('no anuncia solo lectura con el acceso fijado por soporte, ni una cobertura ya pasada', () => {
    const fijado = { ...datos, pasaASoloLectura: false };
    const termina = correoDeRecordatorio({ tipo: 'TERMINA', fecha: FIN }, fijado);
    expect(termina.texto).not.toContain('solo lectura');
    const aplazado = correoDeRecordatorio(
      { tipo: 'TARJETA_VENCE', fecha: new Date('2027-04-21T12:00:00.000Z') },
      fijado,
    );
    expect(aplazado.texto).not.toContain('pagada hasta');
    expect(aplazado.texto).not.toContain('solo lectura');
  });
});
