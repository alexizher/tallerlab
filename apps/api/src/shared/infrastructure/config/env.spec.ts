import { loadEnv } from './env.js';

const valid = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  DATABASE_URL_APP: 'postgresql://app:p@localhost:5432/db',
  CORS_ORIGIN: 'http://localhost:3001',
  JWT_SECRET: 'j'.repeat(32),
  OTP_PEPPER: 'p'.repeat(32),
  ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
  S3_ENDPOINT: 'http://localhost:8333',
  S3_BUCKET: 'tallerlab',
  S3_ACCESS_KEY_ID: 'local',
  S3_SECRET_ACCESS_KEY: 'local',
};

describe('loadEnv', () => {
  it('aplica valores por defecto', () => {
    expect(loadEnv(valid)).toEqual({
      ...valid,
      NODE_ENV: 'development',
      PORT: 3000,
      EMULADOR_URL: 'http://127.0.0.1:4010',
      EMULADOR_PUBLICO_URL: 'http://127.0.0.1:4010',
      OUTBOX_POLL_MS: 2000,
      COOKIE_SECURE: true,
      APP_VERSION: 'dev',
      GIT_COMMIT: 'local',
      S3_REGION: 'auto',
      APP_URL: 'http://localhost:3001',
      APP_URL_POR_TALLER: false,
      REGISTRO_DIAS_PRUEBA: 14,
      VAPID_SUBJECT: 'mailto:taller@tallerlab.example',
      S3_CREAR_BUCKET: false,
      PAYMENTS_PROVIDER: 'off',
    });
  });

  it('exige remitente si hay llave de correo', () => {
    expect(() => loadEnv({ ...valid, CORREO_API_KEY: 're_x' })).toThrow('CORREO_REMITENTE');
  });

  it('exige el correo en producción', () => {
    expect(() => loadEnv({ ...valid, NODE_ENV: 'production' })).toThrow('CORREO_API_KEY');
  });

  it('exige configurar juntas las claves de Turnstile', () => {
    expect(() => loadEnv({ ...valid, TURNSTILE_SITE_KEY: 'sitekey' })).toThrow(
      'TURNSTILE_SECRET_KEY',
    );
    expect(() => loadEnv({ ...valid, TURNSTILE_SECRET_KEY: 'secreto' })).toThrow(
      'TURNSTILE_SITE_KEY',
    );
  });

  describe('en producción', () => {
    const prod = {
      ...valid,
      NODE_ENV: 'production',
      CORREO_API_KEY: 're_x',
      CORREO_REMITENTE: 'a@b.example',
    };

    it('arranca con secretos propios y cookie segura', () => {
      expect(() => loadEnv(prod)).not.toThrow();
    });

    it('rechaza la cookie sin HTTPS', () => {
      expect(() => loadEnv({ ...prod, COOKIE_SECURE: 'false' })).toThrow('COOKIE_SECURE');
    });

    it('rechaza las claves de Turnstile de pruebas en producción', () => {
      expect(() =>
        loadEnv({
          ...prod,
          TURNSTILE_SITE_KEY: '1x00000000000000000000AA',
          TURNSTILE_SECRET_KEY: '1x0000000000000000000000000000000AA',
        }),
      ).toThrow(/TURNSTILE_SITE_KEY, TURNSTILE_SECRET_KEY/);
    });

    it('rechaza secretos de ejemplo', () => {
      expect(() => loadEnv({ ...prod, JWT_SECRET: `cambiar-${'x'.repeat(40)}` })).toThrow(
        'JWT_SECRET',
      );
    });
  });

  it('falla nombrando las variables faltantes', () => {
    expect(() => loadEnv({ CORS_ORIGIN: 'nada' })).toThrow(
      'Variables de entorno inválidas o faltantes: DATABASE_URL, DATABASE_URL_APP, CORS_ORIGIN, JWT_SECRET, ENCRYPTION_KEY, OTP_PEPPER, S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY',
    );
  });

  it('permite desactivar los días de prueba para simular el primer cobro', () => {
    expect(loadEnv({ ...valid, REGISTRO_DIAS_PRUEBA: '0' }).REGISTRO_DIAS_PRUEBA).toBe(0);
    expect(() => loadEnv({ ...valid, REGISTRO_DIAS_PRUEBA: '-1' })).toThrow('REGISTRO_DIAS_PRUEBA');
  });
});

describe('configuración de PagoSim', () => {
  const pagosim = {
    ...valid,
    PAYMENTS_PROVIDER: 'pagosim',
    PAGOSIM_PUBLIC_KEY: 'publica',
    PAGOSIM_PRIVATE_KEY: 'privada',
    PAGOSIM_P_CUST_ID_CLIENTE: '1001',
    PAGOSIM_P_KEY: 'firma',
    PAGOSIM_TEST: 'true',
    PAYMENTS_PUBLIC_BASE_URL: 'https://tallerlab.example',
  };

  it('arranca con PagoSim configurado y distingue el modo de pruebas', () => {
    expect(loadEnv(pagosim)).toMatchObject({ PAYMENTS_PROVIDER: 'pagosim', PAGOSIM_TEST: true });
    expect(loadEnv({ ...pagosim, PAGOSIM_TEST: 'false' }).PAGOSIM_TEST).toBe(false);
  });

  it('exige todas las variables de PagoSim cuando se habilita', () => {
    for (const campo of [
      'PAGOSIM_PUBLIC_KEY',
      'PAGOSIM_PRIVATE_KEY',
      'PAGOSIM_P_CUST_ID_CLIENTE',
      'PAGOSIM_P_KEY',
      'PAGOSIM_TEST',
      'PAYMENTS_PUBLIC_BASE_URL',
    ])
      expect(() => loadEnv({ ...pagosim, [campo]: undefined })).toThrow(campo);
  });
});
