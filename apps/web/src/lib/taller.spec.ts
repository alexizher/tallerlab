import { describe, expect, it } from 'vitest';
import { nombreParaMostrar, PLATAFORMA, responsableDeDatos } from './taller';

const taller = { nombre: 'Taller Prueba', razonSocial: null };

describe('nombre del taller en pantalla', () => {
  it('usa el nombre del taller y cae en TallerLab si no hay taller', () => {
    expect(nombreParaMostrar(taller)).toBe('Taller Prueba');
    expect(nombreParaMostrar(null)).toBe(PLATAFORMA);
    expect(PLATAFORMA).toBe('TallerLab');
  });

  it('el responsable de los datos es la razón social, o el nombre si no hay', () => {
    expect(responsableDeDatos({ ...taller, razonSocial: 'Taller de Motos SAS' })).toBe(
      'Taller de Motos SAS',
    );
    expect(responsableDeDatos(taller)).toBe('Taller Prueba');
    expect(responsableDeDatos(null)).toBeNull();
  });
});
