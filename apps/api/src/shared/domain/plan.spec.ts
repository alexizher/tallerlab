import { PLANES_INICIALES } from '../../../test/apoyo/planes.js';
import {
  aplicarAjustes,
  precioMensualDe,
  puedeActivarUsuario,
  puedeCrearBahia,
  quedaWhatsapp,
} from './plan.js';

const { BASICO, TALLER, PRO } = PLANES_INICIALES;

describe('límites por plan', () => {
  it('el tope de usuarios y bahías se respeta y null no limita', () => {
    expect(puedeActivarUsuario(BASICO, 1)).toBe(true);
    expect(puedeActivarUsuario(BASICO, 2)).toBe(false);
    expect(puedeCrearBahia(TALLER, 4)).toBe(true);
    expect(puedeCrearBahia(TALLER, 5)).toBe(false);
    expect(puedeActivarUsuario(PRO, 10_000)).toBe(true);
    expect(puedeCrearBahia(PRO, 10_000)).toBe(true);
  });

  it('el cupo de WhatsApp se agota al llegar al tope', () => {
    expect(quedaWhatsapp(BASICO, 0)).toBe(false);
    expect(quedaWhatsapp(TALLER, 299)).toBe(true);
    expect(quedaWhatsapp(TALLER, 300)).toBe(false);
  });
});

describe('precio mensual', () => {
  it('usa el del plan salvo que el taller tenga uno especial', () => {
    expect(precioMensualDe({ precioMensualEspecialCop: null }, TALLER)).toBe(119_000);
    expect(precioMensualDe({ precioMensualEspecialCop: 90_000 }, TALLER)).toBe(90_000);
  });
});

describe('ajustes del taller', () => {
  const { usuarios, bahias, whatsappMes, funciones } = TALLER;
  const limites = { usuarios, bahias, whatsappMes, funciones };

  it('sin ajustes devuelve lo del plan', () => {
    expect(aplicarAjustes(limites, {})).toEqual(limites);
  });

  it('distingue ilimitado de heredado y acepta un cupo en cero', () => {
    expect(aplicarAjustes(limites, { usuarios: null, whatsappMes: 0 })).toEqual({
      ...limites,
      usuarios: null,
      whatsappMes: 0,
    });
  });

  it('quita y agrega funciones sin repetirlas', () => {
    expect(
      aplicarAjustes(limites, {
        funciones: { INVENTARIO: false, CAJA_COMPLETA: true, DOMINIO_PROPIO: true },
      }).funciones,
    ).toEqual(['RECORDATORIOS_KM', 'CAJA_COMPLETA', 'DOMINIO_PROPIO']);
  });
});
