import { prepararAccionPanel, restriccionDe } from '../domain/acciones-panel-taller.js';
import { Result } from '../../../shared/domain/result.js';
import type {
  AccionPanelTaller,
  ConsultaTalleresPlataforma,
  EstadoPanelTaller,
  FichaPanelPlataforma,
  ListadoPanelPlataforma,
  TallerPanel,
} from '@tallerlab/contracts';
import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client.js';
import {
  estadoEfectivo,
  fechaDeRenovacion,
  tieneGratuidad,
} from '../../../shared/domain/estado-taller.js';
import { fechaColombia, instanteColombia } from '../../../shared/domain/hora-colombia.js';
import { type PlanTaller, precioMensualDe } from '../../../shared/domain/plan.js';
import {
  condicionesEnUso,
  leerCatalogo,
  leerPlan,
  limitesDelTaller,
  terminosDelSiguienteCobro,
} from '../../../shared/infrastructure/taller/catalogo-planes.js';
import { aIntervencion, PREFIJO_PLATAFORMA } from '../domain/intervenciones.js';
import { PrismaPlataforma } from '../../../shared/infrastructure/prisma/prisma-plataforma.service.js';
import type { TalleresPanelPlataforma } from '../domain/panel-plataforma.js';
import { DIRECCIONES_TALLER, type DireccionesTaller } from '../domain/puertos.js';

const FILAS_POR_PAGINA = 25;
const LIMITE_HISTORIAL = 50;
const normalizar = (texto: string) =>
  texto.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es-CO');

const ultimoPago = {
  where: { estado: 'APROBADO' },
  orderBy: [{ aplicadoEn: { sort: 'desc', nulls: 'last' } }, { creadoEn: 'desc' }],
  select: { aplicadoEn: true, creadoEn: true },
  take: 1,
} satisfies Prisma.Taller$cobrosArgs;

const columnasPanel = {
  id: true,
  slug: true,
  nombre: true,
  plan: true,
  planSiguiente: true,
  ajustesPlan: true,
  estado: true,
  pruebaHasta: true,
  modoAcceso: true,
  exentoCobro: true,
  gratisHasta: true,
  precioMensualEspecialCop: true,
  creadoEn: true,
  cobros: ultimoPago,
  periodosPagados: {
    select: { inicio: true, fin: true },
    orderBy: { fin: 'desc' },
    take: 1,
  },
  perfilCobro: { select: { estado: true, renovacionAuto: true } },
} satisfies Prisma.TallerSelect;

type FilaTaller = Prisma.TallerGetPayload<{ select: typeof columnasPanel }>;
type PeriodoVigente = { readonly fin: Date; readonly condiciones: Prisma.JsonValue };

/** Marca de los avisos de fin de prueba que salieron por Telegram. */
const PREFIJO_TELEGRAM = 'TELEGRAM:';

@Injectable()
export class PrismaTalleresPanel implements TalleresPanelPlataforma {
  constructor(
    private readonly prisma: PrismaPlataforma,
    @Inject(DIRECCIONES_TALLER) private readonly direcciones: DireccionesTaller,
  ) {}

