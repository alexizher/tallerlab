import type { Server } from 'node:http';
import { Client } from 'pg';
import request from 'supertest';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import type { Env } from '../../src/shared/infrastructure/config/env.js';
import { TokenAcceso } from '../../src/shared/infrastructure/auth/token-acceso.js';

/** Slug del taller con el que corren las pruebas que no comparan talleres. */
export const SLUG_PRUEBA = 'taller-prueba';

export interface ActorDePrueba {
  readonly id: string;
  /** Listo para la cabecera Authorization: `Bearer <jwt>`. */
  readonly token: string;
}

export interface TallerDePrueba {
  readonly tallerId: string;
  readonly slug: string;
  /** Cabecera con la que la web dice el taller del subdominio. */
  readonly cabecera: { readonly 'X-Taller': string };
  readonly admin: ActorDePrueba;
  readonly recepcion: ActorDePrueba;
  readonly mecanico: ActorDePrueba;
  readonly cliente: ActorDePrueba & { readonly clienteId: string };
}

const tokens = new TokenAcceso({ JWT_SECRET: process.env['JWT_SECRET'] } as Env);

/** Token de acceso firmado para un usuario en un taller. */
export async function firmarToken(usuario: Parameters<TokenAcceso['firmar']>[0]): Promise<string> {
  return `Bearer ${await tokens.firmar(usuario)}`;
}

async function asegurarTaller(prisma: PrismaClient, slug: string): Promise<string> {
  const taller = await prisma.taller.upsert({
    where: { slug },
    create: { slug, nombre: `Taller ${slug}`, plan: 'PRO', estado: 'ACTIVO', exentoCobro: true },
    update: { estado: 'ACTIVO', exentoCobro: true },
    select: { id: true },
  });
  return taller.id;
}

/**
 * Crea (o reutiliza) el taller `slug` con un admin, una recepcionista, un mecánico y un
 * cliente, cada uno con su token firmado para ese taller.
 */
export async function crearTallerDePrueba(
  prisma: PrismaClient,
  slug: string,
): Promise<TallerDePrueba> {
  const tallerId = await asegurarTaller(prisma, slug);
  const personal = async (rol: 'ADMIN' | 'RECEPCION' | 'MECANICO'): Promise<ActorDePrueba> => {
    const id = await crearPersonal(prisma, tallerId, `${rol.toLowerCase()}@${slug}.example`, rol);
    return { id, token: await firmarToken({ id, rol, tallerId }) };
  };
  const { usuarioId, clienteId } = await crearCliente(prisma, tallerId, `cliente@${slug}.example`);
  return {
    tallerId,
    slug,
    cabecera: { 'X-Taller': slug },
    admin: await personal('ADMIN'),
    recepcion: await personal('RECEPCION'),
    mecanico: await personal('MECANICO'),
    cliente: {
      id: usuarioId,
      clienteId,
      token: await firmarToken({ id: usuarioId, rol: 'CLIENTE', tallerId }),
    },
  };
}

/** Usuario del personal con su membresía en el taller. */
export async function crearPersonal(
  prisma: PrismaClient,
  tallerId: string,
  email: string,
  rol: 'ADMIN' | 'RECEPCION' | 'MECANICO',
  datos: { nombre?: string; hashPassword?: string; activo?: boolean } = {},
): Promise<string> {
  const usuario = await prisma.usuario.upsert({
    where: { email },
    create: { email, ...datos },
    update: datos,
    select: { id: true },
  });
  await prisma.membresia.upsert({
    where: { usuarioId_tallerId: { usuarioId: usuario.id, tallerId } },
    create: { usuarioId: usuario.id, tallerId, rol },
    update: { rol },
  });
  return usuario.id;
}

/** Cuenta de cliente con su ficha en el taller. */
export async function crearCliente(
  prisma: PrismaClient,
  tallerId: string,
  email: string,
  nombre = 'Cliente de prueba',
): Promise<{ usuarioId: string; clienteId: string }> {
  const usuario = await prisma.usuario.upsert({
    where: { email },
    create: { email },
    update: {},
    select: { id: true },
  });
  const cliente = await prisma.cliente.upsert({
    where: { tallerId_usuarioId: { tallerId, usuarioId: usuario.id } },
    create: { tallerId, usuarioId: usuario.id, nombre, aceptaTratamientoDatosEn: new Date() },
    update: {},
    select: { id: true },
  });
  return { usuarioId: usuario.id, clienteId: cliente.id };
}

type Metodo = 'get' | 'post' | 'put' | 'patch' | 'delete';

/** supertest con la cabecera X-Taller puesta en cada petición. */
export function conTaller(
  server: Server,
  slug: string = SLUG_PRUEBA,
): Record<Metodo, (url: string) => request.Test> {
  const r = request(server);
  const con = (m: Metodo) => (url: string) => r[m](url).set('X-Taller', slug);
  return {
    get: con('get'),
    post: con('post'),
    put: con('put'),
    patch: con('patch'),
    delete: con('delete'),
  };
}

async function tallerPorSql(slug: string): Promise<string> {
  const db = new Client({ connectionString: process.env['DATABASE_URL'] });
  await db.connect();
  try {
    const { rows } = await db.query<{ id: string }>(
      `INSERT INTO taller (id, slug, nombre, plan, estado, exento_cobro)
       VALUES (gen_random_uuid(), $1, $2, 'PRO', 'ACTIVO', true)
       ON CONFLICT (slug) DO UPDATE SET exento_cobro = true
       RETURNING id`,
      [slug, `Taller ${slug}`],
    );
    return rows[0]!.id;
  } finally {
    await db.end();
  }
}

/** Id del taller de SLUG_PRUEBA, creado al importar este archivo. */
export const tallerId = await tallerPorSql(SLUG_PRUEBA);

let ultimoNumero = 0;

/** Número de orden que no se repite dentro de la corrida de pruebas. */
export const numeroOrden = (): number => ++ultimoNumero;
