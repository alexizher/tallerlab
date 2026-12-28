import { Inject, Injectable } from '@nestjs/common';
import type {
  CambiarCondicionesPrueba,
  CambiarPlanCatalogo,
  CatalogoPanel,
  CatalogoPublico,
  CondicionesPrueba,
  PlanTaller,
} from '@tallerlab/contracts';
import { ENV, type Env } from '../../../shared/infrastructure/config/env.js';
import { PrismaPlataforma } from '../../../shared/infrastructure/prisma/prisma-plataforma.service.js';
import { leerCatalogo, leerPlan } from '../../../shared/infrastructure/taller/catalogo-planes.js';
import type { CatalogoPlataforma } from '../domain/catalogo-plataforma.js';
import { aIntervencion, PREFIJO_PLATAFORMA } from '../domain/intervenciones.js';
import type { ConsultaCondicionesPrueba } from '../domain/puertos.js';

const LIMITE_CAMBIOS = 30;
const ENTIDAD_PLAN = 'catalogo_plan';
const ENTIDAD_PRUEBA = 'condiciones_prueba';

@Injectable()
export class PrismaCatalogoPlataforma implements CatalogoPlataforma, ConsultaCondicionesPrueba {
  constructor(
    private readonly prisma: PrismaPlataforma,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async publico(): Promise<CatalogoPublico> {
    const [planes, prueba] = await Promise.all([
      leerCatalogo(this.prisma),
      this.condicionesPrueba(),
    ]);
    return { planes, prueba };
  }

  async condicionesPrueba(): Promise<CondicionesPrueba> {
    return this.efectivas(await this.prisma.condicionesPrueba.findFirstOrThrow());
  }

  async panel(): Promise<CatalogoPanel> {
    const [catalogo, cambios] = await Promise.all([
      this.publico(),
      this.prisma.auditoria.findMany({
        where: {
          entidad: { in: [ENTIDAD_PLAN, ENTIDAD_PRUEBA] },
          accion: { startsWith: PREFIJO_PLATAFORMA },
        },
        orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
        take: LIMITE_CAMBIOS,
        select: {
          id: true,
          accion: true,
          creadoEn: true,
          datos: true,
          usuario: { select: { email: true } },
        },
      }),
    ]);
    return { ...catalogo, cambios: cambios.map(aIntervencion) };
  }

  async guardarPlan(
    plan: PlanTaller,
    { motivo, ...datos }: CambiarPlanCatalogo,
    usuarioId: string,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT plan FROM catalogo_plan WHERE plan::text = ${plan} FOR UPDATE`;
      const antes = await leerPlan(tx, plan);
      const despues = await tx.catalogoPlan.update({ where: { plan }, data: datos });
      await tx.auditoria.create({
        data: {
          usuarioId,
          entidad: ENTIDAD_PLAN,
          entidadId: plan,
          accion: `${PREFIJO_PLATAFORMA}CAMBIAR_CATALOGO`,
          datos: { motivo, antes: { ...antes }, despues: { ...despues } },
        },
      });
    });
  }

  async guardarPrueba(
    { motivo, ...datos }: CambiarCondicionesPrueba,
    usuarioId: string,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM condiciones_prueba FOR UPDATE`;
      const { id, ...actual } = await tx.condicionesPrueba.findFirstOrThrow();
      await tx.condicionesPrueba.update({ where: { id }, data: datos });
      await tx.auditoria.create({
        data: {
          usuarioId,
          entidad: ENTIDAD_PRUEBA,
          accion: `${PREFIJO_PLATAFORMA}CAMBIAR_PRUEBA`,
          datos: { motivo, antes: { ...this.efectivas(actual) }, despues: { ...datos } },
        },
      });
    });
  }

  private efectivas(guardadas: { plan: PlanTaller; dias: number | null }): CondicionesPrueba {
    return { plan: guardadas.plan, dias: guardadas.dias ?? this.env.REGISTRO_DIAS_PRUEBA };
  }
}
