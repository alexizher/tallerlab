import { describe, expect, it } from 'vitest';
import { leerAjustes, leerPlan } from './formularios';

const formulario = (datos: Record<string, string>) => {
  const f = new FormData();
  for (const [campo, valor] of Object.entries(datos)) f.set(campo, valor);
  return f;
};

describe('formularios del panel de plataforma', () => {
  it('un ajuste vacío se hereda del plan y "sin tope" manda sobre el número', () => {
    expect(
      leerAjustes(
        formulario({
          usuarios: '',
          bahias: '4',
          bahiasSinTope: 'on',
          whatsappMes: '0',
          INVENTARIO: 'no',
          CAJA_COMPLETA: '',
          DOMINIO_PROPIO: 'si',
        }),
      ),
    ).toEqual({
      bahias: null,
      whatsappMes: 0,
      funciones: { INVENTARIO: false, DOMINIO_PROPIO: true },
    });
    expect(leerAjustes(formulario({ usuarios: '', bahias: '', whatsappMes: '' }))).toEqual({});
  });

  it('lee un plan completo y rechaza uno con el tope vacío', () => {
    const datos = {
      nombre: 'Taller',
      precioMensualCop: '125000',
      usuarios: '8',
      bahiasSinTope: 'on',
      whatsappMes: '300',
      INVENTARIO: 'on',
      motivo: 'Ajuste anual',
    };
    expect(leerPlan(formulario(datos))).toEqual({
      nombre: 'Taller',
      precioMensualCop: 125_000,
      usuarios: 8,
      bahias: null,
      whatsappMes: 300,
      funciones: ['INVENTARIO'],
      motivo: 'Ajuste anual',
    });
    expect(leerPlan(formulario({ ...datos, usuarios: '' }))).toBeNull();
    expect(leerPlan(formulario({ ...datos, whatsappMes: '' }))).toBeNull();
  });
});
