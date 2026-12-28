import { Test } from '@nestjs/testing';
import { CrearTallerPrueba, TallerPruebaModule } from '../src/cli/taller-prueba.module.js';
import { ENVIADOR_CORREO, RELOJ } from '../src/shared/domain/index.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';

const AHORA = new Date('2026-12-12T12:00:00Z');
const SLUG = 'piloto-integracion';
const EMAIL = 'admin@piloto.example';
const SLUGS = [
  SLUG,
  'piloto-correo-fallido',
  'piloto-admin-desactivado',
  'piloto-admin-compartido',
];

describe('Alta del taller de prueba (integración)', () => {
  let prisma: PrismaPlataforma;
  let alta: CrearTallerPrueba;
  let cerrar: () => Promise<void>;
  const enviar = vi.fn(async () => undefined);

  beforeAll(async () => {
    vi.stubEnv('APP_URL', 'https://tallerlab.example');
    vi.stubEnv('APP_URL_POR_TALLER', 'true');
    const modulo = await Test.createTestingModule({ imports: [TallerPruebaModule] })
      .overrideProvider(ENVIADOR_CORREO)
      .useValue({ enviar })
      .overrideProvider(RELOJ)
      .useValue({ ahora: () => AHORA })
      .compile();
    await modulo.init();
    cerrar = () => modulo.close();
    prisma = modulo.get(PrismaPlataforma);
    alta = modulo.get(CrearTallerPrueba);
  });

  afterAll(async () => {
    await cerrar?.();
    vi.unstubAllEnvs();
  });

  beforeEach(async () => {
    enviar.mockClear();
    const taller = { slug: { in: SLUGS } };
    await prisma.configuracionTaller.deleteMany({ where: { taller } });
    await prisma.taller.deleteMany({ where: taller });
    await prisma.usuario.deleteMany({ where: { email: { endsWith: '@piloto.example' } } });
  });

  const entrada = { slug: SLUG, nombre: 'Taller Piloto', email: EMAIL, dias: 15 };

  it('crea la prueba con su configuración, el administrador y un enlace de su subdominio', async () => {
    await alta.ejecutar(entrada);

    const taller = await prisma.taller.findUniqueOrThrow({
      where: { slug: SLUG },
      include: { configuracion: true, membresias: { include: { usuario: true } } },
    });
    expect(taller).toMatchObject({
      estado: 'PRUEBA',
      plan: 'TALLER',
      exentoCobro: false,
      pruebaHasta: new Date('2026-12-27T12:00:00Z'),
      configuracion: { nombre: entrada.nombre },
      membresias: [{ rol: 'ADMIN', usuario: { email: EMAIL, hashPassword: null } }],
    });
    expect(enviar).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        para: EMAIL,
        texto: expect.stringContaining(`https://${SLUG}.tallerlab.example/definir-clave#`),
      }),
    );
    await expect(alta.ejecutar({ ...entrada, email: 'otro@piloto.example' })).rejects.toThrow(
      /slug/i,
    );
    expect(await prisma.usuario.count({ where: { email: 'otro@piloto.example' } })).toBe(0);
  });

  it('reutiliza una cuenta activa sin reemplazar su contraseña', async () => {
    const usuario = await prisma.usuario.create({
      data: { email: EMAIL, hashPassword: 'hash-previo' },
    });
    const salida = await alta.ejecutar({ ...entrada, slug: 'piloto-admin-compartido' });
    expect(salida.correoEnviado).toBe(false);
    expect(
      await prisma.membresia.findUnique({
        where: { usuarioId_tallerId: { usuarioId: usuario.id, tallerId: salida.tallerId } },
      }),
    ).toMatchObject({ rol: 'ADMIN' });
    expect(enviar).not.toHaveBeenCalled();
    expect(await prisma.usuario.findUnique({ where: { id: usuario.id } })).toMatchObject({
      hashPassword: 'hash-previo',
    });
  });

  it('revierte el alta si la cuenta está desactivada', async () => {
    await prisma.usuario.create({ data: { email: EMAIL, activo: false } });
    const slug = 'piloto-admin-desactivado';
    await expect(alta.ejecutar({ ...entrada, slug })).rejects.toThrow(/activa/i);
    expect(await prisma.taller.count({ where: { slug } })).toBe(0);
  });

  it('reporta el alta persistida si falla el envío de correo', async () => {
    const slug = 'piloto-correo-fallido';
    enviar.mockRejectedValueOnce(new Error('Proveedor no disponible'));
    await expect(alta.ejecutar({ ...entrada, slug })).rejects.toThrow(/se creó/i);
    expect(await prisma.taller.count({ where: { slug } })).toBe(1);
  });
});
