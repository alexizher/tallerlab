import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorApi } from './api';
import {
  avisoDeTaller,
  cargarTaller,
  nombreParaMostrar,
  PLATAFORMA,
  problemaDe,
  responsableDeDatos,
} from './taller';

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

describe('dirección sin taller', () => {
  it('solo la API dice que el taller no existe: un corte de red no cuenta', () => {
    expect(problemaDe(new ErrorApi(404, 'x', 'TALLER_NO_EXISTE'))).toBe('NO_EXISTE');
    expect(problemaDe(new ErrorApi(403, 'x', 'TALLER_SUSPENDIDO'))).toBe('SUSPENDIDO');
    expect(problemaDe(new ErrorApi(404, 'x'))).toBeNull();
    expect(problemaDe(new TypeError('Failed to fetch'))).toBeNull();
  });

  it('distingue el dominio principal de una dirección mal escrita', () => {
    expect(avisoDeTaller('NO_EXISTE', 'tallerlab.example').titulo).toBe(
      'Falta el nombre del taller',
    );
    expect(avisoDeTaller('NO_EXISTE', 'moto-rayo.tallerlab.example').texto).toContain(
      'moto-rayo.tallerlab.example',
    );
  });
});

describe('cargarTaller', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('reutiliza los datos recién llegados y los vuelve a pedir después', async () => {
    vi.useFakeTimers();
    const vitrina = {
      nombre: 'Taller Prueba',
      vehiculos: 'MOTOS',
      razonSocial: null,
      nit: null,
      correoContacto: null,
      direccion: null,
      whatsapp: null,
      horario: null,
      logoUrl: null,
      colorPrimario: null,
      colorSecundario: null,
      ingresoTitulo: null,
      ingresoTexto: null,
      latitud: null,
      longitud: null,
    };
    const pedir = vi.fn(async () => Response.json(vitrina));
    vi.stubGlobal('fetch', pedir);

    await cargarTaller();
    await cargarTaller();
    expect(pedir).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(31_000);
    await cargarTaller();
    expect(pedir).toHaveBeenCalledTimes(2);
  });
});
