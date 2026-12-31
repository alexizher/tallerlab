import { RegistroPendiente, type DatosRegistroPendiente } from './registro-pendiente.js';

const AHORA = new Date('2026-12-20T12:00:00Z');
const minutos = (n: number) => new Date(AHORA.getTime() + n * 60_000);

const datos = (cambios: Partial<DatosRegistroPendiente> = {}): DatosRegistroPendiente => ({
  id: 'r1',
  email: 'ana@correo.example',
  hashToken: 'hash-token',
  slug: 'taller-ana',
  nombreTaller: 'Taller Ana',
  vehiculos: 'MOTOS',
  nit: null,
  nombreAdmin: 'Ana',
  whatsapp: null,
  hashPassword: 'hash-clave',
  hashCodigo: 'hash-correcto',
  intentos: 0,
  expiraEn: minutos(30),
  creadoEn: AHORA,
  ip: '203.0.113.7',
  ...cambios,
});

describe('RegistroPendiente', () => {
  it('vence a los 30 minutos', () => {
    expect(RegistroPendiente.expiracionDesde(AHORA)).toEqual(minutos(30));
  });

  it('acepta el código correcto antes de vencer', () => {
    const r = RegistroPendiente.desde(datos()).codigoCorrecto('hash-correcto', minutos(29));
    expect(r.ok).toBe(true);
  });

  it('en el instante exacto del vencimiento ya no sirve', () => {
    const r = RegistroPendiente.desde(datos()).codigoCorrecto('hash-correcto', minutos(30));
    expect(r).toMatchObject({ ok: false, error: 'CODIGO_EXPIRADO' });
  });

  it('un código errado es inválido', () => {
    const r = RegistroPendiente.desde(datos()).codigoCorrecto('otro', AHORA);
    expect(r).toMatchObject({ ok: false, error: 'CODIGO_INVALIDO' });
  });
});
