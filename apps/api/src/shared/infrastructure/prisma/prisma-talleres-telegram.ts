import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client.js';
import {
  type EstadoTaller,
  estadoEfectivo,
  PERIODOS_PAGADOS,
  type PeriodosPagados,
} from '../../domain/estado-taller.js';
import { RELOJ, type Reloj } from '../../domain/reloj.js';
import type {
  ClienteConCorreo,
  CuentaTelegram,
  DatoCliente,
  TallerCercano,
  TalleresTelegram,
  TallerParaReservar,
  Ubicacion,
} from '../../domain/talleres-telegram.js';
import { UrlAppTaller } from '../taller/url-app-taller.js';
import { PrismaPlataforma } from './prisma-plataforma.service.js';

const CAMPOS = {
  id: true,
  slug: true,
  nombre: true,
  estado: true,
  pruebaHasta: true,
  exentoCobro: true,
  gratisHasta: true,
  modoAcceso: true,
  configuracion: { select: { nombre: true, direccion: true } },
} as const satisfies Prisma.TallerSelect;

type Fila = Prisma.TallerGetPayload<{ select: typeof CAMPOS }>;

const FICHA_VIGENTE = { archivadoEn: null, borradoAtendidoEn: null } as const;
const LETRAS_MINIMAS = 3;
/** Cada palabra es una condición más en la consulta: un mensaje largo no es un nombre. */
const LARGO_MAXIMO = 80;
const PALABRAS_MAXIMAS = 6;
/** Se leen de más porque algunos talleres que coinciden no reciben reservas. */
const MARGEN_BUSQUEDA = 4;
/** Palabras que la gente antepone al nombre y que no ayudan a encontrarlo. */
const DE_RELLENO: ReadonlySet<string> = new Set(['taller', 'el', 'la', 'los', 'las', 'de', 'en']);
const KM_POR_GRADO = 111;
const RADIO_TIERRA_KM = 6371;

/** Solo quedan letras y números sin tilde: nada que LIKE pueda leer como comodín. */
function palabrasDe(nombre: string): string[] {
  if (nombre.length > LARGO_MAXIMO) return [];
  const palabras = nombre
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  const utiles = [...new Set(palabras)].filter((palabra) => !DE_RELLENO.has(palabra));
  const sirve =
    utiles.length <= PALABRAS_MAXIMAS && utiles.some(({ length }) => length >= LETRAS_MINIMAS);
  return sirve ? utiles : [];
}

