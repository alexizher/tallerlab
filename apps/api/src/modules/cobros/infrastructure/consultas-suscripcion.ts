import { BadRequestException } from '@nestjs/common';
import { ajustesPlan } from '@tallerlab/contracts';
import { tieneGratuidad } from '../../../shared/domain/estado-taller.js';
import type { Env } from '../../../shared/infrastructure/config/env.js';
import type { PrismaPlataforma } from '../../../shared/infrastructure/prisma/prisma-plataforma.service.js';
import {
  condicionesEnUso,
  leerCatalogo,
  leerCondiciones,
  terminosDelSiguienteCobro,
} from '../../../shared/infrastructure/taller/catalogo-planes.js';
import {
  corridaQueCobra,
  fechaDeRenovacion,
  proximaRenovacion,
  siguientePeriodo,
} from '../domain/reglas-cobro.js';
import { coberturaDe, sinConfirmar } from './periodo-por-pagar.js';

interface Contexto {
  readonly prisma: PrismaPlataforma;
  readonly env: Env;
  readonly ahora: Date;
  readonly pruebaEsperada: boolean;
}

/** Lo que la página de suscripción muestra antes de pagar. */
export async function configuracionDe(
  { prisma, env, ahora, pruebaEsperada }: Contexto,
  tallerId: string,
) {
  const [taller, perfil, ultimoPeriodo, vigente, catalogo] = await Promise.all([
    prisma.taller.findUniqueOrThrow({
      where: { id: tallerId },
      select: {
        nombre: true,
        slug: true,
        ajustesPlan: true,
        plan: true,
        planSiguiente: true,
        pruebaHasta: true,
        precioMensualEspecialCop: true,
        gratisHasta: true,
        exentoCobro: true,
      },
    }),
    prisma.perfilCobro.findUnique({
      where: { tallerId },
      select: { renovacionAuto: true, marca: true, ultimosCuatro: true, tarjetaVence: true },
    }),
    prisma.periodoPagado.findFirst({
      where: { tallerId },
      orderBy: { fin: 'desc' },
      select: { inicio: true, fin: true },
    }),
    prisma.periodoPagado.findFirst({
      where: { tallerId, inicio: { lte: ahora }, fin: { gt: ahora } },
      orderBy: { fin: 'desc' },
      select: { condiciones: true },
    }),
    leerCatalogo(prisma),
  ]);
  const enUso = condicionesEnUso(taller, vigente, catalogo);
  const siguiente = await terminosDelSiguienteCobro(prisma, taller);
  const coberturaHasta = coberturaDe(taller.pruebaHasta, ultimoPeriodo?.fin);
  const periodoSiguiente = siguientePeriodo(coberturaHasta, ahora);
  const pagoEnCurso = await prisma.cobro.findFirst({
    where: { tallerId, OR: sinConfirmar(periodoSiguiente.inicio, ahora) },
    orderBy: { creadoEn: 'desc' },
    select: { bill: true, estado: true, plan: true, valorCop: true, periodoFin: true },
  });
  return {
    proveedor: env.PAYMENTS_PROVIDER,
    llavePublica: env.PAYMENTS_PROVIDER === 'pagosim' ? env.PAGOSIM_PUBLIC_KEY! : null,
    prueba: pruebaEsperada,
    taller: { nombre: taller.nombre, slug: taller.slug },
    personalizado:
      taller.precioMensualEspecialCop !== null ||
      Object.keys(ajustesPlan.parse(taller.ajustesPlan)).length > 0,
    plan: siguiente.plan,
    planNombre: siguiente.condiciones.nombre,
    planActual: enUso.plan,
    planActualNombre: enUso.nombre,
    valorCop: siguiente.valorCop,
    exentoCobro: tieneGratuidad(taller, ahora),
    gratisHasta: taller.gratisHasta,
    renovacionAuto: perfil?.renovacionAuto ?? false,
    tienePerfil: Boolean(perfil),
    tarjeta: perfil
      ? {
          marca: perfil.marca,
          ultimosCuatro: perfil.ultimosCuatro,
          vence: perfil.tarjetaVence,
        }
      : null,
    pruebaHasta: taller.pruebaHasta,
    coberturaHasta,
    periodoPagadoDesde: ultimoPeriodo?.inicio ?? null,
    periodoPagadoHasta: ultimoPeriodo?.fin ?? null,
    periodoInicioSiguiente: periodoSiguiente.inicio,
    periodoFinSiguiente: periodoSiguiente.fin,
    proximaFechaCobro:
      perfil?.renovacionAuto && ultimoPeriodo && !taller.exentoCobro
        ? corridaQueCobra(proximaRenovacion(ultimoPeriodo.fin, taller))
        : null,
    proximoCobroSiPagaHoy: corridaQueCobra(fechaDeRenovacion(periodoSiguiente.fin)),
    pagoEnCurso,
  };
}

/** Los cobros del taller, de a 20. */
export async function historialDe(prisma: PrismaPlataforma, tallerId: string, cursor?: string) {
  if (cursor) {
    const perteneceAlTaller = await prisma.cobro.findFirst({
      where: { id: cursor, tallerId },
      select: { id: true },
    });
    if (!perteneceAlTaller) throw new BadRequestException('El cursor no pertenece a este taller.');
  }

  const resultados = await prisma.cobro.findMany({
    where: { tallerId },
    orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    take: 21,
    select: {
      id: true,
      bill: true,
      estado: true,
      plan: true,
      valorCop: true,
      condiciones: true,
      creadoEn: true,
      periodo: { select: { inicio: true, fin: true } },
    },
  });
  const hayMas = resultados.length > 20;
  const pagina = resultados.slice(0, 20);
  const catalogo = await leerCatalogo(prisma);
  return {
    cobros: pagina.map(({ id: _id, condiciones, ...cobro }) => {
      // Asignar un plan "desde ahora" cambia los límites del cobro en curso, no lo que se cobró.
      const cobrado = leerCondiciones(condiciones);
      return {
        ...cobro,
        planNombre:
          (cobrado?.plan === cobro.plan ? cobrado.nombre : null) ??
          catalogo.find(({ plan }) => plan === cobro.plan)?.nombre ??
          cobro.plan,
      };
    }),
    siguienteCursor: hayMas ? (pagina.at(-1)?.id ?? null) : null,
  };
}
