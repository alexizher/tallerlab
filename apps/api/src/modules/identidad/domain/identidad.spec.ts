import { evaluarEnlace, expiracionEnlaceDesde, VIGENCIA_ENLACE_CLAVE_MS } from './enlace-clave.js';
import { CodigoOtp, MAX_INTENTOS_OTP, VIGENCIA_OTP_MS } from './codigo-otp.js';
import { Email } from './email.js';
import {
  evaluarUso,
  expiracionRefreshDesde,
  MARGEN_REUSO_MS,
  VIGENCIA_REFRESH_MS,
} from './refresh-token.js';

const ahora = new Date('2026-10-29T12:00:00Z');

function codigo(cambios: Partial<Parameters<typeof CodigoOtp.desde>[0]> = {}): CodigoOtp {
  return CodigoOtp.desde({
    id: 'c1',
    usuarioId: 'u1',
    hash: 'abc',
    expiraEn: CodigoOtp.expiracionDesde(ahora),
    intentos: 0,
    usadoEn: null,
    ...cambios,
  });
}

describe('Email', () => {
  it('normaliza a minúsculas y sin espacios', () => {
    const email = Email.crear('  Ana@Correo.EXAMPLE ');

    expect(email.ok && email.value.valor).toBe('ana@correo.example');
  });

  it('rechaza formatos inválidos', () => {
    expect(Email.crear('sin-arroba')).toEqual({ ok: false, error: 'EMAIL_INVALIDO' });
    expect(Email.crear(`${'a'.repeat(250)}@b.example`).ok).toBe(false);
  });
});

describe('CodigoOtp', () => {
  it('vence a los 10 minutos', () => {
    expect(CodigoOtp.expiracionDesde(ahora).getTime() - ahora.getTime()).toBe(VIGENCIA_OTP_MS);
  });

  it('acepta el código correcto y lo marca usado', () => {
    const { codigo: guardado, resultado } = codigo().intentar('abc', ahora);

    expect(resultado.ok).toBe(true);
    expect(guardado.datos.usadoEn).toEqual(ahora);
    expect(guardado.intentar('abc', ahora).resultado).toEqual({
      ok: false,
      error: 'CODIGO_BLOQUEADO',
    });
  });

  it('cuenta los intentos fallidos sin mutar el original', () => {
    const original = codigo();

    const { codigo: guardado, resultado } = original.intentar('xyz', ahora);

    expect(resultado).toEqual({ ok: false, error: 'CODIGO_INVALIDO' });
    expect(guardado.datos.intentos).toBe(1);
    expect(original.datos.intentos).toBe(0);
  });

  it('se bloquea tras 5 intentos aunque luego llegue el correcto', () => {
    let actual = codigo();
    for (let i = 0; i < MAX_INTENTOS_OTP; i++) actual = actual.intentar('mal', ahora).codigo;

    expect(actual.intentar('abc', ahora).resultado).toEqual({
      ok: false,
      error: 'CODIGO_BLOQUEADO',
    });
  });

  it('rechaza un código vencido', () => {
    const vencido = codigo({ expiraEn: ahora });

    expect(vencido.intentar('abc', ahora).resultado).toEqual({
      ok: false,
      error: 'CODIGO_EXPIRADO',
    });
  });

  it('compara hashes de distinto largo sin fallar', () => {
    expect(codigo().intentar('abcd', ahora).resultado.ok).toBe(false);
  });
});

describe('refresh token', () => {
  const base = {
    id: 'r1',
    usuarioId: 'u1',
    tallerId: 't1',
    familia: 'f1',
    expiraEn: expiracionRefreshDesde(ahora),
    usadoEn: null,
    revocadoEn: null,
  };

  it('vence a los 30 días', () => {
    expect(expiracionRefreshDesde(ahora).getTime() - ahora.getTime()).toBe(VIGENCIA_REFRESH_MS);
  });

  it('distingue válido, vencido y reutilizado', () => {
    expect(evaluarUso(base, ahora)).toBe('VALIDO');
    expect(evaluarUso({ ...base, expiraEn: ahora }, ahora)).toBe('EXPIRADO');
    expect(evaluarUso({ ...base, revocadoEn: ahora }, ahora)).toBe('REUTILIZADO');
  });

  it('tolera repetir un token recién usado, pero no después del margen ni si se revocó', () => {
    const haceUnMargen = new Date(ahora.getTime() - MARGEN_REUSO_MS);
    const casi = new Date(haceUnMargen.getTime() + 1);

    expect(evaluarUso({ ...base, usadoEn: ahora }, ahora)).toBe('RECIEN_USADO');
    expect(evaluarUso({ ...base, usadoEn: casi }, ahora)).toBe('RECIEN_USADO');
    expect(evaluarUso({ ...base, usadoEn: haceUnMargen }, ahora)).toBe('REUTILIZADO');
    expect(evaluarUso({ ...base, usadoEn: ahora, revocadoEn: ahora }, ahora)).toBe('REUTILIZADO');
  });
});

describe('enlace para poner la contraseña', () => {
  const enlace = {
    id: 'e1',
    usuarioId: 'u1',
    expiraEn: expiracionEnlaceDesde(ahora),
    usadoEn: null,
  };

  it('sirve dentro de las 72 horas', () => {
    expect(evaluarEnlace(enlace, new Date(ahora.getTime() + VIGENCIA_ENLACE_CLAVE_MS - 1))).toBe(
      'VIGENTE',
    );
  });

  it('vence a las 72 horas', () => {
    expect(evaluarEnlace(enlace, new Date(ahora.getTime() + VIGENCIA_ENLACE_CLAVE_MS))).toBe(
      'VENCIDO',
    );
  });

  it('no sirve dos veces', () => {
    expect(evaluarEnlace({ ...enlace, usadoEn: ahora }, ahora)).toBe('USADO');
  });
});
