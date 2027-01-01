import { avisosDePago } from './avisos-pago.js';

const creado = new Date('2026-12-16T10:00:00Z');
const despues = new Date('2026-12-16T12:00:00Z');
describe('avisosDePago', () => {
  it.each(['RECHAZADO', 'FALLIDO'])('avisa cada fallo %s', (estado) => {
    expect(avisosDePago(estado, false, creado, creado)).toEqual(['FALLO']);
  });
  it('retira solo los tipos ya enviados a ese destinatario', () => {
    expect(avisosDePago('RECHAZADO', true, creado, despues, ['FALLO'])).toEqual([]);
    expect(avisosDePago('PENDIENTE', true, creado, despues, ['PENDIENTE'])).toEqual([]);
    expect(avisosDePago('PENDIENTE', false, creado, despues, ['ABANDONADO'])).toEqual([]);
  });
  it('avisa una vez que el pago quedó aprobado', () => {
    expect(avisosDePago('APROBADO', true, creado, despues, ['PENDIENTE'])).toEqual(['APROBADO']);
    expect(avisosDePago('APROBADO', true, creado, despues, ['APROBADO'])).toEqual([]);
  });
  it('avisa pendiente conocido y recuerda el abandono solo desde las dos horas', () => {
    expect(avisosDePago('PENDIENTE', true, creado, creado)).toEqual(['PENDIENTE']);
    expect(avisosDePago('PENDIENTE', false, creado, new Date(despues.getTime() - 1))).toEqual([]);
    expect(avisosDePago('PENDIENTE', false, creado, despues)).toEqual(['ABANDONADO']);
  });
  it('nunca junta PENDIENTE y ABANDONADO para el mismo cobro', () => {
    expect(avisosDePago('PENDIENTE', true, creado, despues)).toEqual(['PENDIENTE']);
    expect(avisosDePago('PENDIENTE', false, creado, despues)).toEqual(['ABANDONADO']);
  });
});
