import { describe, expect, it } from 'vitest';
import { leerPendiente, origenDeEnlace } from './reserva-pendiente';

const valida = {
  paqueteId: '5b6b3f8e-1d1c-4a43-9a43-3f0c2a7d9e10',
  fecha: '2030-01-07',
  inicio: '2030-01-07T14:00:00.000Z',
};

describe('reserva pendiente mientras el cliente entra', () => {
  it('recupera la hora que escogió', () => {
    expect(leerPendiente(JSON.stringify(valida))).toEqual(valida);
  });

  it('conserva que el cliente llegó por Telegram', () => {
    const deTelegram = { ...valida, origen: origenDeEnlace('telegram') };

    expect(leerPendiente(JSON.stringify(deTelegram))).toEqual({ ...valida, origen: 'TELEGRAM' });
    expect(origenDeEnlace(null)).toBe('WEB');
    expect(origenDeEnlace('otro')).toBe('WEB');
  });

  it('ignora lo que no sea una reserva válida', () => {
    expect(leerPendiente(null)).toBeNull();
    expect(leerPendiente('{roto')).toBeNull();
    expect(leerPendiente(JSON.stringify({ ...valida, fecha: 'mañana' }))).toBeNull();
  });
});
