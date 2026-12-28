import { suscripcionPush } from '@tallerlab/contracts';
import { describe, expect, it } from 'vitest';
import {
  crearSuscripcionSimulada,
  pushSimuladoActivo,
  recordarPushSimulado,
} from './push-simulado';

describe('suscripción push simulada', () => {
  it('cumple el contrato que valida la API', () => {
    const suscripcion = crearSuscripcionSimulada(() => 'abc');
    expect(suscripcionPush.parse(suscripcion).endpoint).toBe('https://push.tallerlab.example/abc');
  });

  it('queda activa después de recordarla', () => {
    const datos = new Map<string, string>();
    const almacen = {
      getItem: (clave: string) => datos.get(clave) ?? null,
      setItem: (clave: string, valor: string) => void datos.set(clave, valor),
    };
    expect(pushSimuladoActivo(almacen)).toBe(false);
    recordarPushSimulado(almacen, 'https://push.tallerlab.example/abc');
    expect(pushSimuladoActivo(almacen)).toBe(true);
  });
});