  listar(
    { buscar, estado, pagina }: ConsultaTalleresPlataforma,
    ahora: Date,
  ): Promise<ListadoPanelPlataforma> {
    return this.prisma.$transaction(
      async (tx) => {
        const alcance = await tx.taller.findMany({
          select: columnasPanel,
          orderBy: [{ nombre: 'asc' }, { slug: 'asc' }],
        });
        const periodos = await tx.periodoPagado.findMany({
          where: { inicio: { lte: ahora }, fin: { gt: ahora } },
          select: { tallerId: true, fin: true, condiciones: true },
          orderBy: [{ tallerId: 'asc' }, { fin: 'desc' }],
          distinct: ['tallerId'],
        });
        const vigentes = new Map(periodos.map((periodo) => [periodo.tallerId, periodo]));
        const catalogo = await leerCatalogo(tx);
        const ingresos = await tx.cobro.aggregate({
          where: {
            estado: 'APROBADO',
            aplicadoEn: {
              gte: instanteColombia(`${fechaColombia(ahora).slice(0, 8)}01`, '00:00'),
              lte: ahora,
            },
          },
          _sum: { valorCop: true },
        });
        const porEstado: ListadoPanelPlataforma['resumen']['porEstado'] = {
          PRUEBA: 0,
          ACTIVO: 0,
          SOLO_LECTURA: 0,
          EN_MORA: 0,
          SUSPENDIDO: 0,
        };
        const porPlan: ListadoPanelPlataforma['resumen']['porPlan'] = {
          BASICO: 0,
          TALLER: 0,
          PRO: 0,
        };
        const texto = buscar ? normalizar(buscar) : '';
        const visibles: TallerPanel[] = [];
        for (const fila of alcance) {
          const vigente = vigentes.get(fila.id) ?? null;
          const { plan } = condicionesEnUso(fila, vigente, catalogo);
          const taller = this.vista(fila, plan, vigente, ahora);
          porEstado[taller.estado]++;
          porPlan[taller.plan]++;
          if (
            (!estado || taller.estado === estado) &&
            (!texto || normalizar(`${taller.nombre} ${taller.subdominio}`).includes(texto))
          ) {
            visibles.push(taller);
          }
        }
        const inicio = (pagina - 1) * FILAS_POR_PAGINA;
        return {
          talleres: visibles.slice(inicio, inicio + FILAS_POR_PAGINA),
          pagina,
          total: visibles.length,
          porPagina: FILAS_POR_PAGINA,
          resumen: { porEstado, porPlan, ingresosMesCop: ingresos._sum.valorCop ?? 0 },
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }

  ficha(id: string, ahora: Date): Promise<FichaPanelPlataforma | null> {
    return this.prisma.$transaction(
      async (tx) => {
        const fila = await tx.taller.findUnique({ where: { id }, select: columnasPanel });
        if (!fila) return null;
        const vigente = await tx.periodoPagado.findFirst({
          where: { tallerId: id, inicio: { lte: ahora }, fin: { gt: ahora } },
          orderBy: { fin: 'desc' },
          select: { fin: true, condiciones: true },
        });
        const enUso = condicionesEnUso(fila, vigente, await leerCatalogo(tx));
        const personal = await this.personal(tx, id);
        const cobros = await tx.cobro.findMany({
          where: { tallerId: id },
          orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
          take: LIMITE_HISTORIAL,
          select: {
            bill: true,
            estado: true,
            plan: true,
            valorCop: true,
            periodoInicio: true,
            periodoFin: true,
            creadoEn: true,
          },
        });
        const dePrueba = await tx.avisoSuscripcion.findMany({
          where: { tallerId: id },
          orderBy: { enviadoEn: 'desc' },
          take: LIMITE_HISTORIAL,
          select: { tipo: true, enviadoEn: true },
        });
        const deCobro = await tx.avisoCobro.findMany({
          where: { cobro: { tallerId: id } },
          orderBy: { enviadoEn: 'desc' },
          take: LIMITE_HISTORIAL,
          select: { tipo: true, canal: true, enviadoEn: true },
        });
        const intervenciones = await tx.auditoria.findMany({
          where: { tallerId: id, entidad: 'taller', accion: { startsWith: PREFIJO_PLATAFORMA } },
          orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
          take: LIMITE_HISTORIAL,
          select: {
            id: true,
            accion: true,
            creadoEn: true,
            datos: true,
            usuario: { select: { email: true } },
          },
        });
        const exentoCobro = tieneGratuidad(fila, ahora);
        const sinGratuidad = exentoCobro
          ? this.vista(
              { ...fila, exentoCobro: false, gratisHasta: null },
              enUso.plan,
              vigente,
              ahora,
            )
          : null;
        const taller = this.vista(fila, enUso.plan, vigente, ahora);
        return {
          taller,
          creadoEn: fila.creadoEn.toISOString(),
          exentoCobro,
          gratisHasta: fila.gratisHasta?.toISOString() ?? null,
          pruebaVigente: fila.pruebaHasta !== null && fila.pruebaHasta > ahora,
          precioMensualEspecialCop: fila.precioMensualEspecialCop,
          precioMensualCop: precioMensualDe(fila, await leerPlan(tx, enUso.plan)),
          precioPlanCop: (await leerPlan(tx, enUso.plan)).precioMensualCop,
          alRetirarGratuidad: sinGratuidad && {
            estado: sinGratuidad.estado,
            proximoCobro: sinGratuidad.proximoCobro,
          },
          modoAcceso: fila.modoAcceso,
          restriccion: restriccionDe(taller.estado, fila, fila.periodosPagados.length > 0),
          planAsignado: fila.plan,
          planSiguiente: fila.planSiguiente,
          cobroSiguiente: await this.cobroSiguiente(tx, fila),
          limites: limitesDelTaller(enUso, fila.ajustesPlan),
          personal,
          intervenciones: intervenciones.map(aIntervencion),
          cobros: cobros.map((c) => ({
            ...c,
            creadoEn: c.creadoEn.toISOString(),
            periodoInicio: c.periodoInicio.toISOString(),
            periodoFin: c.periodoFin.toISOString(),
          })),
          avisos: [
            ...dePrueba.map(({ tipo, enviadoEn }) => ({
              tipo: tipo.replace(PREFIJO_TELEGRAM, ''),
              canal: tipo.startsWith(PREFIJO_TELEGRAM) ? 'TELEGRAM' : null,
              enviadoEn,
            })),
            ...deCobro,
          ]
            .sort((a, b) => b.enviadoEn.getTime() - a.enviadoEn.getTime())
            .slice(0, LIMITE_HISTORIAL)
            .map((aviso) => ({ ...aviso, enviadoEn: aviso.enviadoEn.toISOString() })),
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }

  aplicar(id: string, usuarioId: string, accion: AccionPanelTaller, ahora: Date) {
    return this.prisma.$transaction(async (tx) => {
      const [bloqueado] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM taller WHERE id = ${id}::uuid FOR UPDATE
      `;
      if (!bloqueado) return Result.fail('NO_EXISTE' as const);
      const select = {
        estado: true,
        modoAcceso: true,
        pruebaHasta: true,
        exentoCobro: true,
        gratisHasta: true,
        precioMensualEspecialCop: true,
        plan: true,
        planSiguiente: true,
        ajustesPlan: true,
      };
      const antes = await tx.taller.findUniqueOrThrow({ where: { id }, select });
      const cobertura = await tx.periodoPagado.findFirst({
        where: { tallerId: id, fin: { gt: ahora } },
        select: { id: true },
      });
      const cambios = prepararAccionPanel(
        { ...antes, coberturaPagada: cobertura !== null },
        accion,
        ahora,
      );
      if (!cambios.ok) return cambios;
      const despues = await tx.taller.update({ where: { id }, data: cambios.value, select });
      if (accion.tipo === 'CAMBIAR_PLAN' && accion.cuando === 'AHORA') {
        await this.aplicarLimitesYa(tx, id, accion.plan, ahora);
      }
      if (accion.tipo === 'INICIAR_PRUEBA' || accion.tipo === 'REACTIVAR_PRUEBA') {
        await tx.avisoSuscripcion.deleteMany({ where: { tallerId: id } });
      }
      await tx.auditoria.create({
        data: {
          usuarioId,
          tallerId: id,
          entidad: 'taller',
          entidadId: id,
          accion: `${PREFIJO_PLATAFORMA}${accion.tipo}`,
          datos: {
            motivo: accion.motivo,
            antes: {
              ...antes,
              pruebaHasta: antes.pruebaHasta?.toISOString() ?? null,
              gratisHasta: antes.gratisHasta?.toISOString() ?? null,
            },
            despues: {
              ...despues,
              pruebaHasta: despues.pruebaHasta?.toISOString() ?? null,
              gratisHasta: despues.gratisHasta?.toISOString() ?? null,
            },
          },
        },
      });
      return Result.ok(undefined);
    });
  }

  async existe(id: string): Promise<boolean> {
    return (await this.prisma.taller.count({ where: { id } })) > 0;
  }

  /**
   * El plan asignado rige desde ya: también en lo que resta del periodo pagado y en los
   * cobros sin aprobar. El plan y el importe de esos cobros no cambian.
   */
  private async aplicarLimitesYa(
    tx: Prisma.TransactionClient,
    tallerId: string,
    plan: PlanTaller,
    ahora: Date,
  ): Promise<void> {
    const { condiciones } = await terminosDelSiguienteCobro(tx, { plan });
    await tx.periodoPagado.updateMany({
      where: { tallerId, fin: { gt: ahora } },
      data: { condiciones },
    });
    await tx.cobro.updateMany({
      where: { tallerId, periodoFin: { gt: ahora }, estado: { not: 'APROBADO' } },
      data: { condiciones },
    });
  }

  /** Un intento sin aprobar del siguiente periodo conserva el plan y el importe con que salió. */
  private async cobroSiguiente(
    tx: Prisma.TransactionClient,
    fila: FilaTaller,
  ): Promise<FichaPanelPlataforma['cobroSiguiente']> {
    const cobertura = fila.periodosPagados[0]?.fin;
    const intento = cobertura
      ? await tx.cobro.findFirst({
          where: { tallerId: fila.id, periodoInicio: { gte: cobertura } },
          orderBy: [{ periodoInicio: 'desc' }, { intento: 'desc' }],
          select: { plan: true, valorCop: true, estado: true, proximoReintento: true },
        })
      : null;
    if (intento && (intento.estado === 'PENDIENTE' || intento.proximoReintento)) {
      return { plan: intento.plan, valorCop: intento.valorCop, enCurso: true };
    }
    const { plan, valorCop } = await terminosDelSiguienteCobro(tx, fila);
    return { plan, valorCop, enCurso: false };
  }

  private async personal(
    tx: Prisma.TransactionClient,
    tallerId: string,
  ): Promise<FichaPanelPlataforma['personal']> {
    const filas = await tx.membresia.findMany({
      where: { tallerId, usuario: { superadmin: false } },
      orderBy: [{ rol: 'asc' }, { usuario: { creadoEn: 'asc' } }],
      select: {
        rol: true,
        activo: true,
        usuario: {
          select: { id: true, nombre: true, email: true, activo: true, hashPassword: true },
        },
      },
    });
    return filas.map(({ rol, activo, usuario }) => ({
      id: usuario.id,
      nombre: usuario.nombre,
      email: usuario.email,
      rol,
      activo: activo && usuario.activo,
      claveDefinida: usuario.hashPassword !== null,
    }));
  }

  private vista(
    fila: FilaTaller,
    plan: PlanTaller,
    vigente: PeriodoVigente | null,
    ahora: Date,
  ): TallerPanel {
    const cobertura = fila.periodosPagados[0]?.fin ?? null;
    const ultimo = fila.cobros[0];
    const efectivo = estadoEfectivo(fila, vigente?.fin ?? null, ahora);
    const estado: EstadoPanelTaller =
      efectivo === 'SOLO_LECTURA' &&
      fila.modoAcceso === 'AUTOMATICO' &&
      fila.perfilCobro?.estado === 'EN_MORA'
        ? 'EN_MORA'
        : efectivo;
    const proximoCobro =
      cobertura &&
      fila.perfilCobro?.renovacionAuto &&
      fila.perfilCobro.estado !== 'CANCELADO' &&
      !fila.exentoCobro &&
      estado !== 'SUSPENDIDO'
        ? new Date(
            Math.max(
              ahora.getTime(),
              fechaDeRenovacion(cobertura).getTime(),
              fila.gratisHasta?.getTime() ?? 0,
              fila.pruebaHasta?.getTime() ?? 0,
            ),
          )
        : null;
    return {
      id: fila.id,
      slug: fila.slug,
      nombre: fila.nombre,
      plan,
      estado,
      subdominio: new URL(this.direcciones.urlDe(fila.slug)).host,
      pruebaHasta: fila.pruebaHasta?.toISOString() ?? null,
      ultimoPago: (ultimo?.aplicadoEn ?? ultimo?.creadoEn)?.toISOString() ?? null,
      proximoCobro: proximoCobro?.toISOString() ?? null,
    };
  }
}
