import { describe, expect, it } from 'vitest';
import { esAceiteDeMotor } from './aceite-motor.js';

describe('aceite de motor', () => {
  it.each([
    'Aceite',
    'Aceite de motor SAE 20W50',
    'ACEITE DEMO 5100 15W-50',
    'Lubral Super 5W30 sintético',
    'Lubrio 7100 10w40 4T',
  ])('%s lo es', (nombre) => expect(esAceiteDeMotor(nombre)).toBe(true));

  it.each([
    'Filtro de aceite',
    'Aceite de transmisión 10W30',
    'Aceite 80W90',
    'Aceite de caja',
    'Aceite de horquilla 10W',
    'Aceite 2T',
    'Bomba de aceite',
    'Tapón de aceite',
    'Bujía CHISPAX D7-DEMO',
  ])('%s no lo es', (nombre) => expect(esAceiteDeMotor(nombre)).toBe(false));
});