function distanciaKm(a: Ubicacion, b: Ubicacion): number {
  const rad = (grados: number) => (grados * Math.PI) / 180;
  const h =
    Math.sin(rad(b.latitud - a.latitud) / 2) ** 2 +
    Math.cos(rad(a.latitud)) *
      Math.cos(rad(b.latitud)) *
      Math.sin(rad(b.longitud - a.longitud) / 2) ** 2;
  return 2 * RADIO_TIERRA_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** El webhook del bot no trae taller: aquí se busca entre todos, solo con datos públicos. */
@Injectable()
export class PrismaTalleresTelegram implements TalleresTelegram {
  constructor(
    private readonly prisma: PrismaPlataforma,
    private readonly urlApp: UrlAppTaller,
    @Inject(PERIODOS_PAGADOS) private readonly periodos: PeriodosPagados,
    @Inject(RELOJ) private readonly reloj: Reloj,
  ) {}

  async porSlug(slug: string): Promise<TallerParaReservar | null> {
    const fila = await this.prisma.taller.findUnique({ where: { slug }, select: CAMPOS });
    return fila && (await this.recibeReservas(fila)) ? this.aTaller(fila) : null;
  }

  async porNombre(nombre: string, maximo: number): Promise<TallerParaReservar[]> {
    const palabras = palabrasDe(nombre);
    if (palabras.length === 0) return [];
    const coinciden = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT t.id FROM taller t
      LEFT JOIN configuracion_taller c ON c.taller_id = t.id
      WHERE t.estado <> 'SUSPENDIDO' AND ${Prisma.join(
        palabras.map(
          (palabra) => Prisma.sql`
            translate(lower(coalesce(c.nombre, t.nombre)), 'áéíóúüñ', 'aeiouun')
              LIKE ${`%${palabra}%`}`,
        ),
        ' AND ',
      )}
      ORDER BY coalesce(c.nombre, t.nombre), t.id
      LIMIT ${maximo * MARGEN_BUSQUEDA}`;
    const filas = await this.prisma.taller.findMany({
      where: { id: { in: coinciden.map(({ id }) => id) } },
      select: CAMPOS,
    });
    const reciben = await Promise.all(filas.map((fila) => this.recibeReservas(fila)));
    return filas
      .filter((_, i) => reciben[i])
      .map((fila) => this.aTaller(fila))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
      .slice(0, maximo);
  }

  async delChat(chatId: string): Promise<TallerParaReservar[]> {
    const usuario = await this.prisma.usuario.findFirst({
      where: { telegramChatId: chatId, activo: true },
      select: {
        clientes: { where: FICHA_VIGENTE, select: { taller: { select: CAMPOS } } },
        membresias: { where: { activo: true }, select: { taller: { select: CAMPOS } } },
      },
    });
    const suyos = [...(usuario?.clientes ?? []), ...(usuario?.membresias ?? [])];
    const filas = [...new Map(suyos.map(({ taller }) => [taller.id, taller])).values()];
    const reciben = await Promise.all(filas.map((fila) => this.recibeReservas(fila)));
    return filas
      .filter((_, i) => reciben[i])
      .map((fila) => this.aTaller(fila))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }

  async cuentaDelChat(chatId: string): Promise<CuentaTelegram | null> {
    const usuario = await this.prisma.usuario.findFirst({
      where: { telegramChatId: chatId, activo: true },
      select: {
        id: true,
        clientes: { where: FICHA_VIGENTE, select: { taller: { select: CAMPOS } } },
      },
    });
    if (!usuario) return null;
    const talleres = await Promise.all(
      usuario.clientes.map(async ({ taller }) => ({
        taller,
        estado: await this.estadoDe(taller),
      })),
    );
    return {
      usuarioId: usuario.id,
      esCliente: usuario.clientes.length > 0,
      talleres: talleres
        .filter(({ estado }) => estado !== 'SUSPENDIDO')
        .map(({ taller, estado }) => ({
          tallerId: taller.id,
          nombre: taller.configuracion?.nombre ?? taller.nombre,
          url: this.urlApp.deSlug(taller.slug),
          soloLectura: estado === 'SOLO_LECTURA',
        })),
    };
  }

  async clientesPor({ tipo, valor }: DatoCliente): Promise<ClienteConCorreo[]> {
    const fichas = await this.prisma.cliente.findMany({
      where: {
        ...FICHA_VIGENTE,
        ...(tipo === 'placa' && { motos: { some: { placa: valor } } }),
        usuario: { activo: true, email: tipo === 'correo' ? valor : { not: null } },
        taller: { estado: { not: 'SUSPENDIDO' } },
      },
      distinct: ['usuarioId'],
      select: { usuarioId: true, tallerId: true, usuario: { select: { email: true } } },
    });
    return fichas.flatMap(({ usuarioId, tallerId, usuario }) =>
      usuario.email ? [{ usuarioId, tallerId, correo: usuario.email }] : [],
    );
  }

  async cercanos(desde: Ubicacion, radioKm: number): Promise<TallerCercano[]> {
    const grados = radioKm / KM_POR_GRADO;
    // Un grado de longitud se achica al alejarse del ecuador.
    const gradosLongitud = grados / Math.max(0.01, Math.cos((desde.latitud * Math.PI) / 180));
    const filas = await this.prisma.taller.findMany({
      where: {
        configuracion: {
          latitud: { gte: desde.latitud - grados, lte: desde.latitud + grados },
          longitud: { gte: desde.longitud - gradosLongitud, lte: desde.longitud + gradosLongitud },
        },
      },
      select: {
        ...CAMPOS,
        configuracion: {
          select: { ...CAMPOS.configuracion.select, latitud: true, longitud: true },
        },
      },
    });
    const enRadio = filas
      .flatMap((fila) => {
        const { latitud = null, longitud = null } = fila.configuracion ?? {};
        if (latitud === null || longitud === null) return [];
        return [{ fila, km: distanciaKm(desde, { latitud, longitud }) }];
      })
      .filter(({ km }) => km <= radioKm)
      .sort((a, b) => a.km - b.km);
    const reciben = await Promise.all(enRadio.map(({ fila }) => this.recibeReservas(fila)));
    return enRadio
      .filter((_, i) => reciben[i])
      .map(({ fila, km }) => ({ ...this.aTaller(fila), km }));
  }

  async slugDe(tallerId: string): Promise<string> {
    const { slug } = await this.prisma.taller.findUniqueOrThrow({
      where: { id: tallerId },
      select: { slug: true },
    });
    return slug;
  }

  private async recibeReservas(fila: Fila): Promise<boolean> {
    return ['ACTIVO', 'PRUEBA'].includes(await this.estadoDe(fila));
  }

  private async estadoDe(fila: Fila): Promise<EstadoTaller> {
    const ahora = this.reloj.ahora();
    return estadoEfectivo(fila, await this.periodos.vigenteHasta(fila.id, ahora), ahora);
  }

  private aTaller({ slug, nombre, configuracion }: Fila): TallerParaReservar {
    return {
      slug,
      nombre: configuracion?.nombre ?? nombre,
      direccion: configuracion?.direccion ?? null,
      urlReservas: `${this.urlApp.deSlug(slug)}/reservar?origen=telegram`,
    };
  }
}
