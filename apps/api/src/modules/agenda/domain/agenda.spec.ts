import type { Horario } from '@tallerlab/contracts';
import {
  diaSemanaColombia,
  fechaColombia,
  instanteColombia,
} from '../../../shared/domain/index.js';
import {
  bahiasLibres,
  cuposDelDia,
  cuposDisponibles,
  esCupoDelHorario,
  respetaAnticipacion,
} from './cupos.js';
import { Reserva } from './reserva.js';

const horario: Horario = [
  { dia: 0, cerrado: true },
  ...[1, 2, 3, 4, 5].map((dia) => ({ dia, abre: '08:00', cierra: '12:00' })),
  { dia: 6, abre: '08:00', cierra: '09:00' },
];
const LUNES = '2030-01-07';
const hora = (h: string) => instanteColombia(LUNES, h);

describe('hora de Colombia', () => {
  it('convierte entre hora local y UTC con desfase de 5 horas', () => {
    expect(instanteColombia(LUNES, '08:00').toISOString()).toBe('2030-01-07T13:00:00.000Z');
    expect(fechaColombia(new Date('2030-01-08T03:00:00Z'))).toBe(LUNES);
    expect(diaSemanaColombia(LUNES)).toBe(1);
  });
});

describe('cupos', () => {
  it('arrancan cada 30 minutos y terminan antes del cierre', () => {
    const cupos = cuposDelDia(LUNES, horario, 90);

    expect(cupos[0]).toEqual({ inicio: hora('08:00'), fin: hora('09:30') });
    expect(cupos.at(-1)).toEqual({ inicio: hora('10:30'), fin: hora('12:00') });
    expect(cupos).toHaveLength(6);
  });

  it('con turnos, solo se ofrecen esas horas y las que caben antes del cierre', () => {
    const conTurnos: Horario = horario.map((d) =>
      'cerrado' in d ? d : { ...d, turnos: ['08:30', '10:00', '11:00'] },
    );
    expect(cuposDelDia(LUNES, conTurnos, 60).map((c) => c.inicio)).toEqual([
      hora('08:30'),
      hora('10:00'),
      hora('11:00'),
    ]);
    // Un servicio de 90 min a las 11:00 terminaría después de las 12:00.
    expect(cuposDelDia(LUNES, conTurnos, 90)).toHaveLength(2);
  });

  it('no hay cupos el día cerrado ni si el servicio no cabe', () => {
    expect(cuposDelDia('2030-01-06', horario, 60)).toEqual([]);
    expect(cuposDelDia('2030-01-12', horario, 90)).toEqual([]);
  });

  it('una bahía ocupada deja libres las demás', () => {
    const ocupaciones = [{ bahiaId: 'b1', inicio: hora('08:00'), fin: hora('09:00') }];

    expect(
      bahiasLibres({ inicio: hora('08:30'), fin: hora('09:30') }, ['b1', 'b2'], ocupaciones),
    ).toEqual(['b2']);
    expect(
      bahiasLibres({ inicio: hora('09:00'), fin: hora('10:00') }, ['b1'], ocupaciones),
    ).toEqual(['b1']);
  });

  it('solo ofrece cupos con bahía libre y una hora de anticipación', () => {
    const disponibles = cuposDisponibles({
      fecha: LUNES,
      horario,
      duracionMin: 60,
      bahias: ['b1'],
      ocupaciones: [{ bahiaId: 'b1', inicio: hora('10:00'), fin: hora('11:00') }],
      ahora: hora('08:15'),
    });

    // 09:30, 10:00 y 10:30 se cruzan con la ocupación de 10:00 a 11:00.
    expect(disponibles.map((c) => c.inicio)).toEqual([hora('11:00')]);
    expect(respetaAnticipacion(hora('09:15'), hora('08:15'))).toBe(true);
  });

  it('reconoce si una hora es un cupo del horario', () => {
    expect(esCupoDelHorario(hora('08:30'), LUNES, horario, 60)).toBe(true);
    expect(esCupoDelHorario(hora('08:15'), LUNES, horario, 60)).toBe(false);
    expect(esCupoDelHorario(hora('11:30'), LUNES, horario, 60)).toBe(false);
  });
});

describe('Reserva', () => {
  const cliente = { id: 'u1', rol: 'CLIENTE' as const, tallerId: 't1' };
  const recepcion = { id: 'r1', rol: 'RECEPCION' as const, tallerId: 't1' };
  const datos = {
    motoId: 'm1',
    paqueteId: 'p1',
    motivo: null,
    bahiaId: 'b1',
    inicio: hora('10:00'),
    fin: hora('11:00'),
    origen: 'WEB' as const,
  };

  it('al programarse emite ReservaCreada', () => {
    const reserva = Reserva.programar('r1', datos);

    expect(reserva.estado.estado).toBe('ACTIVA');
    expect(reserva.pullEvents().map((e) => e.type)).toEqual(['agenda.reserva_creada']);
  });

  it('el cliente cancela hasta 2 horas antes; el personal siempre', () => {
    const tarde = hora('08:30');

    expect(
      Reserva.desde('r', { ...datos, estado: 'ACTIVA' }).cancelar(cliente, hora('08:00')).ok,
    ).toBe(true);
    expect(Reserva.desde('r', { ...datos, estado: 'ACTIVA' }).cancelar(cliente, tarde)).toEqual({
      ok: false,
      error: 'FUERA_DE_PLAZO',
    });
    const porRecepcion = Reserva.desde('r', { ...datos, estado: 'ACTIVA' });
    expect(porRecepcion.cancelar(recepcion, tarde).ok).toBe(true);
    expect(porRecepcion.pullEvents().map((e) => e.type)).toEqual(['agenda.reserva_cancelada']);
  });

  it('no cambia una reserva cancelada y registra la reprogramación', () => {
    const cancelada = Reserva.desde('r', { ...datos, estado: 'CANCELADA' });
    expect(cancelada.cancelar(recepcion, hora('08:00'))).toEqual({
      ok: false,
      error: 'NO_ESTA_ACTIVA',
    });

    const activa = Reserva.desde('r', { ...datos, estado: 'ACTIVA' });
    const nuevo = { inicio: hora('11:00'), fin: hora('12:00'), bahiaId: 'b2' };
    expect(activa.reprogramar(cliente, nuevo, hora('07:00')).ok).toBe(true);
    expect(activa.estado).toMatchObject(nuevo);
    expect(activa.pullEvents()[0]?.payload).toMatchObject({
      inicioAnterior: hora('10:00').toISOString(),
      inicio: hora('11:00').toISOString(),
    });
  });
});
