import { describe, expect, it } from 'vitest';
import { contactoPagador, datosPagador } from './facturacion-suscripcion.js';

const contacto = {
  direccion: ' Calle 10 # 5-20 ',
  departamento: 'Antioquia',
  ciudad: 'Medellín',
  celular: '300 123 4567',
  telefono: null,
};

describe('contacto de quien paga', () => {
  it('quita espacios y separadores', () => {
    expect(contactoPagador.parse({ ...contacto, telefono: '(604) 123-4567' })).toEqual({
      ...contacto,
      direccion: 'Calle 10 # 5-20',
      celular: '3001234567',
      telefono: '6041234567',
    });
  });

  it('lee un perfil guardado con la ciudad escrita a mano', () => {
    expect(contactoPagador.parse({ ...contacto, ciudad: 'Medayin' }).ciudad).toBe('Medayin');
  });

  it.each([
    ['dirección corta', { direccion: 'x' }],
    ['departamento que no existe', { departamento: 'NINGUNO' }],
    ['ciudad vacía', { ciudad: ' ' }],
    ['celular en ceros', { celular: '0000000000' }],
    ['teléfono corto', { telefono: '123' }],
  ])('rechaza %s', (_caso, cambio) => {
    expect(contactoPagador.safeParse({ ...contacto, ...cambio }).success).toBe(false);
  });
});

describe('datos de quien paga', () => {
  const datos = {
    nombre: ' Ana ',
    apellido: 'Paz',
    email: 'ana@example.com',
    tipoDocumento: 'CC',
    documento: ' 1.234.567 ',
    contacto: {
      direccion: 'Calle 10 # 5-20',
      departamento: 'Antioquia',
      ciudad: 'Medellín',
      celular: '300 123 4567',
      telefono: null,
    },
  };

  it.each([
    ['Antioquia', ' medellin ', 'Medellín'],
    ['Valle del Cauca', 'Santiago de Cali', 'Cali'],
    ['Bogotá, D.C.', 'BOGOTA D.C.', 'Bogotá'],
    ['Sucre', 'tolu', 'Santiago de Tolú'],
  ])('en %s guarda "%s" como %s', (departamento, ciudad, esperada) => {
    const contacto = { ...datos.contacto, departamento, ciudad };
    expect(datosPagador.parse({ ...datos, contacto }).contacto.ciudad).toBe(esperada);
  });

  it.each([
    ['Antioquia', 'Medayin', 'Escoge una ciudad de la lista de Antioquia'],
    ['Antioquia', 'San Pedro', 'Escoge una ciudad de la lista de Antioquia'],
    ['Cundinamarca', 'bogota', 'Bogotá está en el departamento Bogotá, D.C.'],
  ])('en %s no acepta "%s"', (departamento, ciudad, mensaje) => {
    const contacto = { ...datos.contacto, departamento, ciudad };
    expect(datosPagador.safeParse({ ...datos, contacto }).error?.issues[0]?.message).toBe(mensaje);
  });

  it('quita puntos y espacios del documento', () => {
    expect(datosPagador.parse(datos)).toMatchObject({ nombre: 'Ana', documento: '1234567' });
  });

  it.each([
    [{ documento: '12A45' }, 'Ese tipo de documento solo lleva números'],
    [{ documento: '1.2' }, 'Revisa el número de documento'],
    [{ email: 'ana@correo' }, 'Revisa el correo'],
    [{ apellido: '  ' }, 'Escribe el apellido'],
  ])('rechaza %j con un mensaje que se puede mostrar', (cambio, mensaje) => {
    expect(datosPagador.safeParse({ ...datos, ...cambio }).error?.issues[0]?.message).toBe(mensaje);
  });

  it('acepta el NIT con dígito de verificación y el pasaporte con letras', () => {
    expect(
      datosPagador.safeParse({ ...datos, tipoDocumento: 'NIT', documento: '900123456-7' }).success,
    ).toBe(true);
    expect(
      datosPagador.safeParse({ ...datos, tipoDocumento: 'PP', documento: 'AB123456' }).success,
    ).toBe(true);
  });
});
