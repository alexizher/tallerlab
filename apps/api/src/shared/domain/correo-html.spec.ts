import { htmlDeTexto } from './correo-html.js';

const SITIO = 'https://tallerlab.example';

describe('htmlDeTexto', () => {
  it('separa párrafos y convierte la etiqueta en enlace', () => {
    const html = htmlDeTexto(
      'Hola',
      'Uno\nDos\n\nPoner tu logo: https://a.tallerlab.example/taller',
      SITIO,
    );
    expect(html).toContain('Uno<br>Dos</p>');
    expect(html).toMatch(
      /<a href="https:\/\/a\.tallerlab\.example\/taller"[^>]*>Poner tu logo<\/a>/,
    );
  });
  it('deja como enlace una dirección en medio de la frase', () => {
    const html = htmlDeTexto('Hola', 'Abre https://a.co/x?a=1&b=2 hoy', SITIO);
    expect(html).toMatch(
      /Abre <a href="https:\/\/a\.co\/x\?a=1&amp;b=2"[^>]*>https:\/\/a\.co\/x\?a=1&amp;b=2<\/a> hoy/,
    );
  });
  it('escapa lo que escribió una persona, también en el asunto y dentro de un enlace', () => {
    const html = htmlDeTexto(
      '<b>x</b>',
      '<img src=x onerror=alert(1)>\nVer: https://a.co/"><i>',
      SITIO,
    );
    expect(html).not.toMatch(/<b>|<img|<i>/);
  });
  it.each([
    'https://sitio-falso.example/x',
    'https://tallerlab.example.sitio-falso.example/x',
    'https://falsotallerlab.example/x',
    'https://tallerlab.example@sitio-falso.example/x',
    'http://tallerlab.example/x',
  ])('muestra la dirección completa si el enlace no es del sitio: %s', (url) => {
    const html = htmlDeTexto('Hola', `Ver tu cita: ${url}`, SITIO);
    expect(html).toContain(`>${url}</a>`);
    expect(html).not.toContain('>Ver tu cita</a>');
  });
});
